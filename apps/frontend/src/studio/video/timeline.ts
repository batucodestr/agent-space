/** The montage document and every edit on it, as pure functions. All times are whole frames; a track never holds two clips at once. */
export type ClipType = "video" | "image" | "audio" | "text";
export type AnimType = "none" | "fade" | "left" | "right" | "up" | "down" | "zoom" | "wipe" | "blur";
export const ANIMS: [AnimType, string][] = [["none", "Yok"], ["fade", "Çapraz solma"], ["left", "Sağdan sola kay"], ["right", "Soldan sağa kay"], ["up", "Aşağıdan yukarı"], ["down", "Yukarıdan aşağı"], ["zoom", "Yakınlaş"], ["wipe", "Perde"], ["blur", "Bulanıktan netleş"]];
export interface Anim { type: AnimType; dur: number }
export interface TextStyle { text: string; font: string; size: number; color: string; bg: string; bgOn: boolean; bold: boolean; italic: boolean; align: "left" | "center" | "right"; stroke: number; strokeColor: string; typing: boolean }
export interface Clip {
  id: string; track: string; type: ClipType; mediaId?: string; name: string; from: number; dur: number;
  /** First source frame used, the source's own length in frames (0 = endless) and its playback speed. */
  trim: number; src: number; speed: number;
  volume: number; muted: boolean; fadeIn: number; fadeOut: number; enter: Anim; exit: Anim;
  x: number; y: number; scale: number; rotation: number; opacity: number; fit: "cover" | "contain"; zoomTo: number; brightness: number; contrast: number; saturation: number; blur: number; text?: TextStyle;
}
export interface Track { id: string; kind: "visual" | "audio"; name: string; hidden: boolean; muted: boolean }
/** Tracks run from the back of the picture to the front. */
export interface Project { width: number; height: number; fps: number; background: string; tracks: Track[]; clips: Clip[] }

export const FORMATS: [string, number, number][] = [["Dikey 9:16", 1080, 1920], ["Yatay 16:9", 1920, 1080], ["Kare 1:1", 1080, 1080], ["Gönderi 4:5", 1080, 1350]];
export const uid = () => crypto.randomUUID().slice(0, 8);
export const empty = (): Project => ({ width: 1080, height: 1920, fps: 30, background: "#000000", clips: [], tracks: [{ id: "a1", kind: "audio", name: "Ses", hidden: false, muted: false }, { id: "v1", kind: "visual", name: "Ana görüntü", hidden: false, muted: false }, { id: "v2", kind: "visual", name: "Üst katman", hidden: false, muted: false }] });
export const end = (c: Pick<Clip, "from" | "dur">) => c.from + c.dur;
export const length = (p: Project) => Math.max(1, ...p.clips.map(end));
export const makeClip = (p: Partial<Clip> & Pick<Clip, "type" | "track" | "name">): Clip => ({ id: uid(), from: 0, dur: 90, trim: 0, src: 0, speed: 1, volume: 1, muted: false, fadeIn: 0, fadeOut: 0, enter: { type: "none", dur: 15 }, exit: { type: "none", dur: 15 }, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, fit: "cover", zoomTo: 1, brightness: 1, contrast: 1, saturation: 1, blur: 0, ...p });
export const TEXT: TextStyle = { text: "Başlık", font: "Space Grotesk Variable", size: 110, color: "#ffffff", bg: "#000000", bgOn: false, bold: true, italic: false, align: "center", stroke: 0, strokeColor: "#000000", typing: false };

const on = (p: Project, track: string, skip?: string) => p.clips.filter((c) => c.track === track && c.id !== skip).sort((a, b) => a.from - b.from);
/** The start nearest to `want` where `dur` frames fit on the track. */
export function place(p: Project, track: string, want: number, dur: number, skip?: string): number {
  want = Math.max(0, Math.round(want)); const l = on(p, track, skip); let best = l.length ? end(l[l.length - 1]) : want; best = Math.max(best, want); let edge = 0;
  for (const c of l) { if (c.from - edge >= dur) { const at = Math.min(Math.max(want, edge), c.from - dur); if (Math.abs(at - want) < Math.abs(best - want)) best = at; } edge = end(c); }
  return best;
}
const swap = (p: Project, id: string, f: (c: Clip) => Clip): Project => ({ ...p, clips: p.clips.map((c) => (c.id === id ? f(c) : c)) });
export const get = (p: Project, id: string | null) => p.clips.find((c) => c.id === id) ?? null;
export const patch = (p: Project, id: string, q: Partial<Clip>) => swap(p, id, (c) => ({ ...c, ...q }));
export const add = (p: Project, c: Clip): Project => ({ ...p, clips: [...p.clips, { ...c, from: place(p, c.track, c.from, c.dur) }] });
export const fits = (c: Clip, t: Track) => (c.type === "audio") === (t.kind === "audio");

