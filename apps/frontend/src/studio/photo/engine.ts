/** Canvas side of the photo panel: compositing, painting, selections, text, shapes, files. Snapshots are immutable: an edit gives the layer a new canvas. */
import { create } from "zustand";
import { api } from "../../api";
import { authed, useMedia, type Media } from "../media";
import { adjust, blur, filter, flood, isNeutral, outline, type Adj, type FilterId } from "./pixels";
import { apply, cropDoc, invert, layer, matrix, moveLayer, resizeDoc, trimHistory, turnDoc, uid, type Doc, type Layer, type Mat, type Rect, type ShapeP, type TextP } from "./model";

type C = HTMLCanvasElement;
export const mk = (w: number, h: number): C => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const g2 = (c: C) => c.getContext("2d")!;
const copy = (c: C) => { const n = mk(c.width, c.height); g2(n).drawImage(c, 0, 0); return n; };
const MAX_PX = 40e6;
export const FONTS = ["Space Grotesk Variable", "Arial", "Helvetica", "Georgia", "Times New Roman", "Courier New", "Verdana", "Trebuchet MS", "Impact", "JetBrains Mono Variable"];

/* ---- layers to picture ---- */
const ready = new WeakMap<C, { key: string; c: C }>(); const ids = new WeakMap<C, number>(); let nextId = 1;
const cid = (c: C | null) => { if (!c) return 0; if (!ids.has(c)) ids.set(c, nextId++); return ids.get(c)!; };
/** A layer's pixels with its adjustments and mask applied (cached until one of them changes). */
function prepared(l: Layer): C {
  if (!l.mask && isNeutral(l.adj)) return l.c;
  const key = `${l.v}|${cid(l.mask)}|${JSON.stringify(l.adj)}`; const hit = ready.get(l.c); if (hit?.key === key) return hit.c;
  const c = copy(l.c); const x = g2(c);
  if (!isNeutral(l.adj)) { const d = x.getImageData(0, 0, c.width, c.height); adjust(d.data, l.adj); if (l.adj.blur) blur(d.data, c.width, c.height, l.adj.blur); x.putImageData(d, 0, 0); }
  if (l.mask) { x.globalCompositeOperation = "destination-in"; x.drawImage(l.mask, 0, 0); }
  ready.set(l.c, { key, c }); return c;
}
export function compose(d: Doc, out = mk(d.w, d.h)): C {
  const x = g2(out); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, out.width, out.height); x.imageSmoothingQuality = "high";
  for (const l of d.layers) if (l.visible && l.opacity > 0) { x.setTransform(...matrix(l)); x.globalAlpha = l.opacity; x.globalCompositeOperation = l.blend; x.drawImage(prepared(l), 0, 0); }
  x.setTransform(1, 0, 0, 1, 0, 0); return out;
}

