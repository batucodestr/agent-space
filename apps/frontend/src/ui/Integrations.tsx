import { useEffect, useMemo, useRef, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { ago } from "./describe";
import { Icon } from "./icons";
import { Err, Intro } from "./kit";

type Field = { key: string; label: string; secret: boolean; required: boolean; placeholder: string; default: string | null; kind: string; set?: boolean; masked?: string | null; value?: string | null };
type Integ = {
  id: string; label: string; category: string; category_label: string; color: string; desc: string; docs: string; fields: Field[]; test_note: string | null;
  connected: boolean; enabled: boolean; policy: "off" | "ask" | "auto"; verified: boolean; last_error: string | null; last_tested: number | null;
  trigger: boolean; hook_path?: string | null; actions: { name: string; desc: string; write: boolean }[];
};

const POLICY: Record<string, { label: string; hint: string }> = {
  ask: { label: "Onayla", hint: "Ajanlar okuyabilir; dışarıya gönderen her işlem sizin onayınızı bekler." },
  auto: { label: "Otomatik", hint: "Ajanlar tüm işlemleri onaysız çalıştırır. Yalnızca güvendiğiniz servisler için." },
  off: { label: "Kapalı", hint: "Ajanlar bu entegrasyonu görmez." },
};
const ACTION_TR: Record<string, string> = { pending: "Onay bekliyor", done: "Çalıştı", failed: "Başarısız", rejected: "Reddedildi", running: "Çalışıyor" };

function Logo({ i, size = 40 }: { i: Pick<Integ, "label" | "color" | "category">; size?: number }) {
  const letters = i.label.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return <span className="integ-logo" style={{ width: size, height: size, background: `linear-gradient(135deg, ${i.color}, ${i.color}cc)` }}>{letters || "•"}</span>;
}

function Editor({ i, projects, close, saved }: { i: Integ; projects: any[]; close: () => void; saved: (v: Integ) => void }) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(i.fields.filter((f) => !f.secret).map((f) => [f.key, f.value ?? f.default ?? ""])));
  const [policy, setPolicy] = useState(i.policy); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [info, setInfo] = useState<string | null>(null);
  const save = async (thenTest: boolean) => {
    setBusy(true); setErr(null); setInfo(null);
    try {
      let v = await api<Integ>(`/api/integrations/${i.id}`, { method: "PUT", body: JSON.stringify({ values: vals, policy, enabled: true }) });
      if (thenTest) {
        const t = await post<Integ & { info: string | null }>(`/api/integrations/${i.id}/test`); v = t;
        if (t.verified) setInfo(t.info ?? "Bağlantı doğrulandı."); else setErr(t.last_error ?? "Test başarısız");
      }
      saved(v); if (!thenTest) close();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(`${i.label} bağlantısı ve kayıtlı anahtarı silinsin mi?`)) return;
    setBusy(true);
    try { await api(`/api/integrations/${i.id}`, { method: "DELETE" }); saved({ ...i, connected: false, verified: false, enabled: false }); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const rotate = async () => { try { saved(await post<Integ>(`/api/integrations/${i.id}/rotate`)); } catch (e: any) { setErr(e.message); } };
  const hookUrl = i.hook_path ? `${location.origin}${i.hook_path}` : null;
  // keyboard: focus moves into the dialog, Escape closes it, focus returns to the card that opened it
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("input, select, button:not(.close-x)")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !box.current) return;  // keep Tab inside the dialog
      const f = [...box.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex='0']")];
      if (!f.length) return;
      const first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    };
    const overflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; back?.focus(); };
  }, []); // eslint-disable-line -- once per open
  return (
    <div className="modal-scrim" onClick={close}>
      <div ref={box} className="modal" role="dialog" aria-modal="true" aria-label={`${i.label} ayarları`} onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <Logo i={i} size={44} />
          <div style={{ flex: 1, minWidth: 0 }}><h3>{i.label}</h3><div className="muted">{i.desc}</div></div>
          <button className="close-x" aria-label="Kapat" onClick={close}><Icon name="close" size={16} /></button>
        </header>
        <div className="modal-body">
          {i.fields.map((f) => (
            <label key={f.key} className="field">
              <span>{f.label}{!f.required && <em> (isteğe bağlı)</em>}</span>
              {f.kind === "project" ? (
                <select value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}>
                  <option value="" disabled>{projects.length ? "Proje seçin" : "Önce Projeler ekranından bir proje ekleyin"}</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              ) : (
                <input type={f.secret ? "password" : "text"} autoComplete="off" spellCheck={false}
                       placeholder={f.secret && f.set ? `Kayıtlı ${f.masked ?? ""} — değiştirmek için yazın` : f.placeholder || f.default || ""}
                       value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
              )}
            </label>
          ))}
          {i.docs && <a className="small-link" href={i.docs} target="_blank" rel="noreferrer"><Icon name="link" size={13} /> Anahtar/URL nasıl alınır?</a>}
          {i.actions.length > 0 && (
            <div className="field">
              <span>Ajan erişimi</span>
              <div className="seg" role="group" aria-label="Ajan erişimi">{(["ask", "auto", "off"] as const).map((p) => <button key={p} aria-pressed={policy === p} className={policy === p ? "on" : ""} onClick={() => setPolicy(p)}>{POLICY[p].label}</button>)}</div>
              <div className="muted">{POLICY[policy].hint}</div>
              <div className="action-list">{i.actions.map((a) => <span key={a.name} className={"chip " + (a.write ? "warn" : "info")} title={a.desc}>{a.write ? "yazar" : "okur"} · {a.name}</span>)}</div>
            </div>
          )}
          {i.trigger && (
            <div className="field">
              <span>Tetikleyici adresi</span>
              {hookUrl ? (
                <>
                  <code className="hook">curl -X POST {hookUrl} -H 'content-type: application/json' -d '{"{"}"text":"Rakipleri araştır ve rapor yaz"{"}"}'</code>
                  <div className="row"><button className="ghost-btn" onClick={() => navigator.clipboard?.writeText(hookUrl)}>Adresi kopyala</button><button className="ghost-btn" onClick={rotate}>Yeni adres üret</button></div>
                  <div className="muted">Adres gizli bir anahtar içerir; yalnızca bu bilgisayardan (127.0.0.1) erişilebilir. Görev seçtiğiniz projede orkestratöre gider.</div>
                </>
              ) : <div className="muted">Kaydedince adres oluşur.</div>}
            </div>
          )}
          {i.test_note && <div className="muted">ℹ {i.test_note}</div>}
          {info && <div className="okbox"><Icon name="check" size={14} /> {info}</div>}
          <Err e={err} />
        </div>
        <footer className="modal-foot">
          {i.connected && <button className="ghost-btn danger-txt" disabled={busy} onClick={remove}>Bağlantıyı kaldır</button>}
          <span style={{ flex: 1 }} />
          <button className="ghost-btn" disabled={busy} onClick={() => save(false)}>Kaydet</button>
          <button className="primary-btn" disabled={busy} onClick={() => save(true)}>{busy ? "…" : "Kaydet ve test et"}</button>
        </footer>
      </div>
    </div>
  );
}

