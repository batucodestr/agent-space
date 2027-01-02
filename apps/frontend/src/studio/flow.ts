/** Flow canvas state. It lives outside the screen, so a running flow and unsaved work survive a visit to another menu. */
import { create } from "zustand";
import type { Edge, Node, OnEdgesChange, OnNodesChange } from "@xyflow/react";
import { api, post } from "../api";

export type Kind = "text" | "ai" | "search" | "research" | "webpage" | "youtube" | "agent" | "result";
export interface Step { status: "waiting" | "running" | "done" | "failed" | "skipped" | "cancelled"; output: string | null; error: string | null; seconds: number | null }
export type FlowNode = Node<{ kind: Kind; title: string; config: Record<string, any>; step?: Step }, "step">;
export interface Options { providers: { id: string; label: string; default_model: string }[]; search: string | null; agents: { id: string; name: string; role: string; ready: boolean }[]; projects: { id: string; name: string; agent_ids: string[] }[] }

export const KIND: Record<Kind, { label: string; icon: string; color: string; help: string; needs?: "ai" | "search" | "agent" }> = {
  text: { label: "Metin", icon: "file", color: "#c4cac4", help: "Sizin yazdığınız metin ya da not. Akışın başlangıcı olur." },
  ai: { label: "AI yanıtı", icon: "sparkle", color: "#77dd77", help: "Seçtiğiniz model, gelen metni talimatınıza göre işler.", needs: "ai" },
  research: { label: "Araştırma", icon: "search", color: "#6ee7d8", help: "Web'de arar, bulduklarını kaynaklarıyla özetler.", needs: "search" },
  search: { label: "Web araması", icon: "link", color: "#7fb8ff", help: "Arama sonuçlarını başlık, adres ve özetle getirir.", needs: "search" },
  webpage: { label: "Web sayfası", icon: "file", color: "#7fb8ff", help: "Bir sayfanın okunabilir metnini alır." },
  youtube: { label: "YouTube", icon: "film", color: "#ff8f8f", help: "Videonun altyazısını alır; talimat yazarsanız AI ile işler." },
  agent: { label: "Ofis ajanı", icon: "bot", color: "#ffd166", help: "İşi ofisteki bir ajana görev olarak verir, sonucunu bekler.", needs: "agent" },
  result: { label: "Sonuç", icon: "check", color: "#b39dff", help: "Gelen metni gösterir; kopyalayabilir ya da indirebilirsiniz." },
};
/** Only steps that can run right now are offered. */
export const usable = (k: Kind, o: Options | null) => { const n = KIND[k].needs; if (!n) return true; if (!o) return false; return n === "ai" ? o.providers.length > 0 : n === "search" ? !!o.search && (k === "search" || o.providers.length > 0) : o.projects.some((p) => p.agent_ids.some((a) => o.agents.find((x) => x.id === a)?.ready)); };

/** A link may not close a loop, and two steps are linked once. */
export function canLink(edges: { source: string; target: string }[], source: string, target: string): boolean {
  if (source === target || edges.some((e) => e.source === source && e.target === target)) return false;
  const seen = new Set<string>(); const stack = [target];
  while (stack.length) { const n = stack.pop()!; if (n === source) return false; if (seen.has(n)) continue; seen.add(n); for (const e of edges) if (e.source === n) stack.push(e.target); }
  return true;
}

export function defaults(k: Kind, o: Options | null): Record<string, any> {
  const p = o?.providers[0]; const ai = { provider: p?.id ?? "", model: p?.default_model ?? "" };
  switch (k) {
    case "ai": return { ...ai, prompt: "{{girdi}}", system: "" };
    case "research": return { ...ai, topic: "{{girdi}}", count: 5 };
    case "search": return { query: "{{girdi}}", count: 5 };
    case "webpage": return { url: "" };
    case "youtube": return { ...ai, url: "", prompt: "" };
    case "agent": { const pr = o?.projects.find((x) => x.agent_ids.length); return { project_id: pr?.id ?? "", agent_id: pr?.agent_ids.find((a) => o?.agents.find((x) => x.id === a)?.ready) ?? "", prompt: "{{girdi}}" }; }
    case "text": return { text: "" };
    default: return {};
  }
}

interface S { view: number; id: string | null; name: string; nodes: FlowNode[]; edges: Edge[]; dirty: boolean; options: Options | null; run: { id: string; status: string } | null; error: string | null;
  set(p: Partial<S>): void; onNodes: OnNodesChange<FlowNode>; onEdges: OnEdgesChange; remove(id: string): void; add(k: Kind, pos?: { x: number; y: number }): void; patch(id: string, config: Record<string, any>, title?: string): void; link(s: string, t: string): void; start(): Promise<void>; cancel(): void; reset(): void; open(id: string): Promise<void>; save(): Promise<void>; template(t: Template): void }

/** Right of the last step; after three in a row, the next line. */
const nextSpot = (nodes: FlowNode[], last?: FlowNode) => {
  if (!last) return { x: 0, y: 0 };
  const left = Math.min(...nodes.map((n) => n.position.x)); const right = last.position.x + 290;
  const p = right < left + 3 * 290 - 20 ? { x: right, y: last.position.y } : { x: left, y: last.position.y + 190 };
  while (nodes.some((n) => Math.abs(n.position.x - p.x) < 200 && Math.abs(n.position.y - p.y) < 110)) p.y += 190;
  return p;
};
const uid = () => crypto.randomUUID().slice(0, 8);
const fresh = { id: null, name: "Adsız akış", nodes: [] as FlowNode[], edges: [] as Edge[], dirty: false, run: null, error: null };
let poll = 0;