/* ---- text and shapes ---- */
export function drawText(p: TextP): C {
  const font = `${p.italic ? "italic " : ""}${p.bold ? 700 : 400} ${p.size}px "${p.font}", sans-serif`; const m = g2(mk(1, 1)); m.font = font; const lines = (p.text || " ").split("\n"); const lh = p.size * 1.2; const pad = Math.ceil(p.stroke + p.size * 0.25);
  const w = Math.max(...lines.map((l) => m.measureText(l).width), 1); const c = mk(w + pad * 2, lines.length * lh + pad * 2); const x = g2(c); x.font = font; x.textBaseline = "middle"; x.textAlign = p.align; x.lineJoin = "round";
  const px = p.align === "left" ? pad : p.align === "right" ? c.width - pad : c.width / 2;
  lines.forEach((l, i) => { const y = pad + lh * (i + 0.5); if (p.stroke) { x.strokeStyle = p.strokeColor; x.lineWidth = p.stroke * 2; x.strokeText(l, px, y); } x.fillStyle = p.color; x.fillText(l, px, y); });
  return c;
}
export function drawShape(p: ShapeP): C {
  const line = p.shape === "line" || p.shape === "arrow"; const pad = Math.ceil(p.strokeW * (p.shape === "arrow" ? 3 : 1) + 2); const c = mk(p.w + pad * 2, p.h + pad * 2); const x = g2(c); x.translate(pad, pad); x.lineWidth = p.strokeW; x.strokeStyle = p.stroke; x.fillStyle = p.fill; x.lineCap = x.lineJoin = "round"; x.beginPath();
  if (line) {
    const [x1, y1, x2, y2] = p.flip ? [0, p.h, p.w, 0] : [0, 0, p.w, p.h]; const dir = p.back ? [x2, y2, x1, y1] : [x1, y1, x2, y2]; x.moveTo(dir[0], dir[1]); x.lineTo(dir[2], dir[3]);
    if (p.shape === "arrow") { const a = Math.atan2(dir[3] - dir[1], dir[2] - dir[0]), s = p.strokeW * 3.5; for (const t of [-0.5, 0.5]) { x.moveTo(dir[2], dir[3]); x.lineTo(dir[2] - Math.cos(a + t) * s, dir[3] - Math.sin(a + t) * s); } }
    x.strokeStyle = p.fill; x.stroke(); return c;
  }
  if (p.shape === "rect") x.roundRect(0, 0, p.w, p.h, Math.min(p.radius, p.w / 2, p.h / 2)); else x.ellipse(p.w / 2, p.h / 2, p.w / 2, p.h / 2, 0, 0, Math.PI * 2);
  x.fill(); if (p.strokeW) x.stroke(); return c;
}

/* ---- store ---- */
export type Tool = "move" | "brush" | "eraser" | "clone" | "rect" | "ellipse" | "lasso" | "wand" | "crop" | "text" | "shape" | "bucket" | "gradient" | "picker" | "hand";
interface S {
  id: string | null; name: string; dirty: boolean; doc: Doc | null; past: Doc[]; future: Doc[]; rev: number; lastKey: string; lastAt: number; msg: string | null; busy: string | null;
  tool: Tool; color: string; bg: string; size: number; hard: number; flow: number; tol: number; contiguous: boolean; feather: number; ratio: number; shape: ShapeP["shape"]; target: "layer" | "mask"; zoom: number; px: number; py: number; fitted: boolean; auto: boolean;
  set(p: Partial<S>): void; commit(d: Doc, key?: string): void; undo(): void; redo(): void; touch(): void;
}
const empty = { id: null, name: "Adsız görsel", dirty: false, doc: null as Doc | null, past: [] as Doc[], future: [] as Doc[], lastKey: "", target: "layer" as const, fitted: false, auto: true };
export const usePhoto = create<S>((set, get) => ({
  ...empty, rev: 0, lastAt: 0, msg: null, busy: null, tool: "move", color: "#77dd77", bg: "#ffffff", size: 40, hard: 80, flow: 100, tol: 20, contiguous: true, feather: 0, ratio: 0, shape: "rect", zoom: 1, px: 0, py: 0,
  set: (p) => set(p),
  /** A repeated edit with the same key (a slider being dragged) stays one undo step. */
  commit: (doc, key = "") => set((s) => { const now = Date.now(); const merge = key && key === s.lastKey && now - s.lastAt < 900; return { doc, past: merge || !s.doc ? s.past : trimHistory([...s.past, s.doc]), future: [], lastKey: key, lastAt: now, rev: s.rev + 1, dirty: true }; }),
  undo: () => set((s) => (s.past.length && s.doc ? { doc: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.doc, ...s.future], rev: s.rev + 1, lastKey: "", dirty: true } : s)),
  redo: () => set((s) => (s.future.length && s.doc ? { doc: s.future[0], future: s.future.slice(1), past: [...s.past, s.doc], rev: s.rev + 1, lastKey: "", dirty: true } : s)),
  touch: () => set((s) => ({ rev: s.rev + 1 })),
}));
const P = usePhoto; const say = (msg: string) => P.setState({ msg });
export const active = (d: Doc | null) => d?.layers.find((l) => l.id === d.active) ?? null;
export const patch = (id: string, p: Partial<Layer>, key?: string) => { const d = P.getState().doc; if (d) P.getState().commit({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...p } : l)) }, key && `${key}:${id}`); };
const edit = (f: (d: Doc, l: Layer) => Doc | null) => { const d = P.getState().doc; const l = active(d); if (!d || !l) return; const n = f(d, l); if (n) P.getState().commit(n); };
const put = (d: Doc, l: Layer) => ({ ...d, layers: d.layers.map((x) => (x.id === l.id ? l : x)) });
/** Painting turns a text or shape layer into plain pixels; that is one undo away. */
const plain = (l: Layer): Layer => { if (l.text || l.shape) say("Katman piksele çevrildi; yazıyı ya da şekli değiştirmek için geri alın."); return { ...l, text: undefined, shape: undefined }; };

