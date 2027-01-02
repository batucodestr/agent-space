/** Pure pixel maths for the photo panel. Works on RGBA byte arrays, so it is the same in every browser and testable without one. */
export interface Adj { brightness: number; contrast: number; saturation: number; hue: number; warmth: number; gamma: number; blur: number }
export const NEUTRAL: Adj = { brightness: 0, contrast: 0, saturation: 0, hue: 0, warmth: 0, gamma: 0, blur: 0 };
export const isNeutral = (a: Adj) => (Object.keys(NEUTRAL) as (keyof Adj)[]).every((k) => !a[k]);
type Px = Uint8ClampedArray;
const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** All values run from -100 to 100 (hue -180..180, blur 0..100 px). Alpha never changes here. */
export function adjust(d: Px, a: Adj): void {
  const b = a.brightness * 1.28; const c = a.contrast >= 0 ? 1 + a.contrast / 50 : 1 + a.contrast / 100; const g = 2 ** (-a.gamma / 50); const lut = new Uint8ClampedArray(256); const w = a.warmth * 0.45;
  for (let i = 0; i < 256; i++) lut[i] = Math.round(((i / 255) ** g * 255 - 128) * c + 128 + b);
  const s = 1 + a.saturation / 100; const h = (a.hue * Math.PI) / 180; const cos = Math.cos(h), sin = Math.sin(h); const mix = s !== 1 || h !== 0;
  // hue rotation and saturation in one 3x3 matrix around the luma axis
  const m = [
    0.213 + s * (cos * 0.787 - sin * 0.213), 0.715 + s * (-cos * 0.715 - sin * 0.715), 0.072 + s * (-cos * 0.072 + sin * 0.928),
    0.213 + s * (-cos * 0.213 + sin * 0.143), 0.715 + s * (cos * 0.285 + sin * 0.14), 0.072 + s * (-cos * 0.072 - sin * 0.283),
    0.213 + s * (-cos * 0.213 - sin * 0.787), 0.715 + s * (-cos * 0.715 + sin * 0.715), 0.072 + s * (cos * 0.928 + sin * 0.072),
  ];
  for (let i = 0; i < d.length; i += 4) {
    let r = lut[d[i]] + w, gr = lut[d[i + 1]], bl = lut[d[i + 2]] - w;
    if (mix) { const R = r, G = gr, B = bl; r = m[0] * R + m[1] * G + m[2] * B; gr = m[3] * R + m[4] * G + m[5] * B; bl = m[6] * R + m[7] * G + m[8] * B; }
    d[i] = clamp(r); d[i + 1] = clamp(gr); d[i + 2] = clamp(bl);
  }
}

/** Three box passes approximate a Gaussian. Colours are weighted by alpha, so transparent edges do not turn dark. */
export function blur(d: Px, w: number, h: number, radius: number): void {
  const r = Math.max(0, Math.round(radius / 1.7)); if (!r) return;
  const n = w * h; const src = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i += 4) { const a = d[i + 3] / 255; src[i] = d[i] * a; src[i + 1] = d[i + 1] * a; src[i + 2] = d[i + 2] * a; src[i + 3] = d[i + 3]; }
  let from = src, to = new Float32Array(n * 4);
  const pass = (len: number, lines: number, step: number, jump: number) => {
    for (let l = 0; l < lines; l++) for (let ch = 0; ch < 4; ch++) {
      const o = l * jump + ch; let sum = 0, cnt = 0;
      for (let k = 0; k <= Math.min(r, len - 1); k++) { sum += from[o + k * step]; cnt++; }
      for (let k = 0; k < len; k++) { to[o + k * step] = sum / cnt; if (k + r + 1 < len) { sum += from[o + (k + r + 1) * step]; cnt++; } if (k - r >= 0) { sum -= from[o + (k - r) * step]; cnt--; } }
    }
    [from, to] = [to, from];
  };
  for (let i = 0; i < 3; i++) { pass(w, h, 4, w * 4); pass(h, w, w * 4, 4); }
  for (let i = 0; i < n * 4; i += 4) { const a = from[i + 3] / 255; d[i + 3] = from[i + 3]; if (a > 0.001) { d[i] = from[i] / a; d[i + 1] = from[i + 1] / a; d[i + 2] = from[i + 2] / a; } }
}

