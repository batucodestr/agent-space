import { COLS, ROWS, CW, CH, PART_H, ROOMS, WALL_H, WORLD_H, WORLD_W, room, station, type Room } from "./layout";
import { box, faceX, faceY, hash, iso, line, mat, mix, origin, poly, px, rect, shade, tileDiamond, type Ctx, type Mat } from "./gfx";

/** Real state handed to the renderer every frame. Nothing here is invented: it comes from the store / API. */
export interface Frame {
  t: number;
  desk: Record<string, string>;           // "room:index" -> agent status or "empty"
  cpu: number | null;                     // local machine CPU %, null = no data yet
  servers: string[];                      // status of every connected remote server (online / error / unknown)
  tasksRunning: number;
}
/** d = fallback depth key, b = footprint [gx0, gx1, gy0, gy1] used for exact painter ordering. */
export type Box4 = [number, number, number, number];
export interface Item { d: number; b: Box4; draw: (c: Ctx, f: Frame) => void }
export interface Light { x: number; y: number; r: number; color: string; a: number; when?: (f: Frame) => number }

export const SIZE = (() => {
  const L = -(WORLD_H * 8), Rr = WORLD_W * 8; const pad = 22;
  origin.x = -L + pad; origin.y = WALL_H + 22;
  return { w: Rr - L + pad * 2, h: Math.round(((WORLD_W + WORLD_H) * 4) + WALL_H + 22 + 30) };
})();

const WOOD = { development: "#6a5a4b", research: "#6d5240", design: "#715a63", operations: "#4d6564", qa: "#4f6659", management: "#74603c" } as const;
const SKY = ["#0b1226", "#101a38", "#16224a", "#1d2c5c", "#273a72", "#34497f"];

/* ------------------------------------------------------------------ floors + tall walls (cached once) */
/** Shadows fall away from the windows (toward +gx, +gy). Painted once into the cached floor. */
function contactShadow(c: Ctx, [x0, x1, y0, y1]: Box4) {
  for (const [s, a] of [[0.55, 0.13], [0.28, 0.2]]) { c.globalAlpha = a; poly(c, [iso(x0, y0), iso(x1, y0), iso(x1 + s, y0 + s), iso(x1 + s, y1 + s), iso(x0 + s, y1 + s), iso(x0, y1)], "#000000"); }
  c.globalAlpha = 1;
}

export function drawStatic(c: Ctx, items: Item[]) {
  c.imageSmoothingEnabled = false;
  // no backdrop fill: the building floats in the space layer drawn behind this canvas (space.ts)
  // soft ground glow behind the building
  for (let i = 0; i < 6; i++) { c.globalAlpha = 0.05; poly(c, [iso(-2 + i * 0.4, -2 + i * 0.4), iso(WORLD_W + 2 - i * 0.4, -2 + i * 0.4), iso(WORLD_W + 2 - i * 0.4, WORLD_H + 2 - i * 0.4), iso(-2 + i * 0.4, WORLD_H + 2 - i * 0.4)], "#2a3a66"); }
  c.globalAlpha = 1;
  // slab thickness (front edges)
  const T = 13;
  poly(c, [iso(0, WORLD_H), iso(WORLD_W, WORLD_H), [iso(WORLD_W, WORLD_H)[0], iso(WORLD_W, WORLD_H)[1] + T], [iso(0, WORLD_H)[0], iso(0, WORLD_H)[1] + T]], "#0b0f19");
  poly(c, [iso(WORLD_W, 0), iso(WORLD_W, WORLD_H), [iso(WORLD_W, WORLD_H)[0], iso(WORLD_W, WORLD_H)[1] + T], [iso(WORLD_W, 0)[0], iso(WORLD_W, 0)[1] + T]], "#080b13");
  line(c, iso(0, WORLD_H), iso(WORLD_W, WORLD_H), "#27324a"); line(c, iso(WORLD_W, WORLD_H), iso(WORLD_W, 0), "#1c2538");

  // a light strip runs around the platform, in the two colours of the logo
  const strip = (a: [number, number], b: [number, number], col: string) => { const p = iso(...a), q = iso(...b); for (const [dy, k] of [[6, 1], [7, 1], [5, 0.35], [8, 0.35]]) { c.globalAlpha = k; line(c, [p[0], p[1] + dy], [q[0], q[1] + dy], col); } c.globalAlpha = 1; };
  strip([0, WORLD_H], [WORLD_W, WORLD_H], "#7c6cf0"); strip([WORLD_W, WORLD_H], [WORLD_W, 0], "#3fb5c6");

  for (const r of ROOMS) floorOf(c, r);
  // corners collect darkness: the floor dims toward the two tall walls
  for (const [w, a] of [[2.2, 0.08], [1.2, 0.1], [0.5, 0.14]]) { c.globalAlpha = a; poly(c, [iso(0, 0), iso(w, 0), iso(w, WORLD_H), iso(0, WORLD_H)], "#000000"); poly(c, [iso(0, 0), iso(WORLD_W, 0), iso(WORLD_W, w), iso(0, w)], "#000000"); }
  c.globalAlpha = 1;
  for (const it of items) contactShadow(c, it.b);
  for (const r of ROOMS) if (r.c === 0) wallX(c, r);
  for (const r of ROOMS) if (r.r === 0) wallY(c, r);
  // outer wall corner post + top caps
  line(c, iso(0, 0, WALL_H), iso(0, WORLD_H, WALL_H), "#6b7fb0"); line(c, iso(0, 0, WALL_H), iso(WORLD_W, 0, WALL_H), "#6b7fb0");
  // light shafts from the windows onto the floor (very faint)
  c.globalAlpha = 0.045;
  for (const r of ROOMS) {
    if (r.c === 0) for (const u of [1.8, 5.4]) poly(c, [iso(0, r.gy0 + u), iso(0, r.gy0 + u + 1.7), iso(5.5, r.gy0 + u + 3.2), iso(5.5, r.gy0 + u + 1.5)], "#9db6ff");
    if (r.r === 0) for (const u of [1.8, 5.8]) poly(c, [iso(r.gx0 + u, 0), iso(r.gx0 + u + 1.7, 0), iso(r.gx0 + u + 3.2, 5.5), iso(r.gx0 + u + 1.5, 5.5)], "#9db6ff");
  }
  c.globalAlpha = 1;
}

