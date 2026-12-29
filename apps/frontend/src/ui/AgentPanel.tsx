import { agentName } from "./names";
import { useEffect, useRef, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { drawChar, lookFor } from "../office/sprites";
import { ago, describe, errorText, ST, TS } from "./describe";
import { BlockedNotice, RetryTask } from "./Blocked";
import { ProviderLogo, runtimeName } from "./ProviderLogo";
import { Icon } from "./icons";
import { Err, btn, input, primary } from "./kit";

const stColor: Record<string, string> = { idle: "info", working: "ok", blocked: "err", offline: "" };
const dept: Record<string, string> = { management: "Yönetim", development: "Yazılım", research: "Araştırma", design: "Tasarım / İçerik", operations: "Operasyon", qa: "Kalite (QA)" };

function Avatar({ id, department, dim }: { id: string; department: any; dim: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!; c.clearRect(0, 0, 28, 30);
    drawChar(c, lookFor(id, department), { x: 14, y: 29, dir: "front", flip: false, mode: "stand", step: 0, typing: false, talking: false, asleep: false, blocked: false, t: 0, dim });
  }, [id, department, dim]);
  return <canvas ref={ref} width={28} height={30} className="avatar" style={{ width: 56, height: 60, padding: 4 }} />;
}

export default function AgentPanel() {
  const id = useStore((s) => s.selected); const a = useStore((s) => (id ? s.agents[id] : null));
  const select = useStore((s) => s.select); const setView = useStore((s) => s.setView); const events = useStore((s) => s.events);
  const last = events[0]?.id; const waiting = useStore((s) => Object.values(s.pendingApprovals).filter((x) => x === id).length);
  const [tasks, setTasks] = useState<any[] | null>(null); const [projects, setProjects] = useState<any[]>([]);
  const [pid, setPid] = useState(""); const [prompt, setPrompt] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  // Escape closes the panel, unless the user is typing in one of its fields or a dialog is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=dialog]") && !(e.target as HTMLElement)?.closest?.("input, textarea, select")) select(null); };
    document.addEventListener("keydown", onKey); return () => document.removeEventListener("keydown", onKey);
  }, [select]);
  useEffect(() => { setTasks(null); setErr(null); setOk(null); if (!id) return; api(`/api/projects`).then((p: any[]) => { const mine = p.filter((x) => x.agent_ids.includes(id)); setProjects(mine); setPid(mine[0]?.id ?? ""); }).catch(() => {}); }, [id]);
  useEffect(() => { if (!id) return; const t = setTimeout(() => api(`/api/tasks?agent_id=${id}`).then(setTasks).catch(() => setTasks([])), 250); return () => clearTimeout(t); }, [id, last]);
  if (!a) return null;
  const logs = events.filter((e) => e.agent_id === a.id || e.payload?.from === a.id || e.payload?.to === a.id).map((e) => ({ e, d: describe(e, useStore.getState().agents) })).filter((x) => x.d).slice(0, 14);
  const assign = () => post("/api/tasks", { agent_id: a.id, project_id: pid, prompt }).then(() => { setPrompt(""); setErr(null); setOk("Görev kuyruğa eklendi."); }).catch((e) => { setOk(null); setErr(e.message); });
  const send = () => post("/api/messages", { to: a.id, text: msg }).then(() => { setMsg(""); setErr(null); setOk("Mesaj gönderildi."); }).catch((e) => { setOk(null); setErr(e.message); });
  return (
    <aside className="agent-panel" aria-label={`Ajan ${agentName(a)}`}>
      <div className="head">
        <Avatar id={a.id} department={a.department} dim={a.status === "offline"} />
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: 16 }}>{agentName(a)}</h3>
          <div style={{ color: "var(--text-2)", fontSize: 12.5 }}>{dept[a.department] ?? a.department} · {a.role}</div>
          <span className={"chip " + stColor[a.status]} style={{ marginTop: 6 }}><span className={"dot " + (a.status === "working" ? "ok pulse" : a.status === "blocked" ? "err" : "")} />{ST[a.status] ?? a.status}{waiting ? " · onay bekliyor" : ""}</span>
        </div>
        <button className="close-x" onClick={() => select(null)} aria-label="Kapat"><Icon name="close" size={18} /></button>
      </div>

      {a.status === "blocked" && <section><BlockedNotice a={a} /></section>}
      <section>
        <h4>Genel bakış</h4>
        <div className="kv">
          <span>Mevcut görev</span><span>{a.current_task ?? "—"}</span>
          <span>Yetki</span><span>Seviye {a.permission_level} / 4</span>
          <span>Çalışma ortamı</span><span><ProviderLogo id={a.provider} size={16} /> {runtimeName(a.provider)}{a.model ? ` / ${a.model}` : ""}</span>
          <span>Yetenekler</span><span>{a.skills.join(", ") || "—"}</span>
        </div>
        {a.system_instructions && <div style={{ color: "var(--text-3)", fontSize: 12, maxHeight: 74, overflow: "auto" }}>{a.system_instructions}</div>}
      </section>

      <section>
        <h4>Atanan görevler</h4>
        {tasks === null ? <div className="skeleton" style={{ height: 48 }} /> : tasks.length === 0 ? <div style={{ color: "var(--text-3)", fontSize: 12.5 }}>Bu ajan için henüz görev yok.</div> :
          tasks.slice(0, 5).map((t) => (
            <div key={t.id} className="task-mini">
              <div className="row"><span className={"chip " + (t.status === "done" ? "ok" : t.status === "failed" ? "err" : t.status === "running" ? "info" : "")} style={{ padding: "0 7px" }}>{TS[t.status] ?? t.status}</span><b style={{ fontWeight: 550, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title ?? t.prompt.slice(0, 44)}</b></div>
              <span style={{ color: "var(--text-3)", fontSize: 11.5 }}>{t.steps.length} araç çağrısı{t.error ? ` · ${errorText(String(t.error)).split(" (")[0]}` : ""}</span>
              <RetryTask t={t} />
            </div>))}
        {tasks && tasks.length > 5 && <button style={{ ...btn, justifySelf: "start" }} onClick={() => setView("tasks")}>Tüm görevler</button>}
      </section>

      <section>
        <h4>Kayıtlar</h4>
        {logs.length === 0 ? <div style={{ color: "var(--text-3)", fontSize: 12.5 }}>Bu oturumda bu ajandan olay yok.</div> :
          <div className="feed" style={{ maxHeight: 190 }}>{logs.map(({ e, d }) => <div key={e.id} className="feed-item" style={{ padding: "3px 4px" }}><time>{ago(e.ts)}</time><span style={{ color: "var(--text-2)" }}>{d!.text}</span></div>)}</div>}
      </section>

      <section>
        <h4>Eylemler</h4>
        {projects.length === 0 ? <div style={{ color: "var(--warn)", fontSize: 12.5 }}>Henüz bir projeye atanmamış, bu yüzden görev alamaz. Projeler ekranından atayın.</div> : (
          <div style={{ display: "grid", gap: 6 }}>
            <select aria-label="Proje" style={input} value={pid} onChange={(e) => setPid(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <textarea style={{ ...input, minHeight: 56, resize: "vertical" }} placeholder={`${agentName(a)} için görev…`} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <button style={primary} disabled={!prompt.trim() || !pid} onClick={assign}>Görevi kuyruğa ekle</button>
          </div>)}
        <div style={{ display: "flex", gap: 6 }}>
          <input style={{ ...input, flex: 1, minWidth: 0 }} placeholder="Mesaj gönder" value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && msg.trim() && send()} />
          <button style={btn} disabled={!msg.trim()} onClick={send}>Gönder</button>
        </div>
        <Err e={err} />{ok && <div style={{ color: "var(--ok)", fontSize: 12.5 }}>{ok}</div>}
        <button style={btn} onClick={() => setView("agents")}>Çalışma ortamı ve yetkiler…</button>
      </section>
    </aside>
  );
}
