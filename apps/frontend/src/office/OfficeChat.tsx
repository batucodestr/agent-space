import { UsageLine } from "../ui/AIProviders";
import { agentNameById } from "../ui/names";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { api, post } from "../api";
import { useStore } from "../store";
import { RetryTask, WaitingNote } from "../ui/Blocked";
import { errorText } from "../ui/describe";
import { Icon } from "../ui/icons";

type Plan = {
  ok: boolean; reason: string | null; message: string; category?: string | null; category_label?: string; department?: string;
  agent_id?: string; agent_name?: string; project_id?: string | null; project_name?: string | null; runtime_verified?: boolean;
  notes?: string[]; title?: string; text: string; assignable_projects?: { id: string; name: string }[];
  orchestrated?: boolean; why?: string | null; team?: string[]; assign?: string[]; folder?: { path: string; exists: boolean; name: string } | null;
};
type Mode = "orchestrator" | "direct";
type Msg =
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "info"; text: string; error?: boolean }
  | { id: number; kind: "plan"; plan: Plan; state: "open" | "done" | "cancelled" }
  | { id: number; kind: "task"; taskId: string };

interface ChatState { msgs: Msg[]; open: boolean; mode: Mode; add: (m: Omit<Msg, "id"> & Record<string, any>) => number; patch: (id: number, p: Partial<Msg>) => void; setOpen: (o: boolean) => void; setMode: (m: Mode) => void }
let seq = 0;
const savedMode = (typeof localStorage !== "undefined" && localStorage.getItem("as_chat_mode")) as Mode | null;
const useChat = create<ChatState>((set) => ({
  msgs: [], open: true, mode: savedMode === "direct" ? "direct" : "orchestrator",
  add: (m) => { const id = ++seq; set((s) => ({ msgs: [...s.msgs, { ...m, id } as Msg] })); return id; },
  patch: (id, p) => set((s) => ({ msgs: s.msgs.map((m) => (m.id === id ? ({ ...m, ...p } as Msg) : m)) })),
  setOpen: (open) => set({ open }),
  setMode: (mode) => { localStorage.setItem("as_chat_mode", mode); set({ mode }); },
}));

const STATUS_TR: Record<string, string> = { queued: "Kuyrukta", running: "Çalışıyor", done: "Tamamlandı", failed: "Başarısız", cancelled: "İptal edildi" };
export const DEPT_TR: Record<string, string> = { management: "Yönetim", development: "Yazılım", research: "Araştırma", design: "Tasarım / İçerik", qa: "Kalite (QA)", operations: "Operasyon" };

function TaskCard({ taskId }: { taskId: string }) {
  const last = useStore((s) => s.events[0]?.id); const setView = useStore((s) => s.setView); const agents = useStore((s) => s.agents);
  const [t, setT] = useState<any>(null); const [subs, setSubs] = useState<any[]>([]); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api(`/api/tasks/${taskId}`).then(setT).catch((e) => setErr(e.message));
    api<any[]>(`/api/tasks?parent_id=${taskId}`).then(setSubs).catch(() => {});
  }, [taskId, last]);
  const final = subs.find((s) => s.created_by === "system" && s.status === "done"); // auto mode: the team's results put together
  const team = subs.filter((s) => s.created_by !== "system");
  if (err) return <div className="chat-msg err">Görev okunamadı: {err}</div>;
  if (!t) return <div className="chat-msg">Görev yükleniyor…</div>;
  return (
    <div className="chat-msg task">
      <div className="row"><span className="who"><Icon name="bot" size={14} /> {agentNameById(agents, t.agent_id)}</span><span className={"st st-" + t.status}>{STATUS_TR[t.status] ?? t.status}</span></div>
      <b className="ttl">{t.title ?? t.prompt.slice(0, 60)}</b>
      <div className="sub">{t.steps.length} araç çağrısı{t.status === "queued" ? " · ajan boşta olup çalışma ortamı doğrulanınca başlar" : ""}</div>
      {team.length > 0 && (
        <div className="subtasks">
          <div className="sub faint">Orkestratörün dağıttığı alt görevler</div>
          {team.map((s) => <div key={s.id} className="subtask"><span className={"st-dot st-" + s.status} />{agentNameById(agents, s.agent_id)}<span className="grow">{s.title}</span><span className="faint">{STATUS_TR[s.status] ?? s.status}</span></div>)}
        </div>
      )}
      <UsageLine usage={t.usage} />
      {(final ?? t).result && <pre className="res">{(final ?? t).result}</pre>}
      {t.error && <div className="res errtxt">{t.status === "queued" ? "Bekliyor: " : ""}{errorText(t.error)}</div>}
      <WaitingNote t={{ steps: [t, ...subs].flatMap((x) => x.steps) }} />
      <RetryTask t={t} />
      <button className="link" onClick={() => setView("tasks")}>Görevler ekranında aç →</button>
    </div>
  );
}