function floorOf(c: Ctx, r: Room) {
  for (let i = 0; i < CW; i++) for (let j = 0; j < CH; j++) {
    const gx = r.gx0 + i, gy = r.gy0 + j; let base = (i + j) % 2 ? r.floorA : r.floorB;
    base = shade(base, (hash(gx * 131 + gy * 7) - 0.5) * 0.05);
    if (r.id === "server") base = (i + j) % 2 ? "#1b2331" : "#202a3a";
    tileDiamond(c, gx, gy, base);
    const [x, y] = iso(gx, gy);
    // tile seam: the two lower edges a little darker, upper edges a little lighter
    for (let k = 0; k < 4; k++) { px(c, x - 2 * k - 2, y + k, shade(base, 0.07)); px(c, x + 2 * k + 1, y + k, shade(base, 0.04)); px(c, x - 2 * k - 2, y + 7 - k, shade(base, -0.08)); px(c, x + 2 * k + 1, y + 7 - k, shade(base, -0.1)); }
    if (r.id === "meeting" && (i * 3 + j) % 4 === 0) px(c, x, y + 3, shade(base, 0.08)); // plank grain
    if (r.id === "server" && (i + j) % 2 === 0) { px(c, x - 1, y + 3, "#0c1018"); px(c, x, y + 3, "#0c1018"); px(c, x + 1, y + 4, "#0c1018"); } // vent grate
  }
  // rug / carpet under the working area
  const rugs: Record<string, [number, number, number, number]> = { dev: [1.6, 0.4, 6.6, 7.2], research: [1.6, 0.4, 6.6, 7.2], design: [1.6, 0.4, 6.6, 7.2], qa: [1.6, 0.4, 6.6, 7.2], command: [1.6, 0.4, 6.6, 7.2], ops: [1.6, 0.4, 6.6, 7.2], lounge: [2.2, 1.0, 4.6, 5.0], meeting: [1.8, 4.3, 6.0, 3.5] };
  const g = rugs[r.id];
  if (g) {
    const col = mix(r.floorA, r.accent, 0.12);
    const [x0, y0, w, h] = g; c.globalAlpha = 0.9;
    poly(c, [iso(r.gx0 + x0, r.gy0 + y0), iso(r.gx0 + x0 + w, r.gy0 + y0), iso(r.gx0 + x0 + w, r.gy0 + y0 + h), iso(r.gx0 + x0, r.gy0 + y0 + h)], col);
    c.globalAlpha = 1;
    line(c, iso(r.gx0 + x0, r.gy0 + y0 + h), iso(r.gx0 + x0 + w, r.gy0 + y0 + h), mix(col, r.accent, 0.25));
    line(c, iso(r.gx0 + x0 + w, r.gy0 + y0 + h), iso(r.gx0 + x0 + w, r.gy0 + y0), mix(col, r.accent, 0.18));
  }
}

