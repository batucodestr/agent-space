import { useEffect, useState } from "react";
import { api, post } from "../api";
import { useStore } from "../store";
import { Diff, Err, Intro, btn, card, danger, mono, page } from "./kit";

export default function Approvals() {
  const last = useStore((s) => s.events[0]?.id);
  const [box, setBox] = useState<{ commands: any[]; changes: any[] }>({ commands: [], changes: [] }); const [err, setErr] = useState<string | null>(null);
  const load = () => api("/api/inbox").then(setBox).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [last]);
  const act = (p: string) => post(p).then(() => { setErr(null); load(); }).catch((e) => { setErr(e.message); load(); });
  const who = (a: string) => (a === "user" ? "siz" : a.replace("agent:", ""));
  return (
    <div style={page}>
      <Intro>Ajanlar riskli bir komut çalıştırmak ya da bir dosyayı değiştirmek istediğinde önce buraya düşer. Hiçbir şey siz onaylamadan çalışmaz. Komutu ve farkı okuyup onaylayın ya da reddedin.</Intro>
      <h2 style={{ margin: 0 }}>Kararınızı bekleyenler ({box.commands.length + box.changes.length})</h2>
      <Err e={err} />
      {box.commands.length + box.changes.length === 0 && <div style={{ color: "var(--text-3)" }}>Bekleyen bir şey yok.</div>}
      {box.commands.map((a) => (
        <div key={a.id} style={{ ...card, borderColor: "var(--warn-border)" }}>
          <b>Komut</b> <span style={{ color: "var(--text-2)", fontSize: 12 }}>isteyen: {who(a.actor)}{a.kind.startsWith("remote:") ? ` · sunucu ${a.kind.slice(7)}` : ""} · işaretlenme nedeni: {a.reasons.join(", ")}</span>
          <div style={{ ...mono, margin: "6px 0" }}>{a.cwd} $ {a.command}</div>
          <div style={{ display: "flex", gap: 8 }}><button style={btn} onClick={() => act(`/api/approvals/${a.id}/approve`)}>Onayla ve çalıştır</button><button style={danger} onClick={() => act(`/api/approvals/${a.id}/reject`)}>Reddet</button></div>
        </div>
      ))}
      {box.changes.map((c) => (
        <div key={c.id} style={card}>
          <b>Dosya değişikliği</b> <span style={{ color: "var(--text-2)", fontSize: 12 }}>öneren: {who(c.actor)}</span>
          <div style={{ ...mono, margin: "6px 0" }}>{c.path}</div><Diff text={c.diff} />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}><button style={btn} onClick={() => act(`/api/changes/${c.id}/accept`)}>Kabul et</button><button style={danger} onClick={() => act(`/api/changes/${c.id}/reject`)}>Reddet</button></div>
        </div>
      ))}
    </div>
  );
}
