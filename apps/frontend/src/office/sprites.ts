import type { Department } from "../types";
import { mix, px, rect, shade, strHash, hash, type Ctx } from "./gfx";

/** Characters are drawn from rectangles only (no image assets). Colours come from the agent id + department. */
export interface Look { skin: string; hair: string; shirt: string; pants: string; dept: Department; style: number; accent: string }
const SKIN = ["#f4cfae", "#e6b48a", "#c98e5f", "#94613b", "#ffe0c2"];
const HAIR = ["#2a1b12", "#4b2f1c", "#15151b", "#8a5a2b", "#c8994a", "#7b3030", "#cfd3dd", "#3b2a63"];
const SHIRT: Record<Department, string> = { development: "#3f7fd9", research: "#e9eef7", design: "#e0609a", operations: "#2bb5a3", qa: "#3fb67c", management: "#2a3144" };
export const ACCENT: Record<Department, string> = { development: "#4aa3ff", research: "#a78bfa", design: "#ff7ab8", operations: "#2dd4bf", qa: "#34d399", management: "#f5b942" };
const PANTS = ["#232a3c", "#2b2f45", "#33323a", "#1f3042"];

export function lookFor(id: string, dept: Department): Look {
  const h = strHash(id);
  return { skin: SKIN[h % SKIN.length], hair: HAIR[(h >>> 4) % HAIR.length], shirt: SHIRT[dept], pants: PANTS[(h >>> 8) % PANTS.length], dept, style: (h >>> 12) % 3, accent: ACCENT[dept] };
}

export interface Pose {
  x: number; y: number;                     // screen anchor: centre of the feet
  dir: "front" | "back"; flip: boolean;
  mode: "stand" | "walk" | "sit";
  step: number;                             // walk cycle counter
  typing: boolean; talking: boolean; asleep: boolean; blocked: boolean;
  t: number; dim: boolean;                  // dim = offline
}