function skylineWindow(c: Ctx, plane: "x" | "y", fixed: number, a: number, b: number, z0: number, z1: number, seed: number) {
  const P = (u: number, v: number) => (plane === "x" ? iso(fixed, a + (b - a) * u, z0 + (z1 - z0) * v) : iso(a + (b - a) * u, fixed, z0 + (z1 - z0) * v));
  const n = SKY.length;
  for (let k = 0; k < n; k++) { const v0 = k / n, v1 = (k + 1) / n; poly(c, [P(0, v0), P(1, v0), P(1, v1), P(0, v1)], SKY[n - 1 - k]); }
  // distant towers with lit windows
  for (let i = 0; i < 5; i++) {
    const u0 = i * 0.2 + hash(seed + i) * 0.05, w = 0.11 + hash(seed + i * 3) * 0.06, h = 0.22 + hash(seed + i * 7) * 0.34;
    poly(c, [P(u0, 0), P(u0 + w, 0), P(u0 + w, h), P(u0, h)], "#0a0f1f");
    for (let k = 0; k < 6; k++) { const uu = u0 + w * (0.2 + 0.6 * hash(seed + i * 19 + k)), vv = 0.08 + (h - 0.12) * hash(seed + i * 23 + k * 5); if (hash(seed + i * 31 + k) > 0.35) { const p = P(uu, vv); px(c, p[0], p[1], hash(seed + k + i) > 0.5 ? "#f5d27a" : "#8cc4ff"); } }
  }
  for (let k = 0; k < 4; k++) { const p = P(hash(seed + k * 11), 0.72 + hash(seed + k * 13) * 0.25); px(c, p[0], p[1], "#dbe6ff"); }
  // frame + mullion
  for (const [u0, v0, u1, v1] of [[0, 0, 1, 0], [0, 1, 1, 1], [0, 0, 0, 1], [1, 0, 1, 1]]) line(c, P(u0, v0), P(u1, v1), "#8da2d6");
  line(c, P(0.5, 0), P(0.5, 1), "#5d6f9c");
}

function wallX(c: Ctx, r: Room) { // wall on the gx=0 plane, faces +gx
  const y0 = r.gy0, y1 = r.gy0 + CH; const base = r.wall;
  poly(c, [iso(0, y0), iso(0, y1), iso(0, y1, WALL_H), iso(0, y0, WALL_H)], base);
  poly(c, [iso(0, y0), iso(0, y1), iso(0, y1, 7), iso(0, y0, 7)], shade(base, -0.22));      // wainscot
  line(c, iso(0, y0, 7), iso(0, y1, 7), shade(base, 0.2));
  poly(c, [iso(0, y0, WALL_H - 3), iso(0, y1, WALL_H - 3), iso(0, y1, WALL_H), iso(0, y0, WALL_H)], mix(base, r.accent, 0.35)); // accent band
  skylineWindow(c, "x", 0, y0 + 1.0, y0 + 3.4, 12, 25, r.gy0 * 7 + 1);
  skylineWindow(c, "x", 0, y0 + 4.6, y0 + 7.0, 12, 25, r.gy0 * 7 + 5);
}
function wallY(c: Ctx, r: Room) { // wall on the gy=0 plane, faces +gy
  const x0 = r.gx0, x1 = r.gx0 + CW; const base = shade(r.wall, -0.1);
  poly(c, [iso(x0, 0), iso(x1, 0), iso(x1, 0, WALL_H), iso(x0, 0, WALL_H)], base);
  poly(c, [iso(x0, 0), iso(x1, 0), iso(x1, 0, 7), iso(x0, 0, 7)], shade(base, -0.22));
  line(c, iso(x0, 0, 7), iso(x1, 0, 7), shade(base, 0.2));
  poly(c, [iso(x0, 0, WALL_H - 3), iso(x1, 0, WALL_H - 3), iso(x1, 0, WALL_H), iso(x0, 0, WALL_H)], mix(base, r.accent, 0.35));
  skylineWindow(c, "y", 0, x0 + 1.0, x0 + 3.4, 12, 25, r.gx0 * 5 + 2);
  skylineWindow(c, "y", 0, x0 + 5.0, x0 + 7.4, 12, 25, r.gx0 * 5 + 9);
}

