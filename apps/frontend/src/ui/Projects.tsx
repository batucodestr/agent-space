import { agentName } from "./names";
import { useEffect, useState } from "react";
import { api, post, q } from "../api";
import { useStore } from "../store";
import { Err, Intro, btn, card, danger, input, mono, page } from "./kit";

export default function Projects() {
  const agents = useStore((s) => s.agents);
  const [list, setList] = useState<any[]>([]); const [found, setFound] = useState<any[] | null>(null); const [git, setGit] = useState<Record<string, any>>({});
  const [path, setPath] = useState(""); const [err, setErr] = useState<string | null>(null);
  const load = () => api("/api/projects").then((l: any[]) => {
    setList(l);
    l.forEach((p) => api("/api/git/status" + q({ path: p.path })).then((g) => setGit((m) => ({ ...m, [p.id]: g }))).catch(() => {}));
  });
  useEffect(() => { load(); }, []);
  const wrap = (f: () => Promise<any>) => f().then(() => { setErr(null); load(); }).catch((e) => setErr(e.message));
  const toggle = (p: any, id: string) => wrap(() => api(`/api/projects/${p.id}/agents`, { method: "PUT", body: JSON.stringify({ agent_ids: p.agent_ids.includes(id) ? p.agent_ids.filter((x: string) => x !== id) : [...p.agent_ids, id] }) }));
  return (
    <div style={page}>
      <Intro>Proje, ajanların üzerinde çalışabileceği bir klasördür (genelde bir git deposu). Önce Ayarlar'dan klasöre izin verin, sonra buraya ekleyin ve hangi ajanların bu projede çalışabileceğini işaretleyin.</Intro>
      <div style={card}>
        <b>Proje ekle</b>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          <input aria-label="Proje klasörünün tam yolu" style={{ ...input, flex: "1 1 220px", minWidth: 0 }} placeholder="/tam/klasör/yolu (izin verilmiş bir klasörün içinde)" value={path} onChange={(e) => setPath(e.target.value)} onKeyDown={(e) => e.key === "Enter" && path.trim() && wrap(() => post("/api/projects", { path: path.trim() }).then(() => setPath("")))} />
          <button style={btn} disabled={!path.trim()} onClick={() => wrap(() => post("/api/projects", { path: path.trim() }).then(() => setPath("")))}>Ekle</button>
          <button style={btn} onClick={() => api("/api/projects/discover").then((r) => { setFound(r); setErr(null); }).catch((e) => setErr(e.message))}>Git depolarını bul</button>
        </div>
        {found?.length === 0 && <div className="muted" style={{ marginTop: 8 }}>İzin verilen klasörlerde git deposu bulunamadı.</div>}
        {(found ?? []).map((f) => (
          <div key={f.path} style={{ ...mono, display: "flex", gap: 8, marginTop: 6, alignItems: "center" }}>
            <span style={{ flex: 1 }}>{f.path}</span>
            {f.registered ? <span style={{ color: "var(--text-3)" }}>kayıtlı</span> : <button style={btn} onClick={() => wrap(() => post("/api/projects", { path: f.path }).then(() => setFound((found ?? []).map((x) => x.path === f.path ? { ...x, registered: true } : x))))}>Kaydet</button>}
          </div>
        ))}
        <Err e={err} />
      </div>
      {list.map((p) => {
        const g = git[p.id];
        return (
          <div key={p.id} style={card}>
            <div style={{ display: "flex", gap: 8 }}><b style={{ flex: 1 }}>{p.name}</b><button style={danger} onClick={() => confirm(`"${p.name}" projesi kaldırılsın mı? Klasör diskte kalır; ajan atamaları silinir.`) && wrap(() => api(`/api/projects/${p.id}`, { method: "DELETE" }))}>Kaldır</button></div>
            <div style={mono}>{p.path}</div>
            {g && <div style={{ fontSize: 13, margin: "6px 0" }}>⎇ {g.branch} · {g.clean ? "temiz" : `${g.files.length} değişiklik`}{g.ahead ? ` · ↑${g.ahead}` : ""}{g.behind ? ` · ↓${g.behind}` : ""}</div>}
            <div style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 4 }}>Bu projede çalışmasına izin verilen ajanlar (diğerleri reddedilir):</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 13 }}>
              {Object.values(agents).map((a) => <label key={a.id}><input type="checkbox" checked={p.agent_ids.includes(a.id)} onChange={() => toggle(p, a.id)} /> {agentName(a)} (S{a.permission_level})</label>)}
            </div>
          </div>
        );
      })}
      {list.length === 0 && <div style={{ color: "var(--text-3)" }}>Henüz proje yok. Ayarlar'dan bir klasöre izin verin, sonra proje bulun veya ekleyin.</div>}
    </div>
  );
}
