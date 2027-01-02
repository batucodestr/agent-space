/** Layers and their geometry. Nothing here touches a canvas, apart from holding a reference to it. */
import { NEUTRAL, type Adj } from "./pixels";

export type Blend = "source-over" | "multiply" | "screen" | "overlay" | "darken" | "lighten" | "color-dodge" | "color-burn" | "hard-light" | "soft-light" | "difference" | "exclusion" | "hue" | "saturation" | "color" | "luminosity";
export const BLENDS: [Blend, string][] = [["source-over", "Normal"], ["darken", "Koyulaştır"], ["multiply", "Çarp"], ["color-burn", "Renk yanması"], ["lighten", "Aç"], ["screen", "Ekran"], ["color-dodge", "Renk soldurma"], ["overlay", "Kaplama"], ["soft-light", "Yumuşak ışık"], ["hard-light", "Sert ışık"], ["difference", "Fark"], ["exclusion", "Dışlama"], ["hue", "Ton"], ["saturation", "Doygunluk"], ["color", "Renk"], ["luminosity", "Parlaklık"]];
export interface TextP { text: string; font: string; size: number; color: string; bold: boolean; italic: boolean; align: "left" | "center" | "right"; stroke: number; strokeColor: string }
export interface ShapeP { shape: "rect" | "ellipse" | "line" | "arrow"; w: number; h: number; fill: string; stroke: string; strokeW: number; radius: number; flip?: boolean; back?: boolean }
export interface Layer { id: string; name: string; visible: boolean; opacity: number; blend: Blend; x: number; y: number; scale: number; rot: number; flipX: boolean; flipY: boolean; c: HTMLCanvasElement; v: number; mask: HTMLCanvasElement | null; adj: Adj; text?: TextP; shape?: ShapeP }
/** x and y are the layer's centre in document pixels; layers run from bottom to top. */
export interface Doc { w: number; h: number; layers: Layer[]; active: string; sel: HTMLCanvasElement | null }
export type Mat = [number, number, number, number, number, number];
export interface Rect { x: number; y: number; w: number; h: number }

export const uid = () => crypto.randomUUID().slice(0, 8);
export const layer = (c: HTMLCanvasElement, name: string, x: number, y: number, p: Partial<Layer> = {}): Layer => ({ id: uid(), name, visible: true, opacity: 1, blend: "source-over", x, y, scale: 1, rot: 0, flipX: false, flipY: false, c, v: 0, mask: null, adj: { ...NEUTRAL }, ...p });

type Placed = Pick<Layer, "x" | "y" | "scale" | "rot" | "flipX" | "flipY"> & { c: { width: number; height: number } };
/** Layer pixels → document pixels. */
export function matrix(l: Placed): Mat {
  const r = (l.rot * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r), sx = l.scale * (l.flipX ? -1 : 1), sy = l.scale * (l.flipY ? -1 : 1), cx = l.c.width / 2, cy = l.c.height / 2;
  const a = cos * sx, b = sin * sx, c = -sin * sy, d = cos * sy;
  return [a, b, c, d, l.x - a * cx - c * cy, l.y - b * cx - d * cy];
}
export function invert([a, b, c, d, e, f]: Mat): Mat { const t = a * d - b * c; return [d / t, -b / t, -c / t, a / t, (c * f - d * e) / t, (b * e - a * f) / t]; }
export const apply = (m: Mat, x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
export const toLocal = (l: Placed, x: number, y: number) => apply(invert(matrix(l)), x, y);
export const corners = (l: Placed) => { const m = matrix(l), w = l.c.width, h = l.c.height; return [apply(m, 0, 0), apply(m, w, 0), apply(m, w, h), apply(m, 0, h)]; };
export const norm = (x1: number, y1: number, x2: number, y2: number): Rect => ({ x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });

/** A drag from (x1, y1), optionally held to a width / height ratio. */
export function dragRect(x1: number, y1: number, x2: number, y2: number, ratio = 0): Rect {
  if (!ratio) return norm(x1, y1, x2, y2);
  let w = Math.abs(x2 - x1), h = Math.abs(y2 - y1); if (w / ratio > h) h = w / ratio; else w = h * ratio;
  return { x: x2 < x1 ? x1 - w : x1, y: y2 < y1 ? y1 - h : y1, w, h };
}
/** The crop never leaves the document and is never empty. */
export function cropRect(r: Rect, w: number, h: number): Rect | null {
  const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y)), x2 = Math.min(w, Math.round(r.x + r.w)), y2 = Math.min(h, Math.round(r.y + r.h));
  return x2 - x < 1 || y2 - y < 1 ? null : { x, y, w: x2 - x, h: y2 - y };
}
export const cropDoc = (d: Doc, r: Rect): Doc => ({ ...d, w: r.w, h: r.h, sel: null, layers: d.layers.map((l) => ({ ...l, x: l.x - r.x, y: l.y - r.y })) });
export const resizeDoc = (d: Doc, w: number): Doc => { const k = w / d.w; return { ...d, w: Math.round(w), h: Math.max(1, Math.round(d.h * k)), sel: null, layers: d.layers.map((l) => ({ ...l, x: l.x * k, y: l.y * k, scale: l.scale * k })) }; };
export const turnDoc = (d: Doc): Doc => ({ ...d, w: d.h, h: d.w, sel: null, layers: d.layers.map((l) => ({ ...l, x: d.h - l.y, y: l.x, rot: (l.rot + 90) % 360 })) });
export function moveLayer(d: Doc, id: string, by: number): Doc { const i = d.layers.findIndex((l) => l.id === id), j = i + by; if (i < 0 || j < 0 || j >= d.layers.length) return d; const layers = [...d.layers]; [layers[i], layers[j]] = [layers[j], layers[i]]; return { ...d, layers }; }

/** Undo steps share their canvases; the oldest go first once together they hold too many pixels. */
export function trimHistory<T extends { layers: { c: { width: number; height: number }; mask: unknown }[] }>(past: T[], maxSteps = 40, maxPixels = 160e6): T[] {
  const seen = new Set<unknown>(); let px = 0; const keep: T[] = [];
  for (let i = past.length - 1; i >= 0 && keep.length < maxSteps; i--) { for (const l of past[i].layers) for (const c of [l.c, l.mask]) if (c && !seen.has(c)) { seen.add(c); px += l.c.width * l.c.height; } if (px > maxPixels && keep.length) break; keep.unshift(past[i]); }
  return keep;
}