/* ---- files ---- */
async function toCanvas(b: Blob): Promise<C> {
  const bmp = await createImageBitmap(b).catch(() => { throw new Error("Bu dosya bir görsel olarak açılamadı."); }); const k = Math.min(1, Math.sqrt(MAX_PX / (bmp.width * bmp.height))); if (k < 1) say("Görsel çok büyüktü; 40 megapiksele küçültüldü.");
  const c = mk(bmp.width * k, bmp.height * k); const x = g2(c); x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); return c;
}
export function newDoc(w: number, h: number, fill: string | null, name = "Adsız görsel") {
  const c = mk(w, h); if (fill) { const x = g2(c); x.fillStyle = fill; x.fillRect(0, 0, w, h); } const l = layer(c, fill ? "Arka plan" : "Katman 1", w / 2, h / 2);
  P.setState((s) => ({ ...empty, name, doc: { w, h, layers: [l], active: l.id, sel: null }, dirty: false, rev: s.rev + 1 }));
}
/** The first picture starts a document; later ones arrive as layers, scaled to fit. */
export async function openImage(b: Blob, name: string, asLayer = true) {
  const c = await toCanvas(b); const d = P.getState().doc; const n = name.replace(/\.[^.]+$/, "") || "Görsel";
  if (!d || !asLayer) { const l = layer(c, n, c.width / 2, c.height / 2); P.setState((s) => ({ ...empty, name: n, doc: { w: c.width, h: c.height, layers: [l], active: l.id, sel: null }, rev: s.rev + 1 })); return; }
  addLayer(layer(c, n, d.w / 2, d.h / 2, { scale: Math.min(1, d.w / c.width, d.h / c.height) }));
}
export const openMedia = async (m: Media, asLayer = true) => openImage(await (await fetch(m.url)).blob(), m.name, asLayer);
export function addLayer(l: Layer) { const d = P.getState().doc; if (!d) return; const i = d.layers.findIndex((x) => x.id === d.active); const layers = [...d.layers]; layers.splice(i + 1, 0, l); P.getState().commit({ ...d, layers, active: l.id }); P.setState({ target: "layer" }); }
export const blank = () => { const d = P.getState().doc; if (d) addLayer(layer(mk(d.w, d.h), `Katman ${d.layers.length + 1}`, d.w / 2, d.h / 2)); };
export const duplicate = () => edit((d, l) => { const n = { ...l, id: uid(), name: `${l.name} kopyası`, c: copy(l.c), mask: l.mask && copy(l.mask) }; const layers = [...d.layers]; layers.splice(d.layers.indexOf(l) + 1, 0, n); return { ...d, layers, active: n.id }; });
export const removeLayer = (id: string) => { const d = P.getState().doc; if (!d) return; if (d.layers.length === 1) return say("Son katman silinemez."); const i = d.layers.findIndex((l) => l.id === id); const layers = d.layers.filter((l) => l.id !== id); P.getState().commit({ ...d, layers, active: d.active === id ? layers[Math.max(0, i - 1)].id : d.active }); };
export const reorder = (by: number) => edit((d, l) => moveLayer(d, l.id, by));
export const mergeDown = () => edit((d, l) => { const i = d.layers.indexOf(l); if (!i) { say("Altında katman yok."); return null; } const c = compose({ ...d, layers: [d.layers[i - 1], l] }); const n = layer(c, d.layers[i - 1].name, d.w / 2, d.h / 2); return { ...d, layers: [...d.layers.slice(0, i - 1), n, ...d.layers.slice(i + 1)], active: n.id }; });
export const flatten = () => edit((d) => { const n = layer(compose(d), "Birleşik", d.w / 2, d.h / 2); return { ...d, layers: [n], active: n.id }; });

