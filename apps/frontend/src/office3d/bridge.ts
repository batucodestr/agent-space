/**
 * Feeds the 3D office from Agent Space's own store: every state, tool, message and task shown there comes from a backend event.
 * `buildAgents` is pure (bridge.test.ts); `useOfficeBridge` keeps it running while the office is on screen.
 */
import { useEffect } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { useLang, type Lang } from "../i18n";
import type { Agent, BusEvent } from "../types";
import { describe } from "../ui/describe";
import { agentName } from "../ui/names";
import { runtimeName } from "../ui/ProviderLogo";
import { AGENT_COLORS, DESK_COUNT, type ActivityEntry, type AgentSnapshot, type AgentState } from "./shared/protocol";
import { useOfficeStore } from "./state/store";

export const DEPT: Record<Lang, Record<string, string>> = {
  tr: { management: "Yönetim", development: "Yazılım", research: "Araştırma", design: "Tasarım / İçerik", qa: "Kalite (QA)", operations: "Operasyon" },
  en: { management: "Management", development: "Development", research: "Research", design: "Design / Content", qa: "Quality (QA)", operations: "Operations" },
};
const DEPT_ORDER = ["management", "development", "research", "design", "qa", "operations"];
export const DONE_MS = 6000, MESSAGE_MS = 8000, TOOL_MS = 20000;

/** Same colour for an agent on every screen. */
export function agentColor(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return AGENT_COLORS[(h >>> 0) % AGENT_COLORS.length];
}

/** Desks go to those at work first; an agent keeps its desk for as long as nobody busier needs it. */
export function assignDesks(agents: Agent[], prev: Map<string, number>): Map<string, number> {
  const rank = (a: Agent) => (a.status === "working" ? 0 : a.status === "blocked" ? 1 : a.status === "idle" ? 2 : 3);
  const order = [...agents].sort((a, b) => rank(a) - rank(b) || +!prev.has(a.id) - +!prev.has(b.id) || a.id.localeCompare(b.id)).slice(0, DESK_COUNT);
  const out = new Map<string, number>(); const taken = new Set<number>();
  for (const a of order) { const d = prev.get(a.id); if (d !== undefined && !taken.has(d)) { out.set(a.id, d); taken.add(d); } }
  let next = 0;
  for (const a of order) if (!out.has(a.id)) { while (taken.has(next)) next++; out.set(a.id, next); taken.add(next); }
  return out;
}

export interface Live { agents: Record<string, Agent>; events: BusEvent[]; badges: Record<string, { tool: string; ok: boolean; ts: number }>; pendingApprovals: Record<string, string | null> }

export function buildAgents(s: Live, desks: Map<string, number>, prev: Record<string, AgentSnapshot>, lang: Lang, now: number): Record<string, AgentSnapshot> {
  const waiting = new Set(Object.values(s.pendingApprovals));
  const out: Record<string, AgentSnapshot> = {};
  for (const a of Object.values(s.agents)) {
    const mine = s.events.filter((e) => e.agent_id === a.id || e.payload?.from === a.id || e.payload?.to === a.id);
    const ended = mine.find((e) => e.type === "task.completed" && e.agent_id === a.id);
    const justDone = !!ended && ended.payload.status === "done" && now - ended.ts * 1000 < DONE_MS;
    const state: AgentState = waiting.has(a.id) ? "waiting" : a.status === "offline" ? "disconnected" : a.status === "blocked" ? "error" : a.status === "working" ? "working" : justDone ? "done" : "available";
    const tools = mine.filter((e) => e.type === "tool.executed");
    const badge = s.badges[a.id];
    const recent: ActivityEntry[] = [];
    for (const e of mine) {
      const d = describe(e, s.agents); if (!d) continue;
      recent.push({ id: e.id, ts: e.ts * 1000, agentKey: a.id, agentName: agentName(a), sessionId: a.id, kind: "notification", level: d.tone === "err" ? "error" : d.tone === "warn" ? "warning" : d.tone === "ok" ? "success" : "info", messageKey: d.text });
      if (recent.length === 12) break;
    }
    const was = prev[a.id];
    out[a.id] = {
      key: a.id, provider: "claude-code", kind: "main", sessionId: a.id, shortId: a.id, name: agentName(a), role: a.role, color: agentColor(a.id), deskIndex: desks.get(a.id) ?? -1,
      state, stateSince: was?.state === state ? was.stateSince : now, currentTool: badge && now - badge.ts < TOOL_MS ? badge.tool : undefined, currentTask: a.current_task ?? undefined,
      projectName: DEPT[lang][a.department] ?? a.department, model: a.provider ? [runtimeName(a.provider), a.model].filter(Boolean).join(" / ") : undefined,
      createdAt: 1 + Math.max(0, DEPT_ORDER.indexOf(a.department)), lastEventAt: (mine[0]?.ts ?? 0) * 1000, toolCount: tools.length, errorCount: tools.filter((e) => !e.payload.ok).length,
      toolErrorUntil: badge && !badge.ok ? badge.ts + 4000 : undefined, recent, simulated: false,
    };
  }
  return out;
}