function PlanCard({ id, plan, state }: { id: number; plan: Plan; state: "open" | "done" | "cancelled" }) {
  const { add, patch } = useChat(); const agents = useStore((st) => st.agents); const [busy, setBusy] = useState(false);
  const [pid, setPid] = useState(plan.project_id ?? plan.assignable_projects?.[0]?.id ?? "");
  const err = (e: any) => add({ kind: "info", text: String(e.message ?? e), error: true });
  const name = (a: string) => agentNameById(agents, a);
  const run = async (projectId: string | null) => {
    setBusy(true);
    try {
      const assign = projectId && projectId !== plan.project_id ? [plan.agent_id!, ...(plan.team ?? [])] : plan.assign ?? [];
      const out = await post("/api/dispatch/run", { text: plan.text, title: plan.title, agent_id: plan.agent_id, project_id: projectId,
        folder_path: projectId ? null : plan.folder?.path ?? null, assign });
      patch(id, { state: "done" }); add({ kind: "task", taskId: out.task.id });
    } catch (e) { err(e); } finally { setBusy(false); }
  };
  const replan = async (mode: Mode) => {
    setBusy(true);
    try { const np = await post<Plan>("/api/dispatch/plan", { text: plan.text, mode }); patch(id, { state: "cancelled" }); add({ kind: "plan", plan: np, state: "open" }); }
    catch (e) { err(e); } finally { setBusy(false); }
  };
  const target = plan.project_name ?? (plan.folder ? `${plan.folder.name} ${plan.folder.exists ? "(klasör bulundu)" : "(yeni klasör)"}` : null);
  const canRun = !!plan.agent_id && (!!plan.project_id || !!plan.folder);
  return (
    <div className={"chat-msg plan" + (state !== "open" ? " dim" : "")}>
      {plan.agent_id ? (
        <>
          <div className="plan-head">
            <span className={"plan-badge" + (plan.orchestrated ? " orch" : "")}><Icon name={plan.orchestrated ? "sparkle" : "bot"} size={13} />{plan.orchestrated ? "Orkestratör" : "Uzman"}</span>
            <b>{plan.category_label}</b>
            <span className="faint">· {DEPT_TR[plan.department ?? ""] ?? plan.department}</span>
          </div>
          <div className="flow">
            <span className="node main">{name(plan.agent_id)}</span>
            {(plan.team?.length ?? 0) > 0 && <><span className="arrow">→</span>{plan.team!.map((a) => <span key={a} className="node">{name(a)}</span>)}</>}
          </div>
          <div className="kv-grid">
            <span>Proje</span><b>{target ?? "— seçilmedi"}</b>
            {plan.folder && <><span>Klasör</span><span className="mono-s">{plan.folder.path}</span></>}
          </div>
        </>
      ) : null}
      {!plan.agent_id && <div className="sub">{plan.message}</div>}
      {plan.notes?.map((n, i) => <div key={i} className="sub warn">{n}</div>)}
      {state === "open" && canRun && (
        <div className="row">
          <button className="primary-btn" disabled={busy} onClick={() => run(plan.project_id ?? null)}><Icon name="send" size={13} /> Onayla ve başlat</button>
          {!plan.orchestrated && <button className="ghost-btn" disabled={busy} onClick={() => replan("orchestrator")}>Orkestratöre ver</button>}
          <button className="ghost-btn" disabled={busy} onClick={() => patch(id, { state: "cancelled" })}>Vazgeç</button>
        </div>
      )}
      {state === "open" && !canRun && plan.agent_id && (plan.assignable_projects?.length ?? 0) > 0 && (
        <div className="row">
          <select aria-label="Proje" value={pid} onChange={(e) => setPid(e.target.value)}>{plan.assignable_projects!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <button className="primary-btn" disabled={busy || !pid} onClick={() => run(pid)}>Bu projede başlat</button>
        </div>
      )}
      {state === "done" && <div className="sub ok">Görev oluşturuldu.</div>}
      {state === "cancelled" && <div className="sub faint">Kapatıldı.</div>}
      <div className="sub faint">Yönlendirme anahtar kelime kurallarıyla yapılır (yapay zekâ modeli değildir); işi asıl yapan ajanlar sizin bağladığınız modelle çalışır.</div>
    </div>
  );
}

export default function OfficeChat() {
  const { msgs, open, setOpen, add, mode, setMode } = useChat(); const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const body = useRef<HTMLDivElement>(null);
  // results arrive long after the message was added: keep following them, unless the user has scrolled up to read
  useEffect(() => {
    const el = body.current; if (!el) return; let follow = true; const down = () => { el.scrollTop = el.scrollHeight; };
    const onScroll = () => { follow = el.scrollHeight - el.scrollTop - el.clientHeight < 48; };
    const mo = new MutationObserver(() => follow && down()); down(); mo.observe(el, { childList: true, subtree: true, characterData: true }); el.addEventListener("scroll", onScroll);
    return () => { mo.disconnect(); el.removeEventListener("scroll", onScroll); };
  }, [msgs.length, open]);
  const send = async () => {
    const v = text.trim(); if (!v || busy) return; setText(""); add({ kind: "user", text: v }); setBusy(true);
    try { const { plan, task } = await post<{ plan: Plan; task: { id: string } | null }>("/api/dispatch/chat", { text: v, mode }); add({ kind: "plan", plan, state: task ? "done" : "open" }); if (task) add({ kind: "task", taskId: task.id }); }
    catch (e: any) { add({ kind: "info", text: "Yönlendirme başarısız: " + e.message, error: true }); }
    finally { setBusy(false); }
  };
  if (!open) return <button className="chat-fab" onClick={() => setOpen(true)}><Icon name="message" size={16} /> Ofis sohbeti</button>;
  return (
    <div className={"chat" + (msgs.length ? "" : " idle")} role="region" aria-label="Ofis sohbeti">
      <div className="chat-head">
        <span><Icon name="message" size={14} /> Ofis sohbeti — görevi doğal dille yazın</span>
        <div className="row" style={{ gap: 8 }}>
          <div className="seg small" role="group" aria-label="Yönlendirme">
            <button aria-pressed={mode === "orchestrator"} className={mode === "orchestrator" ? "on" : ""} onClick={() => setMode("orchestrator")} title="Her görev önce CEO / Orkestratöre gider; o işi bölüp ekibe dağıtır">Orkestratör üzerinden</button>
            <button aria-pressed={mode === "direct"} className={mode === "direct" ? "on" : ""} onClick={() => setMode("direct")} title="Türü net görevler doğrudan uzman ajana gider; belirsiz olanlar yine orkestratöre">Doğrudan uzman</button>
          </div>
          <button className="close-x" aria-label="Küçült" onClick={() => setOpen(false)}><Icon name="close" size={14} /></button>
        </div>
      </div>
      <div className="chat-body" ref={body}>
        {msgs.length === 0 && (
          <div className="chat-hint">
            Ne yapılmasını istediğinizi yazın. Görev {mode === "orchestrator" ? "orkestratöre gider; o işi parçalayıp ilgili ajanlara dağıtır" : "türüne göre doğru uzmana gider (belirsizse orkestratöre)"}. Mesajda bir klasör adı geçerse ("deneme klasörüne …") o klasör bulunur ya da oluşturulur. Örnekler:
            <div className="ex">{["deneme klasörüne python ile basit bir hesap makinesi yaz", "Rakiplerimizi araştır ve rapor hazırla", "Backend'deki hataları incele", "Instagram için içerik üret"].map((e) => <button key={e} className="chip-btn" onClick={() => setText(e)}>{e}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => m.kind === "user" ? <div key={m.id} className="chat-msg me">{m.text}</div>
          : m.kind === "info" ? <div key={m.id} className={"chat-msg" + (m.error ? " err" : "")}>{m.text}</div>
          : m.kind === "plan" ? <PlanCard key={m.id} id={m.id} plan={m.plan} state={m.state} />
          : <TaskCard key={m.id} taskId={m.taskId} />)}
      </div>
      <div className="chat-input">
        <input aria-label="Görev yazın" placeholder="Örn. deneme klasörüne python ile hesap makinesi yaz…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
        <button className="primary-btn" disabled={busy || !text.trim()} onClick={send}><Icon name="send" size={13} /> Gönder</button>
      </div>
    </div>
  );
}