/* ---- selection: an alpha mask in document pixels ---- */
export const setSel = (sel: C | null) => { const d = P.getState().doc; if (d) P.getState().commit({ ...d, sel }); };
function soften(c: C, px: number) { if (px > 0) { const x = g2(c); const d = x.getImageData(0, 0, c.width, c.height); blur(d.data, c.width, c.height, px); x.putImageData(d, 0, 0); } return c; }
export function select(draw: (x: CanvasRenderingContext2D) => void, mode: "new" | "add" | "sub") {
  const { doc: d, feather } = P.getState(); if (!d) return; const s = mk(d.w, d.h); g2(s).fillStyle = "#fff"; draw(g2(s)); soften(s, feather);
  const out = mode !== "new" && d.sel ? copy(d.sel) : mk(d.w, d.h); if (mode === "sub" && !d.sel) return; const x = g2(out); x.globalCompositeOperation = mode === "sub" ? "destination-out" : "source-over"; x.drawImage(s, 0, 0); setSel(out);
}
const alphaImage = (a: Uint8ClampedArray, w: number, h: number) => { const im = new ImageData(w, h); for (let i = 0; i < a.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = a[i]; } const c = mk(w, h); g2(c).putImageData(im, 0, 0); return c; };
const wand = (d: Doc, x: number, y: number) => { const { tol, contiguous } = P.getState(); const im = g2(compose(d)).getImageData(0, 0, d.w, d.h); return alphaImage(flood(im.data, d.w, d.h, x, y, tol, !contiguous), d.w, d.h); };
export const wandAt = (x: number, y: number, mode: "new" | "add" | "sub") => { const d = P.getState().doc; if (d) select((c) => c.drawImage(wand(d, x, y), 0, 0), mode); };
export const selectAll = () => { const d = P.getState().doc; if (d) { const c = mk(d.w, d.h); const x = g2(c); x.fillStyle = "#fff"; x.fillRect(0, 0, d.w, d.h); setSel(c); } };
export const invertSel = () => { const d = P.getState().doc; if (!d) return; if (!d.sel) return selectAll(); const c = mk(d.w, d.h); const x = g2(c); x.fillStyle = "#fff"; x.fillRect(0, 0, d.w, d.h); x.globalCompositeOperation = "destination-out"; x.drawImage(d.sel, 0, 0); setSel(c); };
/** The selection seen from a layer's own pixels. */
function selLocal(d: Doc, l: Layer): C | null { if (!d.sel) return null; const c = mk(l.c.width, l.c.height); const x = g2(c); x.setTransform(...invert(matrix(l))); x.drawImage(d.sel, 0, 0); return c; }
const lines = new WeakMap<C, { path: Path2D; k: number }>();
export function ants(sel: C) {
  const hit = lines.get(sel); if (hit) return hit; const k = Math.min(1, 1000 / Math.max(sel.width, sel.height)); const w = Math.max(1, Math.round(sel.width * k)), h = Math.max(1, Math.round(sel.height * k)); const s = mk(w, h); g2(s).drawImage(sel, 0, 0, w, h);
  const d = g2(s).getImageData(0, 0, w, h).data; const a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; const path = new Path2D(); for (const [x1, y1, x2, y2] of outline(a, w, h)) { path.moveTo(x1, y1); path.lineTo(x2, y2); } const r = { path, k: w / sel.width }; lines.set(sel, r); return r;
}