export type FilterId = "bw" | "sepia" | "invert" | "sharpen" | "blur" | "vignette" | "auto" | "pixelate" | "noise";
export function filter(id: FilterId, d: Px, w: number, h: number, amount = 50): void {
  const k = amount / 100;
  if (id === "blur") return blur(d, w, h, Math.max(1, amount / 4));
  if (id === "sharpen") { const o = d.slice(); const soft = d.slice(); blur(soft, w, h, 2); for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = clamp(o[i] + (o[i] - soft[i]) * k * 3); return; }
  if (id === "auto") { // stretch each channel between its 0.5 % and 99.5 % points
    for (let c = 0; c < 3; c++) { const hist = new Uint32Array(256); let n = 0; for (let i = c; i < d.length; i += 4) if (d[i - c + 3]) { hist[d[i]]++; n++; } if (!n) return; let lo = 0, hi = 255, s = 0; while (lo < 255 && (s += hist[lo]) < n * 0.005) lo++; s = 0; while (hi > 0 && (s += hist[hi]) < n * 0.005) hi--; if (hi <= lo) continue; for (let i = c; i < d.length; i += 4) d[i] = clamp(((d[i] - lo) * 255) / (hi - lo)); } return; }
  if (id === "pixelate") { const s = Math.max(2, Math.round(amount / 3)); for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { let r = 0, g = 0, b = 0, a = 0, n = 0; const X = Math.min(w, x + s), Y = Math.min(h, y + s); for (let j = y; j < Y; j++) for (let i = x; i < X; i++) { const p = (j * w + i) * 4, al = d[p + 3]; r += d[p] * al; g += d[p + 1] * al; b += d[p + 2] * al; a += al; n++; } for (let j = y; j < Y; j++) for (let i = x; i < X; i++) { const p = (j * w + i) * 4; if (a) { d[p] = r / a; d[p + 1] = g / a; d[p + 2] = b / a; } d[p + 3] = a / n; } } return; }
  const cx = w / 2, cy = h / 2, max = Math.hypot(cx, cy);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]; let R = r, G = g, B = b;
    if (id === "bw") R = G = B = 0.299 * r + 0.587 * g + 0.114 * b;
    else if (id === "sepia") { R = 0.393 * r + 0.769 * g + 0.189 * b; G = 0.349 * r + 0.686 * g + 0.168 * b; B = 0.272 * r + 0.534 * g + 0.131 * b; }
    else if (id === "invert") { d[i] = 255 - r; d[i + 1] = 255 - g; d[i + 2] = 255 - b; continue; }
    else if (id === "vignette") { const p = i / 4; const q = Math.hypot((p % w) - cx, Math.floor(p / w) - cy) / max; const f = 1 - k * Math.max(0, q - 0.35) ** 1.5 * 1.9; d[i] = clamp(r * f); d[i + 1] = clamp(g * f); d[i + 2] = clamp(b * f); continue; }
    else if (id === "noise") { const n = (Math.random() - 0.5) * 160 * k; d[i] = clamp(r + n); d[i + 1] = clamp(g + n); d[i + 2] = clamp(b + n); continue; }
    const t = Math.min(1, k * 2); d[i] = clamp(r + (R - r) * t); d[i + 1] = clamp(g + (G - g) * t); d[i + 2] = clamp(b + (B - b) * t);
  }
}

/** Pixels like the one at (x, y): 255 inside, 0 outside. Connected only, unless `all`. */
export function flood(d: Px, w: number, h: number, x: number, y: number, tol: number, all = false): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h); x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= w || y >= h) return out;
  const s = (y * w + x) * 4; const R = d[s], G = d[s + 1], B = d[s + 2], A = d[s + 3]; const t = tol * 2.55;
  const like = (p: number) => { const i = p * 4; return Math.abs(d[i + 3] - A) <= t && (A < 3 && d[i + 3] < 3 ? true : Math.max(Math.abs(d[i] - R), Math.abs(d[i + 1] - G), Math.abs(d[i + 2] - B)) <= t); };
  if (all) { for (let p = 0; p < w * h; p++) if (like(p)) out[p] = 255; return out; }
  const stack = [y * w + x]; // scan line fill
  while (stack.length) {
    let p = stack.pop()!; if (out[p] || !like(p)) continue;
    const row = Math.floor(p / w) * w; let l = p; while (l > row && !out[l - 1] && like(l - 1)) l--; let up = false, down = false;
    for (p = l; p < row + w && !out[p] && like(p); p++) {
      out[p] = 255;
      if (p >= w) { const v = !out[p - w] && like(p - w); if (v && !up) stack.push(p - w); up = v; }
      if (p < w * (h - 1)) { const v = !out[p + w] && like(p + w); if (v && !down) stack.push(p + w); down = v; }
    }
  }
  return out;
}

/** Border segments of a mask as [x1, y1, x2, y2], for the moving outline of a selection. */
export function outline(a: ArrayLike<number>, w: number, h: number): number[][] {
  const out: number[][] = []; const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x] > 127;
  for (let y = 0; y <= h; y++) { let s = -1; for (let x = 0; x <= w; x++) { const e = x < w && on(x, y) !== on(x, y - 1); if (e && s < 0) s = x; if (!e && s >= 0) { out.push([s, y, x, y]); s = -1; } } }
  for (let x = 0; x <= w; x++) { let s = -1; for (let y = 0; y <= h; y++) { const e = y < h && on(x, y) !== on(x - 1, y); if (e && s < 0) s = y; if (!e && s >= 0) { out.push([x, s, x, y]); s = -1; } } }
  return out;
}
