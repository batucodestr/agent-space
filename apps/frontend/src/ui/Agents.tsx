import { agentName } from "./names";
import { useEffect, useState } from "react";
import { api, post } from "../api";
import { reloadAgents, useStore } from "../store";
import { ST, ST_COLOR, TS, errorText } from "./describe";
import { DEPT_TR } from "../office/OfficeChat";
import { UsageLine, useProviders } from "./AIProviders";
import { BlockedNotice, RetryTask } from "./Blocked";
import { ProviderLogo, runtimeName } from "./ProviderLogo";
import { BulkAI } from "./BulkAI";
import { Err, Intro, NoOpt, btn, card, danger, input, mono, page, tap } from "./kit";


function Detail({ id }: { id: string }) {
  const a = useStore((s) => s.agents[id]) as any; const last = useStore((s) => s.events[0]?.id);
  const [rt, setRt] = useState<any>(null); const [presets, setPresets] = useState<any>({});
  const [f, setF] = useState<any>({ provider: "openai_compat", model: "", base_url: "", api_key: "", argv: "", preset: "" });
  const [projects, setProjects] = useState<any[]>([]); const [pid, setPid] = useState(""); const [prompt, setPrompt] = useState("");
  const [tasks, setTasks] = useState<any[]>([]); const [err, setErr] = useState<string | null>(null); const [open, setOpen] = useState<string | null>(null);
  const fail = (e: Error) => setErr(e.message);
  const { list: provs } = useProviders(); const [ai, setAi] = useState<any>({ provider_id: "", model: "", temperature: "", max_tokens: "", system: "" }); const [models, setModels] = useState<any[]>([]); const [aiNote, setAiNote] = useState<string | null>(null);
  useEffect(() => { setAi((x: any) => ({ ...x, system: a?.system_instructions ?? "" })); }, [id]); // eslint-disable-line
  useEffect(() => { if (!ai.provider_id) { setModels([]); return; } api(`/api/ai-providers/${ai.provider_id}/models`).then(setModels).catch((e) => { setModels([]); setErr(e.message); }); }, [ai.provider_id]);
  const saveAi = async () => {
    try {
      const r = await api(`/api/agents/${id}/ai`, { method: "PUT", body: JSON.stringify({ provider_id: ai.provider_id, model: ai.model, temperature: ai.temperature === "" ? null : +ai.temperature, max_tokens: ai.max_tokens === "" ? null : +ai.max_tokens, system_instructions: ai.system }) });
      const v = await post(`/api/agents/${id}/runtime/check`); setRt(v); setErr(null); await reloadAgents();
      setAiNote(v.verified ? "Kaydedildi ve sağlayıcıya gerçek bir istekle doğrulandı. Ajan hazır." : `Kaydedildi ama doğrulanamadı: ${errorText(v.last_error)}`); void r;
    } catch (e: any) { fail(e); }
  };
  const loadRt = () => api(`/api/agents/${id}/runtime`).then((r) => { setRt(r); if (r.provider) setF((x: any) => ({ ...x, provider: r.provider, model: r.config.model ?? "", base_url: r.config.base_url ?? "", argv: (r.config.argv ?? []).join(" ") })); });
  const loadTasks = () => api(`/api/tasks?agent_id=${id}`).then(setTasks);
  useEffect(() => { loadRt(); api("/api/runtimes").then((r) => setPresets(r.cli_presets)); api("/api/projects").then((p) => { const mine = p.filter((x: any) => x.agent_ids.includes(id)); setProjects(mine); setPid(mine[0]?.id ?? ""); }); }, [id]);
  useEffect(() => { loadTasks(); }, [id, last]);
  const save = () => {
    const body: any = { provider: f.provider, model: f.model || undefined };
    if (f.provider === "cli") { if (f.preset) body.preset = f.preset; else body.argv = f.argv.trim().split(/\s+/).filter(Boolean); } else { body.base_url = f.base_url || undefined; if (f.api_key) body.api_key = f.api_key; }
    api(`/api/agents/${id}/runtime`, { method: "PUT", body: JSON.stringify(body) }).then((r) => { setRt(r); setF({ ...f, api_key: "" }); setErr(null); return reloadAgents(); }).catch(fail);
  };
  if (!a) return null;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={card}>
        <ProviderLogo id={a.provider} url={rt?.config?.base_url} size={22} /> <b style={{ fontSize: 16 }}>{agentName(a)}</b> <span style={{ color: ST_COLOR[a.status] }}>● {ST[a.status] ?? a.status}</span>
        {a.current_task && <div style={{ fontSize: 12, color: "var(--text-2)" }}>{a.current_task}</div>}
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 13 }}>Yetki seviyesi
          <select aria-label="Yetki seviyesi" style={input} value={a.permission_level} onChange={(e) => api(`/api/agents/${id}/permission`, { method: "PUT", body: JSON.stringify({ level: +e.target.value }) }).catch(fail)}>
            <option value={1}>1 okuma</option><option value={2}>2 yazma (öneri olarak)</option><option value={3}>3 çalıştırma</option></select>
          <span style={{ color: "var(--text-3)" }}>yönetici (4) seviyesi asla verilmez</span></div>
      </div>
      <BlockedNotice a={a} />
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>AI modeli (kendi sağlayıcı anahtarınızla)</b>
        <div style={{ fontSize: 12, color: "var(--text-2)" }}>
          {rt?.config?.provider_ref ? `Şu an: ${provs?.find((p) => p.id === rt.config.provider_ref)?.label ?? rt.config.provider_ref} · ${rt.config.model} · ${a.status === "blocked" ? "şu an çalışamıyor" : rt.verified ? "doğrulandı" : "DOĞRULANMADI"}` : "Bu ajan için sağlayıcı seçilmedi: ajan çevrimdışı kalır."}
          {rt?.config?.provider_ref && rt.config.temperature != null ? ` · sıcaklık ${rt.config.temperature}` : ""}
        </div>
        {provs && !provs.some((p) => p.has_key) && <div style={{ fontSize: 12.5, color: "var(--warn)" }}>Önce Ayarlar › AI Sağlayıcıları bölümünden Claude hesabınızla giriş yapın ya da kendi API anahtarınızı ekleyin. Geliştiricinin anahtarları kullanılmaz.</div>}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <select aria-label="AI sağlayıcısı" style={input} value={ai.provider_id} onChange={(e) => setAi({ ...ai, provider_id: e.target.value, model: provs?.find((p) => p.id === e.target.value)?.default_model ?? "" })}>
            <option value="" disabled>Sağlayıcı seçin</option>
            {provs?.map((p) => <option key={p.id} value={p.id} disabled={!p.has_key}>{p.label}{p.has_key ? "" : p.signin ? " (giriş yapılmadı)" : " (anahtar yok)"}</option>)}
          </select>
          <select aria-label="Model" style={{ ...input, minWidth: 220 }} value={ai.model} disabled={!ai.provider_id} onChange={(e) => setAi({ ...ai, model: e.target.value })}>
            <option value="" disabled>{ai.provider_id ? (models.length ? "Model seçin" : "Modeller yükleniyor…") : "Önce sağlayıcı seçin"}</option>
            {ai.model && !models.some((m) => m.id === ai.model) && <option value={ai.model}>{ai.model}</option>}
            {models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
          </select>
          <input aria-label="Sıcaklık" type="number" step="0.1" min="0" max="2" style={{ ...input, width: 110 }} placeholder="sıcaklık (0–2)" value={ai.temperature} onChange={(e) => setAi({ ...ai, temperature: e.target.value })} />
          <input aria-label="En fazla çıktı token" type="number" min="1" style={{ ...input, width: 140 }} placeholder="maks. çıktı token" value={ai.max_tokens} onChange={(e) => setAi({ ...ai, max_tokens: e.target.value })} />
        </div>
        <textarea aria-label="Sistem istemi" style={{ ...input, minHeight: 60 }} placeholder="Sistem istemi (ajanın rolü ve çalışma kuralları)" value={ai.system} onChange={(e) => setAi({ ...ai, system: e.target.value })} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button style={btn} disabled={!ai.provider_id || !ai.model} onClick={saveAi}>Kaydet ve doğrula</button>
          <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>Çağrılar sağlayıcı hesabınıza yazılır; limitlerinizi aşabilirsiniz. Model değiştirmek için yeni model seçip tekrar kaydedin.</span>
        </div>
        {aiNote && <div style={{ fontSize: 12.5, color: rt?.verified ? "var(--ok)" : "var(--warn)" }}>{aiNote}</div>}
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Gelişmiş: özel çalışma ortamı (Ollama, LM Studio, CLI…)</b>
        <div style={{ fontSize: 12, color: "var(--text-2)" }}>{rt?.provider ? `${rt.provider} · ${rt.verified ? "doğrulandı" : "DOĞRULANMADI"}${rt.has_secret ? " · anahtar saklı (gizli)" : ""}` : "ayarlanmamış: ajan çevrimdışı kalır"}{rt?.last_error ? ` · ${rt.last_error}` : ""}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <select aria-label="Sağlayıcı" style={input} value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })}><option value="openai_compat">OpenAI uyumlu (OpenAI, Ollama, LM Studio…)</option><option value="anthropic">Anthropic API</option><option value="cli">Harici CLI (Claude Code, Hermes, OpenClaw…)</option></select>
          {f.provider !== "cli" && <><input style={input} placeholder="model adı" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} />
            <input style={{ ...input, flex: 1, minWidth: 200 }} placeholder={f.provider === "anthropic" ? "adres (varsayılan api.anthropic.com)" : "adres, ör. http://localhost:11434/v1"} value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value })} />
            <input type="password" autoComplete="off" style={input} placeholder={rt?.has_secret ? "API anahtarı (saklı olanı korumak için boş bırakın)" : "API anahtarı"} value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} /></>}
          {f.provider === "cli" && <>
            <select aria-label="Hazır ayar" style={input} value={f.preset} onChange={(e) => setF({ ...f, preset: e.target.value })}><option value="">özel komut</option>{Object.keys(presets).map((k) => <option key={k} value={k}>{k}{presets[k].installed ? "" : " (bu makinede kurulu değil)"}</option>)}</select>
            {!f.preset && <input style={{ ...input, ...mono, flex: 1 }} placeholder="komut, ör. /yol/ajan --headless" value={f.argv} onChange={(e) => setF({ ...f, argv: e.target.value })} />}
            <div style={{ fontSize: 12, color: "var(--warn)", width: "100%" }}>Harici bir CLI dosyaları kendi araçlarıyla değiştirir: Agent Space yalnızca çalışma klasörünü sınırlar (seviye 3 gerekir), yaptığı düzenlemeleri inceleyemez.</div></>}
        </div>
        <div style={{ display: "flex", gap: 8 }}><button style={btn} onClick={save}>Ortamı kaydet</button><button style={btn} disabled={!rt?.provider} onClick={() => post(`/api/agents/${id}/runtime/check`).then((r) => { setRt(r); setErr(null); }).catch(fail)}>Doğrula (gerçek çağrı)</button></div>
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        <b>Görev çalıştır</b>
        <div style={{ display: "flex", gap: 6 }}>
          <select aria-label="Proje" style={{ ...input, minWidth: 180 }} value={pid} onChange={(e) => setPid(e.target.value)}><NoOpt when={projects.length === 0}>Atanmış proje yok</NoOpt>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.server_id ? " (uzak)" : ""}</option>)}</select>
          {projects.length === 0 && <span style={{ fontSize: 12, color: "var(--warn)" }}>önce bu ajanı bir projeye atayın (Projeler ekranı)</span>}
        </div>
        <textarea style={{ ...input, minHeight: 60 }} placeholder="Bu ajan ne yapsın?" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <div style={{ display: "flex", gap: 8 }}>
          <button style={btn} disabled={!pid || !prompt.trim()} onClick={() => post(`/api/agents/${id}/tasks`, { prompt, project_id: pid }).then(() => { setPrompt(""); setErr(null); loadTasks(); }).catch(fail)}>Başlat</button>
          {a.status === "working" && tasks[0]?.status === "running" && <button style={danger} onClick={() => post(`/api/tasks/${tasks[0].id}/cancel`).then(loadTasks).catch(fail)}>İptal et</button>}
        </div>
        <Err e={err} />
      </div>
      <b style={{ fontSize: 13 }}>Görevler</b>
      {tasks.map((t) => (
        <div key={t.id} style={card}>
          <div style={{ cursor: "pointer" }} {...tap(() => setOpen(open === t.id ? null : t.id))} aria-expanded={open === t.id}><b style={{ color: t.status === "done" ? "var(--ok)" : t.status === "failed" ? "var(--err)" : "var(--info)" }}>{TS[t.status] ?? t.status}</b> · {t.prompt.slice(0, 90)} · {t.steps.length} araç çağrısı</div>
          {open === t.id && <div style={{ ...mono, display: "grid", gap: 4, marginTop: 8 }}>
            {t.steps.map((s: any, i: number) => <div key={i} style={{ color: s.ok ? undefined : "var(--err)" }}>{s.ok ? "✔" : "✘"} {s.tool}({JSON.stringify(s.args)}) → {s.output.slice(0, 120)}</div>)}
            {t.result && <pre style={{ whiteSpace: "pre-wrap", margin: "6px 0 0" }}>{t.result}</pre>}{t.error && <div style={{ color: "var(--err)" }}>{errorText(t.error)}</div>}</div>}
          <RetryTask t={t} done={loadTasks} />
        </div>
      ))}
      {tasks.length === 0 && <div style={{ color: "var(--text-3)", fontSize: 12 }}>Henüz görev yok.</div>}
    </div>
  );
}