/* ------------------------------------------------------------------ furniture */
const WALL_COL = "#2a344c";
function partition(gx: number, gy: number, along: "x" | "y", accent: string): Item {
  const m: Mat = { top: shade(WALL_COL, 0.3), left: shade(WALL_COL, 0.0), right: shade(WALL_COL, -0.3), edge: shade(accent, 0.1) };
  return along === "y"
    ? { d: gx + gy + 0.5, b: [gx - 0.1, gx + 0.1, gy, gy + 1], draw: (c) => { box(c, gx - 0.1, gy, 0, 0.2, 1, PART_H, m); faceX(c, gx + 0.1, gy, PART_H - 3, 1, 2, 0.04, 0, 0.96, 1, mix(WALL_COL, accent, 0.55)); } }
    : { d: gx + gy + 0.5, b: [gx, gx + 1, gy - 0.1, gy + 0.1], draw: (c) => { box(c, gx, gy - 0.1, 0, 1, 0.2, PART_H, m); faceY(c, gx, gy + 0.1, PART_H - 3, 1, 2, 0.04, 0, 0.96, 1, mix(WALL_COL, accent, 0.55)); } };
}
function pillar(gx: number, gy: number, accent: string): Item {
  return { d: gx + gy, b: [gx - 0.12, gx + 0.12, gy - 0.12, gy + 0.12], draw: (c) => box(c, gx - 0.12, gy - 0.12, 0, 0.24, 0.24, PART_H + 6, { top: shade(accent, 0.3), left: shade(accent, -0.15), right: shade(accent, -0.4), edge: shade(accent, 0.5) }) };
}
function plant(gx: number, gy: number, big = false): Item {
  return { d: gx + gy, b: [gx - 0.22, gx + 0.22, gy - 0.22, gy + 0.22], draw: (c, f) => {
    box(c, gx - 0.22, gy - 0.22, 0, 0.44, 0.44, 4, mat("#8a5a3c"));
    const [x, y] = iso(gx, gy, 4); const sw = Math.round(Math.sin(f.t * 1.4 + gx) * 0.8); const n = big ? 3 : 2;
    for (let k = 0; k < n; k++) { const yy = y - 3 - k * 4, w = big ? 9 - k * 2 : 7 - k * 2; rect(c, x - w / 2 + sw * (k + 1) * 0.5, yy, w, 4, k ? "#3fa86a" : "#2f8a55"); rect(c, x - w / 2 + 1 + sw * (k + 1) * 0.5, yy, w - 3, 1, "#62d08c"); }
    px(c, x + sw, y - 3 - n * 4, "#79e0a0");
  } };
}
function lamp(gx: number, gy: number, col = "#ffd9a0"): Item {
  return { d: gx + gy, b: [gx - 0.26, gx + 0.26, gy - 0.26, gy + 0.26], draw: (c) => { box(c, gx - 0.08, gy - 0.08, 0, 0.16, 0.16, 15, mat("#3a4256")); box(c, gx - 0.26, gy - 0.26, 15, 0.52, 0.52, 4, mat(col), false); } };
}
function bookshelf(gx: number, gy: number, len: number, seed: number): Item {
  return { d: gx + 0.27 + gy + len / 2, b: [gx, gx + 0.55, gy, gy + len], draw: (c) => {
    box(c, gx, gy, 0, 0.55, len, 24, mat("#5a4333"));
    for (let row = 0; row < 3; row++) {
      const v0 = 0.08 + row * 0.3; faceX(c, gx + 0.55, gy + 0.05, 24 * 0.04, len - 0.1, 24, 0.0, v0, 1, v0 + 0.24, "#2a1d15");
      let u = 0.03; let i = 0;
      while (u < 0.94) { const w = 0.04 + hash(seed + row * 17 + i) * 0.06; const hue = ["#c0504d", "#4f81bd", "#9bbb59", "#8064a2", "#f79646", "#4bacc6", "#e0c060"][Math.floor(hash(seed + row * 31 + i * 3) * 7)]; faceX(c, gx + 0.55, gy + 0.05, 24 * 0.04, len - 0.1, 24, u, v0 + 0.02, u + w, v0 + 0.1 + hash(seed + i + row) * 0.12, hue); u += w + 0.004; i++; }
    }
  } };
}
function board(gx: number, gy: number, len: number, kind: "code" | "notes" | "swatch" | "checks" | "map" | "charts", accent: string, seed = 1): Item {
  return { d: gx + 0.1 + gy + len / 2, b: [gx, gx + 0.18, gy, gy + len], draw: (c, f) => {
    const H = 20; box(c, gx, gy, 3, 0.18, len, H, mat("#c8d0de"), true);
    faceX(c, gx + 0.18, gy + 0.08, 3 + 1.5, len - 0.16, H - 3, 0, 0, 1, 1, kind === "map" || kind === "charts" ? "#0c1830" : "#eef2fa");
    const F = (u0: number, v0: number, u1: number, v1: number, col: string) => faceX(c, gx + 0.18, gy + 0.08, 3 + 1.5, len - 0.16, H - 3, u0, v0, u1, v1, col);
    if (kind === "code") for (let i = 0; i < 7; i++) { const w = 0.15 + hash(seed + i) * 0.55, ind = (i % 3) * 0.07; F(0.06 + ind, 0.84 - i * 0.115, 0.06 + ind + w, 0.9 - i * 0.115, [accent, "#6fcf97", "#f2c94c", "#bb6bd9"][i % 4]); }
    if (kind === "notes") for (let i = 0; i < 8; i++) { const u = 0.06 + (i % 4) * 0.23, v = 0.08 + Math.floor(i / 4) * 0.45; F(u, v, u + 0.17, v + 0.34, ["#fde68a", "#fbcfe8", "#bae6fd", "#bbf7d0"][i % 4]); }
    if (kind === "swatch") for (let i = 0; i < 10; i++) { const u = 0.05 + (i % 5) * 0.19, v = 0.08 + Math.floor(i / 5) * 0.46; F(u, v, u + 0.16, v + 0.38, ["#ff7ab8", "#ffb86b", "#7ad3ff", "#a78bfa", "#6ee7b7"][(i + seed) % 5]); }
    if (kind === "checks") for (let i = 0; i < 4; i++) { F(0.07, 0.78 - i * 0.2, 0.15, 0.88 - i * 0.2, "#34d399"); F(0.22, 0.8 - i * 0.2, 0.2 + 0.3 + hash(seed + i) * 0.4, 0.86 - i * 0.2, "#94a3b8"); }
    if (kind === "map") { for (let i = 0; i < 26; i++) { const u = hash(seed + i * 3) * 0.9 + 0.04, v = hash(seed + i * 5) * 0.8 + 0.08; F(u, v, u + 0.045, v + 0.06, i % 7 === 0 ? accent : "#2a4a7a"); } }
    if (kind === "charts") { for (let i = 0; i < 9; i++) { const h = 0.15 + 0.6 * (0.5 + 0.5 * Math.sin(f.t * 0.9 + i * 0.9 + seed)); F(0.07 + i * 0.1, 0.1, 0.07 + i * 0.1 + 0.07, 0.1 + h, i % 4 === 3 ? "#f5b942" : accent); } }
  } };
}
function rack(gx: number, gy: number, idx: number): Item {
  return { d: gx + 0.45 + gy + 0.45, b: [gx, gx + 0.9, gy, gy + 0.9], draw: (c, f) => {
    box(c, gx, gy, 0, 0.9, 0.9, 27, mat("#2c374c"));
    faceX(c, gx + 0.9, gy + 0.06, 1, 0.78, 25, 0, 0, 1, 1, "#131b29");
    const status = idx === 0 ? (f.cpu == null ? "none" : "local") : f.servers[idx - 1] ?? "none";
    for (let u = 0; u < 6; u++) {
      const v0 = 0.06 + u * 0.15; faceX(c, gx + 0.9, gy + 0.06, 1, 0.78, 25, 0.06, v0, 0.94, v0 + 0.11, "#222d42");
      const seed = idx * 13 + u; const rate = status === "local" ? 2 + (f.cpu ?? 0) / 18 : 1.2; const blink = status === "none" ? 0 : (Math.sin(f.t * rate * (1 + hash(seed))) + hash(seed) * 1.4 > 0.5 ? 1 : 0);
      const col = status === "none" ? "#232c3d" : status === "error" ? (blink ? "#ff5d6c" : "#5a1f28") : status === "unknown" ? (blink ? "#f5b942" : "#4a3a18") : status === "local" && (f.cpu ?? 0) > 85 ? (blink ? "#ff8a4a" : "#5a2a14") : blink ? "#4ade80" : "#14472b";
      faceX(c, gx + 0.9, gy + 0.06, 1, 0.78, 25, 0.78, v0 + 0.03, 0.9, v0 + 0.08, col);
    }
  } };
}
function sofa(gx: number, gy: number, len: number, col: string): Item {
  return { d: gx + 0.45 + gy + len / 2, b: [gx, gx + 0.9, gy - 0.12, gy + len + 0.12], draw: (c) => { const m = mat(col); box(c, gx, gy, 0, 0.9, len, 5, m); box(c, gx, gy, 5, 0.3, len, 6, mat(shade(col, -0.1))); box(c, gx, gy - 0.12, 0, 0.9, 0.12, 8, mat(shade(col, -0.18))); box(c, gx, gy + len, 0, 0.9, 0.12, 8, mat(shade(col, -0.18))); } };
}
function table(gx: number, gy: number, dx: number, dy: number, col: string): Item {
  return { d: gx + dx / 2 + gy + dy / 2, b: [gx, gx + dx, gy, gy + dy], draw: (c) => {
    box(c, gx + 0.2, gy + 0.2, 0, 0.25, 0.25, 7, mat("#2a2f3c"), false); box(c, gx + dx - 0.45, gy + 0.2, 0, 0.25, 0.25, 7, mat("#2a2f3c"), false);
    box(c, gx + 0.2, gy + dy - 0.45, 0, 0.25, 0.25, 7, mat("#2a2f3c"), false); box(c, gx + dx - 0.45, gy + dy - 0.45, 0, 0.25, 0.25, 7, mat("#2a2f3c"), false);
    box(c, gx, gy, 7, dx, dy, 2, mat(col));
  } };
}

