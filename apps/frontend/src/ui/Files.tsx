import { useEffect, useState } from "react";
import { api, post, q } from "../api";
import { Diff, Err, Intro, btn, card, input, mono, tap } from "./kit";

export default function Files() {
  const [servers, setServers] = useState<any[]>([]); const [sid, setSid] = useState("");
  const base = sid ? `/api/servers/${sid}` : "/api";
  const [roots, setRoots] = useState<{ path: string }[]>([]); const [dir, setDir] = useState(""); const [entries, setEntries] = useState<any[]>([]);
  const [file, setFile] = useState<any>(null); const [text, setText] = useState(""); const [diff, setDiff] = useState("");
  const [pending, setPending] = useState<any[]>([]); const [search, setSearch] = useState(""); const [hits, setHits] = useState<any[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const catchE = (e: Error) => setErr(e.message);
  const loadPending = () => api("/api/changes?status=pending").then(setPending);
  useEffect(() => { api("/api/servers").then(setServers).catch(() => {}); loadPending(); }, []);
  useEffect(() => { setDir(""); setEntries([]); setFile(null); setHits(null); setErr(null); api(`${base}/roots`).then((r) => { setRoots(r); if (r[0]) open(r[0].path); }).catch(catchE); }, [sid]);
  const open = (p: string) => api(base + "/fs/list" + q({ path: p })).then((e) => { setDir(p); setEntries(e); setHits(null); setErr(null); }).catch(catchE);
  const openFile = (p: string) => api(base + "/fs/read" + q({ path: p })).then((f) => { setFile(f); setText(f.content ?? ""); setDiff(""); setErr(null); }).catch(catchE);
  const save = () => api(base + "/fs/write", { method: "PUT", body: JSON.stringify({ path: file.path, content: text, expected_sha: file.sha }) })
    .then((r) => { setDiff(r.diff); setFile({ ...file, sha: r.sha, content: text }); setErr(null); }).catch(catchE);
  const up = dir.replace(/\/[^/]+\/?$/, "") || "/";
  const atRoot = roots.some((r) => r.path.replace(/\/+$/, "") === dir.replace(/\/+$/, ""));  // nothing above an allowed root is reachable
  const find = () => { if (dir && search.trim()) api(base + "/fs/search" + q(sid ? { path: dir, q: search.trim() } : { path: dir, q: search.trim(), content: true })).then(setHits).catch(catchE); };
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0, gap: 12, padding: 12, overflow: "hidden" }}>
    <Intro>İzin verilen klasörlerdeki dosyalara göz atın, arayın ve düzenleyin. Ajanların önerdiği değişiklikler burada fark (diff) olarak görünür; siz kabul etmeden dosyaya yazılmaz.</Intro>
    <div style={{ display: "flex", flex: 1, minWidth: 0, minHeight: 0, gap: 12, overflow: "hidden" }}>
      <div style={{ ...card, width: 300, overflow: "auto" }}>
        <select aria-label="Makine" style={{ ...input, width: "100%", marginBottom: 6 }} value={sid} onChange={(e) => setSid(e.target.value)}><option value="">Bu makine (yerel)</option>{servers.map((s) => <option key={s.id} value={s.id}>{s.name} (uzak)</option>)}</select>
        <select aria-label="İzinli klasöre git" style={{ ...input, width: "100%" }} value="" onChange={(e) => e.target.value && open(e.target.value)}><option value="">İzinli klasöre git…</option>{roots.map((r) => <option key={r.path}>{r.path}</option>)}</select>
        <div style={{ ...mono, margin: "8px 0", wordBreak: "break-all" }}>{dir}</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          <input aria-label="Dosya ara" style={{ ...input, flex: 1, minWidth: 0 }} placeholder={sid ? "ad ara" : "ad/içerik ara"} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} />
          <button style={btn} disabled={!dir || !search.trim()} onClick={find}>Ara</button>
        </div>
        {hits && <div style={{ ...mono, marginBottom: 8 }}>{hits.length === 0 ? <div style={{ color: "var(--text-3)" }}>Eşleşme yok.</div> : hits.map((h, i) => <div key={i} style={{ cursor: "pointer", color: "var(--info)" }} {...tap(() => openFile(h.path))}>{h.path.replace(dir, "")}{h.line ? `:${h.line}` : ""}</div>)}<a style={{ cursor: "pointer" }} {...tap(() => setHits(null))}>temizle</a></div>}
        {dir && !atRoot && <div style={{ cursor: "pointer", color: "var(--info)", ...mono }} {...tap(() => open(up))} aria-label="Üst klasör">..</div>}
        {entries.map((e) => (
          <div key={e.name} style={{ ...mono, cursor: e.blocked ? "not-allowed" : "pointer", color: e.blocked ? "var(--text-3)" : e.type === "dir" ? "var(--info)" : "var(--text)", padding: "1px 0" }}
            {...(e.blocked ? { "aria-disabled": true } : tap(() => (e.type === "dir" ? open(`${dir}/${e.name}`) : openFile(`${dir}/${e.name}`))))}>{e.type === "dir" ? "▸ " : "  "}{e.name}{e.blocked ? " 🔒" : ""}</div>
        ))}
      </div>
      <div style={{ flex: 1, display: "grid", gap: 10, gridTemplateRows: "auto 1fr auto", minWidth: 0, overflow: "auto" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ ...mono, flex: 1 }}>{file?.path ?? "Bir dosya seçin"}</span>{file && !file.binary && <button style={btn} onClick={save}>Kaydet</button>}</div>
        {file?.binary ? <div style={card}>İkili dosya ({file.size} bayt)</div> :
          <textarea aria-label={file ? `${file.path} içeriği` : "Dosya içeriği"} readOnly={!file} placeholder={file ? undefined : "Soldan bir dosya açın"} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} style={{ ...input, ...mono, width: "100%", minHeight: 260, resize: "none", boxSizing: "border-box" }} />}
        <div style={{ display: "grid", gap: 8 }}>
          <Err e={err} />
          {diff && <><b style={{ fontSize: 13 }}>Son değişiklik</b><Diff text={diff} /></>}
          {pending.length > 0 && <b style={{ fontSize: 13 }}>İncelemenizi bekleyen ajan düzenlemeleri ({pending.length})</b>}
          {pending.map((c) => (
            <div key={c.id} style={card}>
              <div style={{ ...mono, marginBottom: 6 }}>{c.actor} → {c.path}</div><Diff text={c.diff} />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button style={btn} onClick={() => post(`/api/changes/${c.id}/accept`).then(loadPending).catch(catchE)}>Kabul et</button>
                <button style={btn} onClick={() => post(`/api/changes/${c.id}/reject`).then(loadPending).catch(catchE)}>Reddet</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
    </div>
  );
}
