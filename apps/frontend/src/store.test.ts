import { describe, expect, it } from "vitest";
import { applyMessage, useStore } from "./store";

const agent = { id: "developer", name: "Dev", role: "developer", department: "development", status: "offline",
  current_task: null, permission_level: 2, provider: "x", model: null, skills: [], tools: [], system_instructions: "" };

describe("store reflects backend events only", () => {
  it("snapshot then status event", () => {
    applyMessage({ type: "snapshot", agents: [agent] });
    expect(useStore.getState().agents.developer.status).toBe("offline");
    applyMessage({ id: "1", ts: 1, type: "agent.status", source: "runtime", agent_id: "developer", payload: { status: "working", task: "fix bug" } });
    const a = useStore.getState().agents.developer;
    expect(a.status).toBe("working"); expect(a.current_task).toBe("fix bug");
  });
  it("accumulates terminal output per run and records exit", () => {
    applyMessage({ id: "2", ts: 1, type: "terminal.output", source: "user", agent_id: null, payload: { run_id: "r1", line: "hello", done: false, exit_code: null, status: "running" } });
    applyMessage({ id: "3", ts: 2, type: "terminal.output", source: "user", agent_id: null, payload: { run_id: "r1", line: null, done: true, exit_code: 0, status: "finished" } });
    expect(useStore.getState().runOutput.r1).toEqual(["hello"]);
    expect(useStore.getState().runDone.r1).toEqual({ exit_code: 0, status: "finished" });
  });
});

import { describe as d2, expect as e2, it as i2 } from "vitest";
d2("remote metrics", () => {
  i2("a remote server's metrics never overwrite the local machine's", () => {
    useStore.setState({ metrics: { cpu_percent: 1, mem_percent: 2, mem_used: 0, mem_total: 0, disk_percent: 3 }, serverMetrics: {} });
    applyMessage({ id: "e1", ts: 0, type: "server.metrics", source: "server:a", agent_id: null, payload: { server_id: "a", cpu_percent: 99 } });
    e2(useStore.getState().metrics?.cpu_percent).toBe(1);
    e2(useStore.getState().serverMetrics.a.cpu_percent).toBe(99);
  });
});

import { describe as d3, expect as e3, it as i3 } from "vitest";
d3("office activity derived from events", () => {
  const ev = (type: string, agent_id: string | null, payload: any) => applyMessage({ id: Math.random() + "", ts: 0, type, source: "x", agent_id, payload });
  i3("tracks tool badges, approvals, remote runs and meetings from backend events only", () => {
    useStore.setState({ badges: {}, pendingApprovals: {}, activeRuns: {}, meeting: {} });
    ev("tool.executed", "developer", { tool: "read_file", ok: true });
    e3(useStore.getState().badges.developer.tool).toBe("read_file");
    ev("approval.requested", "developer", { approval_id: "a1" });
    e3(Object.values(useStore.getState().pendingApprovals)).toContain("developer");
    ev("approval.resolved", null, { approval_id: "a1", approved: false });
    e3(useStore.getState().pendingApprovals).toEqual({});
    ev("terminal.output", "devops", { run_id: "r1", line: null, done: false, server_id: "s1", status: "running" });
    e3(useStore.getState().activeRuns.r1.server_id).toBe("s1");
    ev("terminal.output", "devops", { run_id: "r1", line: null, done: true, exit_code: 0, status: "finished", server_id: "s1" });
    e3(useStore.getState().activeRuns).toEqual({});
    ev("agent.message", "ceo", { from: "ceo", to: "developer" });
    e3(useStore.getState().meeting.developer).toBeGreaterThan(Date.now());
  });
});
