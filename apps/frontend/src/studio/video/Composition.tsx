/** Draws a montage. The live preview and the MP4 render use this same component, so they look the same. */
import { AbsoluteFill, Easing, Freeze, Html5Audio, Img, OffthreadVideo, Sequence, interpolate, useCurrentFrame } from "remotion";
import { follower, type Anim, type Clip, type Project } from "./timeline";

export type Links = Record<string, { url: string }>;
const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) } as const;

/** t runs from 0 (away) to 1 (in place). */
function pose(a: Anim, t: number, W: number, H: number, leaving: boolean) {
  const o = 1 - t, s = leaving ? -1 : 1; const r = { dx: 0, dy: 0, k: 1, alpha: 1, blur: 0, clip: undefined as string | undefined };
  switch (a.type) { case "fade": r.alpha = t; break; case "left": r.dx = s * W * o; break; case "right": r.dx = -s * W * o; break; case "up": r.dy = s * H * o; break; case "down": r.dy = -s * H * o; break; case "zoom": r.k = 0.6 + 0.4 * t; r.alpha = t; break; case "wipe": r.clip = leaving ? `inset(0 0 0 ${o * 100}%)` : `inset(0 ${o * 100}% 0 0)`; break; case "blur": r.blur = o * 40; r.alpha = t; break; }
  return r;
}

function Body({ c, p, url, muted }: { c: Clip; p: Project; url?: string; muted: boolean }) {
  const real = useCurrentFrame(); const f = Math.min(real, c.dur - 1); const over = real >= c.dur;
  const fade = (c.fadeIn ? Math.min(1, f / c.fadeIn) : 1) * (c.fadeOut ? Math.min(1, (c.dur - 1 - f) / c.fadeOut) : 1); const silent = muted || c.muted || over; const volume = Math.max(0, Math.min(1, c.volume * fade));
  if (c.type === "audio") return url ? <Html5Audio src={url} trimBefore={c.trim} playbackRate={c.speed} volume={volume} muted={silent} pauseWhenBuffering /> : null;
  const i = pose(c.enter, c.enter.type === "none" ? 1 : interpolate(f, [0, Math.min(c.enter.dur, c.dur)], [0, 1], ease), p.width, p.height, false);
  const o = pose(c.exit, c.exit.type === "none" ? 1 : interpolate(f, [Math.max(0, c.dur - 1 - c.exit.dur), c.dur - 1], [1, 0], ease), p.width, p.height, true);
  const zoom = c.zoomTo === 1 ? 1 : interpolate(f, [0, Math.max(1, c.dur - 1)], [1, c.zoomTo]); const blur = c.blur + i.blur + o.blur;
  const filter = c.brightness !== 1 || c.contrast !== 1 || c.saturation !== 1 || blur ? `brightness(${c.brightness}) contrast(${c.contrast}) saturate(${c.saturation}) blur(${blur}px)` : undefined;
  const fill = { width: "100%", height: "100%", objectFit: c.fit } as const; const t = c.text;
  return (
    <AbsoluteFill style={{ clipPath: o.clip ?? i.clip }}>
      <AbsoluteFill style={{ opacity: c.opacity * i.alpha * o.alpha, filter, transform: `translate(${c.x + i.dx + o.dx}px, ${c.y + i.dy + o.dy}px) rotate(${c.rotation}deg) scale(${c.scale * zoom * i.k * o.k})` }}>
        {c.type === "video" && url && <OffthreadVideo src={url} trimBefore={c.trim} playbackRate={c.speed} volume={volume} muted={silent} style={fill} pauseWhenBuffering />}
        {c.type === "image" && url && <Img src={url} style={fill} />}
        {t && <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: "6%" }}><div style={{ fontFamily: `"${t.font}", sans-serif`, fontSize: t.size, fontWeight: t.bold ? 700 : 400, fontStyle: t.italic ? "italic" : "normal", lineHeight: 1.15, color: t.color, textAlign: t.align, whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: "100%", background: t.bgOn ? t.bg : undefined, padding: t.bgOn ? "0.2em 0.45em" : undefined, borderRadius: "0.18em", WebkitTextStroke: t.stroke ? `${t.stroke * 2}px ${t.strokeColor}` : undefined, paintOrder: "stroke fill" }}>{t.typing ? <Typed text={t.text} n={Math.ceil(((f + 1) / Math.max(1, c.dur * 0.6)) * t.text.length)} /> : t.text}</div></AbsoluteFill>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
/** Letters not typed yet keep their place, so lines do not jump. */
const Typed = ({ text, n }: { text: string; n: number }) => <>{text.slice(0, n)}<span style={{ visibility: "hidden" }}>{text.slice(n)}</span></>;

export function Montage({ project: p, media }: { project: Project; media: Links }) {
  return (
    <AbsoluteFill style={{ background: p.background, overflow: "hidden" }}>
      {p.tracks.filter((t) => !t.hidden).flatMap((t) => p.clips.filter((c) => c.track === t.id).sort((a, b) => a.from - b.from).map((c) => {
        const url = c.mediaId ? media[c.mediaId]?.url : undefined; const n = c.type === "audio" ? null : follower(p, c); const hold = n && n.enter.type !== "none" && c.exit.type === "none" ? Math.min(n.enter.dur, n.dur) : 0; // the last picture stays under the next clip's entrance
        return <Sequence key={c.id} from={c.from} durationInFrames={c.dur + hold} name={c.name} premountFor={c.type === "video" ? p.fps : undefined}><Hold at={c.dur - 1} on={hold > 0}><Body c={c} p={p} url={url} muted={t.muted} /></Hold></Sequence>;
      }))}
    </AbsoluteFill>
  );
}
function Hold({ at, on, children }: { at: number; on: boolean; children: React.ReactNode }) { const f = useCurrentFrame(); return <Freeze frame={at} active={on && f > at}>{children}</Freeze>; }
