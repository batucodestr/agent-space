# Phase 6 — events drive the office

The scene holds no scripted activity. `store.applyMessage` derives everything from backend events/snapshots:

| Event | Office effect |
|---|---|
| `agent.status` | working/blocked → desk (typing / restless), idle → lounge, offline → greyed out |
| `tool.executed` (agent_id) | 4 s badge over the agent: 🔧 tool name, ⛔ when the tool was denied; faster typing |
| `approval.requested` / `approval.resolved` | ⏳ marker and amber status dot while an agent's action waits for you |
| `terminal.output` with `server_id` (start event has no line) | agent walks to the Server Room while its remote command runs |
| `agent.message` `{from, to}` | both agents walk to the Meeting Room for 8 s (emitted by Phase 7 messaging) |
| `server.metrics` (no `server_id`) | server racks glow with the real local CPU load; red above 85 %; dim when there is no data |

After a reconnect/reload the pending approvals and running commands are re-read from `/api/approvals` and `/api/runs`.
Not done yet: walking animation paths around furniture (straight lines), per-server racks for remote machines, camera follow, sound.
