import { useEffect, useRef, useState, type PointerEvent as PE } from "react";
import { Icon } from "../../ui/icons";
import { Err } from "../../ui/kit";
import DocBar from "../DocBar";
import { saveBlob, useMedia, type Media } from "../media";
import * as E from "./engine";
import { usePhoto, type Tool } from "./engine";
import { BLENDS, corners, cropRect, dragRect, layer, matrix, toLocal, type Blend, type Layer, type Rect, type ShapeP } from "./model";
import { NEUTRAL, isNeutral, type Adj, type FilterId } from "./pixels";

const I = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const TOOLS: [Tool, string, string, string][] = [
  ["move", "Taşı ve ölçekle", "V", "M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3"],
  ["rect", "Dikdörtgen seçim", "M", "M4 8V4h4M12 4h0M16 4h4v4M20 12h0M20 16v4h-4M12 20h0M8 20H4v-4M4 12h0"], ["ellipse", "Elips seçim", "O", "M12 4h0M17 5.300h0M20 9h0M21 13h0M18 18h0M13 20h0M8 19h0M4 15h0M3.500 10h0M7 5.500h0"],
  ["lasso", "Kement", "L", "M6 15c-3-2-4-6-1-8.500C8 4 15 4 18.500 7s2.500 8-2 9-8 0-9-1.500 1-3 2.500-1.500-1 5-3.500 7.500"], ["wand", "Sihirli değnek", "W", "m4 20 10-10M14 4v3M14 13v0M18.500 8.500h-3M17.500 5l-2 2M18 13l-2-2"],
  ["crop", "Kırp", "C", "M6 2v16h16M2 6h16v16"], ["brush", "Fırça", "B", "M20 4 10 14M9 13c-3 0-3.500 2.500-4 5-.2 1-1 1.500-2 2 5 1 9.500 0 9.500-4 0-1.500-1.500-3-3.500-3Z"], ["eraser", "Silgi", "E", "m7 20-4-4 11-11 6 6-9 9H7ZM9 10l6 6M11 20h10"],
  ["clone", "Klonlama (Alt ile kaynak seçin)", "S", "M9 11V7a3 3 0 1 1 6 0v4l2 3H7l2-3ZM5 14h14v4H5zM5 21h14"], ["bucket", "Kova", "K", "m5 11 7-7 8 8-7 7a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3ZM5 12h14M21 16v4"], ["gradient", "Renk geçişi", "G", "M4 5h16v14H4zM8 5v14M12 5v14M15 9h0M15 13h0M18 7h0M18 11h0M18 15h0"],
  ["picker", "Renk seç", "I", "m14 6 4 4M12 8l4 4-8 8H4v-4l8-8ZM15 5a2.500 2.500 0 0 1 4 4"], ["text", "Metin", "T", "M5 7V4h14v3M12 4v16M9 20h6"], ["shape", "Şekil", "U", "M4 4h10v10H4zM15 10a6 6 0 1 1-5 5"], ["hand", "Kaydır (Boşluk)", "H", "M8 12V5.500a1.500 1.500 0 0 1 3 0V11m0-6.500a1.500 1.500 0 0 1 3 0V11m0-4.500a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6c-3 0-4-1.500-7-6.500-1-2 1-3 2-1.500l2 2"],
];
const ADJ: [keyof Adj, string, number, number][] = [["brightness", "Parlaklık", -100, 100], ["contrast", "Kontrast", -100, 100], ["gamma", "Orta tonlar", -100, 100], ["saturation", "Doygunluk", -100, 100], ["warmth", "Sıcaklık", -100, 100], ["hue", "Ton", -180, 180], ["blur", "Bulanıklık", 0, 100]];
const FILTERS: [FilterId, string][] = [["auto", "Otomatik düzelt"], ["sharpen", "Keskinleştir"], ["blur", "Bulanıklaştır"], ["bw", "Siyah beyaz"], ["sepia", "Sepya"], ["invert", "Ters çevir"], ["vignette", "Vinyet"], ["pixelate", "Pikselleştir"], ["noise", "Gren"]];
const RATIOS: [number, string][] = [[0, "Serbest"], [1, "1:1"], [4 / 5, "4:5"], [9 / 16, "9:16"], [16 / 9, "16:9"], [4 / 3, "4:3"]];
const PAINT: Tool[] = ["brush", "eraser", "clone"]; const SELECT: Tool[] = ["rect", "ellipse", "lasso", "wand"];

const Range = ({ label, v, min, max, step = 1, set, unit = "", reset }: { label: string; v: number; min: number; max: number; step?: number; set: (n: number) => void; unit?: string; reset?: number }) => <label className="fld rng"><span>{label}<output onDoubleClick={() => reset !== undefined && set(reset)}>{Math.round(v * 100) / 100}{unit}</output></span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(+e.target.value)} onDoubleClick={() => reset !== undefined && set(reset)} /></label>;

/* ---- picture area ---- */
type Drag = { kind: "pan" | "stroke" | "marquee" | "lasso" | "move" | "scale" | "rot" | "crop" | "shape" | "grad"; x: number; y: number; cx: number; cy: number; l?: Layer; stroke?: E.Stroke; pts?: { x: number; y: number }[]; mode?: "new" | "add" | "sub"; now?: { x: number; y: number; shift: boolean } };

