import { useState } from "react";
import { post } from "../api";
import { useStore } from "../store";
import type { Agent } from "../types";
import { agentName } from "./names";
import { Icon } from "./icons";
import { Err, btn } from "./kit";

/** What each kind of block means and what helps (kinds: backend/app/failures.py). */
export const BLOCKS: Record<string, { title: string; advice: string; goto?: "settings" | "agents" }> = {
  auth: { title: "API anahtarı ya da oturum geçersiz", advice: "Ayarlar › AI Sağlayıcıları bölümünden anahtarı düzeltin ya da yeniden giriş yapın. Ajan ardından kendiliğinden açılır.", goto: "settings" },
  credit: { title: "Sağlayıcı hesabınızda kredi ya da kota bitti", advice: "Sağlayıcınızın sayfasından kredi yükleyin. Ajan düzenli olarak yeniden dener; beklemek istemezseniz aşağıdan açın." },
  model: { title: "Seçili model bulunamadı ya da hesabınızın erişimi yok", advice: "Ajanlar ekranından başka bir model seçin.", goto: "agents" },
  setup: { title: "Çalışma ortamı eksik ya da başlatılamıyor", advice: "Ajanlar ekranından çalışma ortamını kontrol edin.", goto: "agents" },
  repeated: { title: "Üst üste birkaç görev başarısız oldu", advice: "Son görevin hatasına bakın, sonra ajanı yeniden açın." },
};

/** The key is what the user came for, and Settings is long. The screen loads on demand, so wait for it (2 s at most). */
function scrollToProvider(id: string, left = 40) {
  const el = document.getElementById("ai-" + id);
  if (el) el.scrollIntoView({ block: "center" }); else if (left) setTimeout(scrollToProvider, 50, id, left - 1);
}

/** Why an agent is blocked and one button to get it going again. Nothing has to be configured anew. */
export function BlockedNotice({ a, name }: { a: Agent; name?: boolean }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const setView = useStore((s) => s.setView); const view = useStore((s) => s.view);
  const [tried, setTried] = useState<string | null>(null);
  if (a.status !== "blocked") return null;
  const b = BLOCKS[a.block_kind ?? ""] ?? { title: "Ajan durdu", advice: "Nedeni görmek için yeniden deneyin." };
  const retry = () => { setBusy(true); setErr(null); setTried(null); post<{ agent: Agent }>(`/api/agents/${a.id}/unblock`).then((r) => { if (r.agent.status === "blocked") setTried(new Date().toLocaleTimeString("tr")); }).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
  return (
    <div className="blocked" role="status">
      <Icon name="alert" size={18} />
      <div>
        <b>{name ? `${agentName(a)}: ` : ""}{b.title}</b>
        <p>{b.advice}</p>
        {a.block_reason && <details><summary>Sağlayıcının yanıtı</summary><code>{a.block_reason}</code></details>}
        <div className="row" style={{ flexWrap: "wrap", marginTop: 8 }}>
          <button className="primary-btn" disabled={busy} onClick={retry}>{busy ? "Deneniyor…" : "Yeniden dene / Aç"}</button>
          {b.goto && b.goto !== view && <button className="ghost-btn" onClick={() => { setView(b.goto!); if (b.goto === "settings") scrollToProvider(a.provider); }}>{b.goto === "settings" ? "Ayarlar'a git" : "Ajanlar'a git"}</button>}
        </div>
        {tried && <p role="alert" style={{ color: "var(--warn)" }}>{tried} itibarıyla yeniden denendi, sorun sürüyor.</p>}
        <Err e={err} />
      </div>
    </div>
  );
}

/** Runs a failed or cancelled task again as a new task. */
export function RetryTask({ t, done }: { t: { id: string; status: string }; done?: () => void }) {
  const [state, setState] = useState<"" | "busy" | "sent">(""); const [err, setErr] = useState<string | null>(null);
  if (t.status !== "failed" && t.status !== "cancelled") return null;
  const run = () => { setState("busy"); post(`/api/tasks/${t.id}/retry`).then(() => { setState("sent"); setErr(null); done?.(); }).catch((e) => { setState(""); setErr(e.message); }); };
  return <><button style={{ ...btn, marginTop: 6, padding: "2px 9px", fontSize: 12, justifySelf: "start" }} disabled={state !== ""} onClick={run}>{state === "sent" ? "Yeniden kuyruğa alındı" : "Yeniden dene"}</button><Err e={err} /></>;
}

/** The agent finished, but something it asked for still waits for the user: "done" alone would be misleading. */
export function WaitingNote({ t }: { t: { steps: { output: string }[] } }) {
  const pending = useStore((s) => s.pendingApprovals); const setView = useStore((s) => s.setView);
  const n = Object.keys(pending).filter((id) => t.steps.some((x) => x.output.includes(id))).length;
  return n ? <button className="link" style={{ color: "var(--warn)", marginTop: 4 }} onClick={() => setView("approvals")}>{n} isteği onayınızı bekliyor →</button> : null;
}
