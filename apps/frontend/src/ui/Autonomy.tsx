import { useEffect, useState, type KeyboardEvent } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { Icon } from "./icons";
import { Err, card } from "./kit";

export type Autonomy = { mode: "ask" | "auto"; guards: Record<string, boolean> };
const GUARDS: [string, string, string][] = [
  ["delete", "Silme ve geri alınamaz işlemler", "Dosya silme, dosyayı boşaltma, veritabanı silme, git geçmişini bozma"],
  ["publish", "Dışarıya gönderme ve yayınlama", "git push, paket yayınlama, dağıtım, Slack/e-posta gibi entegrasyon gönderimleri"],
  ["paid", "Ücret doğurabilecek işlemler", "Bulut sağlayıcı komutları, altyapı kurma, ödeme araçları"],
  ["system", "Bilgisayarın ayarları", "Sistem paketi kurma, servisler, çalışan programları kapatma"],
];

/** Settings: how much agents may do without asking. */
export function AutonomyCard() {
  const a = useStore((s) => s.autonomy); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!useStore.getState().autonomy) api<Autonomy>("/api/autonomy").then((autonomy) => useStore.setState({ autonomy })).catch((e) => setErr(e.message)); }, []);
  if (!a) return <div style={card}><b>Çalışma modu</b><Err e={err} /></div>;
  const save = (v: Autonomy) => { if (busy) return; setBusy(true); api<Autonomy>("/api/autonomy", { method: "PUT", body: JSON.stringify(v) }).then((autonomy) => { useStore.setState({ autonomy }); setErr(null); }).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
  const pick = (mode: Autonomy["mode"]) => {
    if (mode === a.mode) return;
    if (mode === "auto" && !confirm("Tam otomatik mod açılsın mı? Ajanlar izin verdiğiniz klasörlerdeki dosyaları size sormadan değiştirir ve komut çalıştırır. Aşağıda açık bıraktığınız korumalar yine onayınızı bekler.")) return;
    save({ ...a, mode });
  };
  const arrows = (e: KeyboardEvent<HTMLDivElement>) => {  // a radio group is one tab stop; the arrows choose
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault(); const other = e.currentTarget.querySelector<HTMLElement>('[aria-checked="false"]'); other?.focus(); other?.click();
  };
  return (
    <div style={{ ...card, display: "grid", gap: 12 }}>
      <b>Çalışma modu</b>
      <div className="mode-grid" role="radiogroup" aria-label="Çalışma modu" onKeyDown={arrows}>
        {([["ask", "İzinli", "Riskli komutlar, dosya değişiklikleri ve dışarıya gönderimler sizin onayınızı bekler."],
           ["auto", "Tam otomatik", "Sohbete yazdığınız iş hemen başlar; ajanlar dosya yazar, komut çalıştırır, sonucu toplayıp size döner."]] as const).map(([m, t, d]) => (
          <button key={m} role="radio" aria-checked={a.mode === m} tabIndex={a.mode === m ? 0 : -1} aria-disabled={busy} className={"mode" + (a.mode === m ? " on" : "")} onClick={() => pick(m)}>
            <Icon name={m === "ask" ? "shield" : "sparkle"} size={20} /><span><b>{t}</b><small>{d}</small></span>
          </button>))}
      </div>
      <fieldset className="guards" aria-busy={busy}>
        <legend>Tam otomatikte bile onayımı bekle</legend>
        {GUARDS.map(([k, t, d]) => (
          <label key={k}><input type="checkbox" checked={a.guards[k] ?? true} onChange={(e) => save({ ...a, guards: { ...a.guards, [k]: e.target.checked } })} /><span><b>{t}</b><small>{d}</small></span></label>))}
      </fieldset>
      <div className="muted small">Kimlik bilgisi dosyaları (.env, .ssh, anahtarlar) ve yönetici yetkisi isteyen komutlar her iki modda da onay ister. İzin verilen klasörler ve yetki seviyeleri değişmez. Tehlikeli komutlar kalıplardan tanınır; bu bir güvenlik garantisi değildir. Mod değişiklikleri denetim kaydına yazılır.</div>
      <Err e={err} />
    </div>
  );
}

/** Always visible: nobody should have to remember that full auto is on. */
export function ModeChip() {
  const a = useStore((s) => s.autonomy); const setView = useStore((s) => s.setView);
  if (!a) return null;
  const auto = a.mode === "auto";
  return <button className={"chip mode-chip" + (auto ? " auto" : "")} onClick={() => setView("settings")} aria-label={`Çalışma modu: ${auto ? "Tam otomatik" : "İzinli"}`} title="Çalışma modunu Ayarlar'dan değiştirin"><Icon name={auto ? "sparkle" : "shield"} size={13} /><span>{auto ? "Tam otomatik" : "İzinli"}</span></button>;
}
