import { Component, type ReactNode } from "react";
import { btn } from "./kit";
/** A screen that fails says so and can be retried; the menu and the other screens keep working. */
export class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <div role="alert" style={{ margin: "auto", maxWidth: 460, padding: 24, display: "grid", gap: 12, justifyItems: "start" }}><h2 style={{ margin: 0 }}>Bu ekran açılamadı</h2><div style={{ color: "var(--text-2)", fontSize: 13.5 }}>Diğer ekranlar çalışmaya devam ediyor. Ayrıntı: {this.state.error.message}</div><button style={btn} onClick={() => this.setState({ error: null })}>Yeniden dene</button></div>;
  }
}
