import { Suspense, lazy, useEffect, useState } from "react";
import { connect, useStore } from "./store";
import { getToken, setToken } from "./api";
import AgentPanel from "./ui/AgentPanel";
import { Sidebar, Topbar } from "./ui/Shell";
import { FirstRunBanner } from "./ui/AIProviders";
import { Boundary } from "./ui/Boundary";
import { Logo } from "./ui/Logo";
import Palette from "./ui/Palette";
import { input, primary } from "./ui/kit";
import { useT } from "./i18n";

// views load on first use (code splitting)
const Office3D = lazy(() => import("./office3d/Office3D"));
const Approvals = lazy(() => import("./ui/Approvals"));
const Comms = lazy(() => import("./ui/Comms"));
const Content = lazy(() => import("./ui/Content"));
const Flows = lazy(() => import("./studio/Flows"));
const Design = lazy(() => import("./studio/Design"));
const Tasks = lazy(() => import("./ui/Tasks"));
const Agents = lazy(() => import("./ui/Agents"));
const Files = lazy(() => import("./ui/Files"));
const Projects = lazy(() => import("./ui/Projects"));
const Servers = lazy(() => import("./ui/Servers"));
const Settings = lazy(() => import("./ui/Settings"));
const Integrations = lazy(() => import("./ui/Integrations"));
const Terminal = lazy(() => import("./ui/Terminal"));
const Dashboard = lazy(() => import("./ui/Dashboard"));
const Usage = lazy(() => import("./ui/UsageDiag").then((m) => ({ default: m.Usage })));
const Diagnostics = lazy(() => import("./ui/UsageDiag").then((m) => ({ default: m.Diagnostics })));


function TokenGate() {
  const [t, setT] = useState(""); const go = () => t.trim() && (setToken(t), location.reload()); const tr = useT();
  const [rejected] = useState(() => { const r = sessionStorage.getItem("as_token_rejected") === "1"; sessionStorage.removeItem("as_token_rejected"); return r; });
  return (
    <div className="gate">
      <div className="gate-card">
        <div className="brand" style={{ padding: 0 }}><Logo size={44} /><span>Agent Space<small>AI ajan ofisi</small></span></div>
        <div style={{ color: "var(--text-2)", fontSize: 13.5 }}>{tr("gate.help")}</div>
        <input aria-label={tr("gate.placeholder")} type="password" autoFocus placeholder={tr("gate.placeholder")} style={{ ...input, padding: "10px 12px" }} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
        {rejected && <div role="alert" style={{ color: "var(--err)", fontSize: 13 }}>{tr("gate.rejected")}</div>}
        <button style={{ ...primary, padding: "10px 12px" }} onClick={go} disabled={!t.trim()}>{tr("gate.unlock")}</button>
        <span style={{ color: "var(--text-3)", fontSize: 12 }}>{tr("gate.note")}</span>
      </div>
    </div>
  );
}

/** The packaged desktop app opens the browser at /#token=…: fragments are never sent to the server or logged.
 *  Move it into sessionStorage and wipe it from the address bar and history straight away. */
function takeTokenFromFragment() {
  const m = location.hash.match(/^#token=([A-Za-z0-9_-]{20,})$/);
  if (m) setToken(m[1]);
  // never leave a token-looking fragment in the address bar or history, valid or not
  if (location.hash.startsWith("#token=")) history.replaceState(null, "", location.pathname + location.search);
}
takeTokenFromFragment();
// the desktop launcher may hand a fresh token to a tab that is already open: only the fragment changes, the page does not reload
window.addEventListener("hashchange", () => { if (/^#token=[A-Za-z0-9_-]{20,}$/.test(location.hash)) { takeTokenFromFragment(); location.reload(); } });

export default function App() {
  const authed = !!getToken();
  useEffect(() => (authed ? connect() : undefined), [authed]);
  const view = useStore((s) => s.view); const selected = useStore((s) => s.selected); const [menu, setMenu] = useState(false);
  if (!authed) return <TokenGate />;
  return (
    <div className="shell">
      <Palette />
      <Sidebar open={menu} close={() => setMenu(false)} />
      <div className="main">
        <Topbar openMenu={() => setMenu(true)} />
        <FirstRunBanner />
        <main className="content"><Boundary key={view}><Suspense fallback={<div style={{ padding: 22, color: "var(--text-3)" }}>…</div>}>
          {view === "office" && <Office3D />}
          {view === "dashboard" && <Dashboard />}
          {view === "agents" && <Agents />}
          {view === "tasks" && <Tasks />}
          {view === "approvals" && <Approvals />}
          {view === "comms" && <Comms />}
          {view === "content" && <Content />}
          {view === "flows" && <Flows />}
          {view === "design" && <Design />}
          {view === "projects" && <Projects />}
          {view === "files" && <Files />}
          {view === "terminal" && <Terminal />}
          {view === "servers" && <Servers />}
          {view === "settings" && <Settings />}
          {view === "integrations" && <Integrations />}
          {view === "usage" && <Usage />}
          {view === "diagnostics" && <Diagnostics />}
          {selected && (view === "office" || view === "dashboard") && <AgentPanel />}
        </Suspense></Boundary></main>
      </div>
    </div>
  );
}
