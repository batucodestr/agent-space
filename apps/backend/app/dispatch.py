"""Natural-language task routing for the office chat.

This is a transparent, rule-based router (keywords, Turkish + English). It is NOT an LLM and says so
in its output. It only *plans*: choosing a category, department, agent and project. Creating the task
is done by the existing /api/tasks (runner.queue), so permissions, approvals and audit stay unchanged.
"""
from __future__ import annotations

import re
import unicodedata

# category -> (label_tr, department, preferred agent roles in order, keywords)
CATEGORIES: dict[str, dict] = {
    "content": dict(label="İçerik üretimi", dept="design", roles=["scriptwriter", "content_strategist", "media_producer"],
                    kw=["instagram", "reel", "reels", "icerik", "içerik", "video", "senaryo", "script", "youtube", "shorts", "tiktok", "post", "sosyal medya", "caption", "podcast", "blog"]),
    "design": dict(label="Tasarım", dept="design", roles=["designer", "visual_director"],
                   kw=["landing", "tasarim", "tasarım", "arayuz", "arayüz", "ui", "ux", "logo", "mockup", "afis", "afiş", "gorsel", "görsel", "renk", "figma"]),
    "research": dict(label="Araştırma", dept="research", roles=["researcher", "content_researcher"],
                     kw=["arastir", "araştır", "rakip", "analiz", "karsilastir", "karşılaştır", "pazar", "trend", "kaynak", "rapor", "incele ve raporla", "research", "compare", "competitor"]),
    "qa": dict(label="Test / Kalite", dept="qa", roles=["qa", "content_qa"],
               kw=["test yaz", "testi", "test", "regresyon", "kalite", "dogrula", "doğrula", "qa", "unit test", "e2e", "spell", "yazim", "yazım"]),
    "ops": dict(label="Operasyon / Sunucu", dept="operations", roles=["devops"],
                kw=["sunucu", "deploy", "docker", "vps", "log", "nginx", "ssl", "yayina al", "yayına al", "ci/cd", "kubernetes", "server", "uptime"]),
    "dev": dict(label="Yazılım geliştirme", dept="development", roles=["developer", "senior_developer"],
                kw=["backend", "frontend", "hata", "bug", "kod", "api", "refactor", "endpoint", "veritabani", "veritabanı", "fonksiyon", "gelistir", "geliştir", "duzelt", "düzelt", "incele", "implement", "fix", "pull request", "pr "]),
    "plan": dict(label="Planlama / Yönetim", dept="management", roles=["project_manager", "ceo"],
                 kw=["plan", "sprint", "yol haritasi", "yol haritası", "onceliklendir", "önceliklendir", "takvim", "milestone", "toplanti", "toplantı", "strateji"]),
}
# tie-break order when scores are equal (more specific first)
ORDER = ["content", "design", "ops", "qa", "research", "dev", "plan"]
# some phrases beat generic words ("test yaz" is QA even though "yaz" ...). Strong phrases count triple.
STRONG = {"qa": ["test yaz", "unit test", "regresyon"], "dev": ["backend", "frontend", "hata", "bug"], "ops": ["deploy", "sunucu", "docker"],
          "content": ["instagram", "reel", "icerik", "içerik"], "design": ["landing", "logo"], "research": ["rakip", "arastir", "araştır"]}


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s).lower()
    return re.sub(r"\s+", " ", s)


def classify(text: str) -> tuple[str | None, dict[str, int]]:
    t = " " + _norm(text) + " "
    scores: dict[str, int] = {}
    for cat, spec in CATEGORIES.items():
        n = 0
        for k in spec["kw"]:
            if k in t:
                n += 3 if k in STRONG.get(cat, []) else 1
        if n:
            scores[cat] = n
    if not scores:
        return None, {}
    best = max(scores.values())
    for cat in ORDER:
        if scores.get(cat) == best:
            return cat, scores
    return None, scores


def plan(text: str, agents: list, projects: list[dict], runtime_view, project_id: str | None = None) -> dict:
    """agents: AgentConfig list; projects: project dicts; runtime_view(agent_id) -> {'verified': bool}."""
    text = text.strip()
    if len(text) < 3:
        raise ValueError("write what you want done (at least a few words)")
    cat, scores = classify(text)
    base = dict(router="rule-based keywords (not an LLM)", text=text, scores=scores)
    if cat is None:
        return dict(base, ok=False, category=None, reason="no_category",
                    message="Görevin türünü anlayamadım. Biraz daha ayrıntı yazın (ör. 'backend’deki hataları incele', 'Instagram için içerik üret') ya da Görevler ekranından ajanı kendiniz seçin.")
    spec = CATEGORIES[cat]
    by_id = {a.id: a for a in agents}
    candidates = [by_id[r] for r in spec["roles"] if r in by_id]
    # custom agents of the department also qualify, after the seeded ones
    candidates += [a for a in agents if a.department == spec["dept"] and a.id not in {c.id for c in candidates}]
    if not candidates:
        return dict(base, ok=False, category=cat, category_label=spec["label"], department=spec["dept"], reason="no_agent",
                    message=f"{spec['label']} için uygun bir ajan yok. Ajanlar ekranından bir ajan oluşturun.")
    pool = {p["id"]: p for p in projects}
    if project_id and project_id not in pool:
        raise FileNotFoundError(project_id)

    def usable(a) -> dict | None:
        cands = [pool[project_id]] if project_id else projects
        for p in cands:
            if a.id in (p.get("agent_ids") or []):
                return p
        return None

    chosen, proj = None, None
    # prefer an agent that is already assigned to a project, in preference order
    for a in candidates:
        p = usable(a)
        if p:
            chosen, proj = a, p
            break
    agent = chosen or candidates[0]
    rt = runtime_view(agent.id)
    out = dict(base, category=cat, category_label=spec["label"], department=spec["dept"], agent_id=agent.id, agent_name=agent.name,
               project_id=proj["id"] if proj else None, project_name=proj["name"] if proj else None,
               runtime_verified=bool(rt.get("verified")), title=text[:60])
    if proj is None:
        out.update(ok=False, reason="no_project",
                   message=(f"Görev {spec['label']} kategorisine ve '{agent.name}' ajanına yönlendirildi, ama bu ajan henüz hiçbir projeye atanmamış. "
                            "Bir proje ekleyip ajanı o projeye atayın (Projeler ekranı)." if projects else
                            "Henüz hiç proje yok. Önce Projeler ekranından bir klasör ekleyin ve ajanı o projeye atayın."))
        out["assignable_projects"] = [dict(id=p["id"], name=p["name"]) for p in projects]
        return out
    notes = []
    if not out["runtime_verified"]:
        notes.append("Bu ajanın doğrulanmış bir çalışma ortamı (runtime) yok: görev kuyruğa girer ama ajanın runtime'ı Ajanlar ekranından ayarlanıp doğrulanana kadar başlamaz.")
    out.update(ok=True, reason=None, notes=notes, message=f"{spec['label']} → {agent.name} ({proj['name']}).")
    return out