function Stage({ cropBox, setCrop }: { cropBox: Rect | null; setCrop: (r: Rect | null) => void }) {
  const box = useRef<HTMLDivElement>(null); const cv = useRef<HTMLCanvasElement>(null); const drag = useRef<Drag | null>(null); const mouse = useRef<{ x: number; y: number } | null>(null); const from = useRef<{ x: number; y: number } | null>(null); const shift = useRef<{ x: number; y: number } | null>(null);
  const comp = useRef<{ rev: number; c: HTMLCanvasElement } | null>(null); const space = useRef(false); const raf = useRef(0); const crop = useRef(cropBox); crop.current = cropBox;
  const tool = usePhoto((s) => s.tool); const has = usePhoto((s) => !!s.doc);

  const draw = () => {
    raf.current = 0; const c = cv.current, b = box.current; const s = usePhoto.getState(); const d = s.doc; if (!c || !b || !d) return; const r = Math.min(2, devicePixelRatio || 1); const W = b.clientWidth, H = b.clientHeight; if (!W || !H) return;
    if (!s.fitted) { const z = Math.min(1, (W - 48) / d.w, (H - 48) / d.h); usePhoto.setState({ fitted: true, zoom: z, px: (W - d.w * z) / 2, py: (H - d.h * z) / 2 }); return; }
    if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
    if (comp.current?.rev !== s.rev || comp.current.c.width !== d.w || comp.current.c.height !== d.h) comp.current = { rev: s.rev, c: E.compose(d, comp.current && comp.current.c.width === d.w && comp.current.c.height === d.h ? comp.current.c : undefined) };
    const x = E.g2(c); const { zoom: z, px, py } = s; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H);
    x.save(); x.beginPath(); x.rect(px, py, d.w * z, d.h * z); x.clip(); x.fillStyle = "#d9ddd9"; x.fillRect(0, 0, W, H); x.fillStyle = "#b9bfb9"; const x0 = Math.max(0, px), y0 = Math.max(0, py), x1 = Math.min(W, px + d.w * z), y1 = Math.min(H, py + d.h * z); for (let j = Math.floor(y0 / 10); j * 10 < y1; j++) for (let i = Math.floor(x0 / 10); i * 10 < x1; i++) if ((i + j) % 2) x.fillRect(i * 10, j * 10, 10, 10); x.restore();
    x.imageSmoothingEnabled = z < 3; x.imageSmoothingQuality = "high"; x.drawImage(comp.current.c, px, py, d.w * z, d.h * z);
    const two = (path: () => void, dash?: number) => { x.lineWidth = 1; x.setLineDash([]); x.strokeStyle = "rgba(0,0,0,0.8)"; x.beginPath(); path(); x.stroke(); x.setLineDash([5, 4]); x.lineDashOffset = dash ?? 0; x.strokeStyle = "#fff"; x.beginPath(); path(); x.stroke(); x.setLineDash([]); };
    let again = false; const tick = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : -(performance.now() / 60) % 9;
    if (d.sel) { const a = E.ants(d.sel); x.save(); x.translate(px, py); x.scale(z / a.k, z / a.k); x.lineWidth = a.k / z; x.strokeStyle = "rgba(0,0,0,0.85)"; x.stroke(a.path); x.setLineDash([(5 * a.k) / z, (4 * a.k) / z]); x.lineDashOffset = (tick * a.k) / z; x.strokeStyle = "#fff"; x.stroke(a.path); x.restore(); again = tick !== 0; }
    const g = drag.current; const S = (q: { x: number; y: number }) => ({ x: q.x * z + px, y: q.y * z + py });
    if (g?.now) { const n = g.now; if (g.kind === "marquee" || g.kind === "shape") { const q = dragRect(g.x, g.y, n.x, n.y, n.shift ? 1 : 0); const p = S(q); two(() => ((g.kind === "marquee" ? s.tool : s.shape) === "ellipse" ? x.ellipse(p.x + (q.w * z) / 2, p.y + (q.h * z) / 2, (q.w * z) / 2, (q.h * z) / 2, 0, 0, 7) : g.kind === "shape" && s.shape !== "rect" ? (x.moveTo(S(g).x, S(g).y), x.lineTo(S(n).x, S(n).y)) : x.rect(p.x, p.y, q.w * z, q.h * z))); } if (g.kind === "grad") two(() => { x.moveTo(S(g).x, S(g).y); x.lineTo(S(n).x, S(n).y); }); if (g.kind === "lasso") two(() => g.pts!.forEach((q, i) => (i ? x.lineTo(S(q).x, S(q).y) : x.moveTo(S(q).x, S(q).y)))); }
    if (s.tool === "crop" && crop.current) { const q = crop.current; const p = S(q); x.fillStyle = "rgba(0,0,0,0.6)"; x.beginPath(); x.rect(0, 0, W, H); x.rect(p.x, p.y, q.w * z, q.h * z); x.fill("evenodd"); two(() => x.rect(p.x, p.y, q.w * z, q.h * z)); x.strokeStyle = "rgba(255,255,255,0.35)"; x.beginPath(); for (const k of [1 / 3, 2 / 3]) { x.moveTo(p.x + q.w * z * k, p.y); x.lineTo(p.x + q.w * z * k, p.y + q.h * z); x.moveTo(p.x, p.y + q.h * z * k); x.lineTo(p.x + q.w * z, p.y + q.h * z * k); } x.stroke(); }
    const l = E.active(d); if (s.tool === "move" && l?.visible) { const q = corners(l).map(S); two(() => q.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y), i === 3 && x.closePath()))); const h = rotHandle(l, S); x.fillStyle = "#77dd77"; x.strokeStyle = "#0a140a"; for (const p of q) { x.fillRect(p.x - 4, p.y - 4, 8, 8); x.strokeRect(p.x - 4, p.y - 4, 8, 8); } x.beginPath(); x.arc(h.x, h.y, 5, 0, 7); x.fill(); x.stroke(); }
    const m = mouse.current; if (m && PAINT.includes(s.tool)) { const p = S(m); x.lineWidth = 1; x.strokeStyle = "rgba(0,0,0,0.8)"; x.beginPath(); x.arc(p.x, p.y, Math.max(1, (s.size * z) / 2), 0, 7); x.stroke(); x.strokeStyle = "#fff"; x.beginPath(); x.arc(p.x, p.y, Math.max(1, (s.size * z) / 2) + 1, 0, 7); x.stroke(); const o = s.tool === "clone" && (shift.current ? { x: m.x - shift.current.x, y: m.y - shift.current.y } : from.current); if (o) { const q = S(o); two(() => { x.moveTo(q.x - 7, q.y); x.lineTo(q.x + 7, q.y); x.moveTo(q.x, q.y - 7); x.lineTo(q.x, q.y + 7); }); } }
    if (again) ask();
  };
  const ask = () => { if (!raf.current) raf.current = requestAnimationFrame(draw); };
  useEffect(() => { const un = usePhoto.subscribe(ask); const ro = new ResizeObserver(() => { if (usePhoto.getState().auto) usePhoto.setState({ fitted: false }); ask(); }); if (box.current) ro.observe(box.current); ask(); return () => { un(); ro.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0; }; }, [has]);
  useEffect(ask, [cropBox]);
  const rotHandle = (l: Layer, S: (q: { x: number; y: number }) => { x: number; y: number }) => { const q = corners(l).map(S); const c = S(l); const t = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 }; const n = Math.hypot(t.x - c.x, t.y - c.y) || 1; return { x: t.x + ((t.x - c.x) / n) * 22, y: t.y + ((t.y - c.y) / n) * 22 }; };
  const at = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); const s = usePhoto.getState(); return { cx: e.clientX - r.left, cy: e.clientY - r.top, x: (e.clientX - r.left - s.px) / s.zoom, y: (e.clientY - r.top - s.py) / s.zoom }; };
  const zoomAt = (k: number, cx: number, cy: number) => { const s = usePhoto.getState(); const z = Math.min(32, Math.max(0.02, s.zoom * k)); s.set({ auto: false, zoom: z, px: cx - ((cx - s.px) * z) / s.zoom, py: cy - ((cy - s.py) * z) / s.zoom }); };
  useEffect(() => { const c = cv.current; if (!c) return; const wheel = (e: WheelEvent) => { e.preventDefault(); const p = at(e); if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY / 200), p.cx, p.cy); else { const s = usePhoto.getState(); s.set({ auto: false, px: s.px - e.deltaX, py: s.py - e.deltaY }); } }; c.addEventListener("wheel", wheel, { passive: false }); return () => c.removeEventListener("wheel", wheel); }, [has]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === "Space") space.current = e.type === "keydown"; }; addEventListener("keydown", k); addEventListener("keyup", k); return () => { removeEventListener("keydown", k); removeEventListener("keyup", k); }; }, []);

  const down = (e: PE) => {
    const s = usePhoto.getState(); const d = s.doc; if (!d || drag.current) return; const p = at(e); cv.current!.setPointerCapture(e.pointerId); const l = E.active(d)!; const g = (kind: Drag["kind"], more: Partial<Drag> = {}) => { drag.current = { kind, ...p, ...more }; };
    if (e.button === 1 || space.current || s.tool === "hand") return g("pan"); if (e.button !== 0) return; const mode = e.shiftKey ? "add" : e.altKey ? "sub" : "new";
    if (PAINT.includes(s.tool)) {
      if (s.tool === "clone" && e.altKey) { from.current = { x: p.x, y: p.y }; shift.current = null; return s.set({ msg: "Kaynak seçildi; şimdi boyayın." }); } if (s.tool === "clone" && !from.current) return s.set({ msg: "Önce Alt tuşuna basıp kopyalanacak yere tıklayın." }); if (!l.visible) return s.set({ msg: "Gizli katmana boyanamaz." });
      if (s.tool === "clone" && !shift.current) shift.current = { x: p.x - from.current!.x, y: p.y - from.current!.y }; const sh = shift.current; const st = new E.Stroke(d, l, s.tool as "brush", s.tool === "clone" ? { x: p.x - sh!.x, y: p.y - sh!.y } : undefined, s.tool === "clone" ? p : undefined); st.to(p.x, p.y); return g("stroke", { stroke: st });
    }
    switch (s.tool) {
      case "rect": case "ellipse": return g("marquee", { mode }); case "lasso": return g("lasso", { mode, pts: [p] }); case "wand": return E.wandAt(p.x, p.y, mode); case "bucket": return E.bucketAt(p.x, p.y); case "picker": return E.pick(p.x, p.y); case "gradient": return g("grad"); case "shape": return g("shape"); case "crop": return g("crop");
      case "text": { const t = { text: "Metin", font: E.FONTS[0], size: Math.max(12, Math.round(d.h / 12)), color: s.color, bold: true, italic: false, align: "center" as const, stroke: 0, strokeColor: "#000000" }; E.addLayer(layer(E.drawText(t), "Metin", p.x, p.y, { text: t })); return s.set({ tool: "move" }); }
      case "move": { const S = (q: { x: number; y: number }) => ({ x: q.x * s.zoom + s.px, y: q.y * s.zoom + s.py }); const near = (q: { x: number; y: number }) => Math.hypot(q.x - p.cx, q.y - p.cy) < 11; if (near(rotHandle(l, S))) return g("rot", { l }); if (corners(l).map(S).some(near)) return g("scale", { l });
        const hit = [...d.layers].reverse().find((q) => { if (!q.visible) return false; const o = toLocal(q, p.x, p.y); return o.x >= 0 && o.y >= 0 && o.x < q.c.width && o.y < q.c.height && E.g2(q.c).getImageData(o.x, o.y, 1, 1).data[3] > 10; }); if (hit && hit.id !== l.id) s.set({ doc: { ...d, active: hit.id }, target: "layer" }); return g("move", { l: hit ?? l }); }
    }
  };
  const move = (e: PE) => {
    const p = at(e); mouse.current = p; const g = drag.current; const s = usePhoto.getState(); if (!g) { if (PAINT.includes(s.tool)) ask(); return; } const live = (q: Partial<Layer>) => s.set({ rev: s.rev + 1, doc: { ...s.doc!, layers: s.doc!.layers.map((x) => (x.id === g.l!.id ? { ...x, ...q } : x)) } }); g.now = { x: p.x, y: p.y, shift: e.shiftKey };
    if (g.kind === "pan") { s.set({ auto: false, px: s.px + p.cx - g.cx, py: s.py + p.cy - g.cy }); g.cx = p.cx; g.cy = p.cy; }
    else if (g.kind === "stroke") for (const q of e.nativeEvent.getCoalescedEvents?.().length ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent]) { const o = at(q); g.stroke!.to(o.x, o.y); }
    else if (g.kind === "lasso") g.pts!.push(p); else if (g.kind === "crop") setCrop(dragRect(g.x, g.y, p.x, p.y, s.ratio)); else if (g.kind === "move") { let dx = p.x - g.x, dy = p.y - g.y; if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0); live({ x: g.l!.x + dx, y: g.l!.y + dy }); }
    else if (g.kind === "scale") live({ scale: Math.max(0.01, (g.l!.scale * Math.hypot(p.x - g.l!.x, p.y - g.l!.y)) / (Math.hypot(g.x - g.l!.x, g.y - g.l!.y) || 1)) }); else if (g.kind === "rot") { let a = (Math.atan2(p.y - g.l!.y, p.x - g.l!.x) * 180) / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15; live({ rot: g.l!.flipY ? a : a }); } ask();
  };
  const up = () => {
    const g = drag.current; drag.current = null; if (!g) return; const s = usePhoto.getState(); const d = s.doc!; const n = g.now;
    if (g.kind === "stroke") g.stroke!.end();
    else if (["move", "scale", "rot"].includes(g.kind)) { if (n) { const before = { ...d, layers: d.layers.map((l) => (l.id === g.l!.id ? g.l! : l)) }; s.set({ doc: before }); s.commit(d); } }
    else if (g.kind === "marquee") { const q = n && dragRect(g.x, g.y, n.x, n.y, n.shift && g.mode === "new" ? 1 : 0); if (!q || q.w < 1 || q.h < 1) { if (g.mode === "new" && d.sel) E.setSel(null); } else E.select((x) => { if (s.tool === "rect") x.fillRect(Math.round(q.x), Math.round(q.y), Math.round(q.w), Math.round(q.h)); else { x.beginPath(); x.ellipse(q.x + q.w / 2, q.y + q.h / 2, q.w / 2, q.h / 2, 0, 0, 7); x.fill(); } }, g.mode!); }
    else if (g.kind === "lasso") { if (g.pts!.length > 2) E.select((x) => { x.beginPath(); g.pts!.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); x.fill(); }, g.mode!); else if (d.sel) E.setSel(null); }
    else if (g.kind === "grad" && n && Math.hypot(n.x - g.x, n.y - g.y) > 2) E.gradientAt(g.x, g.y, n.x, n.y, n.shift);
    else if (g.kind === "crop") { const r = cropBox && cropRect(cropBox, d.w, d.h); setCrop(r); }
    else if (g.kind === "shape" && n) { const q = dragRect(g.x, g.y, n.x, n.y, n.shift ? 1 : 0); if (q.w + q.h > 4) { const back = n.x < g.x, upw = n.y < g.y; const t: ShapeP = { shape: s.shape, w: q.w, h: q.h, fill: s.color, stroke: s.bg, strokeW: s.shape === "line" || s.shape === "arrow" ? Math.max(3, Math.round(d.w / 160)) : 0, radius: 0, flip: back !== upw, back }; E.addLayer(layer(E.drawShape(t), { rect: "Dikdörtgen", ellipse: "Elips", line: "Çizgi", arrow: "Ok" }[s.shape], q.x + q.w / 2, q.y + q.h / 2, { shape: t })); s.set({ tool: "move" }); } }
    ask();
  };
  return <div ref={box} className={`pstage t-${tool}`}><canvas ref={cv} aria-label="Görsel çalışma alanı" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { mouse.current = null; ask(); }} /><div className="pzoom"><button className="sbtn" onClick={() => zoomAt(0.8, box.current!.clientWidth / 2, box.current!.clientHeight / 2)} aria-label="Uzaklaş">−</button><Zoom /><button className="sbtn" onClick={() => zoomAt(1.25, box.current!.clientWidth / 2, box.current!.clientHeight / 2)} aria-label="Yakınlaş">+</button><button className="sbtn" onClick={() => usePhoto.setState({ fitted: false, auto: true })}>Sığdır</button></div></div>;
}
const Zoom = () => <output>{Math.round(usePhoto((s) => s.zoom) * 100)}%</output>;

