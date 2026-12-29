"""Natural-language task routing for the office chat.

This is a transparent, rule-based router (keywords, Turkish + English). It is NOT an LLM and says so in its output.
It only *plans*: choosing a category, department, agent, team and project. Creating the task goes through the existing
runner (runner.queue), so permissions, approvals and audit stay unchanged.

Routing rules, in order:
1. a single clear category -> the specialist agent of that department;
2. several departments at once, or nothing recognisable -> the CEO / Orchestrator, who breaks the work down and delegates
   to the team that is assigned to the project with it (the plan lists that team);
3. a folder/project named in the text ("deneme klasörüne ...") selects that project, or proposes registering / creating it.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Callable

from .agents import display_name

ORCHESTRATOR = "ceo"
# who the orchestrator gets to delegate to when the request is vague
CORE_TEAM = ["developer", "researcher", "designer", "qa", "devops"]

# category -> label, department, preferred agent roles in order, keywords (matched at the start of a word, so Turkish suffixes still match)
CATEGORIES: dict[str, dict] = {
    "content": dict(label="İçerik üretimi", dept="design", roles=["scriptwriter", "content_strategist", "media_producer"],
                    kw=["instagram", "reel", "icerik", "içerik", "video", "senaryo", "youtube", "shorts", "tiktok", "post", "sosyal medya", "caption",
                        "podcast", "blog", "seslendirme", "metin yaz", "yazı yaz", "makale"]),
    "design": dict(label="Tasarım", dept="design", roles=["designer", "visual_director"],
                   kw=["landing", "tasarim", "tasarım", "arayuz", "arayüz", "ui", "ux", "logo", "mockup", "afis", "afiş", "gorsel", "görsel", "renk",
                       "figma", "wireframe", "ikon", "banner", "tema"]),
    "research": dict(label="Araştırma", dept="research", roles=["researcher", "content_researcher"],
                     kw=["arastir", "araştır", "rakip", "analiz", "karsilastir", "karşılaştır", "pazar", "trend", "kaynak", "rapor", "research",
                         "compare", "competitor", "investigate", "özetle", "ozetle", "bul ve"]),
    "qa": dict(label="Test / Kalite", dept="qa", roles=["qa", "content_qa"],
               kw=["test yaz", "testi", "test", "regresyon", "kalite", "dogrula", "doğrula", "qa", "unit test", "e2e", "spell", "yazim", "yazım",
                   "pytest", "jest", "coverage"]),
    "ops": dict(label="Operasyon / Sunucu", dept="operations", roles=["devops"],
                kw=["sunucu", "deploy", "docker", "vps", "log", "nginx", "ssl", "yayina al", "yayına al", "ci/cd", "kubernetes", "server", "uptime",
                    "yedekle", "backup", "cron", "monitoring"]),
    "dev": dict(label="Yazılım geliştirme", dept="development", roles=["developer", "senior_developer"],
                kw=["backend", "frontend", "hata", "bug", "kod", "api", "refactor", "endpoint", "veritabani", "veritabanı", "fonksiyon", "gelistir",
                    "geliştir", "duzelt", "düzelt", "incele", "implement", "fix", "pull request", "pr ",
                    # languages / stacks
                    "python", "javascript", "typescript", "java", "golang", "rust", "c#", "c++", "php", "ruby", "swift", "kotlin", "node", "react",
                    "vue", "svelte", "django", "flask", "fastapi", "express", "next.js", "html", "css", "sql", "bash", "powershell",
                    # things people ask to be built
                    "uygulama", "program", "yazilim", "yazılım", "hesap makinesi", "calculator", "oyun", "game", "web sitesi", "website", "site",
                    "cli", "bot", "otomasyon", "automation", "script", "betik", "modül", "modul", "kütüphane", "kutuphane", "class", "sınıf",
                    "app", "kodla", "migration", "todo", "form"]),
    "plan": dict(label="Planlama / Yönetim", dept="management", roles=["project_manager", "ceo"],
                 kw=["plan", "sprint", "yol haritasi", "yol haritası", "onceliklendir", "önceliklendir", "takvim", "milestone", "toplanti", "toplantı",
                     "strateji", "görev dağıt", "gorev dagit", "koordine"]),
}
GENERAL = dict(label="Genel görev — Orkestratör", dept="management", roles=[ORCHESTRATOR, "project_manager"])
# tie-break order when scores are equal (more specific first)
ORDER = ["content", "design", "ops", "qa", "research", "dev", "plan"]
# phrases that clearly identify a category count triple
STRONG = {"qa": ["test yaz", "unit test", "regresyon", "pytest"], "dev": ["backend", "frontend", "hata", "bug", "python", "javascript", "typescript",
          "uygulama", "hesap makinesi", "kodla", "refactor"], "ops": ["deploy", "sunucu", "docker"],
          "content": ["instagram", "reel", "icerik", "içerik"], "design": ["landing", "logo", "figma"], "research": ["rakip", "arastir", "araştır"]}

_WORD = "a-z0-9çğıöşüâîû_"
_FOLDER_WORDS = r"(?:klasör|klasor|dizin|proje|folder|directory|repo)"


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s).replace("İ", "i").lower()
    s = s.replace("’", "'")
    return re.sub(r"\s+", " ", s)


def _has(t: str, kw: str) -> bool:
    return re.search(rf"(?<![{_WORD}]){re.escape(kw)}", t) is not None


def classify(text: str) -> tuple[str | None, dict[str, int]]:
    t = " " + _norm(text) + " "
    scores: dict[str, int] = {}
    for cat, spec in CATEGORIES.items():
        n = sum((3 if k in STRONG.get(cat, []) else 1) for k in spec["kw"] if _has(t, k))
        if n:
            scores[cat] = n
    if not scores:
        return None, {}
    best = max(scores.values())
    for cat in ORDER:
        if scores.get(cat) == best:
            return cat, scores
    return None, scores


def is_multi(scores: dict[str, int]) -> bool:
    """Work for several departments at once ("araştır, tasarla ve kodla") goes to the orchestrator."""
    strong = sorted((v for k, v in scores.items() if k != "plan"), reverse=True)
    return len(strong) >= 3 or (len(strong) == 2 and strong[1] >= 2 and strong[1] * 2 >= strong[0])


def mentioned_folders(text: str) -> list[str]:
    """Folder / project names written in the request: "deneme klasörü içine", "'api' projesinde", "in the demo folder"."""
    t = _norm(text)
    names: list[str] = []
    for m in re.finditer(rf"['\"]?([{_WORD}.\-]{{2,}})['\"]?(?:'[a-zçğıöşü]+)?\s+{_FOLDER_WORDS}", t):
        names.append(m.group(1))
    for m in re.finditer(rf"(?<![{_WORD}])(?:folder|directory|project|repo)\s+['\"]?([{_WORD}.\-]{{2,}})['\"]?", t):
        names.append(m.group(1))
    stop = {"bu", "şu", "su", "o", "bir", "yeni", "the", "a", "this", "that", "my", "our", "bizim", "benim", "mevcut", "ana", "ilgili", "aynı", "ayni",
            "içine", "icine", "içinde", "icinde", "altına", "altina", "in", "into", "inside", "için", "icin", "ile", "ve", "olarak"}
    out = []
    for n in names:
        n = n.strip("'\".-")
        if n and n not in stop and n not in out:
            out.append(n)
    return out


def _match_project(text: str, projects: list[dict]) -> dict | None:
    t = " " + _norm(text) + " "
    names = set(mentioned_folders(text))
    best = None
    for p in projects:
        pn = _norm(p["name"])
        if pn in names or (len(pn) >= 3 and _has(t, pn)):
            if best is None or len(pn) > len(_norm(best["name"])):
                best = p
    return best


def plan(text: str, agents: list, projects: list[dict], runtime_view, project_id: str | None = None, mode: str = "auto",
         find_folder: Callable[[str], dict | None] | None = None) -> dict:
    """agents: AgentConfig list; projects: project dicts; runtime_view(agent_id) -> {'verified': bool};
    find_folder(name) -> {'path', 'exists'} for a folder named in the text that is not a project yet (None if there is no authorized place)."""
    text = text.strip()
    if len(text) < 3:
        raise ValueError("write what you want done (at least a few words)")
    cat, scores = classify(text)
    by_id = {a.id: a for a in agents}
    base = dict(router="rule-based keywords (not an LLM)", text=text, scores=scores, title=text[:60])

    # mode: "orchestrator" (everything goes through the CEO), "direct" (specialist when the category is clear), "auto" (= direct)
    orchestrate = mode == "orchestrator" or cat is None or is_multi(scores)
    if orchestrate and ORCHESTRATOR not in by_id:
        orchestrate = False
        if cat is None:
            return dict(base, ok=False, category=None, reason="no_category",
                        message="Görevin türünü anlayamadım ve orkestratör ajanı yok. Biraz daha ayrıntı yazın ya da Görevler ekranından ajanı kendiniz seçin.")
    if orchestrate:
        # keep the recognised category in the label when there is exactly one ("Yazılım geliştirme" via the orchestrator)
        spec = dict(GENERAL, label=CATEGORIES[cat]["label"]) if cat is not None and not is_multi(scores) else GENERAL
        key = cat if cat is not None and not is_multi(scores) else "general"
        ranked = sorted((c for c in scores if c != "plan"), key=lambda c: -scores[c])
        team_roles = [CATEGORIES[c]["roles"][0] for c in ranked] or CORE_TEAM
        if cat is not None and not ranked:
            team_roles = CORE_TEAM
        candidates = [by_id[ORCHESTRATOR]]
        team = [r for r in dict.fromkeys(team_roles) if r in by_id and r != ORCHESTRATOR]
        why = ("Görevler orkestratör üzerinden dağıtılıyor" if mode == "orchestrator" else
               "Görev türü net değil" if cat is None else "Görev birden çok departmanı ilgilendiriyor")
    else:
        spec, key = CATEGORIES[cat], cat
        candidates = [by_id[r] for r in spec["roles"] if r in by_id]
        candidates += [a for a in agents if a.department == spec["dept"] and a.id not in {c.id for c in candidates}]
        team, why = [], None
        if not candidates:
            return dict(base, ok=False, category=cat, category_label=spec["label"], department=spec["dept"], reason="no_agent",
                        message=f"{spec['label']} için uygun bir ajan yok. Ajanlar ekranından bir ajan oluşturun.")

    pool = {p["id"]: p for p in projects}
    if project_id and project_id not in pool:
        raise FileNotFoundError(project_id)

    # 1) project: explicit > named in the text > one the agent already works on > the only project
    named = pool[project_id] if project_id else _match_project(text, projects)
    agent, proj = candidates[0], named
    if proj is None:
        for a in candidates:
            hit = next((p for p in projects if a.id in (p.get("agent_ids") or [])), None)
            if hit:
                agent, proj = a, hit
                break
    if proj is None and len(projects) == 1:
        proj = projects[0]
    elif proj is not None and named is not None:
        agent = next((a for a in candidates if a.id in (proj.get("agent_ids") or [])), candidates[0])

    folder = None
    if named is None and not project_id:
        for name in mentioned_folders(text):
            if find_folder and (f := find_folder(name)):
                folder = dict(f, name=name)
                proj = None  # the folder the user named wins over a guess
                break

    rt = runtime_view(agent.id)
    out = dict(base, ok=True, reason=None, category=key, category_label=spec["label"], department=spec["dept"], agent_id=agent.id,
               agent_name=agent.name, orchestrated=orchestrate, why=why, team=team, runtime_verified=bool(rt.get("verified")),
               project_id=proj["id"] if proj else None, project_name=proj["name"] if proj else None, folder=folder,
               assignable_projects=[dict(id=p["id"], name=p["name"]) for p in projects])
    need = [agent.id, *team]
    out["assign"] = [a for a in need if not proj or a not in (proj.get("agent_ids") or [])]

    notes = []
    if orchestrate:
        names = ", ".join(display_name(by_id[t]) for t in team) or "—"
        notes.append(f"{why}: görev {display_name(agent)} ajanına gidiyor; işi parçalara bölüp şu ekibe dağıtacak: {names}.")
        idle = [display_name(by_id[t]) for t in team if by_id[t].provider == "unconfigured"]
        if idle:
            notes.append("Şu ajanların henüz modeli yok, iş alamazlar: " + ", ".join(idle) + ". Ajanlar ekranından model seçebilirsiniz.")
    if folder:
        notes.append(f"'{folder['name']}' klasörü {'bulundu' if folder['exists'] else 'yok; oluşturulacak'}: {folder['path']} — onaylayınca proje olarak eklenir.")
    elif proj is None:
        out.update(ok=False, reason="no_project")
        notes.append("Hangi projede çalışılacağını seçin." if projects else
                     "Henüz hiç proje yok. Mesajda bir klasör adı yazın (ör. 'deneme klasörüne …') ya da Projeler ekranından bir klasör ekleyin.")
    if out["assign"] and (proj or folder):
        notes.append("Onaylayınca şu ajanlar projeye atanır: " + ", ".join(display_name(by_id[a]) for a in out["assign"] if a in by_id) + ".")
    if not out["runtime_verified"]:
        notes.append(f"{display_name(agent)} ajanının doğrulanmış bir çalışma ortamı yok: görev kuyruğa girer ama Ajanlar ekranından AI sağlayıcısı seçilip doğrulanana kadar başlamaz.")
    where = proj["name"] if proj else (folder["name"] if folder else "proje seçilmedi")
    out["notes"] = notes
    out["message"] = f"{spec['label']} → {display_name(agent)} ({where})."
    return out
