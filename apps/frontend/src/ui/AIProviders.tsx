import { useEffect, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { ProviderLogo, runtimeName } from "./ProviderLogo";
import { Err, btn, card, danger, input, mono, primary } from "./kit";

export type Prov = { id: string; label: string; key_url: string; has_key: boolean; signin?: boolean; masked_key: string | null; default_model: string | null; verified: boolean; last_error: string | null; last_tested: number | null };
type Model = { id: string; name: string };

export const NOTICE = "Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın: Claude hesabınızla anahtarsız giriş yapın ya da kendi API anahtarınızı ekleyin. Agent Space geliştiricisinin anahtarları veya kredileri kullanılmaz.";

export function useProviders() {
  const [list, setList] = useState<Prov[] | null>(null);
  const reload = () => api<Prov[]>("/api/ai-providers").then(setList).catch(() => setList([]));
  useEffect(() => { reload(); }, []);
  return { list, reload };
}

/** Shown on every screen until the user has added at least one key. */
export function FirstRunBanner() {
  const { list, reload } = useProviders(); const setView = useStore((s) => s.setView); const view = useStore((s) => s.view);
  useEffect(() => { reload(); }, [view]); // eslint-disable-line -- a key added or deleted in Settings must be reflected here at once
  if (!list || list.some((p) => p.has_key) || view === "settings") return null;
  return (
    <div className="byok-banner" role="status">
      <span>{NOTICE}</span>
      <button className="primary-btn" onClick={() => setView("settings")}>AI sağlayıcısı ekle</button>
    </div>
  );
}

export function UsageLine({ usage }: { usage?: { provider: string; model: string | null; input_tokens: number; output_tokens: number; cost_usd: number | null } | null }) {
  if (!usage) return null;
  const tok = usage.input_tokens + usage.output_tokens;
  return (
    <div style={{ fontSize: 11, color: "var(--text-3)" }}>
      Kullanılan: {runtimeName(usage.provider)} · {usage.model ?? "model ?"} · {tok ? `${usage.input_tokens} giriş + ${usage.output_tokens} çıkış token` : "sağlayıcı token bilgisi vermedi"}
      {usage.cost_usd != null ? ` · ≈ $${usage.cost_usd.toFixed(4)} (sağlayıcının bildirdiği)` : " · maliyet bilgisi yok"}
    </div>
  );
}

type SigninStatus = { installed: boolean; signed_in: boolean; workspace: string | null; install: Record<string, string> };

/** Keyless: the user signs in to their Claude account in the browser through Anthropic's official `ant` CLI. No key is typed or stored. */
function ClaudeSigninCard({ p, reload }: { p: Prov; reload: () => void }) {
  const [st, setSt] = useState<SigninStatus | null>(null); const [busy, setBusy] = useState(""); const [err, setErr] = useState<string | null>(null); const [note, setNote] = useState<string | null>(null);
  const [models, setModels] = useState<Model[]>([]); const [model, setModel] = useState(p.default_model ?? ""); const [cc, setCc] = useState<boolean | null>(null);
  const check = () => api<SigninStatus>("/api/claude-signin/status").then((s) => { setSt(s); return s; });
  const loadModels = () => api<Model[]>(`/api/ai-providers/${p.id}/models`).then(setModels).catch(() => setModels([]));
  useEffect(() => { check().then((s) => { if (s.signed_in) { loadModels(); if (!p.verified) post(`/api/ai-providers/${p.id}/test`).then(reload).catch(() => {}); } }).catch((e) => setErr(e.message));
    api("/api/runtimes").then((r) => setCc(!!r.cli_presets?.claude_code?.installed)).catch(() => {}); }, []); // eslint-disable-line
  const login = async () => {
    setBusy("login"); setErr(null); setNote("Tarayıcınızda Claude giriş sayfası açıldı. Giriş yapıp bir çalışma alanı seçin; bu ekran kendiliğinden güncellenir.");
    try {
      await post("/api/claude-signin/login");
      for (let i = 0; i < 90; i++) { // up to ~3 minutes
        await new Promise((r) => setTimeout(r, 2000));
        const s = await check();
        if (s.signed_in) { const t = await post(`/api/ai-providers/${p.id}/test`); reload(); await loadModels(); setNote(t.verified ? "Claude hesabınız bağlandı. Şimdi varsayılan modeli seçin ve Ajanlar ekranında bu bağlantıyı kullanın." : null); if (!t.verified) setErr(t.last_error); return; }
      }
      setNote(null); setErr("Giriş tamamlanmadı. Tarayıcıdaki adımları bitirip yeniden deneyin.");
    } catch (e: any) { setNote(null); setErr(e.message); } finally { setBusy(""); }
  };
  const on = !!st?.signed_in;
  return (
    <div className="signin-card">
      <div className="row" style={{ flexWrap: "wrap" }}>
        <ProviderLogo id="claude_account" size={40} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <b style={{ fontSize: 15 }}>Claude hesabıyla bağlan</b> <span className="chip ok" style={{ marginLeft: 6 }}>API anahtarı gerekmez</span>
          <div className="muted">Tarayıcıda Claude hesabınıza giriş yaparsınız; Agent Space hiçbir şifre ya da anahtar görmez. Anthropic'in resmi <code>ant</code> aracı kısa ömürlü bir oturum anahtarı tutar ve gerektiğinde yeniler.</div>
        </div>
        <span className={"chip " + (on ? "ok" : st && !st.installed ? "warn" : "")}>{st === null ? "Kontrol ediliyor…" : on ? `Bağlı${st.workspace ? " · " + st.workspace : ""}` : st.installed ? "Giriş yapılmadı" : "ant kurulu değil"}</span>
      </div>
      {st && !st.installed && (
        <div className="install">
          <div className="muted">Masaüstü uygulamasında <code>ant</code> hazır gelir; kaynaktan çalıştırıyorsanız bir kez kurun, sonra "Kontrol et"e basın:</div>
          <div className="muted small">macOS / Linux (Terminal):</div>
          <code>{st.install.brew}</code><span className="muted small">ya da</span><code>{st.install.curl}</code>
          {st.install.windows && <><div className="muted small">Windows:</div><code>{st.install.windows}</code></>}
        </div>
      )}
      <div className="row" style={{ flexWrap: "wrap" }}>
        {st?.installed && !on && <button className="primary-btn" disabled={!!busy} onClick={login}>{busy === "login" ? "Tarayıcıda giriş bekleniyor…" : "Claude ile giriş yap"}</button>}
        <button className="ghost-btn" disabled={!!busy} onClick={() => { setErr(null); check().then((s) => { if (s.signed_in) return post(`/api/ai-providers/${p.id}/test`).then(() => { reload(); loadModels(); }); }).catch((e) => setErr(e.message)); }}>Kontrol et</button>
        {on && (
          <select aria-label="Claude varsayılan model" style={{ ...input, minWidth: 220 }} value={model} disabled={!models.length}
            onChange={(e) => { setModel(e.target.value); api(`/api/ai-providers/${p.id}`, { method: "PUT", body: JSON.stringify({ default_model: e.target.value }) }).then(reload).catch((x) => setErr(x.message)); }}>
            <option value="" disabled>{models.length ? "Varsayılan model seçin" : "Modeller yükleniyor…"}</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
          </select>
        )}
      </div>
      {note && <div style={{ fontSize: 12.5, color: "var(--ok)" }}>{note}</div>}
      <Err e={err} />
      <div className="muted small">
        Kullanım, giriş yaptığınız Claude Console çalışma alanına yazılır. Claude Pro/Max aboneliğinizi kullanmak isterseniz: Claude Code'u kendiniz kurup içinde giriş yapın, sonra Ajanlar ekranında çalışma ortamı olarak <b>cli › claude_code</b> seçin{cc === null ? "" : cc ? " (Claude Code bu bilgisayarda kurulu)." : " (Claude Code bu bilgisayarda bulunamadı)."}
      </div>
    </div>
  );
}

function ProviderCard({ p, reload }: { p: Prov; reload: () => void }) {
  const [key, setKey] = useState(""); const [show, setShow] = useState(false); const [busy, setBusy] = useState(""); const [err, setErr] = useState<string | null>(null);
  const [models, setModels] = useState<Model[]>([]); const [model, setModel] = useState(p.default_model ?? ""); const [note, setNote] = useState<string | null>(null);
  const run = async (name: string, f: () => Promise<any>) => { setBusy(name); setErr(null); setNote(null); try { await f(); } catch (e: any) { setErr(e.message); } finally { setBusy(""); } };
  const loadModels = () => api<Model[]>(`/api/ai-providers/${p.id}/models`).then((m) => { setModels(m); return m; });
  useEffect(() => { setModel(p.default_model ?? ""); if (p.has_key && p.verified) loadModels().catch(() => {}); else setModels([]); }, [p.id, p.has_key, p.verified, p.default_model]);
  const status = !p.has_key ? { t: "Anahtar yok", c: "var(--text-3)" } : p.verified ? { t: "Bağlı ✔", c: "var(--ok)" } : p.last_error ? { t: "Hata", c: "var(--err)" } : { t: "Test edilmedi", c: "var(--warn)" };
  return (
    <div style={{ ...card, display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <ProviderLogo id={p.id} size={30} /><b style={{ fontSize: 15 }}>{p.label}</b><span style={{ color: status.c, fontSize: 12.5 }}>● {status.t}</span>
        {p.has_key && <span style={{ ...mono, color: "var(--text-2)" }}>{p.masked_key}</span>}
        <a href={p.key_url} target="_blank" rel="noreferrer noopener" style={{ marginLeft: "auto", fontSize: 12, color: "var(--accent)" }}>Anahtar nereden alınır ↗</a>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <input aria-label={`${p.label} API anahtarı`} type={show ? "text" : "password"} autoComplete="off" spellCheck={false} style={{ ...input, flex: 1, minWidth: 220, ...mono }}
          placeholder={p.has_key ? "Yeni anahtar (değiştirmek için)" : "API anahtarınızı yapıştırın"} value={key} onChange={(e) => setKey(e.target.value)} />
        <button style={btn} onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Gizle" : "Göster"}</button>
        <button style={primary} disabled={!key.trim() || !!busy} onClick={() => run("save", async () => { await api(`/api/ai-providers/${p.id}`, { method: "PUT", body: JSON.stringify({ api_key: key }) }); setKey(""); setShow(false); reload(); setNote("Anahtar şifreli kaydedildi. Şimdi bağlantıyı test edin."); })}>Kaydet</button>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <button style={btn} disabled={!p.has_key || !!busy} onClick={() => run("test", async () => { const r = await post(`/api/ai-providers/${p.id}/test`); reload(); if (r.verified) { setNote(`Bağlantı başarılı: ${r.models} model erişilebilir.`); await loadModels(); } else setErr(r.last_error); })}>{busy === "test" ? "Test ediliyor…" : "Bağlantıyı test et"}</button>
        <select aria-label={`${p.label} varsayılan model`} style={{ ...input, minWidth: 220 }} value={model} disabled={!models.length}
          onChange={(e) => { setModel(e.target.value); run("model", async () => { await api(`/api/ai-providers/${p.id}`, { method: "PUT", body: JSON.stringify({ default_model: e.target.value }) }); reload(); }); }}>
          <option value="" disabled>{models.length ? "Varsayılan model seçin" : p.verified ? "Modeller yükleniyor…" : "Önce bağlantıyı test edin"}</option>
          {model && !models.some((m) => m.id === model) && <option value={model}>{model}</option>}
          {models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
        </select>
        <button style={danger} disabled={!p.has_key || !!busy} onClick={() => confirm(`${p.label} anahtarı silinsin mi? Bu sağlayıcıyı kullanan ajanların yapılandırması da temizlenir ve çevrimdışı olurlar.`) && run("del", async () => { const r = await api(`/api/ai-providers/${p.id}`, { method: "DELETE" }); reload(); setNote(`Anahtar silindi${r.agents_cleared ? `, ${r.agents_cleared} ajanın yapılandırması temizlendi` : ""}.`); })}>Anahtarı sil</button>
      </div>
      {note && <div style={{ fontSize: 12.5, color: "var(--ok)" }}>{note}</div>}
      {!err && !note && p.has_key && p.last_error && <div style={{ fontSize: 12.5, color: "var(--err)" }}>Son test: {p.last_error}</div>}
      <Err e={err} />
    </div>
  );
}

export default function AIProviders() {
  const { list, reload } = useProviders();
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ ...card, display: "grid", gap: 6 }}>
        <b>AI Sağlayıcıları</b>
        <div style={{ fontSize: 13, color: "var(--text-2)" }}>{NOTICE}</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "var(--text-2)", display: "grid", gap: 2 }}>
          <li>En kolayı: Claude hesabınızla giriş yapın, anahtar kopyalamanız gerekmez.</li>
          <li>Anahtarlar bu bilgisayarda şifreli saklanır; arayüze geri gönderilmez, günlüklere yazılmaz, GitHub'a gitmez. Her kurulumun kendi anahtar deposu vardır.</li>
          <li>Yapay zekâ çağrıları doğrudan sağlayıcınızın kendi hesabınıza ait kotasından yapılır. Kullanım ve maliyet sizin hesabınıza yazılır; sağlayıcınızın limitlerini aşabilirsiniz.</li>
          <li>Anahtarı olmayan bir sağlayıcı hiçbir koşulda kullanılmaz. Anahtarı silerseniz ona bağlı ajanlar çevrimdışı olur.</li>
        </ul>
      </div>
      {list === null && <div style={{ color: "var(--text-3)" }}>Yükleniyor…</div>}
      {list?.filter((p) => p.signin).map((p) => <div key={p.id} id={"ai-" + p.id}><ClaudeSigninCard p={p} reload={reload} /></div>)}
      {list && <div className="muted" style={{ marginTop: 4 }}>…ya da bir sağlayıcının API anahtarını ekleyin:</div>}
      {list?.filter((p) => !p.signin).map((p) => <div key={p.id} id={"ai-" + p.id}><ProviderCard p={p} reload={reload} /></div>)}
    </div>
  );
}
