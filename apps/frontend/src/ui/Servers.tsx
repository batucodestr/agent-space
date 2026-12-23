import { useEffect, useState } from "react";
import { api, post, q } from "../api";
import { useStore } from "../store";
import { Err, Intro, btn, card, danger, input, mono, page, tap } from "./kit";

const empty = { name: "", host: "", port: 22, username: "", auth_type: "password", password: "", key_path: "", private_key: "", max_level: 1 };
const dot = (s: string) => (s === "online" ? "var(--ok)" : s === "error" ? "var(--err)" : "var(--text-3)");
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v}%`);

function ServerCard({ s, reload }: { s: any; reload: () => void }) {
  const live = useStore((st) => st.serverMetrics[s.id]);
  const info = live ?? s.info ?? {};
  const [err, setErr] = useState<string | null>(null); const [fp, setFp] = useState<string | null>(null);
  const [roots, setRoots] = useState<any[]>([]); const [rp, setRp] = useState(""); const [rl, setRl] = useState(1);
  const [found, setFound] = useState<any[] | null>(null);
  const fail = (e: Error) => setErr(e.message);
  const loadRoots = () => api(`/api/servers/${s.id}/roots`).then(setRoots).catch(() => {});
  useEffect(() => { loadRoots(); }, [s.id]);
  const probe = () => post(`/api/servers/${s.id}/probe`).then((r) => { setFp(r.fingerprint); setErr(null); }).catch(fail);
  const check = () => api(`/api/servers/${s.id}`, { method: "GET" }).then(() => post(`/api/servers/${s.id}/check`)).then(() => { setErr(null); setFp(null); reload(); })
    .catch((e) => { reload(); fail(e); });
  return (
    <div style={{ ...card, display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <span style={{ color: dot(s.status) }}>●</span><b>{s.name}</b>
        <span style={{ ...mono, color: "var(--text-2)" }}>{s.username}@{s.host}:{s.port}</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: "var(--text-2)" }}>{({ online: "çevrimiçi", error: "hata", offline: "çevrimdışı" } as any)[s.status] ?? s.status ?? "bilinmiyor"} · sınır S{s.max_level} · {s.projects} proje · {s.agents} aktif ajan · {s.terminal_sessions} çalıştırma</span>
      </div>
      <div style={{ ...mono, color: s.pinned_fp ? "var(--text-2)" : "var(--warn)" }}>{s.pinned_fp ? `sunucu anahtarı ${s.pinned_fp}` : "sunucu anahtarına henüz güvenilmedi"}</div>
      {info.hostname && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, fontSize: 12 }}>
          <div>Sunucu<br /><b>{info.hostname}</b><br />{info.os}</div>
          <div>CPU ({info.cpu_count} çekirdek, yük bazlı)<br /><b>{pct(info.cpu_percent)}</b></div>
          <div>Bellek<br /><b>{pct(info.mem_percent)}</b></div>
          <div>Disk /<br /><b>{pct(info.disk_percent)}</b><br />{info.ip}</div>
        </div>
      )}
      {s.last_error && <div style={{ color: "var(--err)", fontSize: 12 }}>son hata: {s.last_error}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button style={btn} onClick={probe}>{s.pinned_fp ? "Sunucu anahtarını yeniden doğrula" : "Sunucu anahtarını getir"}</button>
        <button style={btn} onClick={check}>Bağlantıyı dene</button>
        <select aria-label="Sunucu yetki sınırı" style={input} value={s.max_level} onChange={(e) => api(`/api/servers/${s.id}`, { method: "PUT", body: JSON.stringify({ max_level: +e.target.value }) }).then(reload).catch(fail)}>
          <option value={1}>sınır: salt okuma</option><option value={2}>sınır: okuma+yazma</option><option value={3}>sınır: çalıştırma</option>
        </select>
        <button style={btn} disabled={roots.length === 0} onClick={() => api(`/api/servers/${s.id}/projects/discover`).then(setFound).catch(fail)}>Projeleri bul</button>
        <button style={danger} onClick={() => confirm(`${s.name} kaldırılsın mı? Saklanan kimlik bilgileri silinir.`) && api(`/api/servers/${s.id}`, { method: "DELETE" }).then(reload).catch(fail)}>Kaldır</button>
      </div>
      {fp && (
        <div style={{ ...card, borderColor: "var(--warn-border)" }}>
          <div>Sunucu bu anahtarı sunuyor. Güvenmeden önce sunucunun kendisinde görünen parmak iziyle karşılaştırın (<span style={mono}>ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub</span>) :</div>
          <div style={{ ...mono, margin: "6px 0", wordBreak: "break-all" }}>{fp}</div>
          <button style={btn} onClick={() => post(`/api/servers/${s.id}/trust`, { fingerprint: fp }).then(() => { setFp(null); reload(); }).catch(fail)}>Bu anahtara güven</button>
          {s.pinned_fp && s.pinned_fp !== fp && <b style={{ color: "var(--err)", marginLeft: 10 }}>⚠ kayıtlı anahtardan farklı — yalnızca sunucuyu yeniden kurduysanız devam edin</b>}
        </div>
      )}
      <div style={{ fontSize: 13 }}><b>Bu sunucuda izin verilen klasörler</b></div>
      {roots.map((r) => (
        <div key={r.path} style={{ ...mono, display: "flex", gap: 8 }}>{r.path} · L{r.level}
          <a style={{ cursor: "pointer", color: "var(--err)" }} {...tap(() => { if (confirm(`${r.path} için izin kaldırılsın mı?`)) api(`/api/servers/${s.id}/roots${q({ path: r.path })}`, { method: "DELETE" }).then(loadRoots).catch(fail); })}>izni kaldır</a></div>
      ))}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <input style={{ ...input, ...mono, flex: 1 }} placeholder="/srv/projem (asla / ya da tüm ev klasörü değil)" value={rp} onChange={(e) => setRp(e.target.value)} />
        <select aria-label="Yeni klasör izin seviyesi" style={input} value={rl} onChange={(e) => setRl(+e.target.value)}><option value={1}>okuma</option><option value={2}>yazma</option><option value={3}>çalıştırma</option></select>
        <button style={btn} onClick={() => post(`/api/servers/${s.id}/roots`, { path: rp, level: rl }).then(() => { setRp(""); loadRoots(); setErr(null); }).catch(fail)}>İzin ver</button>
      </div>
      {found && (
        <div style={mono}>{found.length === 0 && "İzin verilen klasörlerde git projesi bulunamadı."}
          {found.map((f) => <div key={f.path}>{f.path} {f.registered ? "✔ kayıtlı" : <a style={{ cursor: "pointer", color: "var(--info)" }} {...tap(() => { post(`/api/servers/${s.id}/projects`, { path: f.path, name: f.name }).then(() => { setFound(found.map((x) => x.path === f.path ? { ...x, registered: true } : x)); reload(); }).catch(fail); })}>kaydet</a>}</div>)}
        </div>
      )}
      <Err e={err} />
    </div>
  );
}

export default function Servers() {
  const [list, setList] = useState<any[]>([]); const [f, setF] = useState<any>(empty); const [err, setErr] = useState<string | null>(null);
  const [ts, setTs] = useState<any>(null); const [cfg, setCfg] = useState<any[] | null>(null);
  const reload = () => api("/api/servers").then(setList).catch((e) => setErr(e.message));
  useEffect(() => { reload(); }, []);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const add = () => {
    const port = Number(String(f.port).trim());
    if (!Number.isInteger(port) || port < 1 || port > 65535) return setErr("Port 1 ile 65535 arasında bir tam sayı olmalı.");
    const body: any = { name: f.name, host: f.host, port, username: f.username, auth_type: f.auth_type, max_level: +f.max_level };
    if (f.auth_type === "password") body.password = f.password;
    if (f.auth_type === "key") { if (f.private_key) body.private_key = f.private_key; else body.key_path = f.key_path; }
    post("/api/servers", body).then(() => { setF(empty); setErr(null); reload(); }).catch((e) => setErr(e.message));
  };
  return (
    <div style={page}>
      <Intro>Uzak sunucularınızı (SSH/VPS) buradan bağlarsınız; ajanlar onlarda komut çalıştırabilir ve proje üzerinde çalışabilir. Kimlik bilgileri bu makinede şifrelenir ve tarayıcıya geri gönderilmez. Düşük yetkili bir hesap kullanın; her klasöre sunucu bazında ayrıca izin vermeniz gerekir ve sunucu yetki sınırı bunu daha da kısıtlar.</Intro>
      {list.map((s) => <ServerCard key={s.id} s={s} reload={reload} />)}
      {list.length === 0 && <div style={{ color: "var(--text-3)" }}>Henüz sunucu yok.</div>}
      <div style={{ ...card, display: "grid", gap: 8, maxWidth: 640 }}>
        <b>Sunucu ekle</b>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <input style={{ ...input, flex: "1 1 120px", minWidth: 0 }} placeholder="ad" value={f.name} onChange={(e) => set("name", e.target.value)} />
          <input style={{ ...input, flex: "2 1 160px", minWidth: 0 }} placeholder="adres veya IP" value={f.host} onChange={(e) => set("host", e.target.value)} />
          <input style={{ ...input, width: 70 }} placeholder="port" value={f.port} onChange={(e) => set("port", e.target.value)} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <input style={{ ...input, flex: "1 1 160px", minWidth: 0 }} placeholder="kullanıcı adı (root değil)" value={f.username} onChange={(e) => set("username", e.target.value)} />
          <select aria-label="Kimlik doğrulama türü" style={input} value={f.auth_type} onChange={(e) => set("auth_type", e.target.value)}><option value="password">parola</option><option value="key">özel anahtar</option><option value="agent">ssh-agent</option></select>
          <select aria-label="Yetki sınırı" style={input} value={f.max_level} onChange={(e) => set("max_level", e.target.value)}><option value={1}>sınır: salt okuma</option><option value={2}>sınır: okuma+yazma</option><option value={3}>sınır: çalıştırma</option></select>
        </div>
        {f.auth_type === "password" && <input type="password" style={input} placeholder="parola" autoComplete="off" value={f.password} onChange={(e) => set("password", e.target.value)} />}
        {f.auth_type === "key" && <>
          <input style={{ ...input, ...mono }} placeholder="bu makinedeki özel anahtar yolu, ör. ~/.ssh/id_ed25519" value={f.key_path} onChange={(e) => set("key_path", e.target.value)} />
          <textarea style={{ ...input, ...mono, height: 60 }} placeholder="…ya da özel anahtarı yapıştırın (şifreli saklanır)" value={f.private_key} onChange={(e) => set("private_key", e.target.value)} />
        </>}
        <div><button style={btn} onClick={add}>Sunucuyu ekle</button></div>
        <Err e={err} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button style={btn} onClick={() => api("/api/discovery/tailscale").then(setTs).catch((e) => setErr(e.message))}>Tailscale cihazlarını bul</button>
          <button style={btn} onClick={() => api("/api/discovery/ssh-config").then(setCfg).catch((e) => setErr(e.message))}>~/.ssh/config sunucularını oku</button>
        </div>
        {ts && <div style={mono}>{!ts.available ? "tailscale CLI bulunamadı." : !ts.running ? `tailscale çalışmıyor. ${ts.error ?? ""}` : ts.peers.length === 0 ? "Cihaz yok." :
          ts.peers.map((p: any) => <div key={p.name} style={{ cursor: "pointer", color: p.online ? "var(--ok)" : "var(--text-3)" }} {...tap(() => { set("host", p.ips[0] ?? p.name); set("name", p.host_name ?? ""); })}>{p.online ? "● " : "○ "}{p.name} {p.ips[0]} {p.os}</div>)}</div>}
        {cfg && <div style={mono}>{cfg.length === 0 ? "Sunucu bulunamadı." : cfg.map((h) => <div key={h.alias} style={{ cursor: "pointer", color: "var(--info)" }} {...tap(() => setF({ ...f, name: h.alias, host: h.host, port: h.port, username: h.user === "root" ? "" : h.user ?? "", auth_type: h.identity_file ? "key" : "password", key_path: h.identity_file ?? "", private_key: "" }))}>{h.alias} → {h.user ?? "?"}@{h.host}:{h.port}</div>)}</div>}
      </div>
    </div>
  );
}
