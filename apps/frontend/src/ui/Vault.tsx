import { useEffect, useState } from "react";
import { api, post } from "../api";
import { useLang, useT } from "../i18n";
import { Err, btn, card, danger, input } from "./kit";

type Info = { backend: "file" | "os"; os_available: boolean; os_backend: string; detail: string; file_backup_present: boolean };

/** Where the master encryption key lives (file or OS vault) and the explicit, verified moves between them. */
export function VaultCard() {
  const t = useT();
  const [i, setI] = useState<Info | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = () => api<Info>("/api/secrets/backend").then(setI).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const act = (f: () => Promise<Info>) => { setBusy(true); f().then((r) => { setI(r); setErr(null); }).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
  if (!i) return <div style={card}><b>{t("vault.title")}</b><Err e={err} /></div>;
  return (
    <div style={{ ...card, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, overflowWrap: "anywhere" }}>
      <b>{t("vault.title")}</b>
      <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>{t("vault.intro")}</div>
      <div style={{ fontSize: 13 }}>{t("vault.current", { detail: i.detail })}</div>
      {!i.os_available && i.backend === "file" && <div style={{ fontSize: 12.5, color: "var(--warn)" }}>{t("vault.unavailable", { why: i.os_backend })}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {i.backend === "file" && <button style={btn} disabled={busy || !i.os_available} onClick={() => confirm(t("vault.confirmToOs")) && act(() => post("/api/secrets/migrate", { target: "os" }))}>{t("vault.toOs")}</button>}
        {i.backend === "os" && <button style={btn} disabled={busy} onClick={() => confirm(t("vault.confirmToFile")) && act(() => post("/api/secrets/migrate", { target: "file" }))}>{t("vault.toFile")}</button>}
      </div>
      {i.backend === "os" && i.file_backup_present && (
        <div style={{ display: "grid", gap: 6 }}>
          <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>{t("vault.backup", { file: "secret.key.pre-os-vault" })}</div>
          <div><button style={danger} disabled={busy} onClick={() => confirm(t("vault.confirmDelete")) && act(() => api("/api/secrets/file-backup", { method: "DELETE" }))}>{t("vault.deleteBackup")}</button></div>
        </div>)}
      <Err e={err} />
    </div>
  );
}

export function LanguageCard() {
  const t = useT(); const lang = useLang((s) => s.lang); const setLang = useLang((s) => s.setLang);
  return (
    <div style={{ ...card, display: "flex", gap: 10, alignItems: "center" }}>
      <b>{t("settings.language")}</b>
      <select aria-label={t("settings.language")} style={input} value={lang} onChange={(e) => setLang(e.target.value as "tr" | "en")}>
        <option value="tr">Türkçe</option><option value="en">English</option>
      </select>
    </div>
  );
}
