import { useEffect, useState } from "react";
import { api, post, q, setToken } from "../api";
import AIProviders from "./AIProviders";
import { AutonomyCard } from "./Autonomy";
import { LanguageCard, VaultCard } from "./Vault";
import { Err, Intro, NoOpt, btn, card, danger, input, mono, page } from "./kit";

const LEVELS: Record<number, string> = { 1: "1 · OKUMA", 2: "2 · YAZMA", 3: "3 · ÇALIŞTIRMA" };

export default function Settings() {
  const [roots, setRoots] = useState<{ path: string; level: number }[]>([]);
  const [audit, setAudit] = useState<any[]>([]); const [chain, setChain] = useState<any>(null); const [newTok, setNewTok] = useState<string | null>(null);
  const [path, setPath] = useState(""); const [level, setLevel] = useState(1); const [err, setErr] = useState<string | null>(null);
  const load = () => { api("/api/roots").then(setRoots); api("/api/audit?limit=60").then(setAudit); };
  useEffect(load, []);
  const wrap = (f: () => Promise<any>) => f().then(() => { setErr(null); load(); }).catch((e) => setErr(e.message));
  return (
    <div style={page}>
      <Intro>AI sağlayıcı anahtarlarınız ve güvenlik ayarları burada: kendi API anahtarınızı eklersiniz; ayrıca ajanların dokunabileceği klasörleri belirler, denetim kaydının bozulmadığını doğrular ve erişim token'ını yenilersiniz. Bir klasöre izin vermediğiniz sürece hiçbir ajan ona erişemez.</Intro>
      <LanguageCard />
      <AutonomyCard />
      <AIProviders />
      <VaultCard />
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Güvenlik</b>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button style={btn} onClick={() => api("/api/audit/verify").then(setChain).catch((e) => setErr(e.message))}>Denetim kaydı bütünlüğünü doğrula</button>
          {chain && <span style={{ color: chain.ok ? "var(--ok)" : "var(--err)", fontSize: 13 }}>{chain.ok ? `✔ ${chain.checked} kayıt zincirli, değişiklik izi yok` : `✘ zincir ${chain.broken_at}. kayıtta bozuk`}</span>}
          <button style={danger} onClick={() => confirm("Erişim token'ı yenilensin mi? Eskisi hemen geçersiz olur.") && post("/api/auth/rotate").then((r) => { setToken(r.token); setNewTok(r.token); }).catch((e) => setErr(e.message))}>Erişim token'ını yenile</button>
        </div>
        {newTok && <div style={{ fontSize: 12, color: "var(--text-2)" }}>Yeni token bu sekmede ve ~/.agent-space/token dosyasında saklandı. Açık diğer sekmelerde yeniden girilmelidir.</div>}
      </div>
      <div style={card}>
        <b>İzin verilen klasörler</b>
        <p style={{ fontSize: 12, color: "var(--text-2)" }}>Agent Space yalnızca burada eklediğiniz klasörlere dokunabilir. Kimlik bilgisi klasörleri (.ssh, .aws, .env, anahtarlar…) izinli klasörlerin içinde bile engelli kalır. 4. seviye (yönetici) hiçbir klasöre verilmez.</p>
        {roots.map((r) => (
          <div key={r.path} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", margin: "6px 0" }}>
            <span style={{ ...mono, flex: 1 }}>{r.path}</span>
            <select aria-label="Seviye" style={input} value={r.level} onChange={(e) => wrap(() => post("/api/roots", { path: r.path, level: +e.target.value }))}>{[1, 2, 3].map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}</select>
            <button style={danger} onClick={() => confirm(`${r.path} için izin kaldırılsın mı? Ajanlar bu klasöre artık erişemez.`) && wrap(() => api("/api/roots" + q({ path: r.path }), { method: "DELETE" }))}>İzni kaldır</button>
          </div>
        ))}
        {roots.length === 0 && <div style={{ color: "var(--text-3)", fontSize: 13 }}>Henüz izin verilmiş klasör yok.</div>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          <input aria-label="İzin verilecek klasörün tam yolu" style={{ ...input, flex: "1 1 220px", minWidth: 0 }} placeholder="/tam/yol/proje-klasörü" value={path} onChange={(e) => setPath(e.target.value)} />
          <select aria-label="Seviye" style={input} value={level} onChange={(e) => setLevel(+e.target.value)}>{[1, 2, 3].map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}</select>
          <button style={btn} disabled={!path.trim()} onClick={() => wrap(() => post("/api/roots", { path: path.trim(), level }).then(() => setPath("")))}>İzin ver</button>
        </div>
        <Err e={err} />
      </div>
      <div style={card}><b>Denetim kaydı</b>
        <div style={{ ...mono, marginTop: 8, maxHeight: 320, overflow: "auto" }}>
          {audit.map((a) => <div key={a.id}>{new Date(a.ts * 1000).toLocaleTimeString()} [{a.actor}] {a.action} {String(a.target).slice(0, 90)} → {a.outcome}</div>)}
        </div>
      </div>
    </div>
  );
}
