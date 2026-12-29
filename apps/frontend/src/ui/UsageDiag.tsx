import { useEffect, useState, type ReactNode } from "react";
import { ProviderLogo, runtimeName } from "./ProviderLogo";
import { api } from "../api";
import { useStore } from "../store";
import { agentNameById } from "./names";
import { Err, Intro, btn, card, input, page, primary } from "./kit";

const th = { textAlign: "left" as const, fontSize: 11.5, color: "var(--text-3)", padding: "4px 8px", fontWeight: 500 };
const td = { padding: "5px 8px", fontSize: 12.5, borderTop: "1px solid var(--border)" };
const cost = (c: number | null) => (c == null ? "bilgi yok" : `$${c.toFixed(4)}`);

function Table({ title, rows, label }: { title: string; rows: any[]; label?: (k: string) => ReactNode }) {
  return (
    <div style={card}><b>{title}</b>
      {rows.length === 0 ? <div style={{ color: "var(--text-3)", fontSize: 13, marginTop: 6 }}>Henüz kayıt yok.</div> : (
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
          <thead><tr><th style={th}>Ad</th><th style={th}>Görev</th><th style={th}>Giriş token</th><th style={th}>Çıkış token</th><th style={th}>Maliyet (sağlayıcı bildirdi)</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key}><td style={td}>{label ? label(r.key) : r.key}</td><td style={td}>{r.tasks}</td><td style={td}>{r.input_tokens}</td><td style={td}>{r.output_tokens}</td><td style={td}>{cost(r.cost_usd)}</td></tr>)}</tbody>
        </table>)}
    </div>
  );
}

