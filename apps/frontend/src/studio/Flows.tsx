import { useEffect, useMemo } from "react";
import { Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { api } from "../api";
import { useStore } from "../store";
import { Icon } from "../ui/icons";
import { Err } from "../ui/kit";
import DocBar from "./DocBar";
import { KIND, TEMPLATES, canLink, usable, useFlow, type FlowNode, type Kind } from "./flow";
import { saveBlob } from "./media";

const STEP: Record<string, string> = { waiting: "Sırada", running: "Çalışıyor", done: "Bitti", failed: "Hata", skipped: "Atlandı", cancelled: "Durduruldu" };

function StepNode({ data, selected }: NodeProps<FlowNode>) {
  const k = KIND[data.kind]; const st = data.step; const c = data.config;
  const line = st?.error ?? st?.output ?? c.text ?? c.url ?? c.topic ?? c.query ?? c.prompt ?? "";
  return (
    <div className={`fnode ${selected ? "sel" : ""} ${st?.status ?? ""}`} style={{ ["--k" as any]: k.color }}>
      {data.kind !== "text" && <Handle type="target" position={Position.Left} />}
      <header><Icon name={k.icon} size={15} /><b>{data.title}</b>{st && <span className={"fst " + st.status}>{STEP[st.status]}{st.status === "done" && st.seconds != null ? ` ${st.seconds.toFixed(1)} sn` : ""}</span>}</header>
      <p>{String(line).slice(0, 150) || k.help}</p>
      {data.kind !== "result" && <Handle type="source" position={Position.Right} />}
    </div>
  );
}
const nodeTypes = { step: StepNode };

function Inspector({ n }: { n: FlowNode }) {
  const o = useFlow((s) => s.options); const patch = useFlow((s) => s.patch); const c = n.data.config; const k = n.data.kind; const st = n.data.step;
  const area = (key: string, label: string, hint?: string, rows = 5) => <label className="fld"><span>{label}</span><textarea rows={rows} value={c[key] ?? ""} onChange={(e) => patch(n.id, { [key]: e.target.value })} />{hint && <small>{hint}</small>}</label>;
  const line = (key: string, label: string, ph = "") => <label className="fld"><span>{label}</span><input value={c[key] ?? ""} placeholder={ph} onChange={(e) => patch(n.id, { [key]: e.target.value })} /></label>;
  const from = "{{girdi}} yazan yere önceki adımın çıktısı gelir.";
  const project = o?.projects.find((p) => p.id === c.project_id);
  const model = <div className="two">
    <label className="fld"><span>Sağlayıcı</span><select value={c.provider ?? ""} onChange={(e) => patch(n.id, { provider: e.target.value, model: o?.providers.find((p) => p.id === e.target.value)?.default_model ?? "" })}>{!c.provider && <option value="">Seçin</option>}{o?.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
    {line("model", "Model")}
  </div>;
  return (
    <aside className="insp" key={n.id}>
      <label className="fld"><span>Adımın adı</span><input value={n.data.title} maxLength={60} onChange={(e) => patch(n.id, {}, e.target.value)} /></label>
      <p className="hint">{KIND[k].help}</p>
      {k === "text" && area("text", "Metin", undefined, 9)}
      {k === "ai" && <>{model}{area("prompt", "Talimat", from, 7)}{area("system", "Rol (isteğe bağlı)", undefined, 2)}</>}
      {k === "research" && <>{model}{area("topic", "Konu", from, 3)}</>}
      {k === "search" && area("query", "Aranacak", from, 2)}
      {(k === "search" || k === "research") && <label className="fld"><span>Sonuç sayısı: {c.count ?? 5}</span><input type="range" min={1} max={10} value={c.count ?? 5} onChange={(e) => patch(n.id, { count: +e.target.value })} /></label>}
      {k === "webpage" && line("url", "Adres (boşsa gelen metindeki ilk adres)", "https://…")}
      {k === "youtube" && <>{line("url", "Video adresi (boşsa gelen metinden)", "https://youtu.be/…")}{(o?.providers.length ?? 0) > 0 && <>{area("prompt", "AI talimatı (boşsa yalnızca altyazı)", undefined, 3)}{c.prompt && model}</>}</>}
      {k === "agent" && <><div className="two">
        <label className="fld"><span>Proje</span><select value={c.project_id ?? ""} onChange={(e) => patch(n.id, { project_id: e.target.value, agent_id: "" })}>{!project && <option value="">Seçin</option>}{o?.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="fld"><span>Ajan</span><select value={c.agent_id ?? ""} onChange={(e) => patch(n.id, { agent_id: e.target.value })}><option value="">Seçin</option>{o?.agents.filter((a) => project?.agent_ids.includes(a.id)).map((a) => <option key={a.id} value={a.id} disabled={!a.ready}>{a.name}{a.ready ? "" : " (hazır değil)"}</option>)}</select></label>
      </div>{area("prompt", "Görev", from, 6)}</>}
      {st?.error && <Err e={st.error} />}
      {st?.output != null && st.output !== "" && <div className="fld"><span>Çıktı</span><pre className="out">{st.output}</pre><div className="row2"><button className="sbtn" onClick={() => navigator.clipboard.writeText(st.output!)}>Kopyala</button><button className="sbtn" onClick={() => saveBlob(new Blob([st.output!], { type: "text/plain" }), `${n.data.title}.txt`)}>İndir</button></div></div>}
      <button className="sbtn bad" onClick={() => useFlow.getState().remove(n.id)}>Adımı sil</button>
    </aside>
  );
}

function Canvas() {
  const s = useFlow(); const sel = s.nodes.find((n) => n.selected); const setView = useStore((x) => x.setView);
  useEffect(() => { api("/api/flows/options").then((options) => s.set({ options })).catch((e) => s.set({ error: e.message })); }, []);
  const running = s.run?.status === "running"; const kinds = useMemo(() => (Object.keys(KIND) as Kind[]).filter((k) => usable(k, s.options)), [s.options]);
  const o = s.options;
  return (
    <div className="studio">
      <DocBar kind="flow" id={s.id} name={s.name} dirty={s.dirty} setName={(name) => s.set({ name, dirty: true })} onNew={s.reset} onOpen={s.open} onSave={s.save}>
        {running ? <button className="sbtn bad" onClick={s.cancel}>Durdur</button> : <button className="sbtn go" disabled={!s.nodes.length} onClick={s.start}><Icon name="play" size={14} /> Çalıştır</button>}
      </DocBar>
      {s.error && <div style={{ padding: "8px 12px 0" }}><Err e={s.error} /></div>}
      <div className="studio-body">
        <aside className="palette">
          <h3>Adım ekle</h3>
          {kinds.map((k) => <button key={k} onClick={() => s.add(k)} title={KIND[k].help}><i style={{ background: KIND[k].color }} /><span><b>{KIND[k].label}</b><small>{KIND[k].help}</small></span></button>)}
          {o && o.providers.length === 0 && <button className="more" onClick={() => setView("settings")}>AI adımları için bir sağlayıcı bağlayın</button>}
          {o && !o.search && <button className="more" onClick={() => setView("integrations")}>Web araması için Tavily ya da Brave bağlayın</button>}
          {o && !usable("agent", o) && <button className="more" onClick={() => setView("projects")}>Ajan adımı için bir projeye hazır bir ajan atayın</button>}
        </aside>
        <div className="fcanvas">
          <ReactFlow nodes={s.nodes} edges={s.edges} nodeTypes={nodeTypes} onNodesChange={s.onNodes} onEdgesChange={s.onEdges} onConnect={(c) => s.link(c.source, c.target)} isValidConnection={(c) => canLink(s.edges, c.source, c.target)} forceColorMode="dark" fitView fitViewOptions={{ maxZoom: 1, padding: 0.2 }} minZoom={0.2} deleteKeyCode={["Delete", "Backspace"]} key={s.view}>
            <Background gap={22} color="#2a2f2a" /><Controls showInteractive={false} />
          </ReactFlow>
          {s.nodes.length === 0 && <div className="fstart"><h2>Adımları bağlayın, sonucu alın</h2><p>Her adımın çıktısı bir sonrakine gider. Soldan adım ekleyin ya da hazır bir akışla başlayın.</p><div>{TEMPLATES.map((t) => { const ok = t.steps.every(([k]) => usable(k, o)); return <button key={t.name} disabled={!ok} title={ok ? "" : "Gereken sağlayıcı ya da arama bağlantısı yok"} onClick={() => s.template(t)}><b>{t.name}</b><small>{t.about}</small></button>; })}</div></div>}
        </div>
        {sel && <Inspector n={sel} />}
      </div>
    </div>
  );
}
export default function Flows() { return <ReactFlowProvider><Canvas /></ReactFlowProvider>; }
