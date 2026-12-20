import { create } from "zustand";
import { api, getToken } from "./api";
import type { Agent, BusEvent, Metrics, SystemInfo } from "./types";

interface State {
  connected: boolean; agents: Record<string, Agent>; events: BusEvent[]; system: SystemInfo | null;
  metrics: Metrics | null; selected: string | null; view: "office" | "dashboard" | "agents" | "projects" | "files" | "terminal" | "servers" | "tasks" | "approvals" | "comms" | "content" | "usage" | "diagnostics" | "settings" | "integrations";
  serverMetrics: Record<string, Record<string, any>>;
  /** Derived live activity (all of it comes from backend events, never invented). */
  badges: Record<string, { tool: string; ok: boolean; ts: number }>;
  pendingApprovals: Record<string, string | null>; // approval id -> agent id
  activeRuns: Record<string, { agent_id: string | null; server_id: string | null }>;
  meeting: Record<string, number>; // agent id -> until (ms)
  runOutput: Record<string, string[]>; runDone: Record<string, { exit_code: number | null; status: string }>;
  select: (id: string | null) => void; setView: (v: State["view"]) => void;
}
export const useStore = create<State>((set) => ({
  connected: false, agents: {}, events: [], system: null, metrics: null, selected: null, view: "office", serverMetrics: {}, badges: {}, pendingApprovals: {}, activeRuns: {}, meeting: {}, runOutput: {}, runDone: {},
  select: (selected) => set({ selected }), setView: (view) => set({ view }),
}));

if (import.meta.env.DEV && typeof window !== "undefined") (window as any).__store = useStore; // dev only: lets browser tests drive the UI state

/** Applies a backend message to the store. State only ever changes from backend data. */
export function applyMessage(msg: any) {
  useStore.setState((s) => {
    if (msg.type === "snapshot") return { agents: Object.fromEntries((msg.agents as Agent[]).map((a) => [a.id, a])) };
    const ev = msg as BusEvent;
    const events = [ev, ...s.events].slice(0, 200);
    if (ev.type === "agent.created") return { events, agents: { ...s.agents, [ev.payload.id]: ev.payload as Agent } };
    if (ev.type === "agent.status" && ev.agent_id && s.agents[ev.agent_id])
      return { events, agents: { ...s.agents, [ev.agent_id]: { ...s.agents[ev.agent_id], status: ev.payload.status, current_task: ev.payload.task } } };
    if (ev.type === "terminal.output") {
      const { run_id, line, done, exit_code, status } = ev.payload;
      const activeRuns = { ...s.activeRuns };
      if (done) delete activeRuns[run_id]; else activeRuns[run_id] = { agent_id: ev.agent_id, server_id: ev.payload.server_id ?? null };
      return { activeRuns, events, runOutput: line == null ? s.runOutput : { ...s.runOutput, [run_id]: [...(s.runOutput[run_id] ?? []), line].slice(-2000) },
               runDone: done ? { ...s.runDone, [run_id]: { exit_code, status } } : s.runDone };
    }
    if (ev.type === "tool.executed" && ev.agent_id)
      return { events, badges: { ...s.badges, [ev.agent_id]: { tool: ev.payload.tool, ok: !!ev.payload.ok, ts: Date.now() } } };
    if (ev.type === "approval.requested") return { events, pendingApprovals: { ...s.pendingApprovals, [ev.payload.approval_id]: ev.agent_id } };
    if (ev.type === "approval.resolved") { const p = { ...s.pendingApprovals }; delete p[ev.payload.approval_id]; return { events, pendingApprovals: p }; }
    if (ev.type === "agent.message") {
      const until = Date.now() + 8000; const m = { ...s.meeting };
      for (const id of [ev.payload.from, ev.payload.to]) if (id) m[id] = until;
      return { events, meeting: m };
    }
    if (ev.type === "server.metrics") {
      // remote servers publish the same event type with a server_id: they must never overwrite the local machine's metrics
      if (ev.payload.server_id) return { events, serverMetrics: { ...s.serverMetrics, [ev.payload.server_id]: ev.payload } };
      return { metrics: ev.payload as Metrics };
    }
    return { events };
  });
}

const aid = (actor: string | null | undefined) => (actor && actor.startsWith("agent:") ? actor.slice(6) : null);

/** After a (re)connect, rebuild the derived activity from the backend's own lists, so a page reload never loses it. */
export async function resync() {
  try {
    const [ap, runs] = await Promise.all([api("/api/approvals?status=pending"), api("/api/runs")]);
    useStore.setState({
      pendingApprovals: Object.fromEntries(ap.map((a: any) => [a.id, aid(a.actor)])),
      activeRuns: Object.fromEntries(runs.filter((r: any) => r.status === "running").map((r: any) => [r.id, { agent_id: aid(r.actor), server_id: r.server_id ?? null }])),
    });
  } catch { /* backend not reachable yet: the next reconnect retries */ }
}

export function connect() {
  let ws: WebSocket; let timer: number; let stopped = false; let delay = 1000;
  const open = () => {
    if (stopped) return;
    // token in the subprotocol header, not the URL (URLs land in access logs)
    ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`, ["agent-space", `token.${getToken()}`]);
    ws.onopen = () => { delay = 1000; useStore.setState({ connected: true }); resync(); };
    ws.onmessage = (m) => applyMessage(JSON.parse(m.data));
    ws.onclose = () => {
      useStore.setState({ connected: false });
      if (!stopped) { timer = window.setTimeout(open, delay); delay = Math.min(delay * 2, 15000); } // back off instead of hammering a stopped server
    };
  };
  open();
  api("/api/system").then((system) => useStore.setState({ system, metrics: system.metrics })).catch(() => {});
  return () => { stopped = true; clearTimeout(timer); ws?.close(); };
}
