import { agentName } from "./names";
import { useEffect, useState } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { Empty, Intro } from "./kit";
import { ago, describe, ST } from "./describe";
import { Icon, type IconName } from "./icons";
import { useWaiting } from "./Shell";

const tone = { ok: "var(--ok)", warn: "var(--warn)", err: "var(--err)", info: "var(--info)", dim: "var(--text-3)" } as const;
const stColor: Record<string, string> = { idle: "var(--info)", working: "var(--ok)", blocked: "var(--err)", offline: "var(--text-3)" };

function Stat({ icon, label, value, hint, color, onClick }: { icon: IconName; label: string; value: number | string | null; hint?: string; color: string; onClick?: () => void }) {
  return (
    <button className="stat" onClick={onClick} style={{ textAlign: "left", cursor: onClick ? "pointer" : "default", color: "inherit", font: "inherit" }}>
      <span className="glyph" style={{ color }}><Icon name={icon} size={38} /></span>
      <span className="label"><span style={{ color }}><Icon name={icon} size={15} /></span>{label}</span>
      {value === null ? <span className="skeleton" style={{ height: 34, width: 70 }} /> : <span className="value">{value}</span>}
      <span className="hint">{hint ?? " "}</span>
    </button>
  );
}
const Meter = ({ label, v }: { label: string; v: number | undefined }) => (
  <div style={{ display: "grid", gap: 5 }}>
    <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}><span style={{ color: "var(--text-2)" }}>{label}</span><b>{v == null ? "—" : `${v.toFixed(0)}%`}</b></div>
    <div className="meter"><i style={{ width: `${v ?? 0}%`, background: v != null && v > 85 ? "var(--err)" : v != null && v > 65 ? "var(--warn)" : "var(--ok)" }} /></div>
  </div>
);