export function move(p: Project, id: string, from: number, track?: string): Project {
  const c = get(p, id); if (!c) return p; const t = p.tracks.find((x) => x.id === (track ?? c.track)); const to = t && fits(c, t) ? t.id : c.track;
  return patch(p, id, { track: to, from: place(p, to, from, c.dur, id) });
}
/** Longest the clip may run from its current source start. */
const room = (c: Clip) => (c.src ? Math.max(1, Math.floor((c.src - c.trim) / c.speed)) : Infinity);
export function trimEnd(p: Project, id: string, to: number): Project {
  const c = get(p, id); if (!c) return p; const next = on(p, c.track, id).find((x) => x.from >= end(c)); const max = Math.min(room(c), (next?.from ?? Infinity) - c.from);
  return patch(p, id, { dur: Math.max(1, Math.min(max, Math.round(to) - c.from)) });
}
export function trimStart(p: Project, id: string, to: number): Project {
  const c = get(p, id); if (!c) return p; const prev = [...on(p, c.track, id)].reverse().find((x) => end(x) <= c.from); const back = c.src ? Math.floor(c.trim / c.speed) : Infinity;
  const from = Math.min(end(c) - 1, Math.max(prev ? end(prev) : 0, c.from - back, Math.round(to))); const d = from - c.from;
  return patch(p, id, { from, dur: c.dur - d, trim: c.src ? Math.max(0, Math.round(c.trim + d * c.speed)) : 0 });
}
/** Cuts a clip in two at a timeline frame. Nothing happens at its very edges, so no part is ever empty. */
export function split(p: Project, id: string, at: number): { p: Project; right: string | null } {
  const c = get(p, id); const k = Math.round(at) - (c?.from ?? 0); if (!c || k <= 0 || k >= c.dur) return { p, right: null }; const none = { type: "none" as const, dur: 15 };
  const right: Clip = { ...c, id: uid(), from: c.from + k, dur: c.dur - k, trim: c.src ? c.trim + Math.round(k * c.speed) : 0, enter: none, fadeIn: 0 };
  return { p: { ...p, clips: [...p.clips.map((x) => (x.id === id ? { ...c, dur: k, exit: none, fadeOut: 0 } : x)), right] }, right: right.id };
}
export const remove = (p: Project, id: string): Project => ({ ...p, clips: p.clips.filter((c) => c.id !== id) });
/** Removes a clip and pulls the rest of its track back over the gap. */
export function ripple(p: Project, id: string): Project { const c = get(p, id); if (!c) return p; return { ...p, clips: p.clips.filter((x) => x.id !== id).map((x) => (x.track === c.track && x.from >= end(c) ? { ...x, from: x.from - c.dur } : x)) }; }
/** Same footage, new speed: the clip gets shorter or longer, but never runs into the next one. */
export function setSpeed(p: Project, id: string, speed: number): Project {
  const c = get(p, id); if (!c) return p; speed = Math.min(8, Math.max(0.1, speed)); const next = on(p, c.track, id).find((x) => x.from >= end(c)); const d = Math.max(1, Math.round((c.dur * c.speed) / speed)); const n = { ...c, speed };
  return patch(p, id, { speed, dur: Math.max(1, Math.min(d, room(n), (next?.from ?? Infinity) - c.from)) });
}
export function duplicate(p: Project, id: string): { p: Project; id: string | null } { const c = get(p, id); if (!c) return { p, id: null }; const n = { ...c, id: uid(), from: place(p, c.track, end(c), c.dur) }; return { p: { ...p, clips: [...p.clips, n] }, id: n.id }; }
/** Clip edges, the start and the playhead attract a dragged edge. */
export function snap(p: Project, frame: number, reach: number, skip: string | null, playhead: number): number {
  let best = frame, d = reach + 0.001; for (const s of [0, playhead, ...p.clips.filter((c) => c.id !== skip).flatMap((c) => [c.from, end(c)])]) if (Math.abs(s - frame) < d) { d = Math.abs(s - frame); best = s; } return best;
}
/** The clip that starts exactly where this one ends on the same track: its entrance plays over this one's last picture. */
export const follower = (p: Project, c: Clip) => p.clips.find((x) => x.track === c.track && x.id !== c.id && x.from === end(c)) ?? null;
export function setFps(p: Project, fps: number): Project { const k = fps / p.fps; const r = (n: number) => Math.round(n * k); return { ...p, fps, clips: p.clips.map((c) => { const from = r(c.from); return { ...c, from, dur: Math.max(1, r(end(c)) - from), trim: r(c.trim), src: c.src && Math.floor(c.src * k), fadeIn: r(c.fadeIn), fadeOut: r(c.fadeOut), enter: { ...c.enter, dur: Math.max(1, r(c.enter.dur)) }, exit: { ...c.exit, dur: Math.max(1, r(c.exit.dur)) } }; }) }; }