export default function Integrations() {
  const last = useStore((s) => s.events[0]?.id);
  const [list, setList] = useState<Integ[] | null>(null); const [projects, setProjects] = useState<any[]>([]); const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null); const [q, setQ] = useState(""); const [cat, setCat] = useState("all"); const [actions, setActions] = useState<any[]>([]);
  const load = () => Promise.all([api<Integ[]>("/api/integrations"), api<any[]>("/api/projects"), api<any[]>("/api/integration-actions")])
    .then(([l, p, a]) => { setList(l); setProjects(p); setActions(a); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [last]);
  const cats = useMemo(() => [...new Map((list ?? []).map((i) => [i.category, i.category_label])).entries()], [list]);
  const shown = (list ?? []).filter((i) => (cat === "all" || (cat === "connected" ? i.connected : i.category === cat)) && (i.label + " " + i.desc).toLocaleLowerCase("tr").includes(q.trim().toLocaleLowerCase("tr")));
  const connected = (list ?? []).filter((i) => i.connected).length;
  const act = (id: string, ok: boolean) => post(`/api/integration-actions/${id}/${ok ? "approve" : "reject"}`).then(load).catch((e) => setErr(e.message));
  const current = list?.find((i) => i.id === open);
  return (
    <div className="integ-page">
      <Intro>Ajanlarınızı kullandığınız servislere bağlayın: Slack/Discord/Telegram'a rapor göndersinler, GitHub'da issue açsınlar, Notion'a not yazsınlar, web'de arama yapsınlar. Anahtarlar şifreli kasada durur ve bir daha gösterilmez; dışarıya bir şey gönderen işlemler varsayılan olarak sizin onayınızı bekler.</Intro>
      <div className="integ-hero">
        <div><div className="big">{connected}<span>/{list?.length ?? "–"}</span></div><div className="muted">bağlı entegrasyon</div></div>
        <div><div className="big">{actions.filter((a) => a.status === "pending").length}</div><div className="muted">onay bekleyen işlem</div></div>
        <div><div className="big">{actions.filter((a) => a.status === "done").length}</div><div className="muted">çalışan işlem (son 100)</div></div>
        <div className="search"><Icon name="search" size={15} /><input aria-label="Entegrasyon ara" placeholder="Ara: slack, github, arama…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="tabs" role="group" aria-label="Kategori">
        {[["all", "Tümü"], ["connected", `Bağlı (${connected})`], ...cats].map(([id, label]) => <button key={id} aria-pressed={cat === id} className={cat === id ? "on" : ""} onClick={() => setCat(id)}>{label}</button>)}
      </div>
      <Err e={err} />
      {!list && <div className="integ-grid">{[0, 1, 2, 3, 4, 5].map((k) => <div key={k} className="integ-card skeleton" style={{ height: 150 }} />)}</div>}
      {list && shown.length === 0 && <div className="empty">{q.trim() ? `"${q.trim()}" ile eşleşen entegrasyon yok.` : cat === "connected" ? "Henüz bağlı entegrasyon yok. Bir karta tıklayıp bağlayın." : "Bu kategoride entegrasyon yok."}</div>}
      <div className="integ-grid">
        {shown.map((i) => (
          <button key={i.id} className={"integ-card" + (i.connected ? " is-on" : "")} onClick={() => setOpen(i.id)} style={{ ["--brand" as any]: i.color }}>
            <div className="row" style={{ alignItems: "flex-start" }}>
              <Logo i={i} />
              <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}><b>{i.label}</b><div className="muted small">{i.category_label}</div></div>
              {i.connected ? <span className={"chip " + (i.verified ? "ok" : i.last_error ? "err" : "warn")}>{i.verified ? "Bağlı" : i.last_error ? "Hata" : "Test edilmedi"}</span> : <span className="chip">Bağla</span>}
            </div>
            <div className="desc">{i.desc}</div>
            <div className="row foot">
              {i.trigger ? <span className="muted small">Gelen istek → orkestratör</span> : <span className="muted small">{i.actions.length} yetenek</span>}
              {i.connected && !i.trigger && <span className="muted small">· ajan erişimi: {POLICY[i.policy].label}</span>}
              {i.last_tested && <span className="muted small" style={{ marginLeft: "auto" }}>{ago(i.last_tested)} önce</span>}
            </div>
          </button>
        ))}
      </div>
      {actions.length > 0 && (
        <section className="panel">
          <header><h3>Entegrasyon işlemleri</h3><span className="muted small">ajanların istediği son işlemler</span></header>
          <div className="act-table">
            {actions.slice(0, 30).map((a) => (
              <div key={a.id} className="act-row">
                <span className={"st-dot st-" + a.status} />
                <b>{a.label}</b><span className="mono">{a.action}</span>
                <span className="muted small">{a.actor.replace("agent:", "")} · {ago(a.ts)} önce</span>
                <span className="muted small grow" title={a.result ?? ""}>{a.status === "pending" ? JSON.stringify(a.args).slice(0, 90) : (a.result ?? "").slice(0, 90)}</span>
                {a.status === "pending" ? (
                  <span className="row"><button className="primary-btn" onClick={() => act(a.id, true)}>Onayla</button><button className="ghost-btn" onClick={() => act(a.id, false)}>Reddet</button></span>
                ) : <span className={"chip " + (a.status === "done" ? "ok" : a.status === "failed" ? "err" : "")}>{ACTION_TR[a.status] ?? a.status}</span>}
              </div>
            ))}
          </div>
        </section>
      )}
      {current && <Editor i={current} projects={projects} close={() => setOpen(null)} saved={(v) => { setList((l) => (l ?? []).map((x) => (x.id === v.id ? { ...x, ...v } : x))); load(); }} />}
    </div>
  );
}