export default function Dashboard() {
  const { agents, events, system, metrics, connected, setView, select } = useStore();
  const last = useStore((s) => s.events[0]?.id); const waiting = useWaiting();
  const [tasks, setTasks] = useState<any[] | null>(null); const [servers, setServers] = useState<any[] | null>(null); const [audit, setAudit] = useState<{ ok: boolean; checked: number } | null>(null);
  useEffect(() => { const t = setTimeout(() => { api("/api/tasks").then(setTasks).catch(() => setTasks([])); api("/api/servers").then(setServers).catch(() => setServers([])); }, 300); return () => clearTimeout(t); }, [last]);
  useEffect(() => { api("/api/audit/verify").then(setAudit).catch(() => {}); }, []);
  const list = Object.values(agents); const count = (st: string) => (tasks ? tasks.filter((t) => t.status === st).length : null);
  const online = servers ? servers.filter((s) => s.status === "online").length : null;
  const feed = events.map((e) => ({ e, d: describe(e, agents) })).filter((x) => x.d).slice(0, 40);
  const tools = system ? Object.entries(system.tools) : [];
  return (
    <div className="dash">
      <Intro>Şirketinizin anlık özeti: kaç ajan var, kaçı çalışıyor, hangi görevler sürüyor, neler onayınızı bekliyor ve sistem sağlıklı mı. Kartlara tıklayarak ilgili ekrana geçebilirsiniz. Tüm sayılar canlı backend verisidir.</Intro>
      <div className="stat-grid">
        <Stat icon="users" label="Toplam ajan" value={list.length} hint={`${list.filter((a) => a.status === "offline").length} çevrimdışı`} color="var(--accent)" onClick={() => setView("agents")} />
        <Stat icon="activity" label="Aktif ajan" value={list.filter((a) => a.status === "working").length} hint={`${list.filter((a) => a.status === "blocked").length} engelli`} color="var(--ok)" onClick={() => setView("office")} />
        <Stat icon="play" label="Çalışan görev" value={count("running")} hint={tasks ? `${count("queued")} kuyrukta` : undefined} color="var(--info)" onClick={() => setView("tasks")} />
        <Stat icon="check" label="Tamamlanan görev" value={count("done")} hint={tasks ? `${(count("failed") ?? 0) + (count("cancelled") ?? 0)} başarısız/iptal` : undefined} color="var(--ok)" onClick={() => setView("tasks")} />
        <Stat icon="shield" label="Bekleyen onay" value={waiting} hint={waiting ? "sizi bekliyor" : "bekleyen yok"} color="var(--warn)" onClick={() => setView("approvals")} />
        <Stat icon="server" label="Bağlı sunucu" value={online} hint={servers ? `${servers.length} tanımlı` : undefined} color="var(--accent-2)" onClick={() => setView("servers")} />
      </div>

      <div className="cols-2">
        <section className="panel">
          <header><h3>Son etkinlikler</h3><span className="chip"><span className={"dot " + (connected ? "ok pulse" : "err")} />canlı</span></header>
          {feed.length === 0 ? <Empty icon={<Icon name="activity" size={34} />}>Henüz etkinlik yok. Ajanlar yalnızca gerçek bir çalışma ortamı görev çalıştırdığında durum değiştirir.</Empty> : (
            <div className="feed">{feed.map(({ e, d }) => (
              <div key={e.id} className="feed-item"><time>{ago(e.ts)}</time><span style={{ color: tone[d!.tone] }}>●</span><span style={{ color: d!.tone === "dim" ? "var(--text-2)" : "var(--text)" }}>{d!.text}</span></div>
            ))}</div>
          )}
        </section>

        <section className="panel">
          <header><h3>Sistem sağlığı</h3><span className={"chip " + (connected ? "ok" : "err")}>{connected ? "backend çevrimiçi" : "backend çevrimdışı"}</span></header>
          {system && <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>{system.info.hostname} · {system.info.os} {system.info.os_version} · {system.info.arch} · {system.info.cpu_count} çekirdek</div>}
          <Meter label="CPU" v={metrics?.cpu_percent} /><Meter label="Bellek" v={metrics?.mem_percent} /><Meter label="Disk" v={metrics?.disk_percent} />
          <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
            <span style={{ color: "var(--text-2)" }}>Denetim kaydı bütünlüğü</span>
            {audit ? <span className={"chip " + (audit.ok ? "ok" : "err")}>{audit.ok ? `doğrulandı · ${audit.checked} kayıt` : "ZİNCİR BOZUK"}</span> : <span className="skeleton" style={{ width: 90, height: 20 }} />}
          </div>
          {tools.length > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{tools.map(([k, t]) => <span key={k} className={"chip " + (t.installed ? "ok" : "")} title={t.version ?? undefined}>{t.installed ? "✓" : "✕"} {k}</span>)}</div>}
        </section>
      </div>

      <div className="cols-2">
        <section className="panel">
          <header><h3>Ajanlar</h3><button className="chip" style={{ cursor: "pointer", font: "inherit" }} onClick={() => setView("agents")}>yönet</button></header>
          {list.length === 0 ? <Empty icon={<Icon name="users" size={34} />}>Henüz ajan yok.</Empty> : (
            <div style={{ display: "grid", gap: 2 }}>{list.map((a) => (
              <button key={a.id} className="feed-item" style={{ background: "none", border: 0, textAlign: "left", cursor: "pointer", color: "inherit", font: "inherit" }} onClick={() => { select(a.id); setView("office"); }}>
                <span style={{ color: stColor[a.status] }}>●</span><b style={{ minWidth: 150 }}>{agentName(a)}</b><span style={{ color: "var(--text-3)" }}>{ST[a.status] ?? a.status}{a.current_task ? ` · ${a.current_task.slice(0, 56)}` : ""}</span>
              </button>))}</div>
          )}
        </section>
        <section className="panel">
          <header><h3>Sunucular</h3><button className="chip" style={{ cursor: "pointer", font: "inherit" }} onClick={() => setView("servers")}>yönet</button></header>
          {servers === null ? <div className="skeleton" style={{ height: 52 }} /> : servers.length === 0 ? <Empty icon={<Icon name="server" size={34} />}>Bağlı uzak sunucu yok. Sunucular ekranından (SSH/VPS) ekleyin.</Empty> : (
            <div style={{ display: "grid", gap: 8 }}>{servers.map((s) => (
              <div key={s.id} className="row" style={{ fontSize: 13 }}>
                <span className={"dot " + (s.status === "online" ? "ok" : s.status === "error" ? "err" : "")} /><b>{s.name}</b><span style={{ color: "var(--text-3)", fontFamily: "var(--mono)", fontSize: 12 }}>{s.host}</span>
                <span style={{ flex: 1 }} /><span style={{ color: "var(--text-3)", fontSize: 12 }}>{s.status ?? "bilinmiyor"}</span>
              </div>))}</div>
          )}
        </section>
      </div>
    </div>
  );
}