/** Messages and hand-offs between two agents, for as long as the office shows them. */
export function buildLinks(events: BusEvent[], now: number) {
  const out: { id: string; from: string; to: string; until: number; kind: "message" | "task" }[] = [];
  for (const e of events) {
    const until = e.ts * 1000 + MESSAGE_MS; if (until < now) continue;
    if (e.type === "agent.message" && e.payload.from && e.payload.to) out.push({ id: e.id, from: e.payload.from, to: e.payload.to, until, kind: "message" });
    if (e.type === "task.created" && e.agent_id && String(e.payload.created_by ?? "").startsWith("agent:")) out.push({ id: e.id, from: e.payload.created_by.slice(6), to: e.agent_id, until, kind: "task" });
  }
  return out;
}

export function useOfficeBridge() {
  useEffect(() => {
    let desks = new Map<string, number>(); let boardTimer = 0; let lastTask = ""; let stopped = false;
    const office = useOfficeStore;
    const push = () => {
      const s = useStore.getState(); const now = Date.now(); const lang = useLang.getState().lang;
      desks = assignDesks(Object.values(s.agents), desks);
      const o = office.getState(); const agents = buildAgents(s, desks, o.agents, lang, now);
      const links = buildLinks(s.events, now);
      const chats: typeof o.chats = {};
      for (const e of s.events) if (e.type === "agent.message" && e.payload.from && !chats[e.payload.from] && e.ts * 1000 + MESSAGE_MS > now) chats[e.payload.from] = [{ id: e.id, role: "agent", text: String(e.payload.text ?? ""), ts: e.ts * 1000 }];
      const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
      const patch: Partial<typeof o> = {};
      if (!same(agents, o.agents)) patch.agents = agents;
      if (!same(links, o.links)) patch.links = links;
      if (!same(chats, o.chats)) patch.chats = chats;
      if (o.selectedKey !== s.selected && (s.selected === null || agents[s.selected])) patch.selectedKey = s.selected;
      if (Object.keys(patch).length) office.setState(patch);
      const t = s.events.find((e) => e.type.startsWith("task.") || e.type === "agent.status")?.id ?? "-";
      if (t !== lastTask) { lastTask = t; clearTimeout(boardTimer); boardTimer = window.setTimeout(loadBoard, 400); }
    };
    const loadBoard = () => api<any[]>("/api/tasks").then((l) => {
      if (stopped) return; const n = (x: string) => l.filter((t) => t.status === x).length; const ag = useStore.getState().agents;
      office.setState({ board: { queued: n("queued"), running: n("running"), done: n("done"), failed: n("failed"), recent: l.slice(0, 5).map((t) => ({ title: t.title ?? String(t.prompt ?? "").slice(0, 60), who: agentName(ag[t.agent_id], t.agent_id), status: t.status })) } });
    }).catch(() => {});
    push();
    let queued = 0;
    const un1 = useStore.subscribe(() => { if (!queued) queued = window.setTimeout(() => { queued = 0; push(); }, 60); });
    const un2 = office.subscribe((o, p) => {
      if (o.selectedKey !== p.selectedKey && o.selectedKey !== useStore.getState().selected) useStore.getState().select(o.selectedKey);
      if (o.chatKey && o.chatKey !== p.chatKey) { useStore.getState().select(o.chatKey); office.setState({ chatKey: null }); }  // E next to an agent: its panel takes tasks and messages
    });
    const un3 = useLang.subscribe(push);
    const tick = window.setInterval(push, 1000);  // things that end by themselves: bubbles, links, "done"
    return () => { stopped = true; un1(); un2(); un3(); clearInterval(tick); clearTimeout(boardTimer); clearTimeout(queued); office.setState({ viewMode: "overview", viewAgentKey: null, nearbyKey: null, pointerLocked: false }); };
  }, []);
}