function NewAgent({ onCreated }: { onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false); const [f, setF] = useState({ name: "", role: "", department: "development", instr: "" }); const [err, setErr] = useState<string | null>(null);
  const create = () => post("/api/agents", { name: f.name.trim(), role: f.role.trim() || f.name.trim(), department: f.department, system_instructions: f.instr })
    .then((a) => { setOpen(false); setF({ name: "", role: "", department: "development", instr: "" }); setErr(null); onCreated(a.id); }).catch((e) => setErr(e.message));
  if (!open) return <button style={btn} onClick={() => setOpen(true)}>+ Yeni ajan oluştur</button>;
  return (
    <div style={{ ...card, display: "grid", gap: 8 }}>
      <b>Yeni ajan</b>
      <input style={input} aria-label="Ajan adı" placeholder="Ad (ör. Mobil Geliştirici)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input style={input} aria-label="Rol" placeholder="Rol (isteğe bağlı)" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} />
      <select aria-label="Departman" style={input} value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}>{Object.entries(DEPT_TR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <textarea style={{ ...input, minHeight: 60 }} aria-label="Talimatlar" placeholder="Bu ajan ne yapar, nelere dikkat eder? (isteğe bağlı)" value={f.instr} onChange={(e) => setF({ ...f, instr: e.target.value })} />
      <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>Yeni ajan 1. seviye (yalnızca okuma) yetkisiyle başlar ve çevrimdışıdır; runtime'ı ayarlanınca çalışır.</div>
      <div style={{ display: "flex", gap: 8 }}><button style={btn} disabled={!f.name.trim()} onClick={create}>Oluştur</button><button style={btn} onClick={() => { setOpen(false); setF({ name: "", role: "", department: "development", instr: "" }); setErr(null); }}>Vazgeç</button></div>
      <Err e={err} />
    </div>
  );
}

export default function Agents() {
  const agents = useStore((s) => s.agents); const [sel, setSel] = useState<string>(useStore.getState().selected ?? "");
  return (
    <div style={{ ...page, gap: 12 }}>
    <Intro>Ajanlar, görevleri yapan yapay zekâ çalışanlarınızdır. Her ajanın bir rolü, departmanı ve yetki seviyesi vardır. Bir ajanın görev alabilmesi için çalışma ortamının (hangi modeli/CLI'yı kullanacağı) ayarlanıp doğrulanması ve bir projeye atanması gerekir.</Intro>
    <BulkAI />
    <div className="split-2" style={{ gap: 16, padding: 0, alignContent: "start" }}>
      <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
        <NewAgent onCreated={setSel} />
        {Object.values(agents).map((a) => (
          <div key={a.id} {...tap(() => setSel(a.id))} aria-pressed={sel === a.id} style={{ ...card, padding: 10, cursor: "pointer", borderColor: sel === a.id ? "var(--accent)" : "transparent" }}>
            <span style={{ color: ST_COLOR[a.status] }}>●</span> <b>{agentName(a)}</b><span style={{ float: "right" }}><ProviderLogo id={a.provider} size={18} /></span>
            <div style={{ fontSize: 11, color: "var(--text-3)" }}>{ST[a.status] ?? a.status} · S{a.permission_level} · {runtimeName(a.provider)}{a.model ? ` · ${a.model}` : ""}</div>
          </div>
        ))}
      </div>
      <div style={{ minWidth: 0 }}>{sel ? <Detail id={sel} /> : <div style={{ color: "var(--text-3)" }}>Soldan bir ajan seçin.</div>}</div>
    </div>
    </div>
  );
}