/* ---- panels ---- */
function Options({ cropBox, setCrop }: { cropBox: Rect | null; setCrop: (r: Rect | null) => void }) {
  const s = usePhoto(); const d = s.doc!; const t = s.tool; const l = E.active(d);
  return (
    <div className="popts">
      <span className="swatches"><input type="color" aria-label="Ön renk" title="Ön renk" value={s.color} onChange={(e) => s.set({ color: e.target.value })} /><input type="color" aria-label="Arka renk" title="Arka renk" value={s.bg} onChange={(e) => s.set({ bg: e.target.value })} /><button className="sbtn" title="Renkleri değiştir (X)" aria-label="Renkleri değiştir" onClick={() => s.set({ color: s.bg, bg: s.color })}>⇄</button></span>
      {PAINT.includes(t) && <><Range label="Boyut" v={s.size} min={1} max={400} set={(size) => s.set({ size })} unit=" px" /><Range label="Sertlik" v={s.hard} min={0} max={100} set={(hard) => s.set({ hard })} /><Range label="Opaklık" v={s.flow} min={1} max={100} set={(flow) => s.set({ flow })} unit="%" /></>}
      {(t === "wand" || t === "bucket") && <><Range label="Tolerans" v={s.tol} min={0} max={100} set={(tol) => s.set({ tol })} /><label className="chk"><input type="checkbox" checked={s.contiguous} onChange={(e) => s.set({ contiguous: e.target.checked })} />Yalnızca bitişik</label></>}
      {SELECT.includes(t) && <><Range label="Yumuşatma" v={s.feather} min={0} max={100} set={(feather) => s.set({ feather })} unit=" px" /><span className="tip">Shift ekler, Alt çıkarır</span></>}
      {d.sel && (SELECT.includes(t) || t === "move") && <><button className="sbtn" onClick={() => E.setSel(null)}>Seçimi kaldır</button><button className="sbtn" onClick={E.invertSel}>Ters seç</button><button className="sbtn" onClick={E.liftSel}>Yeni katmana al</button><button className="sbtn" onClick={E.clearSel}>İçini sil</button><button className="sbtn" onClick={() => E.fill(s.color)}>Doldur</button></>}
      {t === "crop" && <><div className="seg small">{RATIOS.map(([r, n]) => <button key={n} className={s.ratio === r ? "on" : ""} onClick={() => { s.set({ ratio: r }); if (r) { const w = Math.min(d.w, d.h * r); setCrop({ x: (d.w - w) / 2, y: (d.h - w / r) / 2, w, h: w / r }); } }}>{n}</button>)}</div>{cropBox ? <><span className="tip">{Math.round(cropBox.w)} × {Math.round(cropBox.h)}</span><button className="sbtn go" onClick={() => { E.crop(cropBox); setCrop(null); s.set({ tool: "move" }); }}>Kırp</button></> : <span className="tip">Görselin üzerinde sürükleyin</span>}</>}
      {t === "shape" && <div className="seg small">{([["rect", "Dikdörtgen"], ["ellipse", "Elips"], ["line", "Çizgi"], ["arrow", "Ok"]] as const).map(([k, n]) => <button key={k} className={s.shape === k ? "on" : ""} onClick={() => s.set({ shape: k })}>{n}</button>)}</div>}
      {t === "gradient" && <span className="tip">Sürükleyin: ön renkten arka renge; Shift ile saydama</span>}{t === "text" && <span className="tip">Yazının yerini tıklayın</span>}{t === "picker" && <span className="tip">Renk almak için tıklayın</span>}
      {t === "move" && l && !d.sel && <><button className="sbtn" onClick={() => E.patch(l.id, { flipX: !l.flipX, rot: -l.rot })}>Yatay çevir</button><button className="sbtn" onClick={() => E.patch(l.id, { flipY: !l.flipY, rot: -l.rot })}>Dikey çevir</button><button className="sbtn" onClick={E.turn}>90° döndür</button><Size /></>}
    </div>
  );
}
function Size() { const d = usePhoto((s) => s.doc!); const [w, setW] = useState(String(d.w)); useEffect(() => setW(String(d.w)), [d.w]); return <label className="chk">Genişlik <input className="num" inputMode="numeric" value={w} onChange={(e) => setW(e.target.value)} onKeyDown={(e) => e.key === "Enter" && E.resize(+w)} onBlur={() => +w !== d.w && (+w ? E.resize(+w) : setW(String(d.w)))} /> × {d.h} px</label>; }