export function drawChar(c: Ctx, L: Look, p: Pose) {
  const flip = p.flip ? -1 : 1; const X = (dx: number, w = 1) => (p.flip ? Math.round(p.x - dx - w + 1) : Math.round(p.x + dx));
  const dimF = (col: string) => (p.dim ? mix(col, "#4a5262", 0.55) : col);
  const skin = dimF(L.skin), hair = dimF(L.hair), shirt = dimF(L.shirt), pants = dimF(L.pants);
  const sit = p.mode === "sit"; const walking = p.mode === "walk"; const ph = Math.floor(p.step) % 2;
  const breathe = !walking && !p.asleep && Math.sin(p.t * 2.2 + p.x) > 0.8 ? 1 : 0;
  const bob = walking && ph === 1 ? 1 : 0;
  let by = Math.round(p.y) - (sit ? 6 : 0) - bob;            // hip line (feet for standing)
  const slump = p.asleep ? 2 : 0;
  // shadow
  c.globalAlpha = 0.35; rect(c, p.x - 5, Math.round(p.y) - 1, 10, 3, "#000"); c.globalAlpha = 1;
  const R = (dx: number, dy: number, w: number, h: number, col: string) => rect(c, X(dx, w), by + dy, w, h, col);
  // legs
  if (!sit) {
    const lift = walking ? [ph === 0 ? 1 : 0, ph === 1 ? 1 : 0] : [0, 0];
    R(-3, -6 + lift[0], 3, 6 - lift[0], pants); R(1, -6 + lift[1], 3, 6 - lift[1], pants);
    R(-3, -1 + lift[0] * 0, 3, 1, "#161a24"); R(1, -1, 3, 1, "#161a24");
    R(0, -6, 1, 5, shade(pants, -0.4));
  } else { R(-3, -2, 3, 2, pants); R(1, -2, 3, 2, pants); }
  // torso
  const ty = -13 + (sit ? 1 : 0) + slump + breathe;
  R(-4, ty + 6 - slump, 8, 1, shade(pants, 0.1));
  R(-4, ty, 8, 7 - slump * 0, shirt); R(2, ty, 2, 7, shade(shirt, -0.2)); R(-4, ty, 8, 1, shade(shirt, 0.15));
  if (L.dept === "research") { R(-1, ty + 1, 1, 6, shade(shirt, -0.25)); R(-4, ty + 4, 8, 1, shade(shirt, -0.12)); } // lab coat seams
  if (L.dept === "management" && p.dir === "front") { R(0, ty + 1, 1, 5, "#e44b55"); R(-1, ty, 3, 1, "#e8edf7"); }
  if (L.dept === "development") R(-4, ty - 1, 8, 1, shade(shirt, -0.15)); // hood rim
  // arms
  let la = 0, ra = 0;
  if (walking) { la = ph ? -1 : 1; ra = -la; }
  if (p.typing) { la = Math.round(Math.sin(p.t * 16)); ra = Math.round(Math.sin(p.t * 16 + 2)); }
  if (p.talking) ra = Math.round(Math.sin(p.t * 5) * 2);
  R(-6, ty + 1 + la, 2, sit ? 4 : 5, shade(shirt, -0.08)); R(4, ty + 1 + ra, 2, sit ? 4 : 5, shade(shirt, -0.18));
  R(-6, ty + (sit ? 5 : 6) + la, 2, 1, skin); R(4, ty + (sit ? 5 : 6) + ra, 2, 1, skin);
  // head
  const hy = ty - 7 + (p.asleep ? 2 : 0);
  R(-1, hy + 6, 2, 1, skin);                                       // neck
  R(-3, hy, 6, 6, p.dir === "front" ? skin : hair);
  R(-3, hy, 6, 2, hair); R(-4, hy + 1, 1, 3, hair); R(3, hy + 1, 1, 3, hair);
  if (L.style === 1) R(-3, hy - 1, 5, 1, hair);                   // volume
  if (L.style === 2 && p.dir === "back") R(-4, hy + 3, 1, 3, hair); // longer hair
  if (p.dir === "front") {
    R(-2, hy + 3, 1, 1, "#161a24"); R(1, hy + 3, 1, 1, "#161a24");
    if (p.asleep) { R(-2, hy + 3, 1, 1, shade(skin, -0.3)); R(1, hy + 3, 1, 1, shade(skin, -0.3)); }
    R(-1, hy + 5, 2, 1, shade(skin, -0.2));
    if (L.style === 0) R(-3, hy + 2, 1, 1, hair);
  } else { R(-3, hy + 2, 6, 1, shade(hair, 0.12)); R(-3, hy + 5, 6, 1, shade(hair, -0.25)); }
  // department accessories
  const acc = dimF(L.accent);
  if (L.dept === "development") { R(-4, hy + 2, 8, 1, "#1a1f2b"); R(-5, hy + 2, 1, 3, acc); R(4, hy + 2, 1, 3, acc); }            // headphones
  if (L.dept === "research" && p.dir === "front") { R(-3, hy + 3, 6, 1, "#8ea0bd"); }                                             // glasses
  if (L.dept === "design") { R(-4, hy - 1, 7, 2, acc); R(-1, hy - 2, 2, 1, acc); }                                               // beret
  if (L.dept === "operations") { R(-4, hy + 1, 1, 3, "#1a1f2b"); R(4, hy + 1, 1, 3, "#1a1f2b"); R(-4, hy, 8, 1, "#1a1f2b"); if (p.dir === "front") R(-3, hy + 5, 2, 1, acc); } // headset
  if (L.dept === "qa") { R(-4, hy - 1, 8, 2, acc); R(2, hy + 1, 3, 1, shade(acc, -0.3)); }                                         // cap
}

/* ---- status bubbles (pixel glyphs) ---- */
const G: Record<string, string[]> = {
  "!": ["..#..", "..#..", "..#..", ".....", "..#.."],
  z: ["#####", "...#.", "..#..", ".#...", "#####"],
  check: [".....", "....#", "#..#.", ".##..", "..#.."],
  x: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  hour: ["#####", ".###.", "..#..", ".#.#.", "#####"],
  swap: ["..#..", ".###.", ".....", ".###.", "..#.."],
  chat: ["#####", "#...#", "#.#.#", "#####", "..#.."],
};
export type BubbleKind = "!" | "z" | "check" | "x" | "hour" | "swap" | "chat" | "dots";
export function drawBubble(c: Ctx, x: number, y: number, kind: BubbleKind, color: string, t: number) {
  const w = 11, h = 9; const bx = Math.round(x - 5), by = Math.round(y - h);
  rect(c, bx + 1, by, w - 2, h, "#0a0e17"); rect(c, bx, by + 1, w, h - 2, "#0a0e17");
  rect(c, bx + 1, by + 1, w - 2, h - 2, "#f4f7fd"); rect(c, bx + 1, by + 1, w - 2, 1, "#ffffff");
  rect(c, bx + 4, by + h, 3, 1, "#0a0e17"); rect(c, bx + 5, by + h - 1, 1, 1, "#f4f7fd");
  if (kind === "dots") { for (let i = 0; i < 3; i++) { const up = Math.floor(t * 4 + i) % 3 === 0 ? 1 : 0; px(c, bx + 3 + i * 2, by + 4 - up, color); px(c, bx + 3 + i * 2, by + 5 - up, color); } return; }
  const g = G[kind]; for (let r = 0; r < 5; r++) for (let q = 0; q < 5; q++) if (g[r][q] === "#") px(c, bx + 3 + q, by + 2 + r, color);
}
export { hash };
