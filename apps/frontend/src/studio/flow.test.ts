import { beforeEach, describe, expect, it } from "vitest";
import { TEMPLATES, canLink, usable, useFlow, type Options } from "./flow";

const none: Options = { providers: [], search: null, agents: [], projects: [] };
const full: Options = { providers: [{ id: "gemini", label: "G", default_model: "m" }], search: "tavily", agents: [{ id: "a", name: "A", role: "", ready: true }], projects: [{ id: "p", name: "P", agent_ids: ["a"] }] };
beforeEach(() => { useFlow.getState().reset(); useFlow.setState({ options: full }); });

describe("flows", () => {
  it("refuses loops, self links and doubles", () => {
    const e = [{ source: "a", target: "b" }, { source: "b", target: "c" }];
    expect(canLink(e, "c", "a")).toBe(false); expect(canLink(e, "a", "a")).toBe(false); expect(canLink(e, "a", "b")).toBe(false); expect(canLink(e, "a", "c")).toBe(true);
  });
  it("offers only steps that can run", () => {
    expect((["text", "webpage", "youtube", "result"] as const).every((k) => usable(k, none))).toBe(true);
    expect((["ai", "search", "research", "agent"] as const).some((k) => usable(k, none))).toBe(false);
    expect(usable("agent", full)).toBe(true); expect(usable("agent", { ...full, agents: [{ ...full.agents[0], ready: false }] })).toBe(false);
  });
  it("chains a new step to the chosen one and fills in a provider", () => {
    const s = useFlow.getState(); s.add("text"); s.add("ai"); s.add("result"); s.add("text");
    const { nodes, edges } = useFlow.getState();
    expect(edges.length).toBe(2); expect(nodes[1].data.config.provider).toBe("gemini"); expect(nodes.filter((n) => n.selected).length).toBe(1);
  });
  it("starts templates as one connected line", () => { for (const t of TEMPLATES) { useFlow.getState().template(t); const { nodes, edges } = useFlow.getState(); expect(edges.length).toBe(nodes.length - 1); } });
});