/* ---- whole-layer edits, limited by the selection ---- */
function within(d: Doc, l: Layer, make: (x: CanvasRenderingContext2D, c: C) => void, over: boolean): Layer {
  const s = selLocal(d, l); const n = over ? mk(l.c.width, l.c.height) : copy(l.c); make(g2(n), n); const x = g2(n);
  if (over) { if (s) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "destination-in"; x.drawImage(s, 0, 0); } const out = copy(l.c); g2(out).drawImage(n, 0, 0); return { ...plain(l), c: out, v: 0 }; }
  if (s) { x.globalCompositeOperation = "destination-in"; x.drawImage(s, 0, 0); const out = copy(l.c); const o = g2(out); o.globalCompositeOperation = "destination-out"; o.drawImage(s, 0, 0); o.globalCompositeOperation = "lighter"; o.drawImage(n, 0, 0); return { ...plain(l), c: out, v: 0 }; }
  return { ...plain(l), c: n, v: 0 };
}
export const runFilter = (id: FilterId, amount: number) => edit((d, l) => put(d, within(d, l, (x, c) => { const im = x.getImageData(0, 0, c.width, c.height); filter(id, im.data, c.width, c.height, amount); x.putImageData(im, 0, 0); }, false)));
export const fill = (color: string) => edit((d, l) => put(d, within(d, l, (x, c) => { x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); }, true)));
export const clearSel = () => edit((d, l) => { if (!d.sel) return null; const c = copy(l.c); const x = g2(c); x.globalCompositeOperation = "destination-out"; x.drawImage(selLocal(d, l)!, 0, 0); return put(d, { ...plain(l), c, v: 0 }); });
export const bucketAt = (px: number, py: number) => edit((d, l) => { const m = wand(d, px, py); const x = g2(m); if (d.sel) { x.globalCompositeOperation = "destination-in"; x.drawImage(d.sel, 0, 0); } x.globalCompositeOperation = "source-in"; x.fillStyle = P.getState().color; x.fillRect(0, 0, d.w, d.h); const c = copy(l.c); const o = g2(c); o.setTransform(...invert(matrix(l))); o.drawImage(m, 0, 0); return put(d, { ...plain(l), c, v: 0 }); });
export const gradientAt = (x1: number, y1: number, x2: number, y2: number, toClear: boolean) => edit((d, l) => { const { color, bg } = P.getState(); return put(d, within(d, l, (x) => { x.setTransform(...invert(matrix(l))); const gr = x.createLinearGradient(x1, y1, x2, y2); gr.addColorStop(0, color); gr.addColorStop(1, toClear ? color + "00" : bg); x.fillStyle = gr; x.fillRect(0, 0, d.w, d.h); }, true)); });
export const liftSel = () => edit((d, l) => { if (!d.sel) return null; const c = compose({ ...d, layers: [{ ...l, blend: "source-over", opacity: 1, visible: true }] }); const x = g2(c); x.globalCompositeOperation = "destination-in"; x.drawImage(d.sel, 0, 0); const n = layer(c, `${l.name} seçimi`, d.w / 2, d.h / 2); const layers = [...d.layers]; layers.splice(d.layers.indexOf(l) + 1, 0, n); return { ...d, layers, active: n.id, sel: null }; });
export const addMask = () => edit((d, l) => { if (l.mask) return null; let m = selLocal(d, l); if (!m) { m = mk(l.c.width, l.c.height); const x = g2(m); x.fillStyle = "#fff"; x.fillRect(0, 0, m.width, m.height); } P.setState({ target: "mask" }); return { ...put(d, { ...l, mask: m }), sel: null }; });
export const dropMask = (keep: boolean) => { P.setState({ target: "layer" }); edit((d, l) => { if (!l.mask) return null; if (!keep) return put(d, { ...l, mask: null }); const c = copy(l.c); const x = g2(c); x.globalCompositeOperation = "destination-in"; x.drawImage(l.mask, 0, 0); return put(d, { ...plain(l), c, v: 0, mask: null }); }); };
export const bakeAdj = (id: string, adj: Adj) => patch(id, { adj }, "adj");
export function setText(id: string, t: TextP) { const l = P.getState().doc?.layers.find((x) => x.id === id); if (!l) return; patch(id, { text: t, c: drawText(t), v: 0, name: t.text.split("\n")[0].slice(0, 30) || "Metin", mask: null }, "text"); }
export function setShape(id: string, t: ShapeP) { patch(id, { shape: t, c: drawShape(t), v: 0, mask: null }, "shape"); }
export const crop = (r: Rect) => { const d = P.getState().doc; if (d) { P.getState().commit(cropDoc(d, r)); P.setState({ fitted: false }); } };
export const resize = (w: number) => { const d = P.getState().doc; if (!d) return; if (!(w >= 1) || w * w * (d.h / d.w) > MAX_PX) return say("Genişlik 1 pikselden büyük, toplam 40 megapikselden küçük olmalı."); P.getState().commit(resizeDoc(d, w)); P.setState({ fitted: false }); };
export const turn = () => { const d = P.getState().doc; if (d) { P.getState().commit(turnDoc(d)); P.setState({ fitted: false }); } };
export const pick = (x: number, y: number) => { const d = P.getState().doc; if (!d || x < 0 || y < 0 || x >= d.w || y >= d.h) return; const p = g2(compose(d)).getImageData(x, y, 1, 1).data; if (p[3]) P.setState({ color: "#" + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, "0")).join("") }); };

