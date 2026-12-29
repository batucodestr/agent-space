import { agentNameById } from "./names";
import type { Agent, BusEvent } from "../types";

/** One colour per status on every screen (the office canvas uses its own brighter pixels). */
export const ST_COLOR: Record<string, string> = { idle: "var(--info)", working: "var(--ok)", blocked: "var(--err)", offline: "var(--text-3)" };
export const ST: Record<string, string> = { offline: "çevrimdışı", idle: "boşta", working: "çalışıyor", blocked: "engelli", waiting: "bekliyor" };
export const TS: Record<string, string> = { done: "tamamlandı", failed: "başarısız", cancelled: "iptal edildi", running: "çalışıyor", queued: "kuyrukta" };
/** Why a command was held (backend/app/execution.py words them in English, because the agent reads them too). */
const REASONS: Record<string, string> = {
  "deletes files/directories": "dosya ya da klasör siler", "recursive permission change": "izinleri toplu değiştirir", "privilege escalation": "yönetici yetkisi ister",
  "installs/removes system packages": "sistem paketi kurar ya da kaldırır", "global package install": "genel paket kurar", "service/system configuration": "sistem servislerini değiştirir",
  "restarts the machine": "bilgisayarı kapatır ya da yeniden başlatır", "disk-level operation": "diske doğrudan yazar", "destructive database operation": "veritabanından siler",
  "destructive git operation": "git değişikliklerini geri alınamaz biçimde siler", "container/cluster change": "konteyner ya da küme değiştirir", "pipes remote content into a shell": "internetten indirdiğini çalıştırır",
  "dynamic command construction": "içinde başka bir komut üretir", "kills processes": "çalışan programları kapatır", "deployment/infrastructure change": "dağıtım ya da altyapı değişikliği yapar",
  "touches system config or credentials": "sistem ayarlarına ya da kimlik bilgilerine dokunur", "publishes to a remote repository": "uzak depoya gönderir", "publishes a package or image": "paket ya da imaj yayınlar",
  "publishes to a hosting service": "barındırma servisinde yayınlar", "sends data to another machine": "başka bir bilgisayara veri gönderir", "may use a paid cloud service": "ücretli bulut hizmeti kullanabilir", "may cost money": "ücret doğurabilir",
};
/** A provider's own words are English and technical: say first, in Turkish, what they mean. Our own Turkish messages pass through. */
export function errorText(e: string): string {
  const code = +(/HTTP (\d{3})/.exec(e)?.[1] ?? 0);
  const tr = /credit balance|insufficient|billing/i.test(e) || code === 402 ? "Sağlayıcı hesabında kredi ya da kota bitti" : /cannot reach the provider/.test(e) ? "Sağlayıcıya ulaşılamadı; internet bağlantısını denetleyin"
    : code === 429 ? "Sağlayıcının istek sınırına takıldı" : code >= 500 || code === 408 ? "Sağlayıcı şu an yanıt veremiyor" : code === 401 || code === 403 || /rejected the API key|no API key/.test(e) ? "Sağlayıcı anahtarı ya da oturumu kabul etmedi"
    : code === 404 ? "Model bulunamadı ya da hesabınızın erişimi yok" : code ? "Sağlayıcı bu isteği kabul etmedi" : /backend restart/.test(e) ? "Uygulama yeniden başlatıldığı için yarıda kaldı" : e === "cancelled by user" ? "Siz iptal ettiniz" : "";
  return tr ? `${tr} (${e})` : e;
}
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
export const reasonText = (r: string) => REASONS[r] ?? r;
/** Human-readable line for a bus event. Only describes what the event really carries. */
export function describe(ev: BusEvent, agents: Record<string, Agent>): { text: string; tone: "ok" | "warn" | "err" | "info" | "dim" } | null {
  const who = ev.agent_id ? agentNameById(agents, ev.agent_id) : null; const p = ev.payload ?? {};
  switch (ev.type) {
    case "agent.status": return String(p.task ?? "").includes(" · sağlayıcı yanıt vermedi") ? null /* task.progress says it */ : { text: `${who} artık ${ST[p.status] ?? p.status}${p.task ? `: ${cut(String(p.task), 60)}` : ""}`, tone: p.status === "working" ? "info" : p.status === "blocked" ? "err" : "dim" };
    case "agent.created": return { text: `Ajan oluşturuldu: ${p.name ?? p.id}`, tone: "ok" };
    case "agent.message": return { text: `${agentNameById(agents, p.from) ?? "siz"} → ${agentNameById(agents, p.to)}: mesaj`, tone: "info" };
    case "tool.executed": return { text: `${who ?? "Ajan"} şunu çalıştırdı: ${p.tool}${p.ok ? "" : " (başarısız)"}`, tone: p.ok ? "ok" : "err" };
    case "task.progress": return p.retry ? { text: `${who}: sağlayıcı yanıt vermedi, yeniden deneniyor (${p.retry.attempt}/${p.retry.of})`, tone: "warn" } : null;
    case "autonomy.changed": return { text: `Çalışma modu: ${p.mode === "auto" ? "tam otomatik" : "izinli"}`, tone: "info" };
    case "approval.requested": return { text: `${who ?? "Bir ajan"} onayınızı bekliyor`, tone: "warn" };
    case "approval.resolved": return { text: `Onay ${p.approved === false || p.status === "rejected" ? "reddedildi" : "sonuçlandı"}`, tone: "dim" };
    case "task.created": return { text: `Görev kuyruğa alındı${p.title ? `: ${p.title}` : ""}`, tone: "info" };
    case "task.completed": return { text: `Görev ${TS[p.status] ?? p.status ?? "bitti"}${p.title ? `: ${p.title}` : ""}`, tone: p.status === "failed" ? "err" : "ok" };
    case "terminal.output": return p.done ? { text: `Komut bitti (çıkış kodu ${p.exit_code ?? "?"})`, tone: p.exit_code === 0 ? "ok" : "err" } : null;
    case "content.job": return { text: `İçerik işi ${p.status ?? "güncellendi"}${p.kind ? `: ${p.kind}` : ""}`, tone: p.status === "failed" ? "err" : "info" };
    case "content.asset": return { text: `İçerik varlığı ${p.status ?? "oluşturuldu"}`, tone: "info" };
    case "integration.action": return { text: `Entegrasyon ${p.integration}.${p.action} ${p.status === "done" ? "çalıştı" : "başarısız"}`, tone: p.status === "done" ? "ok" : "err" };
    default: return null;
  }
}
export const ago = (ts: number) => { const s = Math.max(0, Math.round(Date.now() / 1000 - ts)); return s < 60 ? `${s} sn` : s < 3600 ? `${Math.floor(s / 60)} dk` : `${Math.floor(s / 3600)} sa`; };
