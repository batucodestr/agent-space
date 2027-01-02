/** Name, open, new, save and delete for a saved flow, montage or photo project. */
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api";
import { ago } from "../ui/describe";
import { Icon } from "../ui/icons";

export interface DocInfo { id: string; name: string; updated: number }

export default function DocBar({ kind, id, name, dirty, setName, onNew, onOpen, onSave, children }: { kind: "flow" | "montage" | "photo"; id: string | null; name: string; dirty: boolean; setName: (n: string) => void; onNew: () => void; onOpen: (id: string) => Promise<void> | void; onSave: () => Promise<void>; children?: ReactNode }) {
  const [docs, setDocs] = useState<DocInfo[] | null>(null); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 4000); return () => clearTimeout(t); }, [msg]);
  const list = () => (docs ? setDocs(null) : api<DocInfo[]>(`/api/studio/docs?kind=${kind}`).then(setDocs).catch((e) => setMsg(e.message)));
  const leave = () => !dirty || confirm("Kaydedilmemiş değişiklikler var. Devam ederseniz kaybolur.");
  const run = (f: () => Promise<void> | void, ok?: string) => { setBusy(true); Promise.resolve().then(f).then(() => ok && setMsg(ok)).catch((e) => setMsg(e.message)).finally(() => setBusy(false)); };
  return (
    <div className="docbar">
      <input aria-label="Ad" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      {dirty && <span className="dirty" title="Kaydedilmemiş değişiklik" />}
      <button className="sbtn" disabled={busy} onClick={() => run(onSave, "Kaydedildi")}>Kaydet</button>
      <div className="drop">
        <button className="sbtn" aria-expanded={!!docs} onClick={list}>Aç</button>
        {docs && <div className="drop-menu" onKeyDown={(e) => e.key === "Escape" && setDocs(null)}>
          {docs.length === 0 && <div className="empty">Kayıtlı çalışma yok.</div>}
          {docs.map((d) => <div key={d.id} className={"drop-row" + (d.id === id ? " on" : "")}>
            <button onClick={() => { if (leave()) { setDocs(null); run(() => onOpen(d.id)); } }}><b>{d.name}</b><small>{ago(d.updated)}</small></button>
            <button aria-label={`${d.name} sil`} title="Sil" onClick={() => confirm(`"${d.name}" silinsin mi? Geri alınamaz.`) && run(async () => { await api(`/api/studio/docs/${d.id}`, { method: "DELETE" }); setDocs(docs.filter((x) => x.id !== d.id)); if (d.id === id) onNew(); })}><Icon name="close" size={14} /></button>
          </div>)}
        </div>}
      </div>
      <button className="sbtn" onClick={() => leave() && onNew()}>Yeni</button>
      <span role="status" className="doc-msg">{msg}</span>
      <span style={{ flex: 1 }} />
      {children}
    </div>
  );
}