function Thumb({ l }: { l: Layer }) { const r = useRef<HTMLCanvasElement>(null); useEffect(() => { const c = r.current!; const x = E.g2(c); const k = Math.min(36 / l.c.width, 36 / l.c.height); x.clearRect(0, 0, 36, 36); x.drawImage(l.c, (36 - l.c.width * k) / 2, (36 - l.c.height * k) / 2, l.c.width * k, l.c.height * k); }, [l.c, l.v]); return <canvas ref={r} width={36} height={36} />; }

function Panel() {
  const s = usePhoto(); const d = s.doc!; const l = E.active(d)!; const [tab, setTab] = useState<"layers" | "adjust" | "filters">("layers"); const [amt, setAmt] = useState(50); const [edit, setEdit] = useState<string | null>(null);
  const set = (p: Partial<Layer>, k?: string) => E.patch(l.id, p, k);
  return (
    <aside className="insp pinsp">
      <div className="seg small" role="tablist">{([["layers", "Katmanlar"], ["adjust", "Ayarlar"], ["filters", "Filtreler"]] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{n}</button>)}</div>
      {tab === "layers" && <>
        <div className="two"><label className="fld"><span>Karışım</span><select value={l.blend} onChange={(e) => set({ blend: e.target.value as Blend })}>{BLENDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><Range label="Opaklık" v={Math.round(l.opacity * 100)} min={0} max={100} set={(v) => set({ opacity: v / 100 }, "op")} unit="%" /></div>
        <div className="layers">{[...d.layers].reverse().map((x) => <div key={x.id} className={"lay" + (x.id === l.id ? " on" : "")}>
          <button className="eye" aria-label={x.visible ? `${x.name} gizle` : `${x.name} göster`} aria-pressed={x.visible} onClick={() => E.patch(x.id, { visible: !x.visible })}><I d={x.visible ? "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z" : "M4 4l16 16M9 6a9 9 0 0 1 12.500 6 14 14 0 0 1-3 3.500M6 8a14 14 0 0 0-3.500 4S6 18.500 12 18.500a9 9 0 0 0 3-.5"} /></button>
          <button className="lname" onClick={() => s.set({ doc: { ...d, active: x.id }, target: "layer" })} onDoubleClick={() => setEdit(x.id)}><Thumb l={x} />{edit === x.id ? <input autoFocus defaultValue={x.name} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { setEdit(null); if (e.target.value.trim()) E.patch(x.id, { name: e.target.value.trim() }); }} /> : <span>{x.name}</span>}</button>
          {x.mask && <button className={"mk" + (x.id === l.id && s.target === "mask" ? " on" : "")} title="Maskeyi düzenle" onClick={() => s.set({ doc: { ...d, active: x.id }, target: x.id === l.id && s.target === "mask" ? "layer" : "mask" })}>Maske</button>}
        </div>)}</div>
        <div className="row2"><button className="sbtn" onClick={E.blank}>Yeni</button><button className="sbtn" onClick={E.duplicate}>Çoğalt</button><button className="sbtn" aria-label="Katmanı yukarı al" onClick={() => E.reorder(1)}>↑</button><button className="sbtn" aria-label="Katmanı aşağı al" onClick={() => E.reorder(-1)}>↓</button><button className="sbtn" onClick={E.mergeDown}>Alttakiyle birleştir</button><button className="sbtn" onClick={E.flatten}>Tümünü birleştir</button><button className="sbtn bad" onClick={() => E.removeLayer(l.id)}>Sil</button></div>
        <div className="row2">{l.mask ? <><button className="sbtn" onClick={() => E.dropMask(true)}>Maskeyi uygula</button><button className="sbtn" onClick={() => E.dropMask(false)}>Maskeyi sil</button></> : <button className="sbtn" onClick={E.addMask}>{d.sel ? "Seçimden maske yap" : "Maske ekle"}</button>}</div>
        {s.target === "mask" && l.mask && <p className="hint">Maske açık: fırça gizler, silgi geri getirir.</p>}
        {l.text && <div className="grp"><h3>Metin</h3><textarea aria-label="Metin" rows={3} value={l.text.text} onChange={(e) => E.setText(l.id, { ...l.text!, text: e.target.value })} />
          <div className="two"><label className="fld"><span>Yazı tipi</span><select value={l.text.font} onChange={(e) => E.setText(l.id, { ...l.text!, font: e.target.value })}>{E.FONTS.map((f) => <option key={f} value={f}>{f.replace(" Variable", "")}</option>)}</select></label><label className="fld"><span>Renk</span><input type="color" value={l.text.color} onChange={(e) => E.setText(l.id, { ...l.text!, color: e.target.value })} /></label></div>
          <Range label="Boyut" v={l.text.size} min={8} max={600} set={(size) => E.setText(l.id, { ...l.text!, size })} unit=" px" />
          <div className="two"><Range label="Dış çizgi" v={l.text.stroke} min={0} max={40} set={(stroke) => E.setText(l.id, { ...l.text!, stroke })} /><label className="fld"><span>Çizgi rengi</span><input type="color" value={l.text.strokeColor} onChange={(e) => E.setText(l.id, { ...l.text!, strokeColor: e.target.value })} /></label></div>
          <div className="row2"><button className={"sbtn" + (l.text.bold ? " on" : "")} aria-pressed={l.text.bold} onClick={() => E.setText(l.id, { ...l.text!, bold: !l.text!.bold })}><b>K</b></button><button className={"sbtn" + (l.text.italic ? " on" : "")} aria-pressed={l.text.italic} onClick={() => E.setText(l.id, { ...l.text!, italic: !l.text!.italic })}><i>T</i></button>{([["left", "Sola"], ["center", "Ortala"], ["right", "Sağa"]] as const).map(([a, n]) => <button key={a} className={"sbtn" + (l.text!.align === a ? " on" : "")} onClick={() => E.setText(l.id, { ...l.text!, align: a })}>{n}</button>)}</div></div>}
        {l.shape && <div className="grp"><h3>Şekil</h3><div className="two"><label className="fld"><span>Renk</span><input type="color" value={l.shape.fill} onChange={(e) => E.setShape(l.id, { ...l.shape!, fill: e.target.value })} /></label><label className="fld"><span>Çizgi rengi</span><input type="color" value={l.shape.stroke} onChange={(e) => E.setShape(l.id, { ...l.shape!, stroke: e.target.value })} /></label></div><Range label="Çizgi kalınlığı" v={l.shape.strokeW} min={l.shape.shape === "line" || l.shape.shape === "arrow" ? 1 : 0} max={80} set={(strokeW) => E.setShape(l.id, { ...l.shape!, strokeW })} />{l.shape.shape === "rect" && <Range label="Köşe yuvarlaklığı" v={l.shape.radius} min={0} max={Math.round(Math.min(l.shape.w, l.shape.h) / 2)} set={(radius) => E.setShape(l.id, { ...l.shape!, radius })} />}</div>}
      </>}
      {tab === "adjust" && <><p className="hint">"{l.name}" katmanına uygulanır; pikseller değişmez, istediğiniz an geri alabilirsiniz.</p>{ADJ.map(([k, n, a, b]) => <Range key={k} label={n} v={l.adj[k]} min={a} max={b} reset={0} set={(v) => E.bakeAdj(l.id, { ...l.adj, [k]: v })} />)}<button className="sbtn" disabled={isNeutral(l.adj)} onClick={() => E.patch(l.id, { adj: { ...NEUTRAL } })}>Sıfırla</button></>}
      {tab === "filters" && <><p className="hint">{d.sel ? "Yalnızca seçili alana uygulanır." : `"${l.name}" katmanının tamamına uygulanır.`}</p><Range label="Güç" v={amt} min={1} max={100} set={setAmt} /><div className="two">{FILTERS.map(([k, n]) => <button key={k} className="sbtn" onClick={() => E.runFilter(k, amt)}>{n}</button>)}</div></>}
    </aside>
  );
}

