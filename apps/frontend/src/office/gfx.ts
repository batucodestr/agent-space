/** Tiny pixel-art rasteriser: everything is drawn with integer fillRects, so no anti-aliasing ever blurs the art. */
export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];
export const TW = 16, TH = 8; // iso tile: 2:1
export const origin = { x: 0, y: 0 };
export const iso = (gx: number, gy: number, z = 0): Pt => [Math.round(origin.x + ((gx - gy) * TW) / 2), Math.round(origin.y + ((gx + gy) * TH) / 2 - z)];

/* ---- colour helpers (memoised) ---- */
const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const memo = new Map<string, string>();
/** f>0 mixes toward white, f<0 toward black. */
export function shade(c: string, f: number): string {
  const k = c + f; const hit = memo.get(k); if (hit) return hit;
  const [r, g, b] = rgb(c); const t = f > 0 ? 255 : 0; const a = Math.abs(f);
  const out = hex(r + (t - r) * a, g + (t - g) * a, b + (t - b) * a); memo.set(k, out); return out;
}
export function mix(a: string, b: string, t: number): string {
  const k = a + b + t; const hit = memo.get(k); if (hit) return hit;
  const x = rgb(a), y = rgb(b); const out = hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); memo.set(k, out); return out;
}
export interface Mat { top: string; left: string; right: string; edge: string }
export const mat = (base: string): Mat => ({ top: shade(base, 0.16), left: base, right: shade(base, -0.28), edge: shade(base, 0.38) });

/* ---- primitives ---- */
export const rect = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
export const px = (c: Ctx, x: number, y: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), 1, 1); };

export function poly(c: Ctx, pts: Pt[], col: string) {
  c.fillStyle = col;
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  for (let y = Math.floor(lo); y < Math.ceil(hi); y++) {
    const yc = y + 0.5; const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) { const xa = Math.round(xs[k]), xb = Math.round(xs[k + 1]); if (xb > xa) c.fillRect(xa, y, xb - xa, 1); }
  }
}
export function line(c: Ctx, a: Pt, b: Pt, col: string) {
  c.fillStyle = col; let [x0, y0] = a; const [x1, y1] = b;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (;;) { c.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}

/** Iso prism: footprint dx (along gx) by dy (along gy), height h pixels, standing at z pixels. */
export function box(c: Ctx, gx: number, gy: number, z: number, dx: number, dy: number, h: number, m: Mat, edges = true) {
  const A = iso(gx, gy, z), B = iso(gx + dx, gy, z), C = iso(gx + dx, gy + dy, z), D = iso(gx, gy + dy, z);
  const up = (p: Pt): Pt => [p[0], p[1] - h];
  poly(c, [D, C, up(C), up(D)], m.left);
  poly(c, [B, C, up(C), up(B)], m.right);
  poly(c, [up(A), up(B), up(C), up(D)], m.top);
  if (edges) { line(c, up(D), up(C), m.edge); line(c, up(C), up(B), shade(m.top, 0.12)); }
}
/** A flat parallelogram on the +gx face (faces lower-right) of a box: u,v in 0..1 across (gy) and up. Used for screens, posters, book spines. */
export function faceX(c: Ctx, gx: number, gy: number, z: number, dy: number, h: number, u0: number, v0: number, u1: number, v1: number, col: string) {
  const p = (u: number, v: number): Pt => iso(gx, gy + dy * u, z + h * v);
  poly(c, [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], col);
}
/** Same on the +gy face (faces lower-left); u runs along gx. */
export function faceY(c: Ctx, gx: number, gy: number, z: number, dx: number, h: number, u0: number, v0: number, u1: number, v1: number, col: string) {
  const p = (u: number, v: number): Pt => iso(gx + dx * u, gy, z + h * v);
  poly(c, [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], col);
}
export function tileDiamond(c: Ctx, gx: number, gy: number, col: string, z = 0) {
  const [x, y] = iso(gx, gy, z); c.fillStyle = col;
  for (let r = 0; r < 4; r++) { const w = 4 * (r + 1); c.fillRect(x - w / 2, y + r, w, 1); c.fillRect(x - w / 2, y + 7 - r, w, 1); }
}
export const hash = (n: number) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967295; };
export const strHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
