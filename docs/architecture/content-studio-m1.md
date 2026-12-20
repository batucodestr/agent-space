# Content Studio, milestone 1

Scope of this milestone: create a content task, draft a script with an agent, generate a local image, store it, preview it in
Agent Space, track job status, approve or reject. **Nothing is published, ever, from this module.**

## What was built
- Backend `app/content.py` + `app/content_api.py` (`/api/content/*`), tables `content_tasks`, `content_jobs`, `content_assets`.
- Six content agents (researcher, strategist, scriptwriter, visual director, media producer, QA) on existing office departments,
  level 1, **offline until you configure and verify a runtime** like every other agent.
- Script drafting goes through the existing task system (a read-only "Batu Codes Content Studio" project over the media folder), so it needs a
  verified runtime and is audited. A human edit is never overwritten by a later agent result.
- Images: ComfyUI HTTP API, plain text-to-image graph for SD 1.5 / SDXL-style checkpoints. One generation at a time. `preview` = half-size, `final` = full size.
  Max 4 images per request. Returned bytes must be a PNG within 25 MB or the job fails and nothing is stored.
- Review: each asset is pending / approved / rejected with a note; everything is audited.
- UI: Content → tasks (script editor, image generation, gallery), approval queue, settings + measured usage.

## Tested (automatically)
- 14 backend tests against a **fake** ComfyUI server (checks request shape, error handling, serialisation of jobs, timeout, cancel, restart, path safety) and a fake LLM.
- Real Chrome end-to-end against the fakes: task → script (waits honestly for a runtime) → image shown in the browser → approve → usage.

## NOT tested here
- Real ComfyUI and any real model: the authoring sandbox has no GPU and no model files. The fake returns a fixed 8x8 PNG.
  Run `scripts/verify-content.py` on your Mac (below). Until it prints PASS, treat real generation as **unverified**.
- Apple Silicon performance, memory use and which checkpoint fits your RAM.

## Install on Apple Silicon (from the ComfyUI README, not yet verified by us)
1. Install ComfyUI following https://github.com/Comfy-Org/ComfyUI (macOS / Apple Silicon section; needs a recent PyTorch with MPS).
2. Put one checkpoint (start small: an SD 1.5 or SDXL `.safetensors`) in `ComfyUI/models/checkpoints/`. Check the model's licence yourself:
   SDXL = CreativeML OpenRAIL++-M (commercial use with use restrictions); FLUX.1 **dev** is non-commercial, do not use it.
3. Start it: `python main.py` (listens on 127.0.0.1:8188). It is not an always-on service: start it when you generate, stop it after.
4. Start Agent Space (`scripts/start.sh`), open Content → Settings & usage, pick the checkpoint.
5. Verify: `python3 scripts/verify-content.py`.

## Recovery
- ComfyUI unreachable / job failed: the job shows the real error; fix ComfyUI and generate again. Nothing is retried automatically.
- Backend restarted mid-job: the job is marked failed ("interrupted by a backend restart").
- Media lives in `~/.agent-space/media/<task>/<asset>.png`; metadata in the database. Deleting a PNG by hand makes that asset's file endpoint return 403.
- Settings live in `~/.agent-space/content.json` (no secrets). Delete it to return to defaults.
- Schema changed again: if an old `~/.agent-space/agentspace.db` errors on start, delete it (dev stage, no migrations yet).
