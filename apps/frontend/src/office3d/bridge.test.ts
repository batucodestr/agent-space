import { describe, expect, it } from "vitest";
import type { Agent, BusEvent } from "../types";
import { assignDesks, buildAgents, buildLinks } from "./bridge";

const agent = (id: string, status: Agent["status"] = "idle", department: Agent["department"] = "development"): Agent => ({ id, name: id, role: "r", department, status, current_task: null, permission_level: 1, provider: "anthropic", model: "m", skills: [], tools: [], system_instructions: "" });
const ev = (type: string, agent_id: string | null, payload: any, ts = 100): BusEvent => ({ id: type + ts + agent_id, ts, type, source: "t", agent_id, payload });
const live = (agents: Agent[], events: BusEvent[] = [], pendingApprovals = {}) => ({ agents: Object.fromEntries(agents.map((a) => [a.id, a])), events, badges: {}, pendingApprovals });
const state = (l: ReturnType<typeof live>, id = "a", now = 101_000) => buildAgents(l, new Map(), {}, "tr", now)[id].state;

describe("3D office bridge", () => {
  it("shows only what the backend reported", () => {
    expect(state(live([agent("a")]))).toBe("available");
    expect(state(live([agent("a", "working")]))).toBe("working");
    expect(state(live([agent("a", "blocked")]))).toBe("error");
    expect(state(live([agent("a", "offline")]))).toBe("disconnected");
    expect(state(live([agent("a", "blocked")], [], { x: "a" }))).toBe("waiting");
  });
  it("celebrates a finished task briefly, never a failed one", () => {
    expect(state(live([agent("a")], [ev("task.completed", "a", { status: "done" })]))).toBe("done");
    expect(state(live([agent("a")], [ev("task.completed", "a", { status: "done" })]), "a", 200_000)).toBe("available");
    expect(state(live([agent("a")], [ev("task.completed", "a", { status: "failed" })]))).toBe("available");
  });
  it("gives desks to those at work and keeps them stable", () => {
    const many = Array.from({ length: 14 }, (_, i) => agent(`a${String(i).padStart(2, "0")}`, "offline"));
    const first = assignDesks(many, new Map());
    expect(first.size).toBe(10); expect(new Set(first.values()).size).toBe(10);
    many[13] = agent("a13", "working");
    const second = assignDesks(many, first);
    expect(second.has("a13")).toBe(true);
    for (const [id, d] of second) if (id !== "a13") expect(d).toBe(first.get(id));
  });
  it("draws a line only for messages and hand-offs between agents, and only for a while", () => {
    const evs = [ev("agent.message", "a", { from: "a", to: "b", text: "x" }), ev("agent.message", null, { from: null, to: "b" }), ev("task.created", "b", { created_by: "agent:a" }, 101), ev("task.created", "b", { created_by: "user" }, 102)];
    expect(buildLinks(evs, 102_000).map((l) => l.kind)).toEqual(["message", "task"]);
    expect(buildLinks(evs, 200_000)).toEqual([]);
  });
});
