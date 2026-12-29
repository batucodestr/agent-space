import type { CSSProperties, ReactNode } from "react";

/* Shared style tokens. Colours come from CSS variables (styles.css), so every screen follows one palette. */
export const card: CSSProperties = { background: "var(--panel)", border: "1px solid transparent", borderRadius: "var(--radius)", boxShadow: "var(--lift-1)", padding: 16 };
export const input: CSSProperties = { background: "var(--bg)", border: "1px solid var(--border-strong)", borderRadius: "var(--radius-sm)", color: "var(--text)", padding: "7px 10px", fontSize: 13 };
export const btn: CSSProperties = { background: "var(--surface-3)", border: "1px solid var(--border-strong)", borderRadius: "var(--radius-sm)", color: "var(--text)", padding: "7px 12px", cursor: "pointer", fontSize: 13, fontWeight: 500, boxShadow: "var(--key)" };
export const primary: CSSProperties = { ...btn, background: "var(--accent-bg)", borderColor: "var(--accent-border)" };
export const danger: CSSProperties = { ...btn, background: "var(--err-bg)", borderColor: "var(--err-border)" };
export const mono: CSSProperties = { fontFamily: "var(--mono)", fontSize: 12, overflowWrap: "anywhere" };  // long paths wrap instead of widening the page
export const page: CSSProperties = { padding: 22, overflow: "auto", flex: 1, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, alignContent: "start", minWidth: 0 };  // one column that never grows past the window

export const Err = ({ e }: { e: string | null }) => (e ? <div role="alert" style={{ color: "var(--err)", fontSize: 13, background: "var(--err-bg)", border: "1px solid var(--err-border)", borderRadius: 8, padding: "8px 10px" }}>⚠ {e}</div> : null);

export const Empty = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
  <div className="empty">{icon}<div>{children}</div></div>
);

export const Diff = ({ text }: { text: string }) => (
  <pre style={{ ...mono, margin: 0, maxHeight: 260, overflow: "auto", background: "var(--bg)", border: "1px solid var(--border)", padding: 10, borderRadius: 8 }}>
    {text.split("\n").map((l, i) => <div key={i} style={{ color: l.startsWith("+") ? "var(--ok)" : l.startsWith("-") ? "var(--err)" : l.startsWith("@@") ? "var(--text-2)" : undefined }}>{l || " "}</div>)}
  </pre>
);

/** Makes a non-button element (list row, link without href) usable from the keyboard: focusable, Enter/Space activate it. */
export const tap = (fn: () => void) => ({
  role: "button" as const, tabIndex: 0, onClick: fn,
  onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } },
});

/** Short explanation shown at the top of every screen: what it is for and what the user can do here. */
export const Intro = ({ children }: { children: ReactNode }) => <p className="intro">{children}</p>;
/** Placeholder option so an empty <select> never looks like a broken blank box. */
export const NoOpt = ({ when, children }: { when: boolean; children: ReactNode }) => (when ? <option value="" disabled>{children}</option> : null);
