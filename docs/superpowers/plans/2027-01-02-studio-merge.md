# Studio Merge Implementation Plan

> Executed natively in one session (superpowers:executing-plans).

**Goal:** Flows and a Design screen (video + photo editors) inside Agent Space.
**Architecture:** `studio.py` owns media files and saved documents, `flows.py` runs graphs, `studio_render.py` spawns Node/Remotion. Frontend code lives in `src/studio/{flow,photo,video}`; pure logic is separate from React and tested.
**Tech Stack:** FastAPI, SQLAlchemy, React 19, @xyflow/react, Remotion 4, canvas 2D.
**Spec:** `docs/superpowers/specs/2027-01-02-studio-merge-design.md`

## Global Constraints
- Turkish UI text, existing CSS variables and kit; nav labels in both `tr.ts` and `en.ts`.
- `/api/*` needs the token; signed `/studio-media/{id}/{sig}` is the only tokenless file route. No SVG/HTML uploads.
- No browser download at render time; child processes get `_env()` only.

## Review Focus
1. Upload that is not media (html renamed .png) is rejected and leaves no file.
2. Flow with a cycle is rejected; a failed node skips everything after it.
3. Media deleted while a montage uses it: render refuses with the clip named.
4. Split/trim at a clip edge never makes a zero-length clip; speed is kept when splitting.
5. Painting with an active selection or on a scaled layer lands under the cursor.

### Task 1: Media and documents — `app/studio.py`, `app/studio_api.py`, `tests/test_studio.py`
- [ ] `Studio.ingest(stream, name)`, `media(id)`, `list_media()`, `path(id)`, `url(id)`, `delete(id)`, docs CRUD + body file. Tests: roundtrip, Range request, bad signature 403, fake png 400, >5 MB accepted, content asset visible only when approved.
### Task 2: Flows — `app/flows.py`, `tests/test_flows.py`, `src/studio/flow/*`
- [ ] `Flows.start(graph) -> run`, `get(run_id)`, `cancel(run_id)`. Kinds: text, ai, search, research, webpage, youtube, agent, result. Tests: output passes on, cycle 400, failure skips, missing key message, budget block.
### Task 3: Photo — `src/studio/photo/{model,pixels,engine}.ts`, `Photo.tsx`
- [ ] pixels (adjust, blur, sharpen, wand, feather) and model (layer ops, history, coordinate mapping) tested in vitest.
### Task 4: Montage — `src/studio/video/{timeline.ts,Composition.tsx,Montage.tsx}`, `render/*.mjs`, `app/studio_render.py`
- [ ] timeline ops tested; render job tested with a fake node script; a real MP4 checked with ffprobe.
### Task 5: Design screen, docs, browser test of every screen