export type Template = { name: string; about: string; steps: [Kind, string, Record<string, any>?][] };
export const TEMPLATES: Template[] = [
  { name: "Araştır ve yazı hazırla", about: "Konu → web araştırması → yazı", steps: [["text", "Konu", { text: "Küçük işletmeler için yapay zekâ ajanları" }], ["research", "Araştırma"], ["ai", "Yazı", { prompt: "Bu araştırmadan, kaynakları sonda listeleyen, sade bir blog yazısı hazırla:\n\n{{girdi}}" }], ["result", "Sonuç"]] },
  { name: "YouTube videosunu özetle", about: "Video → altyazı → özet", steps: [["youtube", "Video"], ["ai", "Özet", { prompt: "Videoyu 5 maddede özetle, sonuna ana fikri yaz:\n\n{{girdi}}" }], ["result", "Sonuç"]] },
  { name: "Sayfadan paylaşım üret", about: "Web sayfası → sosyal medya metni", steps: [["webpage", "Sayfa"], ["ai", "Paylaşım", { prompt: "Bu sayfadan Instagram için 3 kısa paylaşım metni yaz:\n\n{{girdi}}" }], ["result", "Sonuç"]] },
];

export const useFlow = create<S>((set, get) => ({
  ...fresh, view: 0, options: null,
  set: (p) => set(p),
  onNodes: (c) => set((s) => { const nodes = c.applyTo(s.nodes); return { nodes, dirty: s.dirty || nodes.length !== s.nodes.length || nodes.some((n, i) => n.position.x !== s.nodes[i].position.x || n.position.y !== s.nodes[i].position.y) }; }),
  onEdges: (c) => set((s) => { const edges = c.applyTo(s.edges); return { edges, dirty: s.dirty || edges.length !== s.edges.length }; }),
  remove: (id) => set((s) => ({ nodes: s.nodes.filter((n) => n.id !== id), edges: s.edges.filter((e) => e.source !== id && e.target !== id), dirty: true })),
  add: (kind, pos) => set((s) => {
    const last = s.nodes.find((n) => n.selected) ?? s.nodes[s.nodes.length - 1]; const id = uid();
    const node: FlowNode = { id, type: "step", position: pos ?? nextSpot(s.nodes, last), selected: true, data: { kind, title: KIND[kind].label, config: defaults(kind, s.options) } };
    const edges = last && !pos && last.data.kind !== "result" && kind !== "text" ? [...s.edges, { id: `${last.id}-${id}`, source: last.id, target: id }] : s.edges;
    return { nodes: [...s.nodes.map((n) => ({ ...n, selected: false })), node], edges, dirty: true };
  }),
  patch: (id, config, title) => set((s) => ({ dirty: true, nodes: s.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, title: title ?? n.data.title, config: { ...n.data.config, ...config } } } : n)) })),
  link: (source, target) => set((s) => (canLink(s.edges, source, target) ? { edges: [...s.edges, { id: `${source}-${target}`, source, target }], dirty: true } : s)),
  template: (t) => { clearTimeout(poll); set((s) => { const ids = t.steps.map(uid); return { ...fresh, view: s.view + 1, name: t.name, dirty: true, nodes: t.steps.map(([kind, title, c], i) => ({ id: ids[i], type: "step", position: { x: (i % 3) * 290, y: Math.floor(i / 3) * 190 }, data: { kind, title, config: { ...defaults(kind, s.options), ...c } } })), edges: ids.slice(1).map((id, i) => ({ id: `${ids[i]}-${id}`, source: ids[i], target: id })) }; }); },
  reset: () => { clearTimeout(poll); set(fresh); },
  open: async (id) => { const d = await api(`/api/studio/docs/${id}`); clearTimeout(poll); set({ ...fresh, view: get().view + 1, id: d.id, name: d.name, nodes: d.data.nodes ?? [], edges: d.data.edges ?? [] }); },
  save: async () => {
    const s = get(); const nodes = s.nodes.map(({ id, type, position, data: { step: _, ...data } }) => ({ id, type, position, data })); const edges = s.edges.map(({ id, source, target }) => ({ id, source, target }));
    const d = await api("/api/studio/docs" + (s.id ? `/${s.id}` : ""), { method: s.id ? "PUT" : "POST", body: JSON.stringify({ kind: "flow", name: s.name, data: { nodes, edges } }) }); set({ id: d.id, name: d.name, dirty: false });
  },
  start: async () => {
    const s = get(); clearTimeout(poll);
    const show = (r: any) => set((x) => ({ run: { id: r.id, status: r.status }, nodes: x.nodes.map((n) => ({ ...n, data: { ...n.data, step: r.steps[n.id] } })), edges: x.edges.map((e) => ({ ...e, animated: r.steps[e.target]?.status === "running" })) }));
    const tick = (id: string) => { poll = window.setTimeout(() => api(`/api/flows/runs/${id}`).then((r) => { if (get().run?.id !== id) return; show(r); if (r.status === "running") tick(id); }).catch((e) => set({ error: e.message, run: null })), 700); };
    set({ error: null });
    try { const r = await post("/api/flows/run", { nodes: s.nodes.map((n) => ({ id: n.id, kind: n.data.kind, config: n.data.config })), edges: s.edges.map((e) => ({ source: e.source, target: e.target })) }); show(r); tick(r.id); } catch (e: any) { set({ error: e.message }); }
  },
  cancel: () => { const r = get().run; if (r) post(`/api/flows/runs/${r.id}/cancel`).catch((e) => set({ error: e.message })); },
}));
