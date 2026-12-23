/** Deep space behind the office: drawn once per size, at the office's own pixel scale, so the stars are the same "pixels"
 *  as the building. Seeded: the same size always gives the same sky (no flicker on re-render). Motion (a slow drift) lives in CSS. */

const STAR_COLORS = ["#ffffff", "#d6e6ff", "#ffe4b8", "#a9e3ec"]; // white, blue-white, lamp-warm, screen-cool

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** w, h: size in art pixels. */
export function drawSpace(c: CanvasRenderingContext2D, w: number, h: number) {
  const r = rng(7);
  c.imageSmoothingEnabled = false;

  // the void, a little lighter towards the middle where the office floats
  const base = c.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, Math.max(w, h) * 0.75);
  base.addColorStop(0, "#111a2b"); base.addColorStop(0.55, "#0a0f1a"); base.addColorStop(1, "#05070c");
  c.fillStyle = base; c.fillRect(0, 0, w, h);

  // two faint nebulae in the app's own lights: monitor cyan and desk-lamp amber
  for (const [x, y, rad, col] of [[0.18, 0.78, 0.55, "rgba(92,200,215,0.07)"], [0.86, 0.2, 0.45, "rgba(240,169,72,0.05)"]] as const) {
    const g = c.createRadialGradient(w * x, h * y, 0, w * x, h * y, Math.max(w, h) * rad);
    g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }

  // stars: mostly single dim pixels, a few bright ones with a pixel glint
  const n = Math.round((w * h) / 170);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * w), y = Math.floor(r() * h);
    const bright = r() < 0.035;
    c.globalAlpha = bright ? 0.95 : 0.25 + r() * 0.55;
    c.fillStyle = STAR_COLORS[Math.floor(r() * STAR_COLORS.length)];
    c.fillRect(x, y, 1, 1);
    if (bright) { c.globalAlpha = 0.45; c.fillRect(x - 1, y, 1, 1); c.fillRect(x + 1, y, 1, 1); c.fillRect(x, y - 1, 1, 1); c.fillRect(x, y + 1, 1, 1); }
  }
  c.globalAlpha = 1;

  // one small, far-off ringed planet, top right; skipped when there is no room for it
  if (w < 160 || h < 90) return;
  const px = Math.round(w * 0.86), py = Math.round(h * 0.17), pr = Math.max(5, Math.round(Math.min(w, h) * 0.045));
  const ring = (front: boolean) => {
    for (let a = 0; a < Math.PI * 2; a += 0.02) {
      const rx = Math.round(px + Math.cos(a) * pr * 1.9), ry = Math.round(py + Math.sin(a) * pr * 0.45);
      if ((Math.sin(a) > 0) !== front) continue;
      c.fillStyle = "#8a7a63"; c.fillRect(rx, ry, 1, 1);
    }
  };
  ring(false);
  for (let yy = -pr; yy <= pr; yy++) for (let xx = -pr; xx <= pr; xx++) {
    if (xx * xx + yy * yy > pr * pr) continue;
    const lit = (xx + yy) / (pr * 1.4);                    // light from the top left
    const dither = (xx + yy) & 1;                           // a pixel-art terminator instead of a smooth gradient
    c.fillStyle = lit < -0.25 ? "#3c4a63" : lit < 0.25 ? (dither ? "#2c374b" : "#3c4a63") : lit < 0.6 ? "#232c3d" : (dither ? "#1a2130" : "#232c3d");
    c.fillRect(px + xx, py + yy, 1, 1);
  }
  ring(true);
}
