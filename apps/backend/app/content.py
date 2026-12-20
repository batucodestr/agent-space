"""Batu Codes Content Studio (milestone 1): content tasks, script drafting through the existing agent runtime,
local image generation through ComfyUI, an approval step for every asset.

Honesty rules baked in:
  * nothing here fakes generation: an image asset exists only if ComfyUI really returned PNG bytes;
  * usage numbers are measured (wall time, bytes, host RAM before/after), never made up;
  * every asset carries a provenance label ("ai_image"); later milestones must label FFmpeg motion as such;
  * nothing is ever published from here.
"""
from __future__ import annotations

import asyncio
import json
import os
import statistics
import time
import uuid
from pathlib import Path

import httpx
import psutil
from sqlalchemy import select
from sqlalchemy.orm import Session

from .core import AccessDenied, Conflict
from .db import ContentAssetRow, ContentJobRow, ContentTaskRow, TaskRow
from .events import Event
from .content_video import VideoMixin, check_ffmpeg_bin, check_piper_cmd
from .runtimes import check_base_url

FORMATS = {"reel": "Instagram Reel (vertical short video)", "carousel": "Instagram carousel (4:5 slides)", "story": "Instagram Story",
           "short": "YouTube Short", "linkedin": "LinkedIn post"}
# generation size per aspect (multiples of 8, ~1 MP class); "preview" quality halves each side to save time and memory
ASPECTS = {"1:1": (1024, 1024), "4:5": (896, 1120), "9:16": (768, 1344), "16:9": (1344, 768)}
MAX_IMAGE_BYTES = 25 * 1024 * 1024
MAX_PER_REQUEST = 4
PNG = b"\x89PNG\r\n\x1a\n"
DEFAULTS = dict(comfyui_url="http://127.0.0.1:8188", checkpoint=None, steps=25, cfg=7.0, sampler="euler", scheduler="normal",
                negative="blurry, low quality, watermark, text artifacts, deformed", timeout_s=900, project_id=None,
                piper_cmd=None, piper_model=None, ffmpeg_bin="ffmpeg")
BRAND = ("Brand: Batu Codes = real software engineering, real AI systems, practical development, transparent technical education. "
         "Forbidden: fake success stories, income promises, generic AI hype, invented statistics, invented sources. If you are not sure a fact is true, say so or leave it out.")


