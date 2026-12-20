# Phase 7 — tasks, agent communication, approvals

**Tasks** (`/api/tasks`): `queued → running → done | failed | cancelled`. A queued task starts when its agent has a verified runtime and is free (FIFO per agent). A failed task leaves the agent `blocked` and the queue **stops** (no runaway); a manual start or a successful runtime check resumes it. Backend restarts mark running tasks failed; queued ones stay queued.
`POST /api/agents/{id}/tasks` = strict immediate start (409 when offline/busy). `POST /api/tasks` = queue.

**Delegation**: agents with role `ceo`/`project_manager` (or `delegate_task` in their tools) can create tasks for other agents *of the same project*. The assignee runs under its own permission level (delegation never raises privileges). Limits: depth 3, 5 sub-tasks per task, 20 queued per agent. Cancelling a parent does not cancel children.

**Messages** (`/api/messages`): persisted, agent↔agent (same project only), user→agent, agent→user. Unread messages are added to the recipient's next task prompt; `read_messages` / `send_message` tools exist. Every message emits `agent.message` (the office shows a meeting).

**Approvals**: `/api/inbox` lists everything waiting for a human (risky commands local/remote, agent file edits local/remote); the Approvals screen acts on them. Only the token holder can approve.

Not done: task dependencies/priorities, due dates, recurring tasks, agents addressing each other outside tasks (messages only surface on the next task), notifications outside the app.
