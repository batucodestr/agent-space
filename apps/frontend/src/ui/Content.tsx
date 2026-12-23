import { useEffect, useState } from "react";
import { api, getToken, post } from "../api";
import { useStore } from "../store";
import { Err, Intro, btn, card, danger, input, mono, page, tap } from "./kit";

type Tab = "tasks" | "queue" | "settings";
const jobColor: Record<string, string> = { queued: "var(--text-2)", running: "var(--info)", done: "var(--ok)", failed: "var(--err)", cancelled: "var(--text-3)" };
const revColor: Record<string, string> = { pending: "var(--warn)", approved: "var(--ok)", rejected: "var(--err)" };
const mb = (n: number) => (n / 2 ** 20).toFixed(2) + " MB";

/** Images are served behind the access token, so they are fetched with the header and shown from a blob URL. */
function useBlobUrl(id: string) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null; let dead = false;
    fetch(`/api/content/assets/${id}/file`, { headers: { "X-Agent-Space-Token": getToken() } })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => { if (!dead) { url = URL.createObjectURL(b); setSrc(url); } }).catch(() => setSrc(null));
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return src;
}

function AssetMedia({ a }: { a: any }) {
  const src = useBlobUrl(a.id);
  const [text, setText] = useState("");
  useEffect(() => {
    if (a.kind !== "subtitles") return; let dead = false;
    fetch(`/api/content/assets/${a.id}/file`, { headers: { "X-Agent-Space-Token": getToken() } }).then((r) => r.text()).then((t) => { if (!dead) setText(t); }).catch(() => {});
    return () => { dead = true; };
  }, [a.id, a.kind]);
  if (a.kind === "image") return <AssetImg id={a.id} />;
  if (a.kind === "video") return src ? <video aria-label="Video önizleme" src={src} controls playsInline style={{ width: "100%", maxHeight: 360, borderRadius: 6, background: "#000" }} /> : <div style={{ height: 120, background: "var(--bg)", borderRadius: 6 }} />;
  if (a.kind === "audio") return src ? <audio aria-label="Seslendirme önizleme" src={src} controls style={{ width: "100%" }} /> : null;
  return <pre style={{ ...mono, fontSize: 11, maxHeight: 120, overflow: "auto", margin: 0, background: "var(--bg)", padding: 6, borderRadius: 6, whiteSpace: "pre-wrap" }}>{text}</pre>;
}

const KIND_LABEL: Record<string, string> = { image: "Yapay zekâ ile üretilmiş görsel", video: "FFmpeg hareketli grafik videosu — yapay zekâ videosu DEĞİL", audio: "Seslendirme (Piper TTS)", subtitles: "Altyazı (.srt)" };
const EXT: Record<string, string> = { "image/png": "png", "video/mp4": "mp4", "audio/wav": "wav", "text/plain": "srt" };

function AssetImg({ id, style }: { id: string; style?: React.CSSProperties }) {
  const src = useBlobUrl(id);
  return src ? <img alt="generated asset" src={src} style={{ width: "100%", borderRadius: 6, display: "block", background: "var(--bg)", ...style }} /> : <div style={{ height: 120, background: "var(--bg)", borderRadius: 6 }} />;
}

async function download(id: string, ext = "png") {
  const r = await fetch(`/api/content/assets/${id}/file`, { headers: { "X-Agent-Space-Token": getToken() } });
  const a = document.createElement("a"); a.href = URL.createObjectURL(await r.blob()); a.download = `${id}.${ext}`; a.click(); URL.revokeObjectURL(a.href);
}

