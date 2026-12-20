import { UsageLine } from "../ui/AIProviders";
import { agentNameById } from "../ui/names";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { api, post } from "../api";
import { useStore } from "../store";
import { Icon } from "../ui/icons";

type Plan = {
  ok: boolean; reason: string | null; message: string; category?: string; category_label?: string; department?: string;
  agent_id?: string; agent_name?: string; project_id?: string | null; project_name?: string | null; runtime_verified?: boolean;
  notes?: string[]; title?: string; text: string; assignable_projects?: { id: string; name: string }[];
};
type Msg =
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "info"; text: string; error?: boolean }
  | { id: number; kind: "plan"; plan: Plan; state: "open" | "done" | "cancelled" }
  | { id: number; kind: "task"; taskId: string };

interface ChatState { msgs: Msg[]; open: boolean; add: (m: Omit<Msg, "id"> & Record<string, any>) => number; patch: (id: number, p: Partial<Msg>) => void; setOpen: (o: boolean) => void }
let seq = 0;
const useChat = create<ChatState>((set) => ({
  msgs: [], open: true,
  add: (m) => { const id = ++seq; set((s) => ({ msgs: [...s.msgs, { ...m, id } as Msg] })); return id; },
  patch: (id, p) => set((s) => ({ msgs: s.msgs.map((m) => (m.id === id ? ({ ...m, ...p } as Msg) : m)) })),
  setOpen: (open) => set({ open }),
}));

const STATUS_TR: Record<string, string> = { queued: "Kuyrukta", running: "Çalışıyor", done: "Tamamlandı", failed: "Başarısız", cancelled: "İptal edildi" };

function TaskCard({ taskId }: { taskId: string }) {
  const last = useStore((s) => s.events[0]?.id); const setView = useStore((s) => s.setView);
  const [t, setT] = useState<any>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api(`/api/tasks/${taskId}`).then(setT).catch((e) => setErr(e.message)); }, [taskId, last]);
  if (err) return <div className="chat-msg err">Görev okunamadı: {err}</div>;
  if (!t) return <div className="chat-msg">Görev yükleniyor…</div>;
  return (
    <div className="chat-msg task">
      <div className="row"><b>{t.title ?? t.prompt.slice(0, 50)}</b><span className={"st st-" + t.status}>{STATUS_TR[t.status] ?? t.status}</span></div>
      <div className="sub">{t.steps.length} araç çağrısı{t.status === "queued" ? " · ajan boşta olup çalışma ortamı doğrulanınca başlar" : ""}</div>
      <UsageLine usage={t.usage} />
      {t.result && <pre className="res">{t.result}</pre>}
      {t.error && <div className="res errtxt">{t.error}</div>}
      <button className="link" onClick={() => setView("tasks")}>Görevler ekranında aç →</button>
    </div>
  );
}

