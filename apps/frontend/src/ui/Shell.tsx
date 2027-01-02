import { useEffect, useState } from "react";
import { api, clearToken, post } from "../api";
import { useStore } from "../store";
import { Logo } from "./Logo";
import { ModeChip } from "./Autonomy";
import { Icon, type IconName } from "./icons";
import { useT, type Key } from "../i18n";

type View = ReturnType<typeof useStore.getState>["view"];
export const NAV: { group: Key; items: { id: View; icon: IconName }[] }[] = [
  { group: "nav.group.workspace", items: [{ id: "office", icon: "office" }, { id: "dashboard", icon: "dashboard" }, { id: "agents", icon: "users" }, { id: "tasks", icon: "tasks" }, { id: "approvals", icon: "shield" }, { id: "comms", icon: "message" }] },
  { group: "nav.group.production", items: [{ id: "design", icon: "layers" }, { id: "flows", icon: "flow" }, { id: "content", icon: "film" }, { id: "projects", icon: "folder" }, { id: "files", icon: "file" }, { id: "integrations", icon: "plug" }] },
  { group: "nav.group.infra", items: [{ id: "terminal", icon: "terminal" }, { id: "servers", icon: "server" }, { id: "usage", icon: "dashboard" }, { id: "diagnostics", icon: "shield" }, { id: "settings", icon: "settings" }] },
];
export const titleOf = (v: View, t: ReturnType<typeof useT>) => ({ label: t(`nav.${v}` as Key), sub: t(`nav.${v}.sub` as Key) });

/** Pending approvals = commands + file edits waiting for a human (real backend count). */
export function useWaiting() {
  const last = useStore((s) => s.events[0]?.id); const [n, setN] = useState(0);
  useEffect(() => { api("/api/inbox").then((b) => setN(b.commands.length + b.changes.length + (b.integrations?.length ?? 0))).catch(() => {}); }, [last]);
  return n;
}

export function Sidebar({ open, close }: { open: boolean; close: () => void }) {
  const view = useStore((s) => s.view); const setView = useStore((s) => s.setView); const connected = useStore((s) => s.connected); const waiting = useWaiting(); const t = useT(); const desktop = useStore((s) => !!(s.system as any)?.desktop);
  return (
    <>
      <div className={"scrim" + (open ? " open" : "")} onClick={close} />
      <nav className={"sidebar" + (open ? " open" : "")} aria-label={t("nav.menu")}>
        <div className="brand"><Logo size={34} /><span>Agent Space<small>AI ajan ofisi</small></span></div>
        {NAV.map((g) => (
          <div key={g.group}>
            <div className="nav-group">{t(g.group)}</div>
            {g.items.map((i) => (
              <button key={i.id} className={"nav-item" + (view === i.id ? " active" : "")} onClick={() => { setView(i.id); close(); }} aria-current={view === i.id ? "page" : undefined}>
                <Icon name={i.icon} size={17} />{t(`nav.${i.id}` as Key)}
                {i.id === "approvals" && waiting > 0 && <span className="nav-badge">{waiting}</span>}
              </button>
            ))}
          </div>
        ))}
        <div className="sidebar-foot">
          <div className="conn"><span className={"dot " + (connected ? "ok" : "err pulse")} />{t("shell.backend")} {connected ? t("shell.connected") : t("shell.reconnecting")}</div>
          <button className="nav-item" style={{ padding: "6px 0" }} onClick={() => { clearToken(); location.reload(); }}><Icon name="logout" size={16} />{t("shell.lock")}</button>
          {desktop && <button className="nav-item" style={{ padding: "6px 0" }} onClick={() => confirm(t("shell.quitConfirm")) && post("/api/desktop/quit").then(() => { document.body.innerHTML = `<p style="padding:40px;font-family:sans-serif">${t("shell.quitDone")}</p>`; }).catch(() => {})}><Icon name="logout" size={16} />{t("shell.quit")}</button>}
        </div>
      </nav>
    </>
  );
}

export function Topbar({ openMenu }: { openMenu: () => void }) {
  const view = useStore((s) => s.view); const connected = useStore((s) => s.connected); const tr = useT(); const t = titleOf(view, tr);
  return (
    <header className="topbar">
      <button className="menu-btn" onClick={openMenu} aria-label="Menüyü aç"><Icon name="menu" size={20} /></button>
      <div><h1>{t.label}</h1><div className="sub">{t.sub}</div></div>
      <span style={{ flex: 1 }} />
      <button className="chip pal-btn" onClick={() => dispatchEvent(new Event("palette"))} aria-label={tr("palette.title")}><Icon name="search" size={14} /><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd></button>
      <ModeChip />
      <span className={"chip " + (connected ? "ok" : "err")}><span className={"dot " + (connected ? "ok" : "err")} />{connected ? "Canlı" : "Çevrimdışı"}</span>
    </header>
  );
}