function AssetCard({ a, reload, setErr }: { a: any; reload: () => void; setErr: (e: string | null) => void }) {
  const [note, setNote] = useState("");
  const decide = (decision: string) => post(`/api/content/assets/${a.id}/review`, { decision, note }).then(() => { setErr(null); reload(); }).catch((e) => setErr(e.message));
  return (
    <div style={{ ...card, padding: 8, display: "grid", gap: 6, borderTop: `3px solid ${revColor[a.review]}` }}>
      <AssetMedia a={a} />
      <div style={{ fontSize: 11, color: "var(--text-2)" }}>{a.kind === "image" ? `${a.meta.aspect} · ${a.meta.width}×${a.meta.height} · ${a.meta.quality} · seed ${a.meta.seed} · ` : a.kind === "video" ? `${a.meta.aspect} · ${a.meta.width}×${a.meta.height} · ${a.meta.seconds != null ? a.meta.seconds.toFixed(1) + "s · " : ""}voice: ${a.meta.voice} · timing ${a.meta.timing} · ` : ""}{mb(a.bytes)}</div>
      <div style={{ fontSize: 11, color: "var(--text-2)" }}><b style={{ color: "var(--text)" }}>{KIND_LABEL[a.kind] ?? a.kind}</b>{a.meta.model ? ` · ${a.meta.model}` : ""}</div>
      {a.kind === "image" && <div style={{ fontSize: 12 }}>{a.meta.prompt}</div>}
      <input aria-label="İnceleme notu" style={input} placeholder="not (isteğe bağlı)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <button style={btn} disabled={a.review === "approved"} onClick={() => decide("approved")}>Onayla</button>
        <button style={danger} disabled={a.review === "rejected"} onClick={() => decide("rejected")}>Reddet</button>
        <button style={btn} onClick={() => download(a.id, EXT[a.mime] ?? "bin").catch((e) => setErr(e.message))}>İndir</button>
        <span style={{ color: revColor[a.review], fontSize: 12 }}>{a.review}</span>
      </div>
      {a.review_note && <div style={{ fontSize: 11, color: "var(--text-2)" }}>not: {a.review_note}</div>}
    </div>
  );
}

