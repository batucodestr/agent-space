import { useEffect, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { Err, Intro, NoOpt, btn, card, danger, input, mono, tap } from "./kit";

export default function Terminal() {
  const { runOutput, runDone, events } = useStore();
  const [servers, setServers] = useState<any[]>([]); const [sid, setSid] = useState("");
  const [cwds, setCwds] = useState<string[]>([]); const [cwd, setCwd] = useState(""); const [cmd, setCmd] = useState("");
  const [runs, setRuns] = useState<any[]>([]); const [sel, setSel] = useState<string | null>(null); const [approvals, setApprovals] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null); const [hist, setHist] = useState<string[]>([]); const [hi, setHi] = useState(-1);
  const refresh = () => { api("/api/runs").then(setRuns); api("/api/approvals?status=pending").then(setApprovals); };
  useEffect(() => { api("/api/servers").then(setServers).catch(() => {}); refresh(); }, []);
  useEffect(() => { Promise.all([api("/api/projects"), api(sid ? `/api/servers/${sid}/roots` : "/api/roots")]).then(([p, r]) => {
    // commands need level 3: a folder's level comes from its most specific allowed root (same rule as the backend)
    const level = (path: string) => r.filter((x: any) => path === x.path || path.startsWith(x.path.replace(/\/+$/, "") + "/")).sort((a: any, b: any) => b.path.length - a.path.length)[0]?.level ?? 0;
    const l = [...p.filter((x: any) => (x.server_id ?? "") === sid).map((x: any) => x.path), ...r.map((x: any) => x.path)].filter((x: string) => level(x) >= 3);
    setCwds([...new Set<string>(l)]); setCwd(l[0] ?? ""); }).catch((e) => setErr(e.message)); }, [sid]);
  const last = events[0]?.id; useEffect(refresh, [last]);
  useEffect(() => { if (sel && !runOutput[sel]) api(`/api/runs/${sel}`).then((r) => useStore.setState((s) => ({ runOutput: { ...s.runOutput, [sel]: r.output } }))); }, [sel]);
  const run = () => { if (!cmd.trim()) return; setHist([cmd, ...hist]); setHi(-1);
    post("/api/exec", { command: cmd, cwd, server_id: sid || undefined }).then((r) => { setErr(r.status === "pending_approval" ? `Onayınız gerekiyor: ${r.reasons.join(", ")}` : null); if (r.run_id) setSel(r.run_id); setCmd(""); refresh(); }).catch((e) => setErr(e.message)); };
  const out = sel ? runOutput[sel] ?? [] : []; const done = sel ? runDone[sel] : undefined; const cur = runs.find((r) => r.id === sel);
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12, padding: 12, minWidth: 0, minHeight: 0, overflow: "hidden" }}>
    <Intro>Komutları bu makinede ya da bağlı bir sunucuda çalıştırın ve çıktıyı canlı izleyin. Riskli bulunan komutlar çalışmadan önce Onaylar ekranına düşer. Komutlar yalnızca izin verilmiş klasörlerde çalışır.</Intro>
    <div className="split-2" style={{ flex: 1, gap: 12, minWidth: 0, minHeight: 0, overflow: "hidden" }}>
      <div style={{ ...card, overflow: "auto" }}>
        <b>Çalıştırmalar</b>
        {runs.map((r) => <div key={r.id} {...tap(() => setSel(r.id))} style={{ ...mono, padding: "4px 0", cursor: "pointer", color: r.id === sel ? "var(--info)" : undefined }}>{r.status === "running" ? "● " : r.exit_code === 0 ? "✔ " : "✘ "}{r.server_id ? "⇄ " : ""}{r.command.slice(0, 28)}</div>)}
        {runs.length === 0 && <div style={{ color: "var(--text-3)", fontSize: 12 }}>Henüz çalıştırma yok.</div>}
      </div>
      <div style={{ display: "grid", gridTemplateRows: "auto auto 1fr", gap: 10, minWidth: 0, overflow: "hidden" }}>
        {approvals.map((a) => (
          <div key={a.id} style={{ ...card, borderColor: "var(--warn-border)" }}>
            <b>Onay gerekli</b> <span style={{ color: "var(--text-2)", fontSize: 12 }}>({a.actor}: {a.reasons.join(", ")})</span>
            <div style={mono}>{a.cwd} $ {a.command}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <button style={btn} onClick={() => post(`/api/approvals/${a.id}/approve`).then((r) => { if (r.run) setSel(r.run.run_id); refresh(); }).catch((e) => setErr(e.message))}>Onayla ve çalıştır</button>
              <button style={danger} onClick={() => post(`/api/approvals/${a.id}/reject`).then(refresh).catch((e) => setErr(e.message))}>Reddet</button>
            </div>
          </div>
        ))}
        <div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select aria-label="Makine" style={{ ...input, maxWidth: 160, minWidth: 0 }} value={sid} onChange={(e) => setSid(e.target.value)}><option value="">yerel</option>{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <select aria-label="Çalışma klasörü" style={{ ...input, maxWidth: 260, minWidth: 0, flex: "1 1 160px" }} value={cwd} onChange={(e) => setCwd(e.target.value)}><NoOpt when={cwds.length === 0}>İzinli klasör yok — Ayarlar'dan ekleyin</NoOpt>{cwds.map((c) => <option key={c}>{c}</option>)}</select>
            <input aria-label="Komut" style={{ ...input, ...mono, flex: "1 1 220px", minWidth: 0 }} placeholder="komut (seçili klasörde sizin adınıza çalışır)" value={cmd} onChange={(e) => setCmd(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") run(); if (e.key === "ArrowUp") { const i = Math.min(hi + 1, hist.length - 1); if (hist[i]) { setHi(i); setCmd(hist[i]); } } if (e.key === "ArrowDown") { const i = Math.max(hi - 1, -1); setHi(i); setCmd(hist[i] ?? ""); } }} />
            <button style={btn} onClick={run} disabled={!cwd || !cmd.trim()}>Çalıştır</button>
          </div>
          <Err e={err} />
        </div>
        <div style={{ ...card, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div style={{ display: "flex", gap: 8, fontSize: 12, marginBottom: 6 }}>
            <span style={{ flex: 1 }}>{cur ? `${cur.command} — ${done?.status ?? cur.status}${(done?.exit_code ?? cur.exit_code) != null ? ` (çıkış kodu ${done?.exit_code ?? cur.exit_code})` : ""}` : "Bir çalıştırma seçin ya da başlatın"}</span>
            {cur?.status === "running" && !done && <button style={danger} onClick={() => post(`/api/runs/${cur.id}/kill`).then(refresh)}>Durdur</button>}
          </div>
          <pre style={{ ...mono, margin: 0, flex: 1, overflow: "auto", whiteSpace: "pre-wrap" }}>{out.join("\n")}</pre>
        </div>
      </div>
    </div>
    </div>
  );
}
