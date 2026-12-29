import { agentName } from "../ui/names";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { HANDOFF_MS, useStore } from "../store";
import type { Agent } from "../types";
import { ROOMS, loungeSpot, meetingSpot, room, roomOfDept, route, serverSpot, station } from "./layout";
import { buildScene, drawHandoff, drawStatic, roomLight, sortItems, SIZE, type Frame, type Item } from "./scene";
import { drawSpace } from "./space";
import { line, iso, shade, type Ctx } from "./gfx";
import { ACCENT, drawBubble, drawChar, lookFor, type BubbleKind } from "./sprites";
import OfficeChat from "./OfficeChat";
import { Icon } from "../ui/icons";

const STATUS_COLOR: Record<string, string> = { idle: "#7fa1c7", working: "#34d399", blocked: "#ff6b7a", offline: "#566074" };
interface Walker { pos: [number, number]; path: [number, number][]; dest: string; step: number; dir: "front" | "back"; flip: boolean; moving: boolean; seated: boolean }
interface Target { at: [number, number]; kind: "seat" | "stand"; why: "desk" | "meeting" | "server" | "lounge" }

const SPACE_MARGIN = 28; // CSS px of sky beyond each edge, so the slow drift never shows a border

export default function PixelOffice() {
  const wrap = useRef<HTMLDivElement>(null); const canvas = useRef<HTMLCanvasElement>(null);
  const tagEls = useRef(new Map<string, HTMLDivElement>());
  const agents = useStore((s) => s.agents); const selected = useStore((s) => s.selected); const select = useStore((s) => s.select);
  const approvals = useStore((s) => s.pendingApprovals);
  const [S, setS] = useState(0); const [pan, setPan] = useState({ x: 0, y: 0 }); const [box, setBox] = useState({ w: 0, h: 0 });
  const [servers, setServers] = useState<string[]>([]);
  const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1)); // S counts device pixels per art pixel, so it is always an integer on the screen
  const sRef = useRef(1); sRef.current = (S || dpr) / dpr;
  const hover = useRef<string | null>(null); const selRef = useRef<string | null>(null); selRef.current = selected;
  const scene = useMemo(() => buildScene(), []);
  const staticLayer = useRef<HTMLCanvasElement | null>(null);
  const list = useMemo(() => Object.values(agents), [agents]);

  // real list of connected servers (rack LEDs and the HUD use it)
  const lastServerEv = useStore((s) => s.events.find((e) => e.type.startsWith("server.") && e.type !== "server.metrics")?.id);
  useEffect(() => {
    let live = true; const load = () => api("/api/servers").then((r: any[]) => live && setServers(r.map((x) => (x.status === "online" ? "online" : x.status === "error" ? "error" : "unknown")))).catch(() => {});
    load(); const t = setInterval(load, 20000); return () => { live = false; clearInterval(t); };
  }, [lastServerEv]);
  const serversRef = useRef<string[]>([]); serversRef.current = servers;

  // layout: fit the pixel canvas into the available space with an integer scale
  useEffect(() => {
    const el = wrap.current!; const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); setBox({ w: el.clientWidth, h: el.clientHeight }); return () => ro.disconnect();
  }, []);
  const fit = useCallback(() => { if (!box.w) return; manual.current = false; const v = Math.min((box.w * dpr) / SIZE.w, (box.h * dpr) / SIZE.h); setS(Math.max(dpr, Math.min(8 * dpr, v < 3 * dpr ? Math.floor(v * 20) / 20 : Math.floor(v)))); setPan({ x: 0, y: 0 }); }, [box.w, box.h]);
  const manual = useRef(false);
  useEffect(() => { if (!manual.current && box.w) fit(); }, [box.w, box.h]); // keep fitting while the user has not zoomed by hand

  // deep space behind the building, at the same pixel scale; redrawn only when the size or zoom changes
  const space = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = space.current; if (!cv || !box.w) return;
    const k = sRef.current, M = SPACE_MARGIN; const w = Math.ceil((box.w + 2 * M) / k), h = Math.ceil((box.h + 2 * M) / k);
    cv.width = w; cv.height = h; cv.style.width = w * k + "px"; cv.style.height = h * k + "px";
    drawSpace(cv.getContext("2d")!, w, h);
  }, [box.w, box.h, S]);

  // ---- render loop (no React renders per frame; all state is read from the store) ----
  useEffect(() => {
    const cv = canvas.current!; const c = cv.getContext("2d")!; c.imageSmoothingEnabled = false;
    if (!staticLayer.current) { const l = document.createElement("canvas"); l.width = SIZE.w; l.height = SIZE.h; drawStatic(l.getContext("2d")!, scene.items); staticLayer.current = l; }
    const walkers = new Map<string, Walker>(); let raf = 0; let last = performance.now(); let acc = 0; const t0 = last;
    const still = matchMedia("(prefers-reduced-motion: reduce)");  // then nothing moves by itself: people stand where they belong, lights are steady
    const frameDt = 1 / 20;

    const targetsFor = (): Map<string, Target> => {
      const s = useStore.getState(); const now = Date.now(); const out = new Map<string, Target>(); const slots: Record<string, number> = {};
      const all = Object.values(s.agents); let mk = 0, sk = 0, lk = 0;
      for (const a of all) {
        const r = roomOfDept(a.department); const i = (slots[r.id] = (slots[r.id] ?? -1) + 1);
        const inMeeting = (s.meeting[a.id] ?? 0) > now && a.status !== "offline";
        const remote = a.status !== "offline" && Object.values(s.activeRuns).some((x) => x.agent_id === a.id && x.server_id);
        if (inMeeting) out.set(a.id, { at: meetingSpot(mk++), kind: "stand", why: "meeting" });
        else if (remote) out.set(a.id, { at: serverSpot(sk++), kind: "stand", why: "server" });
        else if (i < 6) out.set(a.id, { at: station(r, i).seat, kind: "seat", why: "desk" });
        else out.set(a.id, { at: loungeSpot(lk++), kind: "stand", why: "lounge" });
      }
      return out;
    };

    const draw = (now: number) => {
      const s = useStore.getState(); const t = still.matches ? 0 : (now - t0) / 1000; const tms = Date.now();
      const tg = targetsFor(); const rooms = new Map<string, number>();
      const desk: Record<string, string> = {};
      for (const a of Object.values(s.agents)) { const r = roomOfDept(a.department); const i = (rooms.get(r.id) ?? -1) + 1; rooms.set(r.id, i); if (i < 6) desk[r.id + ":" + i] = a.status; }
      const f: Frame = { t, desk, cpu: s.metrics ? s.metrics.cpu_percent : null, servers: serversRef.current, tasksRunning: Object.keys(s.activeRuns).length };

      // move walkers toward their targets
      const dt = Math.min(0.1, frameDt);
      for (const a of Object.values(s.agents)) {
        const T = tg.get(a.id)!; const key = T.at[0].toFixed(2) + "," + T.at[1].toFixed(2); let w = walkers.get(a.id);
        if (!w) { w = { pos: [...T.at], path: [], dest: key, step: 0, dir: "back", flip: false, moving: false, seated: T.kind === "seat" }; walkers.set(a.id, w); }
        if (w.dest !== key) { w.dest = key; w.path = route(w.pos, T.at); w.seated = false; }
        if (still.matches && w.path.length) { w.pos = [...T.at]; w.path = []; }
        if (w.path.length) {
          const [tx, ty] = w.path[0]; const dx = tx - w.pos[0], dy = ty - w.pos[1]; const dist = Math.hypot(dx, dy); const sp = 3.6 * dt;
          if (dist <= sp) { w.pos = [tx, ty]; w.path.shift(); } else { w.pos = [w.pos[0] + (dx / dist) * sp, w.pos[1] + (dy / dist) * sp]; }
          if (dist > 0.001) { const sdx = dx - dy, sdy = dx + dy; w.dir = sdy >= 0 ? "front" : "back"; w.flip = sdx < 0; }
          w.moving = true; w.step += dt * 7;
          if (!w.path.length) w.moving = false;
        } else { w.moving = false; w.seated = T.kind === "seat"; if (w.seated) { w.dir = "back"; w.flip = false; } else { w.dir = "front"; w.flip = false; } }
      }
      for (const id of [...walkers.keys()]) if (!s.agents[id]) walkers.delete(id);

      // draw
      c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
      c.clearRect(0, 0, SIZE.w, SIZE.h);  // the canvas is transparent around the building: space shows through
      c.drawImage(staticLayer.current!, 0, 0);
      const items: Item[] = [...scene.items];
      const hits: { id: string; x: number; y: number; d: number }[] = [];
      for (const a of Object.values(s.agents)) {
        const w = walkers.get(a.id)!; const [x, y] = iso(w.pos[0], w.pos[1]); const look = lookFor(a.id, a.department);
        const T = tg.get(a.id)!; const asleep = a.status === "offline" && w.seated;
        const pending = Object.values(s.pendingApprovals).includes(a.id); const badge = s.badges[a.id]; const badgeOn = badge && tms - badge.ts < 4000;
        let bubble: [BubbleKind, string] | null = null;
        if (a.status === "offline") bubble = asleep ? ["z", "#64748b"] : null;
        else if (pending) bubble = ["hour", "#d99a1e"]; else if (a.status === "blocked") bubble = ["!", "#e5384d"];
        else if (badgeOn) bubble = badge.ok ? ["check", "#16a56b"] : ["x", "#e5384d"];
        else if (T.why === "meeting" && !w.moving) bubble = ["chat", "#e0701b"]; else if (T.why === "server" && !w.moving) bubble = ["swap", "#2f7fd6"];
        else if (a.status === "working" && w.seated) bubble = ["dots", "#0ea5c4"];
        const isSel = selRef.current === a.id, isHover = hover.current === a.id;
        const d = w.pos[0] + w.pos[1] + 0.3; hits.push({ id: a.id, x, y: y - (w.seated ? 6 : 0), d });
        items.push({ d, b: [w.pos[0] - 0.2, w.pos[0] + 0.2, w.pos[1] - 0.2, w.pos[1] + 0.2], draw: (cc) => {
          if (a.status === "blocked") { const u = (t * 0.6) % 1, k = 0.5 + u * 0.9; const P = [iso(w.pos[0] - k, w.pos[1] - k), iso(w.pos[0] + k, w.pos[1] - k), iso(w.pos[0] + k, w.pos[1] + k), iso(w.pos[0] - k, w.pos[1] + k)]; cc.globalAlpha = 1 - u * 0.85; for (let i = 0; i < 4; i++) line(cc, P[i], P[(i + 1) % 4], "#ff5d6c"); cc.globalAlpha = 1; }
          if (isSel || isHover) { const k = 0.62; const col = isSel ? "#ffffff" : shade(ACCENT[a.department], 0.2); const P = [iso(w.pos[0] - k, w.pos[1] - k), iso(w.pos[0] + k, w.pos[1] - k), iso(w.pos[0] + k, w.pos[1] + k), iso(w.pos[0] - k, w.pos[1] + k)]; for (let i = 0; i < 4; i++) line(cc, P[i], P[(i + 1) % 4], col); }
          drawChar(cc, look, { x, y, dir: w.dir, flip: w.flip, mode: w.moving ? "walk" : w.seated ? "sit" : "stand", step: w.step, typing: a.status === "working" && w.seated && !w.moving, talking: T.why === "meeting" && !w.moving, asleep, blocked: a.status === "blocked", t, dim: a.status === "offline" });
          if (bubble) drawBubble(cc, x, y - (w.seated ? 6 : 0) - 24 - (isSel ? 0 : 0), bubble[0], bubble[1], t);
        } });
        const el = tagEls.current.get(a.id);
        if (el) { const k = sRef.current; el.style.visibility = "visible"; el.style.left = x * k + "px"; el.style.top = (y + 3) * k + "px"; el.classList.toggle("sel", isSel); el.classList.toggle("alarm", a.status === "blocked");
          el.classList.toggle("quiet", !(isSel || isHover || (bubble && bubble[0] !== "z") || a.status === "working")); el.style.zIndex = String(isSel || isHover ? 50 : Math.round(d)); }
      }
      for (const it of sortItems(items)) it.draw(c, f);
      if (canvas.current) (canvas.current as any).__hits = hits;

      // atmosphere: ambient dimming, light pools, dust, vignette - all only over the building ("source-atop"), never over space
      c.globalCompositeOperation = "source-atop";
      c.fillStyle = "rgba(6,9,20,0.12)"; c.fillRect(0, 0, SIZE.w, SIZE.h);
      c.globalCompositeOperation = "lighter";
      roomLight(c, f);
      for (const l of scene.lights) { const k = l.when ? l.when(f) : 1; if (k <= 0) continue; const g = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r); g.addColorStop(0, l.color); g.addColorStop(1, "rgba(0,0,0,0)"); c.globalAlpha = l.a * k; c.fillStyle = g; c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2); }
      c.globalCompositeOperation = "source-atop"; c.globalAlpha = 0.22; c.fillStyle = "#b8ccff";
      for (let i = 0; i < 22; i++) { const x = (i * 97 + t * (2 + (i % 5))) % SIZE.w, y = (i * 53 + Math.sin(t * 0.5 + i) * 6 + t * 1.5) % SIZE.h; c.fillRect(Math.floor(x), Math.floor(y), 1, 1); }
      c.globalAlpha = 1;
      const v = c.createRadialGradient(SIZE.w / 2, SIZE.h / 2, SIZE.h * 0.35, SIZE.w / 2, SIZE.h / 2, SIZE.w * 0.62); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.4)"); c.fillStyle = v; c.fillRect(0, 0, SIZE.w, SIZE.h);
      c.globalCompositeOperation = "source-over";
      for (const h of s.handoffs) {
        const age = tms - h.at, A = walkers.get(h.from), B = walkers.get(h.to); if (age > HANDOFF_MS || !A || !B) continue;
        drawHandoff(c, A.pos, B.pos, still.matches ? null : (age % 1750) / 1750);
      }
    };
    let stopped = false;  // a frame already queued can still fire after unmount: never draw into a removed canvas
    const loop = (now: number) => { if (stopped) return; raf = requestAnimationFrame(loop); if (document.hidden) { last = now; return; } acc += (now - last) / 1000; last = now; if (acc < frameDt) return; acc = acc % frameDt; draw(now); };
    raf = requestAnimationFrame(loop);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [scene]);

  // ---- pointer: click to select, drag to pan, wheel to zoom ----
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const hitAt = (e: React.PointerEvent | PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect(); const k = sRef.current; const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const hits: { id: string; x: number; y: number; d: number }[] = (canvas.current as any).__hits ?? []; let best: string | null = null, bd = -1;
    for (const h of hits) if (x >= h.x - 7 && x <= h.x + 7 && y >= h.y - 24 && y <= h.y + 3 && h.d > bd) { best = h.id; bd = h.d; }
    return best;
  };
  const onDown = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false }; };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) { const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true; if (d.moved) setPan({ x: d.px + dx, y: d.py + dy }); return; }
    const h = hitAt(e); hover.current = h; canvas.current!.style.cursor = h ? "pointer" : "grab";
  };
  const onUp = (e: React.PointerEvent) => { const d = drag.current; drag.current = null; if (d && !d.moved) { const h = hitAt(e); select(h); } };
  useEffect(() => {
    const el = wrap.current!; const fn = (e: WheelEvent) => { e.preventDefault(); manual.current = true; setS((v) => Math.max(dpr, Math.min(10 * dpr, (v || dpr) + (e.deltaY < 0 ? dpr : -dpr)))); };
    el.addEventListener("wheel", fn, { passive: false }); return () => el.removeEventListener("wheel", fn);
  }, [dpr]);

  const k = (S || dpr) / dpr; const W = SIZE.w * k, H = SIZE.h * k;
  const left = Math.round((box.w - W) / 2 + pan.x), top = Math.round((box.h - H) / 2 + pan.y);
  const active = list.filter((a) => a.status === "working").length; const waiting = Object.keys(approvals).length;
  return (
    <div className="office-wrap">
    <div className="office" ref={wrap}>
      <canvas ref={space} className="space" aria-hidden />
      <div className="office-hud">
        <span className="chip"><Icon name="users" size={13} /> {list.length} ajan</span>
        <span className={"chip " + (active ? "ok" : "")}><span className={"dot " + (active ? "ok pulse" : "")} /> {active} çalışıyor</span>
        {waiting > 0 && <span className="chip warn"><Icon name="shield" size={13} /> {waiting} onay bekliyor</span>}
        <span className="chip"><Icon name="server" size={13} /> {servers.length} bağlı sunucu</span>
      </div>
      <div style={{ position: "absolute", left, top, width: W, height: H }}>
        <canvas ref={canvas} width={SIZE.w} height={SIZE.h} style={{ width: W, height: H, left: 0, top: 0, cursor: "grab", touchAction: "none" }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { hover.current = null; }} />
        {ROOMS.map((r) => { const [x, y] = iso(r.gx0 + 1.6, r.gy0 + 1.6, 14); return <div key={r.id} className="room-label" style={{ left: x * k, top: y * k, borderColor: r.accent + "66" }}><span aria-hidden style={{ color: r.accent }}>■ </span>{r.label}</div>; })}
        {list.map((a) => <Tag key={a.id} a={a} sel={selected === a.id} reg={(el) => (el ? tagEls.current.set(a.id, el) : tagEls.current.delete(a.id))} />)}
      </div>
      {list.length === 0 && <div className="empty" style={{ position: "absolute", inset: 0, alignContent: "center" }}><Icon name="users" size={36} />Henüz ajan yok. Backend gönderdiği anda burada görünürler.</div>}
      <div className="office-tools">
        <button className="tool-btn" title="Yakınlaştır" aria-label="Yakınlaştır" onClick={() => { manual.current = true; setS((v) => Math.min(10 * dpr, (v || dpr) + dpr)); }}>+</button>
        <button className="tool-btn" title="Uzaklaştır" aria-label="Uzaklaştır" onClick={() => { manual.current = true; setS((v) => Math.max(dpr, (v || dpr) - dpr)); }}>−</button>
        <button className="tool-btn" title="Pencereye sığdır" aria-label="Pencereye sığdır" onClick={fit}><Icon name="fit" size={16} /></button>
      </div>
    </div>
    <OfficeChat />
    </div>
  );
}

function Tag({ a, sel, reg }: { a: Agent; sel: boolean; reg: (el: HTMLDivElement | null) => void }) {
  return (
    <div ref={reg} className={"tag" + (sel ? " sel" : "")} style={{ left: 0, top: 0, visibility: "hidden" }}>
      <span className="sd" style={{ background: STATUS_COLOR[a.status] }} />
      <b style={{ fontWeight: 600 }}>{agentName(a)}</b>
      {(sel || a.status === "working") && a.current_task && <span className="tt">{a.current_task.slice(0, 34)}</span>}
    </div>
  );
}