function TaskDetail({ id, formats, last, setErr }: { id: string; formats: any; last?: string; setErr: (e: string | null) => void }) {
  const [t, setT] = useState<any>(null); const [script, setScript] = useState(""); const [dirty, setDirty] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]); const [assets, setAssets] = useState<any[]>([]);
  const [prompt, setPrompt] = useState(""); const [aspect, setAspect] = useState("4:5"); const [quality, setQuality] = useState("preview"); const [count, setCount] = useState(1);
  const [tools, setTools] = useState<any>(null); const [pick, setPick] = useState<string[]>([]); const [narr, setNarr] = useState(""); const [voice, setVoice] = useState(true);
  const [vAspect, setVAspect] = useState("9:16"); const [vQuality, setVQuality] = useState("preview");
  useEffect(() => { api("/api/content/status").then(setTools).catch(() => {}); }, [id]);
  const load = () => Promise.all([api(`/api/content/tasks/${id}`), api(`/api/content/jobs?task_id=${id}`), api(`/api/content/assets?task_id=${id}`)]).then(([tk, j, a]) => {
    setT(tk); setJobs(j); setAssets(a); if (!dirty) setScript(tk.script);
  }).catch((e) => setErr(e.message));
  useEffect(() => { setDirty(false); }, [id]);
  useEffect(() => { load(); }, [id, last]);
  useEffect(() => { // script drafting is an agent task: poll while it runs (agent events also refresh `last`)
    if (!t || !["queued", "running"].includes(t.script_state)) return; const h = setInterval(load, 2500); return () => clearInterval(h);
  }, [t?.script_state, id]);
  if (!t) return null;
  const save = () => api(`/api/content/tasks/${id}`, { method: "PUT", body: JSON.stringify({ script }) }).then(() => { setDirty(false); setErr(null); load(); }).catch((e) => setErr(e.message));
  const draft = () => post(`/api/content/tasks/${id}/script`, {}).then(() => { setErr(null); load(); }).catch((e) => setErr(e.message));
  const gen = () => post(`/api/content/tasks/${id}/images`, { prompt, aspect, quality, count }).then(() => { setErr(null); load(); }).catch((e) => setErr(e.message));
  const approved = assets.filter((a) => a.kind === "image" && a.review === "approved");
  const togglePick = (aid: string) => setPick(pick.includes(aid) ? pick.filter((x) => x !== aid) : [...pick, aid]);
  const render = () => post(`/api/content/tasks/${id}/video`, { asset_ids: pick, narration: narr, voice, aspect: vAspect, quality: vQuality }).then(() => { setErr(null); load(); }).catch((e) => setErr(e.message));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>{t.title} <span style={{ fontWeight: 400, color: "var(--text-2)", fontSize: 12 }}>· {formats[t.format]} · {t.language}</span></b>
        {t.topic && <div style={{ fontSize: 12, color: "var(--text-2)" }}>{t.topic}</div>}
        <textarea aria-label="Senaryo" style={{ ...input, minHeight: 200, ...mono, width: "100%", boxSizing: "border-box" }} value={script} placeholder="Senaryo (kendiniz yazın ya da Senaryo Yazarı ajandan taslak isteyin)" onChange={(e) => { setScript(e.target.value); setDirty(true); }} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button style={btn} disabled={!dirty} onClick={save}>Senaryoyu kaydet</button>
          <button style={btn} disabled={["queued", "running"].includes(t.script_state)} onClick={draft}>Senaryo Yazarı ile taslak oluştur</button>
          {t.script_state !== "none" && <span style={{ fontSize: 12, color: t.script_state === "failed" ? "var(--err)" : "var(--text-2)" }}>taslak: {t.script_state}{t.script_error ? ` — ${t.script_error}` : ""}</span>}
          {t.script_state === "queued" && <span style={{ fontSize: 12, color: "var(--warn)" }}>waits until the Scriptwriter has a verified runtime (Agents screen)</span>}
        </div>
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Görsel üret (yerel, ComfyUI)</b>
        <textarea aria-label="Görsel istemi" style={{ ...input, minHeight: 56, width: "100%", boxSizing: "border-box" }} placeholder="Görsel istemi (prompt)" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select aria-label="En-boy oranı" style={input} value={aspect} onChange={(e) => setAspect(e.target.value)}>{Object.keys(formats.__aspects ?? {}).map((k) => <option key={k}>{k}</option>)}</select>
          <select aria-label="Kalite" style={input} value={quality} onChange={(e) => setQuality(e.target.value)}><option value="preview">önizleme (yarı boyut, hızlı)</option><option value="final">nihai (tam boyut)</option></select>
          <label style={{ fontSize: 12 }}>adet <input aria-label="Adet" type="number" min={1} max={4} style={{ ...input, width: 54 }} value={count} onChange={(e) => setCount(Math.max(1, Math.min(4, +e.target.value || 1)))} /></label>
          <button style={btn} disabled={!prompt.trim()} onClick={gen}>Üret</button>
          <span style={{ fontSize: 12, color: "var(--text-2)" }}>aynı anda bir iş; önizlemeyle başlayın</span>
        </div>
        {jobs.length > 0 && <div style={{ display: "grid", gap: 3 }}>{jobs.slice(0, 6).map((j) => (
          <div key={j.id} style={{ fontSize: 12, display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ color: jobColor[j.status] }}>●</span> {j.kind === "video" ? "video" : "image"} {j.params.aspect} {j.params.quality} · {j.status}{j.usage?.duration_s != null ? ` · ${j.usage.duration_s}s` : ""}{j.kind === "video" && j.usage?.timing ? ` · timing ${j.usage.timing}` : ""}
            {j.error && <span style={{ color: "var(--err)" }}>{j.error}</span>}
            {(j.status === "queued" || j.status === "running") && <button style={{ ...danger, padding: "0 8px" }} onClick={() => post(`/api/content/jobs/${j.id}/cancel`).then(load).catch((e) => setErr(e.message))}>İptal et</button>}
          </div>))}</div>}
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Video birleştir (FFmpeg hareketli grafik, yapay zekâ videosu değil)</b>
        <div style={{ fontSize: 12, color: "var(--text-2)" }}><b>Onayladığınız</b> görseller üzerinde yavaş yakınlaştırma, Piper ile seslendirme ve gömülü altyazı. Görseller işaretlediğiniz sırayla gelir; her görsel, cümlelerinden kendi payı okunurken ekranda kalır.</div>
        {approved.length === 0 ? <div style={{ fontSize: 12, color: "var(--warn)" }}>Henüz onaylı görsel yok — önce yukarıdan birkaçını onaylayın.</div> :
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{approved.map((a) => (
            <label key={a.id} style={{ fontSize: 11, display: "grid", gap: 2, width: 90, cursor: "pointer", outline: pick.includes(a.id) ? "2px solid var(--ok)" : "1px solid var(--border-strong)", borderRadius: 6, padding: 3 }}>
              <AssetImg id={a.id} /><span><input type="checkbox" aria-label={`${a.id} görselini kullan`} checked={pick.includes(a.id)} onChange={() => togglePick(a.id)} /> {pick.includes(a.id) ? `#${pick.indexOf(a.id) + 1}` : "use"}</span>
            </label>))}</div>}
        <textarea aria-label="Seslendirme metni" style={{ ...input, minHeight: 90, width: "100%", boxSizing: "border-box" }} placeholder="Seslendirme metni (her satıra ya da noktaya bir cümle). Yalnızca okunacak sözler — etiket veya sahne notu yazmayın." value={narr} onChange={(e) => setNarr(e.target.value)} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button style={btn} onClick={() => setNarr(script)} disabled={!script.trim()}>Senaryodan kopyala</button>
          <select aria-label="Video en-boy oranı" style={input} value={vAspect} onChange={(e) => setVAspect(e.target.value)}>{["9:16", "1:1", "4:5", "16:9"].map((k) => <option key={k}>{k}</option>)}</select>
          <select aria-label="Video kalitesi" style={input} value={vQuality} onChange={(e) => setVQuality(e.target.value)}><option value="preview">önizleme (yarı boyut)</option><option value="final">nihai (tam boyut)</option></select>
          <label style={{ fontSize: 12 }}><input type="checkbox" aria-label="Ses kullan" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> ses (Piper)</label>
          <button style={btn} disabled={!pick.length || !narr.trim()} onClick={render}>Videoyu oluştur</button>
        </div>
        {tools && !tools.ffmpeg?.found && <div style={{ fontSize: 12, color: "var(--err)" }}>ffmpeg not found: {tools.ffmpeg?.error}</div>}
        {tools && voice && !tools.tts?.ready && <div style={{ fontSize: 12, color: "var(--warn)" }}>Ses hazır değil: {tools.tts?.reason}. Sessiz video için "ses" kutusunu kaldırın; altyazı zamanlaması tahmin edilir.</div>}
        {tools && !voice && <div style={{ fontSize: 12, color: "var(--warn)" }}>Ses olmadan altyazı zamanlaması metin uzunluğundan tahmin edilir.</div>}
      </div>
      {assets.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>{assets.map((a) => <AssetCard key={a.id} a={a} reload={load} setErr={setErr} />)}</div>}
    </div>
  );
}