export function Usage() {
  const last = useStore((s) => s.events[0]?.id); const agents = useStore((s) => s.agents);
  const [u, setU] = useState<any>(null); const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState("off"); const [tok, setTok] = useState(""); const [usd, setUsd] = useState(""); const [saved, setSaved] = useState(false);
  const load = () => api("/api/usage").then((r) => { setU(r); setMode(r.budget.mode); setTok(r.budget.monthly_tokens ?? ""); setUsd(r.budget.monthly_usd ?? ""); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [last]); // eslint-disable-line
  const [busy, setBusy] = useState(false);
  const save = () => {
    // check here what the server would reject, with a message people can act on
    const t = tok.trim() === "" ? null : Number(tok), u = usd.trim() === "" ? null : Number(usd);
    if (t !== null && (!Number.isInteger(t) || t < 1)) { setSaved(false); return setErr("Aylık token limiti 1 veya daha büyük bir tam sayı olmalı."); }
    if (u !== null && (!Number.isFinite(u) || u < 0)) { setSaved(false); return setErr("Aylık dolar limiti 0 veya daha büyük olmalı."); }
    if (mode === "block" && t === null && u === null) { setSaved(false); return setErr("Engelleme için bir token ya da dolar limiti girin, ya da \"Limit yok\"u seçin."); }
    if (mode === "block" && u === 0 && !confirm("Dolar limiti 0: bu, yeni görevlerin hepsini hemen engeller. Devam edilsin mi?")) return;
    setBusy(true);
    api("/api/usage/budget", { method: "PUT", body: JSON.stringify({ mode, monthly_tokens: t, monthly_usd: u }) })
      .then(() => { setErr(null); setSaved(true); load(); }).catch((e) => { setSaved(false); setErr(e.message); }).finally(() => setBusy(false));
  };
  const edit = (f: (v: string) => void) => (e: { target: { value: string } }) => { f(e.target.value); setSaved(false); };
  if (!u) return <div style={page}><Err e={err} />{!err && "Yükleniyor…"}</div>;
  return (
    <div style={page}>
      <Intro>Ajanlarınızın kendi AI hesabınızdan ne kadar token harcadığını burada görürsünüz. Maliyet yalnızca sağlayıcı bildirdiğinde gösterilir; diğer sağlayıcılarda fiyat tahmin edilmez, gerçek tutar için sağlayıcınızın fatura sayfasına bakın.</Intro>
      <div style={{ ...card, display: "grid", gap: 4 }}>
        <b>Bu ay</b>
        <div style={{ fontSize: 22 }}>{u.month.tokens.toLocaleString("tr-TR")} token {u.month.cost_usd > 0 && <span style={{ fontSize: 14, color: "var(--text-2)" }}>· ${u.month.cost_usd.toFixed(4)} (bildirilen)</span>}</div>
        <div style={{ fontSize: 12, color: "var(--text-3)" }}>{u.note}</div>
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Bütçe limiti (aylık)</b>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select aria-label="Limit modu" style={input} value={mode} onChange={edit(setMode)}><option value="off">Limit yok</option><option value="block">Limit dolunca yeni görevi engelle</option></select>
          <input aria-label="Aylık token limiti" type="number" min="1" style={{ ...input, width: 170 }} placeholder="aylık token limiti" value={tok} onChange={edit(setTok)} />
          <input aria-label="Aylık dolar limiti" type="number" min="0" step="0.01" style={{ ...input, width: 190 }} placeholder="aylık $ (yalnızca bildirilen)" value={usd} onChange={edit(setUsd)} />
          <button style={primary} onClick={save} disabled={busy}>{busy ? "Kaydediliyor…" : "Kaydet"}</button>
        </div>
        <div style={{ fontSize: 12, color: "var(--text-3)" }}>Limit dolduğunda yeni görevler başlamaz; çalışan görev kesilmez. Şu an "onay iste" modu yok, yalnızca engelleme.</div>
        {saved && !err && <div style={{ fontSize: 12.5, color: "var(--ok)" }}>Kaydedildi.</div>}<Err e={err} />
      </div>
      <Table title="Ajan bazında" rows={u.by_agent} label={(k) => agentNameById(agents, k)} />
      <Table title="Sağlayıcı bazında" rows={u.by_provider} label={(k) => <span className="row"><ProviderLogo id={k} size={22} />{runtimeName(k)}</span>} />
      <Table title="Model bazında" rows={u.by_model} />
      <Table title="Günlük" rows={u.by_day} />
      <Table title="Aylık" rows={u.by_month} />
      <div style={card}><b>Son görevler</b>
        {u.tasks.length === 0 ? <div style={{ color: "var(--text-3)", fontSize: 13, marginTop: 6 }}>Henüz kayıt yok.</div> : u.tasks.map((t: any) => (
          <div key={t.task_id} style={{ ...td, display: "flex", gap: 10, flexWrap: "wrap" }}><span style={{ flex: 1, minWidth: 160 }}>{t.title}</span><span style={{ color: "var(--text-2)" }}>{agentNameById(agents, t.agent_id)} · <ProviderLogo id={t.provider} size={16} /> {runtimeName(t.provider)} · {t.model}</span><span>{t.input_tokens + t.output_tokens} token · {cost(t.cost_usd)}</span></div>))}
      </div>
    </div>
  );
}

const ST: Record<string, { c: string; t: string }> = { ok: { c: "var(--ok)", t: "✔ Tamam" }, warn: { c: "var(--warn)", t: "⚠ Dikkat" }, err: { c: "var(--err)", t: "✘ Sorun" }, info: { c: "var(--text-3)", t: "• Bilgi" } };

export function Diagnostics() {
  const [r, setR] = useState<any[] | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const run = () => { setBusy(true); api("/api/diagnostics").then((x) => { setR(x); setErr(null); }).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
  useEffect(run, []);
  return (
    <div style={page}>
      <Intro>Sistem tanılama yalnızca okur; bilgisayarınızda hiçbir şeyi değiştirmez. Sorun bulursa nasıl çözeceğinizi önerir, uygulamak size kalmıştır.</Intro>
      <div><button style={btn} disabled={busy} onClick={run}>{busy ? "Kontrol ediliyor…" : "Tanılamayı yeniden çalıştır"}</button></div>
      <Err e={err} />
      {r?.map((x) => (
        <div key={x.name} style={{ ...card, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2, overflowWrap: "anywhere" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}><b style={{ minWidth: 170 }}>{x.name}</b><span style={{ color: (ST[x.status] ?? ST.info).c, fontSize: 12.5 }}>{(ST[x.status] ?? ST.info).t}</span></div>
          <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>{x.detail}</div>
          {x.fix && <div style={{ fontSize: 12.5 }}>Öneri: <code>{x.fix}</code></div>}
        </div>))}
    </div>
  );
}
