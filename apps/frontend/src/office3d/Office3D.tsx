import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";
import OfficeChat from "../office/OfficeChat";
import { agentName } from "../ui/names";
import { ago, describe as describeEvent } from "../ui/describe";
import { Icon } from "../ui/icons";
import { Avatar } from "../ui/Avatar";
import { useOfficeBridge } from "./bridge";
import { CameraControls } from "./app/CameraControls";
import { FloorBar } from "./app/FloorBar";
import { BuildingButton, EnterOfficeButton, FirstPersonHud } from "./app/FirstPersonHud";
import { isTypingTarget } from "./app/typing";
import { useT } from "./i18n";
import OfficeCanvas from "./office/OfficeCanvas";
import { detectWebGL } from "./office/webgl";
import { THEMES } from "./office/themes";
import { storeyIndex, storeys } from "./state/floors";
import { useOfficeStore, type CameraCommandType } from "./state/store";

const CAMERA: Record<string, CameraCommandType> = { r: "reset", "+": "zoomIn", "=": "zoomIn", "-": "zoomOut", q: "rotateLeft", e: "rotateRight", ArrowLeft: "panLeft", ArrowRight: "panRight", ArrowUp: "panUp", ArrowDown: "panDown" };

/** F walk in, B building, Page Up/Down floors, Q/E/R/+/-/arrows camera, Esc back. Never while typing or while the focus is in a list or a dialog. */
function useKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target) || document.querySelector("[role=dialog]")) return;
      const s = useOfficeStore.getState(); const walking = s.viewMode !== "overview"; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const inOffice = e.target === document.body || !!(e.target as Element).closest?.(".o3");
      if (k === "Escape" && walking) { s.setView("overview"); e.preventDefault(); return; }
      if (!inOffice) return;
      if (k === "f") s.setView(walking ? "overview" : "firstPerson");
      else if (k === "b") s.updateSettings({ building: !s.settings.building });
      else if (walking) return;
      else if ((k === "PageUp" || k === "PageDown") && s.settings.building) {
        const list = storeys(s.connection.floors, Object.values(s.agents)); const n = s.wholeBuilding ? 0 : storeyIndex(list, s.floor) + (k === "PageUp" ? 1 : -1);
        if (n < 0) s.setWholeBuilding(true); else if (n < list.length) s.setFloor(list[n]);
      } else if (CAMERA[k]) s.camera(CAMERA[k]); else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);
}

const ORDER = ["waiting", "error", "working", "done", "available", "unknown", "disconnected"];