function Tasks({ last, setErr }: { last?: string; setErr: (e: string | null) => void }) {
  const [tasks, setTasks] = useState<any[]>([]); const [meta, setMeta] = useState<any>({ formats: {}, aspects: {} }); const [sel, setSel] = useState<string | null>(null);
  const [title, setTitle] = useState(""); const [topic, setTopic] = useState(""); const [format, setFormat] = useState("reel"); const [language, setLanguage] = useState("Turkish");
  const load = () => api("/api/content/tasks").then(setTasks).catch((e) => setErr(e.message));
  useEffect(() => { api("/api/content/formats").then(setMeta).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { load(); }, [last]);
  const create = () => post("/api/content/tasks", { title, topic, format, language }).then((t) => { setTitle(""); setTopic(""); setErr(null); setSel(t.id); load(); }).catch((e) => setErr(e.message));
  const formats = { ...meta.formats, __aspects: meta.aspects };
  return (
    <div className="split-2" style={{ ["--split" as string]: "300px", gap: 16, alignItems: "start" }}>
      <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
        <div style={{ ...card, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, boxSizing: "border-box" }}>
          <b>Yeni içerik görevi</b>
          <input aria-label="Başlık" style={{ ...input, width: "100%", boxSizing: "border-box" }} placeholder="Başlık" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea aria-label="Konu" style={{ ...input, minHeight: 50, width: "100%", boxSizing: "border-box" }} placeholder="Konu / notlar" value={topic} onChange={(e) => setTopic(e.target.value)} />
          <div style={{ display: "flex", gap: 6, minWidth: 0 }}>
            <select aria-label="Biçim" style={{ ...input, flex: 1, minWidth: 0 }} value={format} onChange={(e) => setFormat(e.target.value)}>{Object.entries(meta.formats).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select>
            <input aria-label="Dil" style={{ ...input, width: 72, boxSizing: "border-box" }} value={language} onChange={(e) => setLanguage(e.target.value)} />
          </div>
          <button style={btn} disabled={!title.trim()} onClick={create}>Görev oluştur</button>
        </div>
        {tasks.map((t) => (
          <div key={t.id} {...tap(() => setSel(t.id))} aria-pressed={sel === t.id} style={{ ...card, padding: 10, cursor: "pointer", borderLeft: `3px solid ${sel === t.id ? "var(--info)" : "var(--border)"}` }}>
            <b style={{ fontSize: 13 }}>{t.title}</b>
            <div style={{ fontSize: 11, color: "var(--text-2)" }}>{meta.formats?.[t.format] ?? t.format} · senaryo: {t.script ? "var" : "yok"}{t.script_state !== "none" ? ` (${t.script_state})` : ""}</div>
          </div>
        ))}
      </div>
      <div>{sel ? <TaskDetail id={sel} formats={formats} last={last} setErr={setErr} /> : <div style={{ color: "var(--text-2)" }}>Bir içerik görevi oluşturun ya da seçin.</div>}</div>
    </div>
  );
}

function Queue({ last, setErr }: { last?: string; setErr: (e: string | null) => void }) {
  const [assets, setAssets] = useState<any[]>([]);
  const load = () => api("/api/content/assets?review=pending").then(setAssets).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [last]);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <b>Kararınızı bekleyenler ({assets.length})</b>
      <div style={{ fontSize: 12, color: "var(--text-2)" }}>Buradan hiçbir şey yayınlanmaz. Onaylamak yalnızca varlığı sonraki adımlar için hazır işaretler.</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>{assets.map((a) => <AssetCard key={a.id} a={a} reload={load} setErr={setErr} />)}</div>
    </div>
  );
}

