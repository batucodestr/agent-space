import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { api, post } from "../../api";
import { Err } from "../../ui/kit";
import DocBar from "../DocBar";
import { saveBlob, useMedia, type Media } from "../media";
import { FONTS, usePhoto } from "../photo/engine";
import { Montage as View, type Links } from "./Composition";
import * as S from "./store";
import { useMontage } from "./store";
import * as T from "./timeline";
import { ANIMS, FORMATS, type Anim, type Clip, type Project, type Track } from "./timeline";

const time = (f: number, fps: number) => `${Math.floor(f / fps / 60)}:${String(Math.floor(f / fps) % 60).padStart(2, "0")}.${String(Math.floor(f % fps)).padStart(2, "0")}`;
const KIND = { video: "Video", image: "Görsel", audio: "Ses", text: "Metin" };
const MAX_LEFT = 124;

const Range = ({ label, v, min, max, step = 1, unit = "", set, reset }: { label: string; v: number; min: number; max: number; step?: number; unit?: string; set: (n: number) => void; reset?: number }) => <label className="fld rng"><span>{label}<output>{Math.round(v * 100) / 100}{unit}</output></span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(+e.target.value)} onDoubleClick={() => reset !== undefined && set(reset)} /></label>;

/* ---- library ---- */
function Library() {
  const { list, load, add, remove, busy, error, setError } = useMedia(); const file = useRef<HTMLInputElement>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { load(); }, []);
  const del = async (m: Media) => { if (!confirm(`"${m.name}" kitaplıktan silinsin mi? Geri alınamaz.`)) return; try { await remove(m.id); } catch (e: any) { setErr(e.message); } };
  return (
    <aside className="palette mlib" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); add(e.dataTransfer.files); } }}>
      <div className="row2"><button className="sbtn go" onClick={() => file.current!.click()}>Dosya ekle</button><button className="sbtn" onClick={S.addText}>Metin</button></div><input ref={file} type="file" multiple hidden accept="video/*,image/*,audio/*" onChange={(e) => { add([...e.target.files!]); e.target.value = ""; }} />
      {busy > 0 && <div className="hint" role="status">{busy} dosya yükleniyor…</div>}{(error || err) && <button className="merr" title="Kapat" onClick={() => { setError(null); setErr(null); }}>{error || err}</button>}
      {list.length === 0 && !busy && <p className="hint">Video, görsel ya da ses dosyalarını buraya bırakın.</p>}
      {list.map((m) => <div key={m.id} className="mitem" draggable onDragStart={(e) => { e.dataTransfer.setData("text/x-media", m.id); e.dataTransfer.effectAllowed = "copy"; }}>
        <button title={`${m.name}: zaman çizelgesine ekle`} onClick={() => S.addMedia(m).catch((e) => setErr(e.message))}>{m.kind === "image" ? <img src={m.url} alt="" loading="lazy" /> : m.kind === "video" ? <video src={m.url + "#t=0.5"} preload="metadata" muted /> : <span className="mau" aria-hidden>♪</span>}<span><b>{m.name}</b><small>{KIND[m.kind]}{m.duration ? ` · ${m.duration.toFixed(1)} sn` : ""}</small></span></button>
        {!m.id.startsWith("content-") && <button className="mdel" aria-label={`${m.name} sil`} title="Kitaplıktan sil" onClick={() => del(m)}>×</button>}
      </div>)}
    </aside>
  );
}