function People({ close }: { close: () => void }) {
  const t = useT(); const [tab, setTab] = useState<"agents" | "activity">("agents"); const [q, setQ] = useState("");
  const people = useOfficeStore((s) => s.agents); const sel = useStore((s) => s.selected); const agents = useStore((s) => s.agents); const events = useStore((s) => s.events);
  const pick = (k: string) => { useStore.getState().select(k); useOfficeStore.getState().focus(k); };
  const groups = useMemo(() => {
    const m = new Map<string, (typeof people)[string][]>();
    const list = Object.values(people).filter((a) => `${a.name} ${a.role} ${a.projectName}`.toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr"))).sort((a, b) => a.createdAt - b.createdAt || ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.name.localeCompare(b.name));
    for (const a of list) m.set(a.projectName ?? "", [...(m.get(a.projectName ?? "") ?? []), a]);
    return [...m];
  }, [people, q]);
  const feed = useMemo(() => events.map((e) => ({ e, d: describeEvent(e, agents) })).filter((x) => x.d).slice(0, 60), [events, agents]);
  return (
    <aside className="o3-side" aria-label="Ajan listesi">
      <div className="o3-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "agents"} onClick={() => setTab("agents")}><Icon name="users" size={15} /> Ajanlar</button>
        <button role="tab" aria-selected={tab === "activity"} onClick={() => setTab("activity")}><Icon name="activity" size={15} /> Etkinlik</button>
        <button className="close-x" aria-label="Listeyi gizle" onClick={close}><Icon name="close" size={15} /></button>
      </div>
      {tab === "agents" ? <>
        <div className="o3-find"><Icon name="search" size={14} /><input aria-label="Ajan ara" placeholder="Ajan ara…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="o3-list">
          {groups.map(([g, l]) => <div key={g}><div className="o3-group"><span>~/</span> {g}<i>{l.length}</i></div>
            {l.map((a) => <button key={a.key} className={"o3-person" + (sel === a.key ? " sel" : "")} onClick={() => pick(a.key)}>
              <Avatar id={a.key} name={a.name} size={30} />
              <span className="o3-pn"><b>{a.name}</b><span className={"o3-pill " + a.state}><i />{t(`state.${a.state}`)}</span>
                <small>{a.currentTask ?? a.recent[0]?.messageKey ?? a.model ?? "—"}</small></span>
            </button>)}</div>)}
          {groups.length === 0 && <div className="empty">Eşleşen ajan yok.</div>}
        </div>
      </> : <div className="o3-list o3-feed">{feed.length === 0 ? <div className="empty">Bu oturumda henüz olay yok.</div> : feed.map(({ e, d }) => <button key={e.id} disabled={!e.agent_id} onClick={() => e.agent_id && pick(e.agent_id)}><i className={d!.tone} /><span>{d!.text}</span><time>{ago(e.ts)}</time></button>)}</div>}
    </aside>
  );
}

/** Everything that waits for the person, in one list: approvals first, then agents that cannot go on. */
function YourTurn() {
  const pending = useStore((s) => s.pendingApprovals); const agents = useStore((s) => s.agents); const setView = useStore((s) => s.setView); const select = useStore((s) => s.select);
  const blocked = Object.values(agents).filter((a) => a.status === "blocked" && !Object.values(pending).includes(a.id)); const n = Object.keys(pending).length;
  if (!n && !blocked.length) return null;
  const go = (id: string) => { select(id); useOfficeStore.getState().focus(id); };
  return (
    <section className="o3-turn" aria-label="Sıra sizde">
      <h3><Icon name="alert" size={15} /> Sıra sizde <i>{n + blocked.length}</i></h3>
      {n > 0 && <button onClick={() => setView("approvals")}><b>{n} onay bekliyor</b><small>{[...new Set(Object.values(pending))].map((id) => (id ? agentName(agents[id], id) : "siz")).join(", ")}</small></button>}
      {blocked.slice(0, 4).map((a) => <button key={a.id} onClick={() => go(a.id)}><b>{agentName(a)} devam edemiyor</b><small>{a.block_reason ?? "Nedenini görmek için açın"}</small></button>)}
    </section>
  );
}

function ViewSettings() {
  const t = useT(); const s = useOfficeStore((x) => x.settings); const up = useOfficeStore((x) => x.updateSettings); const [open, setOpen] = useState(false);
  const box = (k: "animations" | "showLabels" | "autoRotate", label: string) => <label><input type="checkbox" checked={s[k]} onChange={(e) => up({ [k]: e.target.checked })} />{t(label)}</label>;
  return (
    <div className="o3-set">
      <button className="tool-btn" aria-expanded={open} title={t("view.settings")} aria-label={t("view.settings")} onClick={() => setOpen(!open)}><Icon name="settings" size={17} /></button>
      {open && <div className="o3-pop">
        <span>{t("view.theme")}</span><div className="seg small">{THEMES.map((x) => <button key={x} aria-pressed={s.theme === x} className={s.theme === x ? "on" : ""} onClick={() => up({ theme: x })}>{t(`theme.${x}`)}</button>)}</div>
        <span>{t("view.quality")}</span><div className="seg small">{(["low", "medium", "high"] as const).map((x) => <button key={x} aria-pressed={s.quality === x} className={s.quality === x ? "on" : ""} onClick={() => up({ quality: x })}>{t(`quality.${x}`)}</button>)}</div>
        {box("animations", "view.animations")}{box("showLabels", "view.labels")}{box("autoRotate", "view.rotate")}
      </div>}
    </div>
  );
}

export default function Office3D() {
  useOfficeBridge(); useKeys();
  const overview = useOfficeStore((s) => s.viewMode === "overview"); const side = useOfficeStore((s) => s.settings.sidebarOpen); const up = useOfficeStore((s) => s.updateSettings);
  const agents = useStore((s) => s.agents); const connected = useStore((s) => s.connected); const list = Object.values(agents); const active = list.filter((a) => a.status === "working").length;
  const [gl] = useState(detectWebGL); const small = typeof matchMedia !== "undefined" && matchMedia("(max-width: 820px)").matches; const [peek, setPeek] = useState(!small || !gl);
  const open = small ? peek : side || !gl; const setOpen = (o: boolean) => (small ? setPeek(o) : up({ sidebarOpen: o }));
  return (
    <div className="office-wrap">
      <div className="o3">
        {open && overview && <People close={() => setOpen(false)} />}
        <div className="o3-stage">
          <OfficeCanvas variant="app" />
          {overview && <FloorBar />}
          {overview && <div className="o3-hud">
            {!open && <button className="chip" onClick={() => setOpen(true)}><Icon name="users" size={13} /> {list.length} ajan</button>}
            <span className={"chip " + (active ? "ok" : "")}><span className={"dot " + (active ? "ok pulse" : "")} /> {active} / {list.length} çalışıyor</span>
            {!connected && <span className="chip err" role="status"><span className="dot err pulse" /> Bağlantı koptu, görüntü eski olabilir</span>}
          </div>}
          {overview && <div className="o3-right"><ViewSettings /><YourTurn /></div>}
          {overview && gl && <div className="o3-enter"><EnterOfficeButton /><BuildingButton /></div>}
          {overview && gl && <CameraControls />}
          <FirstPersonHud />
          {list.length === 0 && <div className="empty o3-none"><Icon name="users" size={36} />Henüz ajan yok. Backend gönderdiği anda burada görünürler.</div>}
        </div>
      </div>
      <OfficeChat />
    </div>
  );
}