class Content(VideoMixin):
    def __init__(self, svc) -> None:
        self.svc = svc
        self.media = svc.home / "media"
        self.media.mkdir(parents=True, exist_ok=True, mode=0o700)
        self._cfg_file = svc.home / "content.json"
        self._gpu = asyncio.Lock()  # one generation at a time: never two heavy jobs on one machine
        self._running: dict[str, asyncio.Task] = {}
        with Session(svc.engine) as s:  # a job "running" in a previous process is not running now
            for j in s.scalars(select(ContentJobRow).where(ContentJobRow.status.in_(["running", "queued"]))):
                j.status, j.error, j.finished = "failed", "interrupted by a backend restart", time.time()
            s.commit()

    # ------------------------------------------------------------------ config
    def config(self) -> dict:
        cfg = dict(DEFAULTS)
        if self._cfg_file.is_file():
            try:
                cfg.update(json.loads(self._cfg_file.read_text()))
            except (OSError, ValueError):
                pass
        return cfg

    def set_config(self, **kw) -> dict:
        cfg = self.config()
        for k, v in kw.items():
            if v is None or k not in DEFAULTS:
                continue
            if k == "comfyui_url":
                v = check_base_url(v)
            elif k in ("steps", "timeout_s"):
                v = int(v)
                if not 1 <= v <= (150 if k == "steps" else 7200):
                    raise ValueError(f"{k} out of range")
            elif k == "cfg":
                v = float(v)
                if not 0 <= v <= 30:
                    raise ValueError("cfg out of range")
            elif k == "piper_cmd":
                v = check_piper_cmd(v)
            elif k == "ffmpeg_bin":
                v = check_ffmpeg_bin(v)
            elif k == "piper_model":
                v = str(v)[:1000]
                if v and not v.endswith(".onnx"):
                    raise ValueError("piper_model must be the path of a Piper voice .onnx file")
            elif k in ("checkpoint", "sampler", "scheduler", "negative", "project_id"):
                v = str(v)[:500]
            cfg[k] = v
        tmp = self._cfg_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(cfg, indent=1))
        os.replace(tmp, self._cfg_file)
        self.svc.audit.record("user", "content.config", ",".join(sorted(kw)))
        return cfg

    # ------------------------------------------------------------------ tasks
    def _t(self, r: ContentTaskRow) -> dict:
        d = dict(id=r.id, title=r.title, topic=r.topic, format=r.format, language=r.language, script=r.script, script_task_id=r.script_task_id,
                 created=r.created, updated=r.updated, script_state="none", script_error=None)
        if r.script_task_id:
            with Session(self.svc.engine) as s:
                t = s.get(TaskRow, r.script_task_id)
            if t is None:
                d["script_state"] = "failed"
            elif t.status in ("queued", "running"):
                d["script_state"] = t.status
            elif t.status == "done":
                d["script_state"] = "ready"
            else:
                d["script_state"], d["script_error"] = "failed", t.error
        return d

    def _sync_script(self, tid: str) -> None:
        """Copy a finished scriptwriter result into the editable script exactly once (never overwrite a human edit)."""
        with Session(self.svc.engine) as s:
            r = s.get(ContentTaskRow, tid)
            if not r or not r.script_task_id or r.script_synced:
                return
            t = s.get(TaskRow, r.script_task_id)
            if t is not None and t.status == "done" and t.result:
                r.script, r.script_synced, r.updated = t.result, 1, time.time()
                s.commit()

    def create_task(self, title: str, topic: str, fmt: str, language: str = "Turkish") -> dict:
        if fmt not in FORMATS:
            raise ValueError(f"format must be one of {sorted(FORMATS)}")
        if not title.strip():
            raise ValueError("title required")
        tid = uuid.uuid4().hex[:12]
        now = time.time()
        with Session(self.svc.engine) as s:
            s.add(ContentTaskRow(id=tid, title=title.strip()[:120], topic=topic[:4000], format=fmt, language=language[:40] or "Turkish", created=now, updated=now))
            s.commit()
        self.svc.audit.record("user", "content.task.create", tid, detail={"format": fmt})
        return self.get_task(tid)

    def list_tasks(self) -> list[dict]:
        with Session(self.svc.engine) as s:
            ids = [r.id for r in s.scalars(select(ContentTaskRow).order_by(ContentTaskRow.created.desc()).limit(200))]
        for i in ids:
            self._sync_script(i)
        with Session(self.svc.engine) as s:
            return [self._t(r) for r in s.scalars(select(ContentTaskRow).order_by(ContentTaskRow.created.desc()).limit(200))]

    def get_task(self, tid: str) -> dict:
        self._sync_script(tid)
        with Session(self.svc.engine) as s:
            r = s.get(ContentTaskRow, tid)
            if r is None:
                raise FileNotFoundError(tid)
            return self._t(r)

    def update_task(self, tid: str, title: str | None = None, topic: str | None = None, script: str | None = None, fmt: str | None = None) -> dict:
        self._sync_script(tid)
        with Session(self.svc.engine) as s:
            r = s.get(ContentTaskRow, tid)
            if r is None:
                raise FileNotFoundError(tid)
            if title is not None and title.strip():
                r.title = title.strip()[:120]
            if topic is not None:
                r.topic = topic[:4000]
            if script is not None:
                r.script, r.script_synced = script[:50000], 1  # a human edit wins over any later agent result
            if fmt is not None:
                if fmt not in FORMATS:
                    raise ValueError(f"format must be one of {sorted(FORMATS)}")
                r.format = fmt
            r.updated = time.time()
            s.commit()
        return self.get_task(tid)

    # ------------------------------------------------------------------ script drafting (existing agent runtime)
    def _ensure_project(self) -> str:
        """A read-only project over the media folder, with the content agents assigned, so scripts go through the normal task system
        (verified runtime required, audit, office events). Created on first use and recorded in the audit log."""
        cfg = self.config()
        pid = cfg.get("project_id")
        if pid and self.svc.projects.get(pid):
            return pid
        try:
            self.svc.perms.add_root(str(self.media), 1)
        except ValueError:
            pass
        proj = next((p for p in self.svc.projects.list() if p["path"] == str(self.media.resolve())), None)
        if proj is None:
            proj = self.svc.projects.add(str(self.media), "Batu Codes Content Studio")
        ids = sorted(set(proj["agent_ids"]) | {a.id for a in self.svc.registry.list() if "content" in a.skills})
        self.svc.projects.set_agents(proj["id"], ids)
        self.svc.audit.record("system", "content.project.ensure", proj["id"])
        self.set_config(project_id=proj["id"])
        return proj["id"]

    def request_script(self, tid: str, agent_id: str = "scriptwriter") -> dict:
        t = self.get_task(tid)
        agent = self.svc.registry.get(agent_id)
        if agent is None or "content" not in agent.skills:
            raise ValueError("pick one of the content agents")
        pid = self._ensure_project()
        prompt = (f"{BRAND}\n\nWrite a script for: {FORMATS[t['format']]}.\nWorking title: {t['title']}\nTopic / notes from the owner: {t['topic'] or '(none)'}\n"
                  f"Language: {t['language']}.\n\nRequired structure, with these headings:\n1. Hook (first 2 seconds)\n2. Main explanation\n3. Supporting example(s)\n"
                  "4. Visual suggestions (one line per scene)\n5. Closing statement\n6. Optional call to action\n\n"
                  "Keep it technically accurate and concrete. Do not invent statistics, benchmarks, quotes or sources; if a claim needs a source say 'needs source'. "
                  "Answer with the script only.")
        task = self.svc.runner.queue(agent_id, prompt, pid, f"Script: {t['title']}"[:80], created_by="user")
        with Session(self.svc.engine) as s:
            r = s.get(ContentTaskRow, tid)
            r.script_task_id, r.script_synced, r.updated = task["id"], 0, time.time()
            s.commit()
        self.svc.audit.record("user", "content.script.request", tid, detail={"agent": agent_id, "task": task["id"]})
        return self.get_task(tid)

    # ------------------------------------------------------------------ ComfyUI
    def _client(self, timeout: float = 30) -> httpx.AsyncClient:
        return httpx.AsyncClient(base_url=check_base_url(self.config()["comfyui_url"]), timeout=timeout)

    async def status(self) -> dict:
        cfg = self.config()
        out = dict(comfyui_url=cfg["comfyui_url"], reachable=False, checkpoints=[], configured_checkpoint=cfg["checkpoint"], error=None)
        try:
            async with self._client(8) as c:
                (await c.get("/system_stats")).raise_for_status()
                out["reachable"] = True
                r = await c.get("/object_info/CheckpointLoaderSimple")
                r.raise_for_status()
                out["checkpoints"] = r.json()["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"][0]
        except (httpx.HTTPError, KeyError, ValueError, OSError) as e:
            out["error"] = f"{type(e).__name__}: {e}"[:300]
        out.update(await self._tools_status())
        return out

    @staticmethod
    def workflow(cfg: dict, prompt: str, width: int, height: int, seed: int) -> dict:
        """Plain text-to-image graph for checkpoint-style models (SD 1.5 / SDXL). Newer architectures (FLUX, Qwen-Image) need their own graph: not part of M1."""
        return {
            "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": cfg["checkpoint"]}},
            "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
            "3": {"class_type": "CLIPTextEncode", "inputs": {"text": cfg["negative"], "clip": ["1", 1]}},
            "4": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
            "5": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0], "seed": seed,
                                                       "steps": cfg["steps"], "cfg": cfg["cfg"], "sampler_name": cfg["sampler"], "scheduler": cfg["scheduler"], "denoise": 1.0}},
            "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
            "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "agentspace"}},
        }

    async def _generate(self, cfg: dict, prompt: str, width: int, height: int, seed: int) -> bytes:
        deadline = time.time() + cfg["timeout_s"]
        async with self._client(60) as c:
            r = await c.post("/prompt", json={"prompt": self.workflow(cfg, prompt, width, height, seed), "client_id": "agent-space"})
            if r.status_code >= 400:
                raise RuntimeError(f"ComfyUI rejected the workflow ({r.status_code}): {r.text[:400]}")
            pid = r.json()["prompt_id"]
            while True:
                if time.time() > deadline:
                    await c.post("/interrupt")
                    raise RuntimeError(f"generation exceeded the {cfg['timeout_s']} s limit")
                h = (await c.get(f"/history/{pid}")).json().get(pid)
                if h:
                    st = h.get("status", {})
                    if st.get("status_str") == "error":
                        raise RuntimeError(f"ComfyUI reported an error: {json.dumps(st.get('messages', ''))[:400]}")
                    imgs = [i for o in h.get("outputs", {}).values() for i in o.get("images", [])]
                    if imgs:
                        i = imgs[0]
                        v = await c.get("/view", params=dict(filename=i["filename"], subfolder=i.get("subfolder", ""), type=i.get("type", "output")))
                        v.raise_for_status()
                        return v.content
                await asyncio.sleep(0.5)

    # ------------------------------------------------------------------ image jobs
    def _j(self, r: ContentJobRow) -> dict:
        return dict(id=r.id, task_id=r.task_id, kind=r.kind, status=r.status, params=r.params, error=r.error, asset_id=r.asset_id, model=r.model,
                    created=r.created, started=r.started, finished=r.finished, usage=r.usage)

    def request_images(self, tid: str, prompt: str, aspect: str = "4:5", quality: str = "preview", count: int = 1, seed: int | None = None) -> list[dict]:
        self.get_task(tid)
        cfg = self.config()
        if not cfg["checkpoint"]:
            raise ValueError("no checkpoint configured: choose one in Content Studio → Settings (it must exist in ComfyUI)")
        if aspect not in ASPECTS:
            raise ValueError(f"aspect must be one of {sorted(ASPECTS)}")
        if quality not in ("preview", "final"):
            raise ValueError("quality must be preview or final")
        if not 1 <= count <= MAX_PER_REQUEST:
            raise ValueError(f"count must be 1..{MAX_PER_REQUEST} (unnecessary variations cost time and memory)")
        if not prompt.strip() or len(prompt) > 2000:
            raise ValueError("prompt must be 1..2000 characters")
        w, h = ASPECTS[aspect]
        if quality == "preview":
            w, h = max(8, w // 2 // 8 * 8), max(8, h // 2 // 8 * 8)
        jobs = []
        base = seed if seed is not None else int(time.time()) % 2**31
        for n in range(count):
            jid = uuid.uuid4().hex[:12]
            params = dict(prompt=prompt.strip(), aspect=aspect, quality=quality, width=w, height=h, seed=base + n)
            with Session(self.svc.engine) as s:
                s.add(ContentJobRow(id=jid, task_id=tid, kind="image", status="queued", params=params, model=cfg["checkpoint"], created=time.time(), usage={}))
                s.commit()
            self.svc.audit.record("user", "content.image.request", jid, detail={"task": tid, "aspect": aspect, "quality": quality})
            self._emit(jid)
            self._launch(jid)
            jobs.append(self.job(jid))
        return jobs

    def _launch(self, jid: str) -> None:
        try:
            self._running[jid] = asyncio.get_running_loop().create_task(self._run_job(jid))
        except RuntimeError:  # no running loop (sync caller): the job stays queued and fails visibly on the next restart
            pass

    def job(self, jid: str) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(ContentJobRow, jid)
            if r is None:
                raise FileNotFoundError(jid)
            return self._j(r)

    def jobs(self, task_id: str | None = None) -> list[dict]:
        with Session(self.svc.engine) as s:
            q = select(ContentJobRow).order_by(ContentJobRow.created.desc()).limit(300)
            if task_id:
                q = q.where(ContentJobRow.task_id == task_id)
            return [self._j(r) for r in s.scalars(q)]

    def _emit(self, jid: str) -> None:
        self.svc.bus.publish(Event(type="content.job", source="content", payload=self.job(jid)))

    def _finish(self, jid: str, status: str, error: str | None = None, asset_id: str | None = None, usage: dict | None = None) -> None:
        with Session(self.svc.engine) as s:
            r = s.get(ContentJobRow, jid)
            r.status, r.error, r.asset_id, r.finished = status, error, asset_id, time.time()
            if usage:
                r.usage = {**r.usage, **usage}
            s.commit()
        self._emit(jid)

    async def _run_job(self, jid: str) -> None:
        try:
            async with self._gpu:
                with Session(self.svc.engine) as s:
                    r = s.get(ContentJobRow, jid)
                    if r.status == "cancelled":
                        return
                    r.status, r.started = "running", time.time()
                    p, tid, kind = dict(r.params), r.task_id, r.kind
                    s.commit()
                self._emit(jid)
                cfg = self.config()
                vm0, t0 = psutil.virtual_memory().used, time.time()
                if kind == "video":
                    vid, u = await self._render(jid, p, tid, cfg)
                    self._finish(jid, "done", asset_id=vid, usage=dict(u, duration_s=round(time.time() - t0, 2), host_ram_used_before_mb=round(vm0 / 2**20),
                                                                      host_ram_used_after_mb=round(psutil.virtual_memory().used / 2**20), external_cost_usd=0.0))
                    return
                png = await self._generate(cfg, p["prompt"], p["width"], p["height"], p["seed"])
                dur = time.time() - t0
                if not png.startswith(PNG) or len(png) > MAX_IMAGE_BYTES:
                    raise RuntimeError("ComfyUI returned something that is not a PNG image within the size limit; discarded")
                aid = uuid.uuid4().hex[:12]
                rel = f"{tid}/{aid}.png"
                f = self.media / rel
                f.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                f.write_bytes(png)
                with Session(self.svc.engine) as s:
                    s.add(ContentAssetRow(id=aid, task_id=tid, kind="image", path=rel, mime="image/png", bytes=len(png), created=time.time(),
                                          meta=dict(prompt=p["prompt"], seed=p["seed"], width=p["width"], height=p["height"], aspect=p["aspect"], quality=p["quality"],
                                                    model=cfg["checkpoint"], provenance="ai_image", generator="comfyui", job_id=jid)))
                    s.commit()
                self.svc.audit.record("content", "content.image.done", aid, detail={"job": jid, "bytes": len(png)})
                self._finish(jid, "done", asset_id=aid, usage=dict(duration_s=round(dur, 2), bytes=len(png), host_ram_used_before_mb=round(vm0 / 2**20),
                                                                   host_ram_used_after_mb=round(psutil.virtual_memory().used / 2**20), external_cost_usd=0.0))
        except asyncio.CancelledError:
            self._finish(jid, "cancelled", "cancelled by user")
        except (RuntimeError, httpx.HTTPError, OSError, KeyError, ValueError) as e:
            self._finish(jid, "failed", f"{type(e).__name__}: {e}"[:600])
        except Exception as e:  # never leave a job stuck on "running"
            self._finish(jid, "failed", f"unexpected {type(e).__name__}: {e}"[:600])
        finally:
            self._running.pop(jid, None)

    async def cancel_job(self, jid: str) -> dict:
        j = self.job(jid)
        if j["status"] not in ("queued", "running"):
            raise Conflict(f"job is already {j['status']}")
        t = self._running.get(jid)
        if t:
            t.cancel()
            try:
                async with self._client(5) as c:  # best effort: tell ComfyUI to stop the node it is executing
                    await c.post("/interrupt")
            except (httpx.HTTPError, OSError):
                pass
        else:
            self._finish(jid, "cancelled", "cancelled by user")
        self.svc.audit.record("user", "content.job.cancel", jid)
        return self.job(jid)

    # ------------------------------------------------------------------ assets and review
    def _a(self, r: ContentAssetRow) -> dict:
        return dict(id=r.id, task_id=r.task_id, kind=r.kind, mime=r.mime, bytes=r.bytes, meta=r.meta, review=r.review, review_note=r.review_note, created=r.created)

    def assets(self, task_id: str | None = None, review: str | None = None) -> list[dict]:
        with Session(self.svc.engine) as s:
            q = select(ContentAssetRow).order_by(ContentAssetRow.created.desc()).limit(500)
            if task_id:
                q = q.where(ContentAssetRow.task_id == task_id)
            if review:
                q = q.where(ContentAssetRow.review == review)
            return [self._a(r) for r in s.scalars(q)]

    def asset_path(self, aid: str) -> tuple[Path, str]:
        with Session(self.svc.engine) as s:
            r = s.get(ContentAssetRow, aid)
            if r is None:
                raise FileNotFoundError(aid)
            p = (self.media / r.path).resolve()
            mime = r.mime
        if not str(p).startswith(str(self.media.resolve()) + os.sep) or not p.is_file():
            raise AccessDenied("asset file is missing or outside the media directory")
        return p, mime

    def review(self, aid: str, decision: str, note: str = "") -> dict:
        if decision not in ("approved", "rejected", "pending"):
            raise ValueError("decision must be approved, rejected or pending")
        with Session(self.svc.engine) as s:
            r = s.get(ContentAssetRow, aid)
            if r is None:
                raise FileNotFoundError(aid)
            r.review, r.review_note = decision, note[:1000]
            s.commit()
            out = self._a(r)
        self.svc.audit.record("user", f"content.asset.{decision}", aid, detail={"note": note[:200]})
        self.svc.bus.publish(Event(type="content.asset", source="content", payload=out))
        return out

    # ------------------------------------------------------------------ usage
    def usage(self) -> dict:
        with Session(self.svc.engine) as s:
            done = [r for r in s.scalars(select(ContentJobRow).where(ContentJobRow.status == "done", ContentJobRow.kind == "image"))]
            failed = s.query(ContentJobRow).filter(ContentJobRow.status == "failed").count()
            total_bytes = sum(a.bytes for a in s.scalars(select(ContentAssetRow)))
        durs = [r.usage.get("duration_s", 0) for r in done if r.usage]
        per_quality = {}
        for q in ("preview", "final"):
            d = [r.usage.get("duration_s", 0) for r in done if r.params.get("quality") == q and r.usage]
            per_quality[q] = dict(jobs=len(d), median_s=round(statistics.median(d), 2) if d else None)
        return dict(**self._video_usage(), image_jobs_done=len(done), jobs_failed=failed, storage_bytes=total_bytes, external_api_cost_usd=0.0,
                    median_image_seconds=round(statistics.median(durs), 2) if durs else None, per_quality=per_quality,
                    note="Local generation has no per-asset money cost; figures are measured on this machine. 'median_s' stays null until a real job has finished.")