/* ------------------------------------------------------------------ the whole scene */
export function buildScene(): { items: Item[]; lights: Light[] } {
  const items: Item[] = []; const lights: Light[] = [];
  const L = (gx: number, gy: number, z: number, r: number, color: string, a: number, when?: Light["when"]) => { const [x, y] = iso(gx, gy, z); lights.push({ x, y, r, color, a, when }); };

  // partitions (low walls) with door gaps
  for (let r = 0; r < ROWS; r++) for (let cc = 1; cc < COLS; cc++) {
    const gx = cc * CW; const R = ROOMS.find((q) => q.c === cc && q.r === r)!;
    for (let j = 0; j < CH; j++) { if (j === 3 || j === 4) continue; items.push(partition(gx, r * CH + j, "y", R.accent)); }
    items.push(pillar(gx, r * CH + 3, R.accent), pillar(gx, r * CH + 5, R.accent));
  }
  for (let r = 1; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) {
    const gy = r * CH; const R = ROOMS.find((q) => q.c === cc && q.r === r)!;
    for (let i = 0; i < CW; i++) { if (i === 0 || i === 1) continue; items.push(partition(cc * CW + i, gy, "x", R.accent)); }
    items.push(pillar(cc * CW + 0.1, gy, R.accent), pillar(cc * CW + 2, gy, R.accent));
  }

  // workstations
  for (const r of ROOMS) {
    if (!r.department) continue;
    for (let i = 0; i < 6; i++) {
      const st = station(r, i); const key = r.id + ":" + i; const wood = (WOOD as any)[r.department!] ?? "#6a5a4b";
      items.push({ d: st.deskGx + 0.5 + st.deskGy + 1, b: [st.deskGx, st.deskGx + 1, st.deskGy, st.deskGy + 2], draw: (c, f) => {
        const s = f.desk[key] ?? "empty";
        const gx = st.deskGx, gy = st.deskGy;
        box(c, gx, gy, 0, 1.0, 2.0, 7, mat(wood));
        faceX(c, gx + 1.0, gy + 0.1, 1, 1.8, 5, 0.05, 0.15, 0.45, 0.95, shade(wood, -0.38)); faceX(c, gx + 1.0, gy + 0.1, 1, 1.8, 5, 0.55, 0.15, 0.95, 0.95, shade(wood, -0.38));
        box(c, gx + 0.1, gy + 1.0, 7, 0.1, 0.95, 10, mat("#262d3d"), false); box(c, gx + 0.12, gy + 1.35, 6, 0.06, 0.25, 1.4, mat("#262d3d"), false);
        const sx = gx + 0.2; const F = (u0: number, v0: number, u1: number, v1: number, col: string) => faceX(c, sx, gy + 1.0, 9, 0.95, 7.6, u0, v0, u1, v1, col);
        if (s === "working" || s === "blocked") {
          F(0.05, 0.05, 0.95, 0.95, s === "blocked" ? "#2a1218" : "#0b2338");
          for (let k = 0; k < 4; k++) { const w = 0.25 + hash(Math.floor(f.t * 2.2) * 7 + k * 13 + i) * 0.6; F(0.1, 0.78 - k * 0.2, 0.1 + w * 0.8, 0.9 - k * 0.2, s === "blocked" ? "#ff6b7a" : ["#6ee7ff", "#a7f3d0", "#fde68a", "#c4b5fd"][k]); }
        } else if (s === "idle") { F(0.05, 0.05, 0.95, 0.95, "#10202f"); F(0.3, 0.4, 0.7, 0.62, "#26435f"); }
        else { F(0.05, 0.05, 0.95, 0.95, "#0b0f17"); F(0.12, 0.62, 0.34, 0.9, "#161d2b"); }
        box(c, gx + 0.5, gy + 0.2, 7, 0.32, 0.74, 1, mat("#aab4c4"), false);
        box(c, gx + 0.4, gy + 1.78, 7, 0.14, 0.14, 2, mat(["#e5e7eb", "#f5b942", "#ff7ab8", "#6ee7b7"][i % 4]), false);
        if (i % 3 === 0) box(c, gx + 0.55, gy + 1.3, 7, 0.34, 0.4, 0.8, mat("#f1f5f9"), false);
      } });
      const [sgx, sgy] = st.seat;
      items.push({ d: sgx + sgy - 0.05, b: [sgx - 0.4, sgx + 0.32, sgy - 0.42, sgy + 0.42], draw: (c) => { box(c, sgx - 0.05, sgy - 0.05, 0, 0.1, 0.1, 3, mat("#2a2f3c"), false); box(c, sgx - 0.4, sgy - 0.42, 3, 0.72, 0.84, 2, mat(mix("#2a3144", r.accent, 0.35))); } });
      items.push({ d: sgx + 0.35 + sgy + 0.4, b: [sgx + 0.28, sgx + 0.42, sgy - 0.4, sgy + 0.4], draw: (c) => { box(c, sgx + 0.28, sgy - 0.4, 4, 0.14, 0.8, 6, mat(mix("#2a3144", r.accent, 0.35))); } });
      L(st.deskGx + 0.3, st.deskGy + 1.45, 12, 30, "#5ec8ff", 0.34, (f) => (f.desk[key] === "working" ? 1 : f.desk[key] === "blocked" ? 0.7 : f.desk[key] === "idle" ? 0.25 : 0));
    }
  }

  const D = room("dev"), RS = room("research"), DS = room("design"), QA = room("qa"), CM = room("command"), OP = room("ops"), SV = room("server"), MT = room("meeting"), LG = room("lounge");

  // Development
  items.push(board(D.gx0 + 0.25, D.gy0 + 5.0, 2.8, "code", D.accent, 3), plant(D.gx0 + 0.5, D.gy0 + 0.8, true), lamp(D.gx0 + 8.2, D.gy0 + 0.6));
  items.push({ d: D.gx0 + 0.6 + D.gy0 + 2.2, b: [D.gx0 + 0.3, D.gx0 + 0.9, D.gy0 + 1.9, D.gy0 + 2.6], draw: (c, f) => { box(c, D.gx0 + 0.3, D.gy0 + 1.9, 0, 0.6, 0.7, 10, mat("#2a3040")); faceX(c, D.gx0 + 0.9, D.gy0 + 1.95, 6, 0.6, 3, 0.1, 0.2, 0.9, 0.8, Math.sin(f.t * 3) > 0.4 ? "#4ade80" : "#14472b"); } });
  // Research
  items.push(bookshelf(RS.gx0 + 0.15, RS.gy0 + 0.6, 2.8, 11), bookshelf(RS.gx0 + 0.15, RS.gy0 + 5.0, 2.8, 29), plant(RS.gx0 + 8.2, RS.gy0 + 0.6), lamp(RS.gx0 + 8.2, RS.gy0 + 7.4, "#e0c8ff"));
  items.push(board(RS.gx0 + 1.1, RS.gy0 + 0.05, 0.1, "notes", RS.accent, 2));
  // Design
  items.push(board(DS.gx0 + 0.25, DS.gy0 + 5.0, 2.8, "swatch", DS.accent, 2), plant(DS.gx0 + 0.5, DS.gy0 + 0.8, true), lamp(DS.gx0 + 8.2, DS.gy0 + 0.6, "#ffc2e0"));
  items.push({ d: DS.gx0 + 0.6 + DS.gy0 + 2.3, b: [DS.gx0 + 0.3, DS.gx0 + 0.55, DS.gy0 + 1.85, DS.gy0 + 2.7], draw: (c) => { box(c, DS.gx0 + 0.35, DS.gy0 + 1.9, 0, 0.1, 0.1, 15, mat("#6b5a4b"), false); box(c, DS.gx0 + 0.35, DS.gy0 + 2.5, 0, 0.1, 0.1, 15, mat("#6b5a4b"), false); box(c, DS.gx0 + 0.3, DS.gy0 + 1.85, 7, 0.22, 0.85, 8, mat("#f8fafc")); faceX(c, DS.gx0 + 0.52, DS.gy0 + 1.95, 9, 0.65, 5, 0.1, 0.2, 0.55, 0.9, "#ff7ab8"); faceX(c, DS.gx0 + 0.52, DS.gy0 + 1.95, 9, 0.65, 5, 0.5, 0.1, 0.9, 0.6, "#7ad3ff"); } });
  // QA lab
  items.push(board(QA.gx0 + 0.25, QA.gy0 + 5.0, 2.8, "checks", QA.accent, 4), plant(QA.gx0 + 8.2, QA.gy0 + 0.6));
  items.push({ d: QA.gx0 + 0.5 + QA.gy0 + 1.7, b: [QA.gx0 + 0.2, QA.gx0 + 0.9, QA.gy0 + 0.4, QA.gy0 + 3.0], draw: (c, f) => { box(c, QA.gx0 + 0.2, QA.gy0 + 0.4, 0, 0.7, 2.6, 8, mat("#cfd8e3")); for (let k = 0; k < 4; k++) { box(c, QA.gx0 + 0.35, QA.gy0 + 0.7 + k * 0.6, 8, 0.3, 0.4, 3, mat(["#1f2937", "#0f172a"][k % 2]), false); px(c, ...iso(QA.gx0 + 0.65, QA.gy0 + 0.9 + k * 0.6, 8), Math.sin(f.t * 2 + k) > 0 ? "#34d399" : "#ff6b7a"); } } });
  // Command center
  items.push(board(CM.gx0 + 0.25, CM.gy0 + 5.0, 2.8, "map", CM.accent, 6), plant(CM.gx0 + 0.5, CM.gy0 + 0.8, true), plant(CM.gx0 + 8.2, CM.gy0 + 7.3), lamp(CM.gx0 + 8.2, CM.gy0 + 0.6, "#ffe0a0"));
  // Operations
  items.push(board(OP.gx0 + 0.25, OP.gy0 + 0.6, 2.4, "charts", OP.accent, 1), board(OP.gx0 + 0.25, OP.gy0 + 5.2, 2.4, "charts", "#60a5fa", 5), plant(OP.gx0 + 8.2, OP.gy0 + 7.3));
  // Server room: 12 racks, rack 0 is this machine, 1..n are the connected servers
  let ri = 0; for (const gy of [0.7, 1.7, 2.7, 5.1, 6.1, 7.1]) items.push(rack(SV.gx0 + 0.3, SV.gy0 + gy, ri++));
  for (const gy of [0.7, 1.7, 2.7, 5.1, 6.1, 7.1]) items.push(rack(SV.gx0 + 3.0, SV.gy0 + gy, ri++));
  for (const gy of [0.7, 2.6, 4.0, 5.4, 7.1]) L(SV.gx0 + 1.9, SV.gy0 + gy, 10, 46, "#6aa8ff", 0.13);
  // Meeting room
  items.push(table(MT.gx0 + 2.6, MT.gy0 + 4.9, 3.8, 2.5, "#8a6a45"), board(MT.gx0 + 0.25, MT.gy0 + 5.2, 2.6, "charts", MT.accent, 8), plant(MT.gx0 + 0.5, MT.gy0 + 0.8, true), plant(MT.gx0 + 8.2, MT.gy0 + 0.7), lamp(MT.gx0 + 8.2, MT.gy0 + 7.4));
  items.push({ d: MT.gx0 + 4.5 + MT.gy0 + 6.1, b: [MT.gx0 + 3.2, MT.gx0 + 6.1, MT.gy0 + 5.4, MT.gy0 + 6.5], draw: (c) => { for (const [a, b, h] of [[3.2, 5.6, "#e5e7eb"], [4.6, 6.0, "#f5b942"], [5.6, 5.4, "#7ad3ff"]] as const) box(c, MT.gx0 + a, MT.gy0 + b, 9, 0.45, 0.5, 1, mat(h), false); } });
  // Lounge
  items.push(sofa(LG.gx0 + 0.3, LG.gy0 + 0.8, 3.4, "#6b5b95"), table(LG.gx0 + 2.2, LG.gy0 + 1.2, 1.2, 1.6, "#4b5563"), plant(LG.gx0 + 0.5, LG.gy0 + 7.2, true), plant(LG.gx0 + 8.2, LG.gy0 + 0.7, true), lamp(LG.gx0 + 0.5, LG.gy0 + 4.6, "#ffd9a0"));
  items.push({ d: LG.gx0 + 0.7 + LG.gy0 + 5.9, b: [LG.gx0 + 0.3, LG.gx0 + 1.2, LG.gy0 + 5.4, LG.gy0 + 6.4], draw: (c) => { box(c, LG.gx0 + 0.3, LG.gy0 + 5.4, 0, 0.9, 1.0, 18, mat("#cbd5e1")); faceX(c, LG.gx0 + 1.2, LG.gy0 + 5.5, 8, 0.8, 7, 0.15, 0.2, 0.85, 0.8, "#f59e0b"); } });
  for (const [x, y, l] of [[D.gx0 + 8.2, D.gy0 + 0.6], [DS.gx0 + 8.2, DS.gy0 + 0.6], [LG.gx0 + 0.5, LG.gy0 + 4.6], [MT.gx0 + 8.2, MT.gy0 + 7.4], [CM.gx0 + 8.2, CM.gy0 + 0.6], [RS.gx0 + 8.2, RS.gy0 + 7.4]] as [number, number, number?][]) L(x, y, 18, 42, "#ffc880", 0.16);
  return { items, lights };
}

