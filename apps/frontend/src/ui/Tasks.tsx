import { UsageLine } from "./AIProviders";
import { agentName, agentNameById } from "./names";
import { useEffect, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { RetryTask, WaitingNote } from "./Blocked";
import { errorText } from "./describe";
import { Err, Intro, NoOpt, btn, card, danger, input, mono, page, tap } from "./kit";

const COLS: [string, string[]][] = [["Kuyrukta", ["queued"]], ["Çalışıyor", ["running"]], ["Tamamlandı", ["done"]], ["Başarısız / iptal", ["failed", "cancelled"]]];
const color: Record<string, string> = { queued: "var(--text-2)", running: "var(--info)", done: "var(--ok)", failed: "var(--err)", cancelled: "var(--text-3)" };

export default function Tasks() {
  const last = useStore((s) => s.events[0]?.id); const agents = useStore((s) => s.agents);
  const [tasks, setTasks] = useState<any[]>([]); const [projects, setProjects] = useState<any[]>([]);
  const [pid, setPid] = useState(""); const [aid, setAid] = useState(""); const [title, setTitle] = useState(""); const [prompt, setPrompt] = useState("");
  const [open, setOpen] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => api("/api/tasks").then(setTasks).catch((e) => setErr(e.message));
  useEffect(() => { api("/api/projects").then((p) => { setProjects(p); setPid(p[0]?.id ?? ""); }); }, []);
  useEffect(() => { load(); }, [last]);
  const proj = projects.find((p) => p.id === pid); const choices = (proj?.agent_ids ?? []).filter((x: string) => agents[x]);
  useEffect(() => { if (!choices.includes(aid)) setAid(choices[0] ?? ""); }, [pid, projects.length]);
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const create = () => post("/api/tasks", { agent_id: aid, project_id: pid, prompt, title: title || undefined }).then(() => { setPrompt(""); setTitle(""); setErr(null); load(); }).catch((e) => setErr(e.message));
  return (
    <div style={page}>
      <Intro>Ajanlara verilen işlerin takip edildiği yer. Buradan elle görev açabilir ya da Ofis ekranındaki sohbete doğal dille yazabilirsiniz. Bir görevin başlaması için ajanın bir projeye atanmış ve çalışma ortamının doğrulanmış olması gerekir.</Intro>
      <div style={{ ...card, display: "grid", gap: 8, maxWidth: 760 }}>
        <b>Yeni görev</b>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <select aria-label="Proje" style={{ ...input, minWidth: 180 }} value={pid} onChange={(e) => setPid(e.target.value)}><NoOpt when={projects.length === 0}>Proje yok — önce Projeler ekranından ekleyin</NoOpt>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select aria-label="Ajan" style={{ ...input, minWidth: 180 }} value={aid} onChange={(e) => setAid(e.target.value)}><NoOpt when={choices.length === 0}>Bu projede ajan yok</NoOpt>{choices.map((x: string) => <option key={x} value={x}>{agentName(agents[x])}</option>)}</select>
          <input style={{ ...input, flex: 1, minWidth: 160 }} placeholder="başlık (isteğe bağlı)" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        {choices.length === 0 && <span style={{ fontSize: 12, color: "var(--warn)" }}>Bu projeye henüz ajan atanmamış (Projeler ekranından atayın).</span>}
        <textarea style={{ ...input, minHeight: 60 }} placeholder="Ajan ne yapsın?" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <div><button style={btn} disabled={!aid || !prompt.trim()} onClick={create}>Görevi kuyruğa ekle</button> <span style={{ fontSize: 12, color: "var(--text-2)" }}>ajanın doğrulanmış çalışma ortamı olup boştayken başlar</span></div>
        <Err e={err} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, alignItems: "start" }}>
        {COLS.map(([name, sts]) => (
          <div key={name} style={{ display: "grid", gap: 8, alignContent: "start" }}>
            <b style={{ fontSize: 13 }}>{name} ({tasks.filter((t) => sts.includes(t.status)).length})</b>
            {tasks.filter((t) => sts.includes(t.status)).map((t) => (
              <div key={t.id} style={{ ...card, padding: 10, borderLeft: `3px solid ${color[t.status]}` }}>
                <div style={{ cursor: "pointer" }} {...tap(() => setOpen(open === t.id ? null : t.id))} aria-expanded={open === t.id}>
                  <b style={{ fontSize: 13 }}>{t.title ?? t.prompt.slice(0, 50)}</b>
                  <div style={{ fontSize: 11, color: "var(--text-2)" }}>{agentNameById(agents, t.agent_id)} · oluşturan: {t.created_by === "user" ? "siz" : t.created_by === "system" ? "sistem" : agentNameById(agents, t.created_by.replace("agent:", ""))} · {t.steps.length} araç çağrısı{t.parent_id && byId[t.parent_id] ? ` · ↳ ${byId[t.parent_id].title}` : ""}</div>
                </div>
                {(t.status === "queued" || t.status === "running") && <button style={{ ...danger, marginTop: 6, padding: "2px 8px" }} onClick={() => post(`/api/tasks/${t.id}/cancel`).then(load).catch((e) => setErr(e.message))}>İptal et</button>}
                {t.status === "queued" && t.error && <div style={{ fontSize: 11.5, color: "var(--warn)", marginTop: 4 }}>Bekliyor: {errorText(t.error)}</div>}
                <WaitingNote t={t} /><RetryTask t={t} done={load} />
                {open === t.id && <div style={{ ...mono, display: "grid", gap: 3, marginTop: 8 }}>
                  <div style={{ color: "var(--text-2)" }}>{t.prompt}</div>
                  {t.steps.map((s: any, i: number) => <div key={i} style={{ color: s.ok ? undefined : "var(--err)" }}>{s.ok ? "✔" : "✘"} {s.tool} → {s.output.slice(0, 100)}</div>)}
                  <UsageLine usage={t.usage} />{t.result && <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{t.result}</pre>}{t.error && <div style={{ color: "var(--err)" }}>{errorText(t.error)}</div>}</div>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
