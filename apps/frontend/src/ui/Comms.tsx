import { agentName, agentNameById } from "./names";
import { useEffect, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { Err, Intro, btn, card, input, page } from "./kit";

export default function Comms() {
  const last = useStore((s) => s.events[0]?.id); const agents = useStore((s) => s.agents);
  const [msgs, setMsgs] = useState<any[]>([]); const [to, setTo] = useState(""); const [sending, setSending] = useState(false); const [text, setText] = useState(""); const [err, setErr] = useState<string | null>(null);
  const load = () => api("/api/messages").then(setMsgs).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [last]);
  const nm = (id: string) => (id === "user" ? "siz" : agentNameById(agents, id));
  const recipient = to || (agents.developer ? "developer" : Object.keys(agents)[0]) || "";  // a sensible default until the user picks one
  const send = () => { if (!text.trim() || !recipient || sending) return; setSending(true);
    post("/api/messages", { to: recipient, text: text.trim() }).then(() => { setText(""); setErr(null); load(); }).catch((e) => setErr(e.message)).finally(() => setSending(false)); };
  return (
    <div style={page}>
      <Intro>Ajanlara kısa mesaj bırakın; mesaj ajanın bir sonraki görevinde kendisine iletilir. Ajanların birbirine ve size yazdıkları da burada görünür.</Intro>
      <div style={{ ...card, display: "flex", flexWrap: "wrap", gap: 6, maxWidth: 760 }}>
        <select aria-label="Alıcı" style={input} value={recipient} onChange={(e) => setTo(e.target.value)}>{Object.values(agents).map((a) => <option key={a.id} value={a.id}>{agentName(a)}</option>)}</select>
        <input aria-label="Mesaj" maxLength={4000} style={{ ...input, flex: "1 1 200px", minWidth: 0 }} placeholder="ajana mesaj" title="Mesaj ajanın bir sonraki göreviyle birlikte iletilir" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
        <button style={btn} disabled={!text.trim() || sending} onClick={send}>Gönder</button>
      </div>
      <Err e={err} />
      {msgs.map((m) => (
        <div key={m.id} style={{ ...card, padding: 10 }}>
          <div style={{ fontSize: 12, color: "var(--text-2)" }}>{nm(m.sender)} → {nm(m.recipient)} · {new Date(m.ts * 1000).toLocaleTimeString()} · {m.read ? "okundu" : "okunmadı"}</div>
          <div style={{ fontSize: 13 }}>{m.text}</div>
        </div>
      ))}
      {msgs.length === 0 && <div style={{ color: "var(--text-3)" }}>Henüz mesaj yok.</div>}
    </div>
  );
}