function SettingsTab({ setErr }: { setErr: (e: string | null) => void }) {
  const [cfg, setCfg] = useState<any>(null); const [st, setSt] = useState<any>(null); const [use, setUse] = useState<any>(null);
  const fail = (e: Error) => setErr(e.message);
  const load = () => { api("/api/content/config").then(setCfg).catch(fail); api("/api/content/status").then(setSt).catch(fail); api("/api/content/usage").then(setUse).catch(fail); };
  const [cmdText, setCmdText] = useState("");
  useEffect(() => { load(); }, []);
  useEffect(() => { if (cfg) setCmdText((c) => c || (cfg.piper_cmd ?? []).join("\n")); }, [cfg?.piper_cmd]);
  if (!cfg) return null;
  const set = (k: string, v: any) => setCfg({ ...cfg, [k]: v });
  const save = () => {
    const bad = (["steps", "cfg", "timeout_s"] as const).filter((k) => !Number.isFinite(Number(String(cfg[k]).trim())) || String(cfg[k]).trim() === "");
    if (bad.length) return setErr(`Sayı olmalı: ${bad.join(", ")}`);
    return api("/api/content/config", { method: "PUT", body: JSON.stringify({ comfyui_url: cfg.comfyui_url, checkpoint: cfg.checkpoint || undefined, steps: +cfg.steps, cfg: +cfg.cfg, sampler: cfg.sampler, scheduler: cfg.scheduler, negative: cfg.negative, timeout_s: +cfg.timeout_s, ffmpeg_bin: cfg.ffmpeg_bin || undefined, piper_model: cfg.piper_model || undefined, piper_cmd: cmdText.trim() ? cmdText.split("\n").map((x) => x.trim()).filter(Boolean) : undefined }) })
    .then((c) => { setCfg(c); setCmdText((c.piper_cmd ?? []).join("\n")); setErr(null); load(); }).catch((e) => setErr(e.message));
  };
  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 760 }}>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Görsel motoru (ComfyUI)</b>
        <div style={{ fontSize: 12, color: st?.reachable ? "var(--ok)" : "var(--err)" }}>{st ? (st.reachable ? `erişilebilir · ${st.checkpoints.length} checkpoint kurulu` : `erişilemiyor: ${st.error ?? ""}`) : "checking…"}</div>
        <label style={{ fontSize: 12 }}>ComfyUI adresi (http yalnızca localhost için)<input aria-label="ComfyUI URL" style={{ ...input, width: "100%" }} value={cfg.comfyui_url} onChange={(e) => set("comfyui_url", e.target.value)} /></label>
        <label style={{ fontSize: 12 }}>Checkpoint
          <select aria-label="Checkpoint" style={{ ...input, width: "100%" }} value={cfg.checkpoint ?? ""} onChange={(e) => set("checkpoint", e.target.value)}>
            <option value="">— seçin —</option>{(st?.checkpoints ?? []).map((c: string) => <option key={c}>{c}</option>)}
          </select></label>
        <div style={{ display: "flex", gap: 8 }}>
          <label style={{ fontSize: 12 }}>steps <input style={{ ...input, width: 60 }} value={cfg.steps} onChange={(e) => set("steps", e.target.value)} /></label>
          <label style={{ fontSize: 12 }}>cfg <input style={{ ...input, width: 60 }} value={cfg.cfg} onChange={(e) => set("cfg", e.target.value)} /></label>
          <label style={{ fontSize: 12 }}>sampler <input style={{ ...input, width: 100 }} value={cfg.sampler} onChange={(e) => set("sampler", e.target.value)} /></label>
          <label style={{ fontSize: 12 }}>timeout s <input style={{ ...input, width: 70 }} value={cfg.timeout_s} onChange={(e) => set("timeout_s", e.target.value)} /></label>
        </div>
        <div style={{ fontSize: 12, color: "var(--text-2)" }}>Şu an SD 1.5 / SDXL tarzı checkpoint'ler için basit bir metinden-görsele akışı kurulur. Diğer mimariler (FLUX, Qwen-Image) kendi akışını gerektirir ve henüz bağlı değildir.</div>
        <div><button style={btn} onClick={save}>Kaydet</button> <button style={btn} onClick={load}>Yeniden kontrol et</button></div>
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Ses ve video (Piper + FFmpeg)</b>
        <div style={{ fontSize: 12, color: st?.ffmpeg?.found ? "var(--ok)" : "var(--err)" }}>{st ? (st.ffmpeg?.found ? `ffmpeg: ${st.ffmpeg.version}${!st.ffmpeg.zoompan_filter ? " — zoompan filtresi yok, video üretilemez" : st.ffmpeg.subtitles_filter ? " · altyazı görüntüye gömülür" : " · libass yok: altyazı ayrı seçilebilir iz olarak eklenir"}` : `ffmpeg: ${st.ffmpeg?.error}`) : "checking…"}</div>
        <div style={{ fontSize: 12, color: st?.tts?.ready ? "var(--ok)" : "var(--warn)" }}>{st ? (st.tts?.ready ? "Piper: hazır (test sesi kulakla değerlendirilmedi — seslendirme varlığını dinleyin)" : `Piper: ${st.tts?.reason}`) : ""}</div>
        <label style={{ fontSize: 12 }}>Piper komutu, her satıra bir argüman ({"{model}"} ve {"{out}"} içermeli; metin stdin ile gönderilir)
          <textarea aria-label="Piper komutu" style={{ ...input, ...mono, width: "100%", boxSizing: "border-box", minHeight: 90 }} placeholder={"piper\n--model\n{model}\n--output_file\n{out}"} value={cmdText} onChange={(e) => setCmdText(e.target.value)} /></label>
        <label style={{ fontSize: 12 }}>Piper ses modeli (.onnx dosya yolu)<input aria-label="Piper modeli" style={{ ...input, width: "100%" }} value={cfg.piper_model ?? ""} onChange={(e) => set("piper_model", e.target.value)} /></label>
        <label style={{ fontSize: 12 }}>ffmpeg<input aria-label="ffmpeg" style={{ ...input, width: "100%" }} value={cfg.ffmpeg_bin} onChange={(e) => set("ffmpeg_bin", e.target.value)} /></label>
        <div style={{ fontSize: 12, color: "var(--text-2)" }}>Piper seslerinin kendi lisansları vardır ve Türkçe ses kalitesi doğrulanmamıştır: herhangi bir şey yayınlamadan önce bir deneme dinleyin. Bu alanları saklamak için yukarıdaki Kaydet düğmesini kullanın.</div>
      </div>
      {use && <div style={{ ...card, display: "grid", gap: 4, fontSize: 13 }}>
        <b>Ölçülen kullanım (bu makine)</b>
        <div>Üretilen görsel: {use.image_jobs_done} · başarısız iş: {use.jobs_failed} · diskteki medya: {mb(use.storage_bytes)}</div>
        <div>Oluşturulan video: {use.video_jobs_done} ({use.video_seconds_produced} sn video) · ortanca süre: {use.median_video_render_seconds != null ? `${use.median_video_render_seconds} sn` : "henüz ölçüm yok"}</div>
        <div>Dış API harcaması: ${use.external_api_cost_usd.toFixed(2)}</div>
        <div>Görsel başına ortanca süre: {use.median_image_seconds != null ? `${use.median_image_seconds} sn` : "henüz ölçüm yok"} (önizleme: {use.per_quality.preview.median_s ?? "–"}s, nihai: {use.per_quality.final.median_s ?? "–"}s)</div>
        <div style={{ fontSize: 11, color: "var(--text-2)" }}>{use.note}</div>
      </div>}
    </div>
  );
}

export default function Content() {
  const last = useStore((s) => s.events[0]?.id); const [tab, setTab] = useState<Tab>("tasks"); const [err, setErr] = useState<string | null>(null);
  return (
    <div style={page}>
      <Intro>Kısa video/Reels içeriğini adım adım üretin: konu → senaryo → görseller → seslendirme → video. Her varlık sizin onayınızdan geçer ve buradan hiçbir şey otomatik yayınlanmaz.</Intro>
      <h2 style={{ margin: 0 }}>Batu Codes İçerik Stüdyosu</h2>
      <div style={{ display: "flex", gap: 6 }}>
        {([["tasks", "İçerik görevleri"], ["queue", "Onay kuyruğu"], ["settings", "Ayarlar ve kullanım"]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} style={{ ...btn, background: tab === k ? "var(--accent-bg)" : btn.background }} onClick={() => { setTab(k); setErr(null); }}>{l}</button>
        ))}
      </div>
      <Err e={err} />
      {tab === "tasks" && <Tasks last={last} setErr={setErr} />}
      {tab === "queue" && <Queue last={last} setErr={setErr} />}
      {tab === "settings" && <SettingsTab setErr={setErr} />}
    </div>
  );
}
