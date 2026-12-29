import { useEffect, useState } from "react";
import { api } from "../api";
import { reloadAgents, useStore } from "../store";
import { agentName, agentNameById } from "./names";
import { useProviders } from "./AIProviders";
import { ProviderLogo } from "./ProviderLogo";
import { errorText } from "./describe";
import { Err, btn, card, input } from "./kit";

type Row = { agent_id: string; saved: boolean; verified: boolean; error: string | null };

/** One provider and model for all or some agents, saved and verified in one go. The answer lists every agent. */
export function BulkAI() {
  const agents = useStore((s) => s.agents); const { list: provs } = useProviders(); const all = Object.values(agents);
  const [open, setOpen] = useState(false); const [f, setF] = useState({ provider_id: "", model: "", temperature: "", max_tokens: "" });
  const [models, setModels] = useState<{ id: string }[]>([]); const [everyone, setEveryone] = useState(true); const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false); const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { let live = true; setModels([]); if (f.provider_id) api(`/api/ai-providers/${f.provider_id}/models`).then((m) => live && setModels(m)).catch((e) => live && setErr(e.message)); return () => { live = false; }; }, [f.provider_id]);
  const n = everyone ? all.length : picked.size;
  const save = () => {
    setBusy(true); setErr(null); setRows(null);
    api<{ results: Row[] }>("/api/agents/ai/bulk", { method: "PUT", body: JSON.stringify({ provider_id: f.provider_id, model: f.model, temperature: f.temperature === "" ? null : +f.temperature, max_tokens: f.max_tokens === "" ? null : +f.max_tokens, agent_ids: everyone ? null : [...picked] }) })
      .then((r) => { setRows(r.results); return reloadAgents(); }).catch((e) => setErr(e.message)).finally(() => setBusy(false));
  };
  const toggle = (id: string) => setPicked((p) => { const s = new Set(p); if (!s.delete(id)) s.add(id); return s; });
  if (!open) return <div><button style={btn} onClick={() => setOpen(true)}>Modeli toplu uygula</button></div>;
  const ok = rows?.filter((r) => r.verified).length ?? 0;
  return (
    <section style={{ ...card, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }} aria-label="Modeli toplu uygula">
      <div className="row"><b style={{ flex: 1 }}>Modeli toplu uygula</b><button className="ghost-btn" onClick={() => setOpen(false)}>Kapat</button></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <ProviderLogo id={f.provider_id} size={26} />
        <select aria-label="Toplu sağlayıcı" style={{ ...input, maxWidth: "100%" }} value={f.provider_id} onChange={(e) => { setErr(null); setF({ ...f, provider_id: e.target.value, model: provs?.find((p) => p.id === e.target.value)?.default_model ?? "" }); }}>
          <option value="" disabled>Sağlayıcı seçin</option>
          {provs?.map((p) => <option key={p.id} value={p.id} disabled={!p.has_key}>{p.label}{p.has_key ? "" : p.signin ? " (giriş yapılmadı)" : " (anahtar yok)"}</option>)}
        </select>
        <select aria-label="Toplu model" style={{ ...input, minWidth: 220, maxWidth: "100%" }} value={f.model} disabled={!f.provider_id} onChange={(e) => setF({ ...f, model: e.target.value })}>
          <option value="" disabled>{f.provider_id ? (models.length ? "Model seçin" : err ? "Model listesi alınamadı" : "Modeller yükleniyor…") : "Önce sağlayıcı seçin"}</option>
          {f.model && !models.some((m) => m.id === f.model) && <option value={f.model}>{f.model}</option>}
          {models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
        </select>
        <input aria-label="Toplu sıcaklık" type="number" step="0.1" min="0" max="2" style={{ ...input, width: 130 }} placeholder="sıcaklık" value={f.temperature} onChange={(e) => setF({ ...f, temperature: e.target.value })} />
        <input aria-label="Toplu en fazla token" type="number" min="1" style={{ ...input, width: 160 }} placeholder="maks. token" value={f.max_tokens} onChange={(e) => setF({ ...f, max_tokens: e.target.value })} />
      </div>
      <div className="seg" role="group" aria-label="Hedef ajanlar" style={{ justifySelf: "start" }}>
        <button aria-pressed={everyone} className={everyone ? "on" : ""} onClick={() => setEveryone(true)}>Tüm ajanlar ({all.length})</button>
        <button aria-pressed={!everyone} className={everyone ? "" : "on"} onClick={() => setEveryone(false)}>Seçtiklerim ({picked.size})</button>
      </div>
      {!everyone && <div className="pick-grid">{all.map((a) => <label key={a.id}><input type="checkbox" checked={picked.has(a.id)} onChange={() => toggle(a.id)} />{agentName(a)}</label>)}</div>}
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className="primary-btn" disabled={busy || !f.provider_id || !f.model || n === 0} onClick={save}>{busy ? "Kaydediliyor ve doğrulanıyor…" : `Kaydet ve doğrula (${n} ajan)`}</button>
        <span className="muted small">Sıcaklık ve token sınırı boş bırakılabilir. Ajanların sistem istemi değişmez. Birinde sorun çıkarsa diğerleri yine de kaydedilir.</span>
      </div>
      {rows && (
        <div role="status" style={{ display: "grid", gap: 8 }}>
          <b style={{ fontSize: 13 }}>{ok} ajan doğrulandı{rows.length > ok ? `, ${rows.length - ok} ajan başarısız` : ""}</b>
          <ul className="bulk-res">{rows.map((r) => <li key={r.agent_id} className={r.verified ? "ok" : "err"}><b>{agentNameById(agents, r.agent_id)}</b><span>{r.verified ? "doğrulandı" : `${r.saved ? "kaydedildi, doğrulanamadı" : "kaydedilmedi"}: ${errorText(r.error ?? "")}`}</span></li>)}</ul>
        </div>)}
      <Err e={err} />
    </section>
  );
}