function PlanCard({ id, plan, state }: { id: number; plan: Plan; state: "open" | "done" | "cancelled" }) {
  const { add, patch } = useChat(); const agentsMap = useStore((st) => st.agents); const [busy, setBusy] = useState(false); const [pid, setPid] = useState(plan.assignable_projects?.[0]?.id ?? "");
  const err = (e: any) => add({ kind: "info", text: String(e.message ?? e), error: true });
  const queue = async (p: Plan) => {
    setBusy(true);
    try {
      const t = await post("/api/tasks", { agent_id: p.agent_id, project_id: p.project_id, prompt: p.text, title: p.title });
      patch(id, { state: "done" }); add({ kind: "task", taskId: t.id });
    } catch (e) { err(e); } finally { setBusy(false); }
  };
  const assign = async () => {
    setBusy(true);
    try {
      const projects = await api<any[]>("/api/projects"); const cur = projects.find((p) => p.id === pid)?.agent_ids ?? [];
      await api(`/api/projects/${pid}/agents`, { method: "PUT", body: JSON.stringify({ agent_ids: [...new Set([...cur, plan.agent_id])] }) });
      const np = await post<Plan>("/api/dispatch/plan", { text: plan.text, project_id: pid });
      patch(id, { state: "cancelled" }); add({ kind: "plan", plan: np, state: "open" });
    } catch (e) { err(e); } finally { setBusy(false); }
  };
  return (
    <div className={"chat-msg plan" + (state !== "open" ? " dim" : "")}>
      {plan.category_label ? (
        <div className="kv-grid">
          <span>Kategori</span><b>{plan.category_label}</b>
          <span>Departman</span><b>{DEPT_TR[plan.department ?? ""] ?? plan.department}</b>
          <span>Ajan</span><b>{agentNameById(agentsMap, plan.agent_id ?? "")}</b>
          <span>Proje</span><b>{plan.project_name ?? "— atanmamış"}</b>
        </div>
      ) : null}
      <div className="sub">{plan.message}</div>
      {plan.notes?.map((n, i) => <div key={i} className="sub warn">{n}</div>)}
      <div className="sub faint">Yönlendirme anahtar kelime kurallarıyla yapılır (yapay zekâ modeli değildir).</div>
      {state === "open" && plan.ok && (
        <div className="row"><button className="primary-btn" disabled={busy} onClick={() => queue(plan)}>Onayla ve görevi başlat</button><button className="ghost-btn" disabled={busy} onClick={() => patch(id, { state: "cancelled" })}>Vazgeç</button></div>
      )}
      {state === "open" && !plan.ok && plan.reason === "no_project" && (plan.assignable_projects?.length ?? 0) > 0 && (
        <div className="row">
          <select aria-label="Proje" value={pid} onChange={(e) => setPid(e.target.value)}>{plan.assignable_projects!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <button className="primary-btn" disabled={busy || !pid} onClick={assign}>Ajanı bu projeye ata</button>
        </div>
      )}
      {state === "done" && <div className="sub ok">Görev oluşturuldu.</div>}
      {state === "cancelled" && <div className="sub faint">Kapatıldı.</div>}
    </div>
  );
}

export const DEPT_TR: Record<string, string> = { management: "Yönetim", development: "Yazılım", research: "Araştırma", design: "Tasarım / İçerik", qa: "Kalite (QA)", operations: "Operasyon" };

export default function OfficeChat() {
  const { msgs, open, setOpen, add } = useChat(); const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, open]);
  const send = async () => {
    const v = text.trim(); if (!v || busy) return; setText(""); add({ kind: "user", text: v }); setBusy(true);
    try { const plan = await post<Plan>("/api/dispatch/plan", { text: v }); add({ kind: "plan", plan, state: "open" }); }
    catch (e: any) { add({ kind: "info", text: "Yönlendirme başarısız: " + e.message, error: true }); }
    finally { setBusy(false); }
  };
  if (!open) return <button className="chat-fab" onClick={() => setOpen(true)}><Icon name="message" size={16} /> Ofis sohbeti</button>;
  return (
    <div className="chat" role="region" aria-label="Ofis sohbeti">
      <div className="chat-head"><span><Icon name="message" size={14} /> Ofis sohbeti — görevi doğal dille yazın</span><button className="close-x" aria-label="Küçült" onClick={() => setOpen(false)}><Icon name="close" size={14} /></button></div>
      <div className="chat-body">
        {msgs.length === 0 && (
          <div className="chat-hint">
            Ne yapılmasını istediğinizi yazın; sistem görevi doğru departmana ve ajana yönlendirir, onayınızı ister, sonra mevcut ajan altyapısında çalıştırır. Örnekler:
            <div className="ex">{["Rakiplerimizi araştır.", "Backend'deki hataları incele.", "Instagram için içerik üret.", "Bu projeye test yaz."].map((e) => <button key={e} className="chip-btn" onClick={() => setText(e)}>{e}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => m.kind === "user" ? <div key={m.id} className="chat-msg me">{m.text}</div>
          : m.kind === "info" ? <div key={m.id} className={"chat-msg" + (m.error ? " err" : "")}>{m.text}</div>
          : m.kind === "plan" ? <PlanCard key={m.id} id={m.id} plan={m.plan} state={m.state} />
          : <TaskCard key={m.id} taskId={m.taskId} />)}
        <div ref={end} />
      </div>
      <div className="chat-input">
        <input aria-label="Görev yazın" placeholder="Örn. Backend'deki hataları incele…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
        <button className="primary-btn" disabled={busy || !text.trim()} onClick={send}>Gönder</button>
      </div>
    </div>
  );
}