/* ---- brush ---- */
/** One stroke. It works in the layer's own pixels, redraws only the touched part and becomes one undo step. */
export class Stroke {
  private base: C; private out: C; private ink: C; private sel: C | null; private m: Mat; private r: number; private last: { x: number; y: number } | null = null; private stamp: C; private shift: { x: number; y: number } | null = null; private mask: boolean; before: Doc; layer: Layer;
  constructor(private d: Doc, l: Layer, private kind: "brush" | "eraser" | "clone", from?: { x: number; y: number }, at?: { x: number; y: number }) {
    const s = P.getState(); this.before = d; this.mask = s.target === "mask" && !!l.mask; this.base = this.mask ? l.mask! : l.c; this.out = copy(this.base); this.ink = mk(l.c.width, l.c.height); this.sel = selLocal(d, l); this.m = invert(matrix(l)); this.r = Math.max(0.5, s.size / 2 / l.scale);
    const n = Math.ceil(this.r * 2) + 2; this.stamp = mk(n, n); const x = g2(this.stamp); const gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, this.r); const col = this.kind === "brush" && !this.mask ? s.color : "#ffffff"; gr.addColorStop(0, col); gr.addColorStop(Math.min(0.97, s.hard / 100), col); gr.addColorStop(1, col + "00"); x.fillStyle = gr; x.beginPath(); x.arc(n / 2, n / 2, this.r, 0, Math.PI * 2); x.fill();
    if (from && at) { const a = apply(this.m, from.x, from.y), b = apply(this.m, at.x, at.y); this.shift = { x: b.x - a.x, y: b.y - a.y }; }
    this.layer = this.mask ? { ...l, mask: this.out } : { ...plain(l), c: this.out, v: 0 }; P.setState({ doc: put(d, this.layer) });
  }
  to(x: number, y: number) {
    const p = apply(this.m, x, y); const a = this.last ?? p; const dist = Math.hypot(p.x - a.x, p.y - a.y); const step = Math.max(0.5, this.r * 0.2); const n = this.last ? Math.floor(dist / step) : 0; const i2 = g2(this.ink); const o = this.stamp.width / 2; if (this.last && !n) return;
    let e = a; for (let i = this.last ? 1 : 0; i <= n; i++) { e = n ? { x: a.x + ((p.x - a.x) * i * step) / dist, y: a.y + ((p.y - a.y) * i * step) / dist } : p; i2.drawImage(this.stamp, e.x - o, e.y - o); } this.last = e;
    const q = this.r + 2; const W = this.out.width, H = this.out.height; const rx = Math.max(0, Math.floor(Math.min(a.x, e.x) - q)), ry = Math.max(0, Math.floor(Math.min(a.y, e.y) - q)), rw = Math.min(W, Math.ceil(Math.max(a.x, e.x) + q)) - rx, rh = Math.min(H, Math.ceil(Math.max(a.y, e.y) + q)) - ry; if (rw < 1 || rh < 1) return;
    const t = mk(rw, rh); const x2 = g2(t); x2.drawImage(this.ink, -rx, -ry);
    if (this.kind === "clone" && this.shift) { x2.globalCompositeOperation = "source-in"; x2.drawImage(this.base, this.shift.x - rx, this.shift.y - ry); }
    if (this.sel) { x2.globalCompositeOperation = "destination-in"; x2.drawImage(this.sel, -rx, -ry); }
    const c = g2(this.out); c.save(); c.beginPath(); c.rect(rx, ry, rw, rh); c.clip(); c.clearRect(rx, ry, rw, rh); c.drawImage(this.base, 0, 0); c.globalAlpha = P.getState().flow / 100; c.globalCompositeOperation = this.mask ? (this.kind === "eraser" ? "source-over" : "destination-out") : this.kind === "eraser" ? "destination-out" : "source-over"; c.drawImage(t, rx, ry); c.restore();
    this.layer.v++; ready.delete(this.layer.c); P.getState().touch();
  }
  end() { const s = P.getState(); const doc = s.doc!; P.setState({ doc: this.before }); s.commit(doc); }
}