function Export({ close, toMontage }: { close: () => void; toMontage?: (m: Media) => void | Promise<void> }) {
  const s = usePhoto(); const [type, setType] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png"); const [qual, setQ] = useState(92); const [scale, setScale] = useState(1); const [busy, setBusy] = useState(false); const d = s.doc!;
  const run = (f: () => Promise<unknown>, ok: string) => { setBusy(true); f().then(() => { s.set({ msg: ok }); close(); }).catch((e) => s.set({ msg: e.message })).finally(() => setBusy(false)); };
  return <div className="drop-menu right pad" onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") close(); }}>
    <div className="seg small">{([["image/png", "PNG"], ["image/jpeg", "JPG"], ["image/webp", "WebP"]] as const).map(([k, n]) => <button key={k} className={type === k ? "on" : ""} onClick={() => setType(k)}>{n}</button>)}</div>
    {type !== "image/png" && <Range label="Kalite" v={qual} min={10} max={100} set={setQ} />}<div className="seg small">{[0.5, 1, 2].map((k) => <button key={k} className={scale === k ? "on" : ""} disabled={d.w * d.h * k * k > 80e6} onClick={() => setScale(k)}>{Math.round(d.w * k)} × {Math.round(d.h * k)}</button>)}</div>
    <button className="sbtn go" disabled={busy} onClick={() => run(async () => saveBlob(await E.exportImage(type, qual / 100, scale), `${s.name}.${{ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[type]}`), "İndirildi")}>İndir</button>
    <button className="sbtn" disabled={busy} onClick={() => run(E.toLibrary, "Medya kitaplığına kaydedildi")}>Medya kitaplığına kaydet</button>
    {toMontage && <button className="sbtn" disabled={busy} onClick={() => run(async () => { await toMontage(await E.toLibrary()); }, "Montaja eklendi")}>Montaja gönder</button>}
  </div>;
}