/** Rooms where agents are working are lit; a room with a blocked agent glows red. Drawn additively over the scene. */
export function roomLight(c: Ctx, f: Frame) {
  for (const r of ROOMS) {
    let working = 0, blocked = 0; for (let i = 0; i < 6; i++) { const s = f.desk[r.id + ":" + i]; if (s === "working") working++; else if (s === "blocked") blocked++; }
    if (!working && !blocked) continue;
    c.globalAlpha = Math.min(0.24, 0.12 + working * 0.04);
    poly(c, [iso(r.gx0, r.gy0), iso(r.gx0 + CW, r.gy0), iso(r.gx0 + CW, r.gy0 + CH), iso(r.gx0, r.gy0 + CH)], blocked && !working ? "#ff5d6c" : r.accent);
  }
  c.globalAlpha = 1;
}

/** Work handed from one agent to another: a parcel of light flies over the partitions. t = 0..1 along the arc, null = a still dotted arc. */
export function drawHandoff(c: Ctx, from: [number, number], to: [number, number], t: number | null) {
  const a = iso(...from, 16), b = iso(...to, 16); const h = 18 + Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.22;
  const at = (u: number): [number, number] => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * h];
  for (let i = 0; i <= 28; i++) { const u = i / 28, p = at(u); const near = t == null ? 0.5 : u > t ? 0.16 : Math.max(0.16, 1 - (t - u) * 4); c.globalAlpha = near; px(c, p[0], p[1], "#8fe9f5"); }
  c.globalAlpha = 1;
  if (t != null) { const p = at(t); rect(c, p[0] - 2, p[1] - 2, 5, 4, "#f0a948"); rect(c, p[0] - 2, p[1] - 2, 5, 1, "#ffe2b0"); px(c, p[0], p[1], "#7a4d10"); }
}

/** Painter's algorithm on footprints: an item is drawn after everything that is behind it (lower gx or lower gy and not overlapping). */
export function sortItems(list: Item[]): Item[] {
  const items = [...list].sort((a, b) => a.d - b.d); const n = items.length; const eps = 1e-6;
  const seen = new Uint8Array(n); const out: Item[] = [];
  const behind = (a: Item, b: Item) => { // must a be drawn before b?
    const ab = a.b[1] <= b.b[0] + eps || a.b[3] <= b.b[2] + eps, ba = b.b[1] <= a.b[0] + eps || b.b[3] <= a.b[2] + eps;
    return ab && !ba;
  };
  const visit = (i: number) => {
    if (seen[i]) return; seen[i] = 1;
    for (let j = 0; j < n; j++) if (!seen[j] && j !== i && behind(items[j], items[i])) visit(j);
    out.push(items[i]);
  };
  for (let i = 0; i < n; i++) visit(i);
  return out;
}
