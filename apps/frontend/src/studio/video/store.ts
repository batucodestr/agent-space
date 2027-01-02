import { create } from "zustand";
import { api } from "../../api";
import { useMedia, type Media } from "../media";
import * as T from "./timeline";
import type { Clip, ClipType, Project } from "./timeline";

interface S {
  id: string | null; name: string; dirty: boolean; p: Project; past: Project[]; future: Project[]; key: string; at: number; sel: string | null; frame: number; px: number; msg: string | null;
  commit(p: Project, key?: string): void; undo(): void; redo(): void; set(s: Partial<S>): void;
}
const fresh = () => ({ id: null, name: "Adsız montaj", dirty: false, p: T.empty(), past: [] as Project[], future: [] as Project[], key: "", sel: null, frame: 0 });
export const useMontage = create<S>((set) => ({
  ...fresh(), at: 0, px: 4, msg: null, set: (s) => set(s),
  commit: (p, key = "") => set((s) => { if (p === s.p) return s; const now = Date.now(); const merge = key && key === s.key && now - s.at < 900; return { p, past: merge ? s.past : [...s.past.slice(-79), s.p], future: [], key, at: now, dirty: true, sel: T.get(p, s.sel) ? s.sel : null, frame: Math.min(s.frame, T.length(p) - 1) }; }),
  undo: () => set((s) => (s.past.length ? { p: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.p, ...s.future], key: "", dirty: true } : s)),
  redo: () => set((s) => (s.future.length ? { p: s.future[0], future: s.future.slice(1), past: [...s.past, s.p], key: "", dirty: true } : s)),
}));
const M = useMontage;
export const edit = (f: (p: Project) => Project, key?: string) => M.getState().commit(f(M.getState().p), key);
export const reset = () => M.setState(fresh());

/** Length of a file the server could not measure (no ffprobe): the browser reads it. */
const measure = (m: Media) => new Promise<number>((ok, no) => { const e = document.createElement(m.kind === "video" ? "video" : "audio"); e.preload = "metadata"; const t = setTimeout(() => no(new Error(`${m.name}: süresi okunamadı`)), 10000); e.onloadedmetadata = () => { clearTimeout(t); Number.isFinite(e.duration) ? ok(e.duration) : no(new Error(`${m.name}: süresi okunamadı`)); }; e.onerror = () => { clearTimeout(t); no(new Error(`${m.name}: tarayıcı bu dosyayı açamadı`)); }; e.src = m.url; });

/** Adds a library file at the playhead (or a given frame and track), on the first suitable track. */
export async function addMedia(m: Media, at?: number, track?: string) {
  const secs = m.kind === "image" ? 4 : m.duration || (await measure(m)); const { p, frame } = M.getState(); const src = m.kind === "image" ? 0 : Math.max(1, Math.floor(secs * p.fps)); const t = p.tracks.find((x) => x.id === track && (x.kind === "audio") === (m.kind === "audio")) ?? p.tracks.find((x) => (x.kind === "audio") === (m.kind === "audio"));
  if (!t) throw new Error("Bu dosya için uygun katman yok; yeni katman ekleyin.");
  const c = T.makeClip({ type: m.kind as ClipType, track: t.id, mediaId: m.id, name: m.name, from: at ?? frame, dur: src || secs * p.fps, src }); M.getState().commit(T.add(p, c)); M.setState({ sel: c.id });
}
export function addText() { const { p, frame } = M.getState(); const v = p.tracks.filter((t) => t.kind === "visual"); const c = T.makeClip({ type: "text", track: v[v.length - 1].id, name: "Metin", from: frame, dur: p.fps * 3, text: { ...T.TEXT, size: Math.round(Math.min(p.width, p.height) / 9) } }); M.getState().commit(T.add(p, c)); M.setState({ sel: c.id }); }
export function addTrack(kind: "visual" | "audio") { edit((p) => { const n = p.tracks.filter((t) => t.kind === kind).length + 1; const t = { id: T.uid(), kind, name: kind === "audio" ? `Ses ${n}` : `Katman ${n}`, hidden: false, muted: false }; return { ...p, tracks: kind === "audio" ? [t, ...p.tracks] : [...p.tracks, t] }; }); }
/** A picture edited in the photo panel takes the place of the clip it came from, or joins at the playhead. */
export async function receive(m: Media, replace: string | null) { const c = T.get(M.getState().p, replace); if (c?.type === "image") { edit((p) => T.patch(p, c.id, { mediaId: m.id, name: m.name })); M.setState({ sel: c.id }); } else await addMedia(m); }
export function splitHere() { const { p, sel, frame, commit } = M.getState(); const hit = T.get(p, sel) ?? null; const c = hit && frame > hit.from && frame < T.end(hit) ? hit : p.clips.find((x) => frame > x.from && frame < T.end(x)); if (!c) return M.setState({ msg: "Oynatma çizgisini kesilecek klibin üzerine getirin." }); const r = T.split(p, c.id, frame); if (r.right) { commit(r.p); M.setState({ sel: r.right }); } }

export async function save() { const s = M.getState(); const r = await api("/api/studio/docs" + (s.id ? `/${s.id}` : ""), { method: s.id ? "PUT" : "POST", body: JSON.stringify({ kind: "montage", name: s.name, data: s.p }) }); M.setState({ id: r.id, name: r.name, dirty: M.getState().p !== s.p }); }
export async function open(id: string) { const d = await api(`/api/studio/docs/${id}`); await useMedia.getState().load(); M.setState({ ...fresh(), id, name: d.name, p: { ...T.empty(), ...d.data, clips: (d.data.clips ?? []).map((c: Clip) => ({ ...T.makeClip(c), ...c })) } }); }
