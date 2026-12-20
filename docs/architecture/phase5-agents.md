# Phase 5 — agent runtimes and real execution

Flow: configure runtime (`PUT /api/agents/{id}/runtime`) → verify with a real call (`POST …/runtime/check`, only then the agent leaves `offline`) → assign the agent to a project → `POST /api/agents/{id}/tasks`.
Status changes (`working`/`idle`/`blocked`) are produced only by `Runner`, from what happens; there is no endpoint to set one.

| Adapter | Talks to | Notes |
|---|---|---|
| `anthropic` | Anthropic Messages API (tool use) | key stored encrypted, https only |
| `openai_compat` | `/chat/completions` with tools | OpenAI, Ollama `/v1`, LM Studio, vLLM, llama.cpp; plain http only for localhost |
| `cli` | any command line agent (preset `claude_code` = `claude -p`) | runs in the project dir (needs agent level 3 + execute root), minimal env + explicit passthrough list; **its own edits are not reviewable by Agent Space** |

Hermes Agent / OpenClaw: use their CLI through `cli` (not integrated natively). LangGraph / CrewAI are libraries: wrap them in a script and run it through `cli`.

Tools given to API-based agents (all via actor `agent:<id>`): list_dir, read_file, search_files, git_status (level 1+), write_file (level 2+, creates a pending change only), run_command (level 3+, risky commands wait in the approval queue). Denials are returned to the model as text and audited. Max 25 tool rounds per task. Permission level changes are human-only (`PUT /api/agents/{id}/permission`, max 3).

## Verified / not verified
Verified against a scripted local server that speaks the OpenAI and Anthropic wire formats (headers, tool schemas, tool-result messages, errors, cancel, step limit) and with a fake CLI. **Not** verified against the real OpenAI/Anthropic/Ollama services, real Claude Code, Hermes or OpenClaw: that needs your keys/installs (use *Verify* in the Agents screen).
Not yet: streaming tokens, multi-agent delegation (Phase 7), task persistence across restarts for in-flight work (they are marked failed), remote projects for the `cli` adapter.