/* ---- preview ---- */
function Preview({ player, media }: { player: React.RefObject<PlayerRef | null>; media: Links }) {
  const p = useMontage((s) => s.p); const sel = useMontage((s) => s.sel); const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 0, h: 0 }); const drag = useRef<{ id: string; x: number; y: number; cx: number; cy: number } | null>(null);
  useEffect(() => { const el = box.current!; const fit = () => { const k = Math.min((el.clientWidth - 24) / p.width, (el.clientHeight - 24) / p.height); setSize({ w: Math.max(0, p.width * k), h: Math.max(0, p.height * k) }); }; const ro = new ResizeObserver(fit); ro.observe(el); fit(); return () => ro.disconnect(); }, [p.width, p.height]);
  useEffect(() => { const pl = player.current; if (!pl) return; const f = (e: { detail: { frame: number } }) => useMontage.setState({ frame: e.detail.frame }); pl.addEventListener("frameupdate", f); return () => pl.removeEventListener("frameupdate", f); }, [size.w > 0]);
  const props = useMemo(() => ({ project: p, media }), [p, media]); const k = size.w / p.width || 1;
  const down = (e: PE) => { const s = useMontage.getState(); const live = s.p.tracks.filter((t) => t.kind === "visual" && !t.hidden).reverse().flatMap((t) => s.p.clips.filter((c) => c.track === t.id && s.frame >= c.from && s.frame < T.end(c))); const c = live.find((x) => x.id === s.sel) ?? live[0]; if (!c) return; s.set({ sel: c.id }); drag.current = { id: c.id, x: e.clientX, y: e.clientY, cx: c.x, cy: c.y }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PE) => { const d = drag.current; if (!d) return; let x = Math.round(d.cx + (e.clientX - d.x) / k), y = Math.round(d.cy + (e.clientY - d.y) / k); if (Math.abs(x) < 8 / k) x = 0; if (Math.abs(y) < 8 / k) y = 0; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3) S.edit((q) => T.patch(q, d.id, { x, y }), `pos${d.id}`); };
  return <div ref={box} className="mprev">{size.w > 0 && <div style={{ width: size.w, height: size.h, position: "relative" }}><Player ref={player} component={View} inputProps={props} durationInFrames={T.length(p)} fps={p.fps} compositionWidth={p.width} compositionHeight={p.height} style={{ width: size.w, height: size.h }} initialFrame={Math.min(useMontage.getState().frame, T.length(p) - 1)} acknowledgeRemotionLicense errorFallback={({ error }) => <div className="merr">{error.message}</div>} /><div className={"mover" + (sel ? " on" : "")} onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} /></div>}{!p.clips.length && <p className="mhint">Soldan bir dosya seçin ya da sürükleyip zaman çizelgesine bırakın.</p>}</div>;
}