export function MediaPick({ kinds, onPick, close }: { kinds: Media["kind"][]; onPick: (m: Media) => void; close: () => void }) {
  const { list, load, loaded } = useMedia(); useEffect(() => { load(); }, []); const l = list.filter((m) => kinds.includes(m.kind));
  return <div className="drop-menu mpick" onKeyDown={(e) => e.key === "Escape" && close()}>{l.length === 0 ? <div className="empty">{loaded ? "Kitaplıkta görsel yok. Dosya açın ya da İçerik Stüdyosu'nda bir görseli onaylayın." : "…"}</div> : l.map((m) => <button key={m.id} title={m.name} onClick={() => { onPick(m); close(); }}><img src={m.url} alt="" loading="lazy" /><span>{m.name}</span></button>)}</div>;
}

const KEYS: Record<string, Tool> = Object.fromEntries(TOOLS.map(([t, , k]) => [k.toLowerCase(), t]));
export default function Photo({ toMontage }: { toMontage?: (m: Media) => void | Promise<void> }) {
  const s = usePhoto(); const d = s.doc; const root = useRef<HTMLDivElement>(null); const file = useRef<HTMLInputElement>(null); const [cropBox, setCrop] = useState<Rect | null>(null); const [pop, setPop] = useState<"media" | "export" | null>(null); const [err, setErr] = useState<string | null>(null); const [size, setSize] = useState("1080x1350");
  useEffect(() => { if (s.tool !== "crop") setCrop(null); }, [s.tool]); useEffect(() => { if (!s.msg) return; const t = setTimeout(() => usePhoto.setState({ msg: null }), 5000); return () => clearTimeout(t); }, [s.msg]);
  useEffect(() => { for (const f of E.FONTS) document.fonts?.load(`700 20px "${f}"`).catch(() => {}); }, []);
  const files = async (l: Iterable<File>) => { setErr(null); for (const f of l) if (f.type.startsWith("image/")) await E.openImage(f, f.name).catch((e) => setErr(e.message)); else setErr(`${f.name}: görsel dosyası değil`); root.current?.focus(); };
  const key = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && (t as HTMLInputElement).type !== "range") return; if (!d || (t.tagName === "BUTTON" && (e.key === " " || e.key === "Enter"))) return; const mod = e.metaKey || e.ctrlKey; const k = e.key.toLowerCase(); let hit = true;
    if (mod && k === "z") e.shiftKey ? s.redo() : s.undo(); else if (mod && k === "y") s.redo(); else if (mod && k === "a") E.selectAll(); else if (mod && k === "d") E.setSel(null); else if (mod && k === "i") E.invertSel(); else if (mod && k === "j") d.sel ? E.liftSel() : E.duplicate(); else if (mod && k === "s") E.save().then(() => s.set({ msg: "Kaydedildi" })).catch((x) => s.set({ msg: x.message })); else if (mod) hit = false;
    else if (k === "delete" || k === "backspace") d.sel ? E.clearSel() : E.removeLayer(d.active); else if (k === "enter" && cropBox) { E.crop(cropBox); setCrop(null); s.set({ tool: "move" }); } else if (k === "escape") { setCrop(null); setPop(null); } else if (k === "[") s.set({ size: Math.max(1, Math.round(s.size * 0.85)) }); else if (k === "]") s.set({ size: Math.min(400, Math.ceil(s.size * 1.15)) }); else if (k === "x") s.set({ color: s.bg, bg: s.color });
    else if (k.startsWith("arrow") && s.tool === "move") { const n = e.shiftKey ? 10 : 1; const l = E.active(d)!; E.patch(l.id, { x: l.x + (k === "arrowright" ? n : k === "arrowleft" ? -n : 0), y: l.y + (k === "arrowdown" ? n : k === "arrowup" ? -n : 0) }, "nudge"); } else if (KEYS[k]) s.set({ tool: KEYS[k] }); else if (k === " ") hit = true; else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); }
  };
  return (
    <div ref={root} className="studio photo" tabIndex={-1} onKeyDown={key} onPointerDown={(e) => { if (!(e.target as Element).closest("input,textarea,select")) root.current?.focus({ preventScroll: true }); }} onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); files(f); } }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); files(e.dataTransfer.files); }}>
      <DocBar kind="photo" id={s.id} name={s.name} dirty={s.dirty} setName={(name) => s.set({ name, dirty: true })} onNew={E.close} onOpen={E.open} onSave={E.save}>
        {d && <><button className="sbtn" disabled={!s.past.length} onClick={s.undo} title="Geri al (Ctrl/⌘ Z)">Geri al</button><button className="sbtn" disabled={!s.future.length} onClick={s.redo} title="Yinele">Yinele</button></>}
        <button className="sbtn" onClick={() => file.current!.click()}>{d ? "Görsel ekle" : "Dosya aç"}</button><div className="drop"><button className="sbtn" aria-expanded={pop === "media"} onClick={() => setPop(pop === "media" ? null : "media")}>Kitaplık</button>{pop === "media" && <MediaPick kinds={["image"]} close={() => setPop(null)} onPick={(m) => E.openMedia(m).catch((e) => setErr(e.message))} />}</div>
        {d && <div className="drop"><button className="sbtn go" aria-expanded={pop === "export"} onClick={() => setPop(pop === "export" ? null : "export")}>Dışa aktar</button>{pop === "export" && <Export close={() => setPop(null)} toMontage={toMontage} />}</div>}
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { files([...e.target.files!]); e.target.value = ""; }} />
      </DocBar>
      {err && <div style={{ padding: "8px 12px 0" }}><Err e={err} /></div>}
      {!d ? <div className="pempty"><h2>Bir görsel açın ya da boş bir tuval başlatın</h2><p>Katman, maske, seçim, fırça, klonlama, metin, renk ayarı ve filtreler burada. Dosyalar bilgisayarınızdan çıkmaz.</p><div className="row2"><button className="sbtn go" onClick={() => file.current!.click()}>Dosya aç</button><select aria-label="Tuval boyutu" value={size} onChange={(e) => setSize(e.target.value)}>{[["1080x1350", "Instagram gönderi 1080 × 1350"], ["1080x1080", "Kare 1080 × 1080"], ["1080x1920", "Hikâye / Reels 1080 × 1920"], ["1920x1080", "Yatay 1920 × 1080"], ["1280x720", "YouTube kapak 1280 × 720"], ["2480x3508", "A4 dikey 2480 × 3508"]].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><button className="sbtn" onClick={() => { const [w, h] = size.split("x").map(Number); E.newDoc(w, h, "#ffffff"); }}>Boş tuval</button></div></div> : <>
        <Options cropBox={cropBox} setCrop={setCrop} />
        <div className="studio-body"><div className="ptools" role="toolbar" aria-label="Araçlar" aria-orientation="vertical">{TOOLS.map(([t, n, k, p]) => <button key={t} className={"tool-btn" + (s.tool === t ? " on" : "")} aria-pressed={s.tool === t} title={`${n} (${k})`} aria-label={n} onClick={() => s.set({ tool: t })}><I d={p} /></button>)}</div><Stage cropBox={cropBox} setCrop={setCrop} /><Panel /></div>
      </>}
      {s.msg && <div className="pmsg" role="status">{s.msg}</div>}
    </div>
  );
}