/* ---- saving ---- */
export const toBlob = (c: C, type = "image/png", quality = 0.92) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Görsel oluşturulamadı."))), type, quality));
export async function exportImage(type: "image/png" | "image/jpeg" | "image/webp", quality: number, scale: number): Promise<Blob> {
  const d = P.getState().doc!; const src = compose(d); const c = mk(d.w * scale, d.h * scale); const x = g2(c); if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); const b = await toBlob(c, type, quality);
  if (b.type !== type) throw new Error("Tarayıcınız bu biçimde kaydedemiyor; PNG seçin."); return b;
}
export async function toLibrary(): Promise<Media> { const s = P.getState(); const [m] = await useMedia.getState().add([await exportImage("image/png", 1, 1)], `${s.name}.png`, "photo"); if (!m) throw new Error(useMedia.getState().error ?? "Kaydedilemedi."); return m; }
export async function save() {
  const s = P.getState(); const d = s.doc; if (!d) throw new Error("Önce bir görsel açın."); const url = (c: C) => c.toDataURL("image/png"); const layers = d.layers.map((l) => ({ ...l, c: url(l.c), mask: l.mask && url(l.mask) }));
  const r = await api("/api/studio/docs" + (s.id ? `/${s.id}` : ""), { method: s.id ? "PUT" : "POST", body: JSON.stringify({ kind: "photo", name: s.name, data: { w: d.w, h: d.h, layers: d.layers.length } }) });
  const b = await authed(`/api/studio/docs/${r.id}/body`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ w: d.w, h: d.h, active: d.active, layers }) }); if (!b.ok) throw new Error((await b.json().catch(() => null))?.detail ?? "Kaydedilemedi."); P.setState({ id: r.id, name: r.name, dirty: P.getState().doc !== d });
}
export async function open(id: string) {
  const [info, body] = await Promise.all([api(`/api/studio/docs/${id}`), api(`/api/studio/docs/${id}/body`)]); const load = async (u: string) => { const im = new Image(); im.src = u; await im.decode(); const c = mk(im.width, im.height); g2(c).drawImage(im, 0, 0); return c; };
  const layers: Layer[] = await Promise.all(body.layers.map(async (l: any) => ({ ...l, c: await load(l.c), mask: l.mask && (await load(l.mask)), v: 0 }))); P.setState((s) => ({ ...empty, id, name: info.name, doc: { w: body.w, h: body.h, layers, active: body.active, sel: null }, rev: s.rev + 1 }));
}
export const close = () => P.setState((s) => ({ ...empty, rev: s.rev + 1 }));