/* ---- timeline ---- */
type Grab = { id: string; kind: "move" | "start" | "end"; x: number; clip: Clip; before: Project; moved: boolean };
function Timeline({ seek, media }: { seek: (f: number) => void; media: Links }) {
  const { p, sel, frame, px } = useMontage(); const body = useRef<HTMLDivElement>(null); const grab = useRef<Grab | null>(null); const scrub = useRef(false); const total = T.length(p); const width = Math.max(600, (total + p.fps * 10) * px);
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * p.fps * px >= 70) ?? 600; const frameAt = (x: number) => Math.max(0, (x - body.current!.getBoundingClientRect().left + body.current!.scrollLeft - MAX_LEFT) / px);
  useEffect(() => { const el = body.current!; const w = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const s = useMontage.getState(); const f = frameAt(e.clientX); const n = Math.min(24, Math.max(0.15, s.px * Math.exp(-e.deltaY / 200))); s.set({ px: n }); requestAnimationFrame(() => (el.scrollLeft += f * (n - s.px))); }; el.addEventListener("wheel", w, { passive: false }); return () => el.removeEventListener("wheel", w); }, []);
  const start = (e: PE, c: Clip, kind: Grab["kind"]) => { if (e.button) return; e.stopPropagation(); useMontage.setState({ sel: c.id }); grab.current = { id: c.id, kind, x: e.clientX, clip: c, before: useMontage.getState().p, moved: false }; (e.currentTarget as Element).setPointerCapture(e.pointerId); };
  const move = (e: PE) => {
    const g = grab.current; if (!g) return; const d = (e.clientX - g.x) / px; if (!g.moved && Math.abs(e.clientX - g.x) < 3 && g.kind !== "move") return; if (!g.moved && Math.abs(e.clientX - g.x) < 3 && e.movementY === 0) return; g.moved = true; const reach = 8 / px; const head = useMontage.getState().frame; const c = g.clip; let n: Project;
    if (g.kind === "move") { const a = c.from + d, b = a + c.dur; const sa = T.snap(g.before, a, reach, c.id, head), sb = T.snap(g.before, b, reach, c.id, head); const from = sa !== a ? sa : sb !== b ? sb - c.dur : a; const row = document.elementsFromPoint(e.clientX, e.clientY).map((x) => (x as HTMLElement).dataset?.track).find(Boolean); n = T.move(g.before, c.id, from, row); }
    else if (g.kind === "start") n = T.trimStart(g.before, c.id, T.snap(g.before, c.from + d, reach, c.id, head)); else n = T.trimEnd(g.before, c.id, T.snap(g.before, T.end(c) + d, reach, c.id, head));
    useMontage.setState({ p: n });
  };
  const up = () => { const g = grab.current; grab.current = null; if (!g?.moved) return; const s = useMontage.getState(); const n = s.p; useMontage.setState({ p: g.before }); s.commit(n); };
  const row = (t: Track) => <div key={t.id} className={`mrow ${t.kind}`} data-track={t.id} onPointerDown={() => useMontage.setState({ sel: null })} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/x-media"); const m = useMedia.getState().list.find((x) => x.id === id); if (m) { e.preventDefault(); S.addMedia(m, T.snap(p, frameAt(e.clientX), 8 / px, null, frame), t.id).catch((x) => useMontage.setState({ msg: x.message })); } }}>
    <div className="mhead" onPointerDown={(e) => e.stopPropagation()}><span title={t.name}>{t.name}</span>{t.kind === "visual" && <button aria-pressed={t.hidden} title={t.hidden ? "Göster" : "Gizle"} aria-label={`${t.name}: ${t.hidden ? "göster" : "gizle"}`} onClick={() => S.edit((q) => ({ ...q, tracks: q.tracks.map((x) => (x.id === t.id ? { ...x, hidden: !x.hidden } : x)) }))}>{t.hidden ? "◌" : "●"}</button>}<button aria-pressed={t.muted} title={t.muted ? "Sesi aç" : "Sesi kapat"} aria-label={`${t.name}: ${t.muted ? "sesi aç" : "sesi kapat"}`} onClick={() => S.edit((q) => ({ ...q, tracks: q.tracks.map((x) => (x.id === t.id ? { ...x, muted: !x.muted } : x)) }))}>{t.muted ? "🔇" : "♪"}</button>{p.tracks.length > 1 && !p.clips.some((c) => c.track === t.id) && <button title="Boş katmanı sil" aria-label={`${t.name}: sil`} onClick={() => S.edit((q) => ({ ...q, tracks: q.tracks.filter((x) => x.id !== t.id) }))}>×</button>}</div>
    {p.clips.filter((c) => c.track === t.id).map((c) => { const url = c.mediaId && media[c.mediaId]?.url; const gone = c.type !== "text" && !url; return <div key={c.id} role="button" tabIndex={0} aria-label={`${c.name}, ${time(c.from, p.fps)}, ${(c.dur / p.fps).toFixed(1)} saniye`} aria-pressed={sel === c.id} className={`mclip ${c.type}${sel === c.id ? " on" : ""}${gone ? " gone" : ""}`} style={{ left: MAX_LEFT + c.from * px, width: Math.max(3, c.dur * px), backgroundImage: c.type === "image" && url ? `linear-gradient(rgba(8,20,14,.55),rgba(8,20,14,.55)),url(${url})` : undefined }} onPointerDown={(e) => start(e, c, "move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onFocus={() => useMontage.setState({ sel: c.id })}>
      <i onPointerDown={(e) => start(e, c, "start")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /><span>{gone ? "Dosya yok: " : ""}{c.type === "text" ? c.text!.text : c.name}{c.speed !== 1 ? ` · ${c.speed}x` : ""}</span>{c.enter.type !== "none" && <em style={{ width: Math.min(c.enter.dur, c.dur) * px }} />}{c.exit.type !== "none" && <em className="r" style={{ width: Math.min(c.exit.dur, c.dur) * px }} />}<i className="r" onPointerDown={(e) => start(e, c, "end")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /></div>; })}
  </div>;
  const marks = []; for (let s = 0; s * p.fps * px < width; s += step) marks.push(<span key={s} style={{ left: MAX_LEFT + s * p.fps * px }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>);
  return <div ref={body} className="mtl"><div style={{ width: width + MAX_LEFT, position: "relative", minHeight: "100%" }}>
    <div className="mruler" onPointerDown={(e) => { scrub.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(frameAt(e.clientX)); }} onPointerMove={(e) => scrub.current && seek(frameAt(e.clientX))} onPointerUp={() => (scrub.current = false)} onPointerCancel={() => (scrub.current = false)}>{marks}</div>
    {[...p.tracks].reverse().map(row)}<div className="mhead-line" style={{ left: MAX_LEFT + frame * px }} />
  </div></div>;
}

/* ---- settings of the selected clip, or of the project ---- */
function Settings({ toPhoto, media }: { toPhoto?: (m: Media, clip: string) => void; media: Links }) {
  const { p, sel } = useMontage(); const c = T.get(p, sel); const list = useMedia((s) => s.list);
  if (!c) return <aside className="insp pinsp"><h3>Proje</h3><label className="fld"><span>Boyut</span><select value={`${p.width}x${p.height}`} onChange={(e) => { const [width, height] = e.target.value.split("x").map(Number); S.edit((q) => ({ ...q, width, height })); }}>{FORMATS.map(([n, w, h]) => <option key={n} value={`${w}x${h}`}>{n} · {w} × {h}</option>)}</select></label><div className="two"><label className="fld"><span>Kare hızı</span><select value={p.fps} onChange={(e) => S.edit((q) => T.setFps(q, +e.target.value))}>{[24, 25, 30, 50, 60].map((f) => <option key={f}>{f}</option>)}</select></label><label className="fld"><span>Arka plan</span><input type="color" value={p.background} onChange={(e) => S.edit((q) => ({ ...q, background: e.target.value }), "bg")} /></label></div><div className="row2"><button className="sbtn" onClick={() => S.addTrack("visual")}>Görüntü katmanı ekle</button><button className="sbtn" onClick={() => S.addTrack("audio")}>Ses katmanı ekle</button></div><p className="hint">Ayarları için bir klip seçin. Boşluk oynatır, S keser, Delete siler, Shift+Delete boşluğu da kapatır.</p></aside>;
  const set = (q: Partial<Clip>, k?: string) => S.edit((x) => T.patch(x, c.id, q), k && k + c.id); const text = (q: Partial<NonNullable<Clip["text"]>>, k?: string) => set({ text: { ...c.text!, ...q } }, k); const sec = (n: number) => Math.round((n / p.fps) * 10) / 10; const sound = c.type === "audio" || (c.type === "video" && list.find((m) => m.id === c.mediaId)?.has_audio !== false); const half = Math.max(0.1, sec(c.dur));
  const anim = (k: "enter" | "exit", label: string) => <div className="two"><label className="fld"><span>{label}</span><select value={c[k].type} onChange={(e) => set({ [k]: { type: e.target.value as Anim["type"], dur: Math.min(c[k].dur, c.dur) } })}>{ANIMS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label><Range label="Süre" v={sec(c[k].dur)} min={0.1} max={Math.min(3, half)} step={0.1} unit=" sn" set={(n) => set({ [k]: { ...c[k], dur: Math.max(1, Math.round(n * p.fps)) } }, k)} /></div>;
  const m = list.find((x) => x.id === c.mediaId);
  return <aside className="insp pinsp"><h3>{KIND[c.type]}</h3><div className="mname" title={c.name}>{c.name}</div>{c.type !== "text" && !media[c.mediaId!] && <Err e="Bu klibin dosyası kitaplıkta yok. Klibi silin ya da yeni dosya ekleyin." />}
    {c.type === "image" && m && toPhoto && <button className="sbtn go" onClick={() => toPhoto(m, c.id)}>Fotoğrafta düzenle</button>}
    {c.text && <div className="grp"><textarea aria-label="Metin" rows={3} value={c.text.text} onChange={(e) => text({ text: e.target.value }, "text")} /><div className="two"><label className="fld"><span>Yazı tipi</span><select value={c.text.font} onChange={(e) => text({ font: e.target.value })}>{FONTS.map((f) => <option key={f} value={f}>{f.replace(" Variable", "")}</option>)}</select></label><label className="fld"><span>Renk</span><input type="color" value={c.text.color} onChange={(e) => text({ color: e.target.value }, "col")} /></label></div><Range label="Boyut" v={c.text.size} min={12} max={500} unit=" px" set={(size) => text({ size }, "size")} /><div className="row2"><button className={"sbtn" + (c.text.bold ? " on" : "")} aria-pressed={c.text.bold} onClick={() => text({ bold: !c.text!.bold })}><b>K</b></button><button className={"sbtn" + (c.text.italic ? " on" : "")} aria-pressed={c.text.italic} onClick={() => text({ italic: !c.text!.italic })}><i>T</i></button>{([["left", "Sola"], ["center", "Ortala"], ["right", "Sağa"]] as const).map(([a, n]) => <button key={a} className={"sbtn" + (c.text!.align === a ? " on" : "")} onClick={() => text({ align: a })}>{n}</button>)}</div><label className="chk"><input type="checkbox" checked={c.text.bgOn} onChange={(e) => text({ bgOn: e.target.checked })} />Arka plan kutusu {c.text.bgOn && <input type="color" aria-label="Kutu rengi" value={c.text.bg} onChange={(e) => text({ bg: e.target.value }, "bgc")} />}</label><label className="chk"><input type="checkbox" checked={c.text.typing} onChange={(e) => text({ typing: e.target.checked })} />Daktilo gibi yaz</label><div className="two"><Range label="Dış çizgi" v={c.text.stroke} min={0} max={30} set={(stroke) => text({ stroke }, "st")} /><label className="fld"><span>Çizgi rengi</span><input type="color" value={c.text.strokeColor} onChange={(e) => text({ strokeColor: e.target.value }, "stc")} /></label></div></div>}
    {c.src > 0 && <div className="grp"><h3>Hız</h3><div className="seg small">{[0.5, 1, 1.5, 2, 4].map((v) => <button key={v} className={c.speed === v ? "on" : ""} onClick={() => S.edit((q) => T.setSpeed(q, c.id, v))}>{v}x</button>)}</div></div>}
    {sound && <div className="grp"><h3>Ses</h3><Range label="Ses düzeyi" v={Math.round(c.volume * 100)} min={0} max={100} unit="%" set={(v) => set({ volume: v / 100 }, "vol")} /><label className="chk"><input type="checkbox" checked={c.muted} onChange={(e) => set({ muted: e.target.checked })} />Sessiz</label><div className="two"><Range label="Açılış" v={sec(c.fadeIn)} min={0} max={Math.min(5, half)} step={0.1} unit=" sn" set={(v) => set({ fadeIn: Math.round(v * p.fps) }, "fi")} /><Range label="Kapanış" v={sec(c.fadeOut)} min={0} max={Math.min(5, half)} step={0.1} unit=" sn" set={(v) => set({ fadeOut: Math.round(v * p.fps) }, "fo")} /></div></div>}
    {c.type !== "audio" && <><div className="grp"><h3>Geçişler</h3>{anim("enter", "Giriş")}{anim("exit", "Çıkış")}<p className="hint">Klip bir öncekine bitişikse giriş, iki klip arasında geçiş olur.</p></div>
      <div className="grp"><h3>Yerleşim</h3><Range label="Ölçek" v={Math.round(c.scale * 100)} min={5} max={400} unit="%" reset={100} set={(v) => set({ scale: v / 100 }, "sc")} /><Range label="Döndür" v={c.rotation} min={-180} max={180} unit="°" reset={0} set={(rotation) => set({ rotation }, "ro")} /><Range label="Opaklık" v={Math.round(c.opacity * 100)} min={0} max={100} unit="%" reset={100} set={(v) => set({ opacity: v / 100 }, "op")} /><Range label="Yavaş yakınlaşma" v={Math.round(c.zoomTo * 100)} min={50} max={200} unit="%" reset={100} set={(v) => set({ zoomTo: v / 100 }, "zo")} /><div className="row2">{c.type !== "text" && <div className="seg small">{([["cover", "Doldur"], ["contain", "Sığdır"]] as const).map(([v, n]) => <button key={v} className={c.fit === v ? "on" : ""} onClick={() => set({ fit: v })}>{n}</button>)}</div>}<button className="sbtn" onClick={() => set({ x: 0, y: 0, scale: 1, rotation: 0 })}>Ortala</button></div></div>
      {c.type !== "text" && <div className="grp"><h3>Renk</h3>{([["brightness", "Parlaklık"], ["contrast", "Kontrast"], ["saturation", "Doygunluk"]] as const).map(([k, n]) => <Range key={k} label={n} v={Math.round(c[k] * 100)} min={0} max={200} reset={100} unit="%" set={(v) => set({ [k]: v / 100 }, k)} />)}<Range label="Bulanıklık" v={c.blur} min={0} max={60} reset={0} set={(blur) => set({ blur }, "bl")} /></div>}</>}
  </aside>;
}

/* ---- export ---- */
interface Job { id: string; status: "queued" | "running" | "done" | "failed" | "cancelled"; progress: number; error: string | null; media: Media | null }
interface Engine { state: "missing" | "downloading" | "ready" | "failed" | "unsupported"; progress: number; error: string | null; mb: number; chrome: boolean }
interface RenderState { ready: boolean; reason: string | null; engine: Engine | null }
const lastJob = { current: null as Job | null };
/** The packaged app fetches Node and Remotion's encoder once, because that encoder may not be shipped inside the package. */
function EngineSetup({ e, set, fail }: { e: Engine; set: (s: RenderState) => void; fail: (m: string) => void }) {
  const call = (what: "install" | "cancel") => post<RenderState>(`/api/studio/engine/${what}`).then(set).catch((x) => fail(x.message)); const busy = e.state === "downloading";
  useEffect(() => { if (!busy) return; const t = setInterval(() => api<RenderState>("/api/studio/render/status").then(set).catch(() => {}), 600); return () => clearInterval(t); }, [busy]);
  return <div className="stack"><p className="hint">MP4 için video motoru bir kez indirilir: Node.js (nodejs.org) ve Remotion kodlayıcısı (npmjs.org), yaklaşık {e.mb} MB. Sonra internet gerekmez; videolarınız bu bilgisayardan çıkmaz.</p>
    {e.state === "failed" && <Err e={e.error ?? "İndirilemedi"} />}
    {busy ? <><progress max={1} value={e.progress} aria-label="İndirme" /><div className="row2"><span role="status">İndiriliyor, %{Math.round(e.progress * 100)}</span><button className="sbtn" onClick={() => call("cancel")}>Vazgeç</button></div></> : <button className="sbtn go" onClick={() => call("install")}>{e.state === "failed" ? "Yeniden dene" : "Video motorunu indir"}</button>}
  </div>;
}
function Export() {
  const { p, name } = useMontage(); const [st, setSt] = useState<RenderState | null>(null); const setup = st?.engine && st.engine.chrome && st.engine.state !== "ready" && st.engine.state !== "unsupported" ? st.engine : null; const [q, setQ] = useState<"high" | "draft">("high"); const [job, setJob] = useState<Job | null>(lastJob.current); const [err, setErr] = useState<string | null>(null); const live = job?.status === "queued" || job?.status === "running";
  const keep = (j: Job | null) => { lastJob.current = j; setJob(j); };
  useEffect(() => { api<RenderState>("/api/studio/render/status").then(setSt).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { if (!live) return; const t = setInterval(() => api<Job>(`/api/studio/render/${job!.id}`).then((j) => { keep(j); if (j.status === "done") useMedia.getState().load(); }).catch((e) => { setErr(e.message); keep(null); }), 700); return () => clearInterval(t); }, [job?.id, live]);
  const go = () => { setErr(null); post<Job>("/api/studio/render", { project: p, mode: "video", frame: 0, quality: q, name }).then(keep).catch((e) => setErr(e.message)); };
  return <div className="drop-menu right pad" style={{ width: 290 }}>
    {err && <Err e={err} />}{st && !st.ready && !setup && <p className="hint">{st.reason}</p>}{setup && <EngineSetup e={setup} set={setSt} fail={setErr} />}{!setup && <>
    <div className="seg small"><button className={q === "high" ? "on" : ""} onClick={() => setQ("high")}>Tam kalite</button><button className={q === "draft" ? "on" : ""} onClick={() => setQ("draft")}>Hızlı taslak (yarı boyut)</button></div>
    <p className="hint">{p.width} × {p.height}, {p.fps} kare/sn, {time(T.length(p), p.fps)}. Video bu bilgisayarda oluşturulur.</p>
    {live ? <><progress max={1} value={job!.progress} aria-label="İlerleme" /><div className="row2"><span role="status">{job!.status === "queued" ? "Sırada" : `%${Math.round(job!.progress * 100)}`}</span><button className="sbtn" onClick={() => post<Job>(`/api/studio/render/${job!.id}/cancel`).then(keep).catch((e) => setErr(e.message))}>Vazgeç</button></div></> : <button className="sbtn go" disabled={!st?.ready || !p.clips.length} onClick={go}>MP4 oluştur</button>}</>}
    {job?.status === "failed" && <Err e={job.error ?? "Oluşturulamadı"} />}{job?.status === "cancelled" && <p className="hint">Vazgeçildi.</p>}
    {job?.status === "done" && job.media && <button className="sbtn" onClick={async () => saveBlob(await (await fetch(job.media!.url)).blob(), job.media!.name)}>{job.media.name} indir ({(job.media.bytes / 1e6).toFixed(1)} MB)</button>}
  </div>;
}

export default function MontagePanel({ toPhoto, frameToPhoto }: { toPhoto?: (m: Media, clip: string) => void; frameToPhoto?: (b: Blob, name: string) => void }) {
  const s = useMontage(); const { p } = s; const root = useRef<HTMLDivElement>(null); const player = useRef<PlayerRef>(null); const [playing, setPlaying] = useState(false); const [out, setOut] = useState(false); const [busy, setBusy] = useState(false); const list = useMedia((x) => x.list); const media = useMemo<Links>(() => Object.fromEntries(list.map((m) => [m.id, { url: m.url }])), [list]);
  useEffect(() => { if (!s.msg) return; const t = setTimeout(() => s.set({ msg: null }), 5000); return () => clearTimeout(t); }, [s.msg]);
  useEffect(() => { if (!s.id || !s.dirty) return; const t = setTimeout(() => S.save().catch((e) => s.set({ msg: `Otomatik kayıt: ${e.message}` })), 3000); return () => clearTimeout(t); }, [s.id, s.dirty, s.p, s.name]); // once named and saved, it keeps itself saved
  useEffect(() => { for (const f of FONTS) document.fonts?.load(`700 20px "${f}"`).catch(() => {}); }, []);
  const seek = (f: number) => { const n = Math.max(0, Math.min(T.length(useMontage.getState().p) - 1, Math.round(f))); useMontage.setState({ frame: n }); player.current?.seekTo(n); };
  useEffect(() => { const t = setInterval(() => setPlaying(!!player.current?.isPlaying()), 200); return () => clearInterval(t); }, []);
  useEffect(() => { if (player.current && Math.abs(player.current.getCurrentFrame() - s.frame) > 1 && !player.current.isPlaying()) player.current.seekTo(s.frame); }, [p]);
  /** Without the renderer (packaged app) the plain picture of the video under the playhead is taken instead. */
  const rawFrame = async () => {
    const top = p.tracks.filter((t) => t.kind === "visual" && !t.hidden).reverse().flatMap((t) => p.clips.filter((c) => c.track === t.id && c.type === "video" && s.frame >= c.from && s.frame < T.end(c)))[0]; const url = top?.mediaId && media[top.mediaId]?.url; if (!url) throw new Error("Oynatma çizgisinin altında video yok.");
    const want = (top.trim + (s.frame - top.from) * top.speed) / p.fps; const v = [...root.current!.querySelectorAll<HTMLVideoElement>(".mprev video")].filter((x) => x.src.includes(url) && x.videoWidth).sort((a, b) => Math.abs(a.currentTime - want) - Math.abs(b.currentTime - want))[0]; if (!v) throw new Error("Video henüz yüklenmedi, birazdan yeniden deneyin.");
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d")!.drawImage(v, 0, 0); const b = await new Promise<Blob | null>((ok) => c.toBlob(ok)); if (!b) throw new Error("Kare alınamadı"); frameToPhoto!(b, `${s.name} kare`); usePhoto.setState({ msg: "Videonun ham karesi alındı; metin ve efektler dahil değil." });
  };
  const grabFrame = async () => { setBusy(true); try { if (!(await api("/api/studio/render/status")).ready) return await rawFrame(); let j = await post<Job>("/api/studio/render", { project: p, mode: "still", frame: s.frame, quality: "high", name: `${s.name} kare` }); while (j.status === "queued" || j.status === "running") { await new Promise((r) => setTimeout(r, 400)); j = await api<Job>(`/api/studio/render/${j.id}`); } if (!j.media) throw new Error(j.error ?? "Kare alınamadı"); useMedia.getState().load(); frameToPhoto!(await (await fetch(j.media.url)).blob(), j.media.name); } catch (e: any) { s.set({ msg: e.message }); } finally { setBusy(false); } };
  const key = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && (t as HTMLInputElement).type !== "range") return; if (t.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return; const mod = e.metaKey || e.ctrlKey; const k = e.key.toLowerCase(); let hit = true;
    if (mod && k === "z") e.shiftKey ? s.redo() : s.undo(); else if (mod && k === "y") s.redo(); else if (mod && k === "s") S.save().then(() => s.set({ msg: "Kaydedildi" })).catch((x) => s.set({ msg: x.message })); else if (mod && k === "d") { if (s.sel) { const r = T.duplicate(p, s.sel); s.commit(r.p); s.set({ sel: r.id }); } } else if (mod) hit = false;
    else if (k === " ") player.current?.toggle(); else if (k === "s") S.splitHere(); else if ((k === "delete" || k === "backspace") && s.sel) s.commit(e.shiftKey ? T.ripple(p, s.sel) : T.remove(p, s.sel)); else if (k === "arrowleft") seek(s.frame - (e.shiftKey ? p.fps : 1)); else if (k === "arrowright") seek(s.frame + (e.shiftKey ? p.fps : 1)); else if (k === "home") seek(0); else if (k === "end") seek(1e9); else if (k === "escape") { s.set({ sel: null }); setOut(false); } else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); }
  };
  const sel = T.get(p, s.sel);
  return (
    <div ref={root} className="studio montage" tabIndex={-1} onKeyDown={key} onPointerDown={(e) => { if (!(e.target as Element).closest("input,textarea,select,.mclip,button")) root.current?.focus({ preventScroll: true }); }}>
      <DocBar kind="montage" id={s.id} name={s.name} dirty={s.dirty} setName={(name) => s.set({ name, dirty: true })} onNew={S.reset} onOpen={S.open} onSave={S.save}>
        <button className="sbtn" disabled={!s.past.length} onClick={s.undo}>Geri al</button><button className="sbtn" disabled={!s.future.length} onClick={s.redo}>Yinele</button>
        <div className="drop"><button className="sbtn go" aria-expanded={out} onClick={() => setOut(!out)}>Dışa aktar</button>{out && <Export />}</div>
      </DocBar>
      <div className="studio-body"><Library /><Preview player={player} media={media} /><Settings toPhoto={toPhoto} media={media} /></div>
      <div className="mbar"><button className="sbtn" onClick={() => player.current?.toggle()}>{playing ? "Duraklat" : "Oynat"}</button><output>{time(s.frame, p.fps)} / {time(T.length(p), p.fps)}</output><button className="sbtn" disabled={!p.clips.length} onClick={S.splitHere} title="Kes (S)">Kes</button><button className="sbtn" disabled={!sel} onClick={() => { const r = T.duplicate(p, sel!.id); s.commit(r.p); s.set({ sel: r.id }); }}>Çoğalt</button><button className="sbtn bad" disabled={!sel} onClick={() => s.commit(T.remove(p, sel!.id))}>Sil</button>{frameToPhoto && <button className="sbtn" disabled={!p.clips.length || busy} onClick={grabFrame}>{busy ? "Kare alınıyor…" : "Kareyi fotoğrafa gönder"}</button>}<span style={{ flex: 1 }} /><label className="chk">Yakınlık <input type="range" aria-label="Zaman çizelgesi yakınlığı" min={-2} max={3.2} step={0.05} value={Math.log(s.px)} onChange={(e) => s.set({ px: Math.exp(+e.target.value) })} /></label></div>
      <Timeline seek={seek} media={media} />{s.msg && <div className="pmsg" role="status">{s.msg}</div>}
    </div>
  );
}
