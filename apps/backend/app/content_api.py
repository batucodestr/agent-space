from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field


class TaskIn(BaseModel):
    title: str
    topic: str = ""
    format: str = "reel"
    language: str = "Turkish"


class TaskPatch(BaseModel):
    title: str | None = None
    topic: str | None = None
    script: str | None = None
    format: str | None = None


class ScriptIn(BaseModel):
    agent_id: str = "scriptwriter"


class ImagesIn(BaseModel):
    prompt: str
    aspect: str = "4:5"
    quality: str = "preview"
    count: int = Field(1, ge=1, le=4)
    seed: int | None = None


class ReviewIn(BaseModel):
    decision: str
    note: str = ""


class ConfigIn(BaseModel):
    comfyui_url: str | None = None
    checkpoint: str | None = None
    steps: int | None = None
    cfg: float | None = None
    sampler: str | None = None
    scheduler: str | None = None
    negative: str | None = None
    timeout_s: int | None = None
    piper_cmd: list[str] | None = None
    piper_model: str | None = None
    ffmpeg_bin: str | None = None


class VideoIn(BaseModel):
    asset_ids: list[str]
    narration: str
    voice: bool = True
    aspect: str = "9:16"
    quality: str = "preview"


def _bad(e: Exception) -> HTTPException:
    return HTTPException(400, str(e))


def register(app: FastAPI, svc) -> None:
    c = svc.content

    @app.get("/api/content/config")
    def get_config() -> dict:
        return c.config()

    @app.put("/api/content/config")
    def put_config(b: ConfigIn) -> dict:
        try:
            return c.set_config(**b.model_dump())
        except ValueError as e:
            raise _bad(e)

    @app.get("/api/content/status")
    async def status() -> dict:
        return await c.status()

    @app.get("/api/content/formats")
    def formats() -> dict:
        from .content import ASPECTS, FORMATS
        return dict(formats=FORMATS, aspects={k: list(v) for k, v in ASPECTS.items()})

    @app.get("/api/content/tasks")
    def tasks() -> list[dict]:
        return c.list_tasks()

    @app.post("/api/content/tasks", status_code=201)
    def create_task(b: TaskIn) -> dict:
        try:
            return c.create_task(b.title, b.topic, b.format, b.language)
        except ValueError as e:
            raise _bad(e)

    @app.get("/api/content/tasks/{tid}")
    def get_task(tid: str) -> dict:
        return c.get_task(tid)

    @app.put("/api/content/tasks/{tid}")
    def put_task(tid: str, b: TaskPatch) -> dict:
        try:
            return c.update_task(tid, b.title, b.topic, b.script, b.format)
        except ValueError as e:
            raise _bad(e)

    @app.post("/api/content/tasks/{tid}/script", status_code=202)
    async def script(tid: str, b: ScriptIn) -> dict:  # async: queueing starts an asyncio task
        try:
            return c.request_script(tid, b.agent_id)
        except ValueError as e:
            raise _bad(e)

    @app.post("/api/content/tasks/{tid}/images", status_code=202)
    async def images(tid: str, b: ImagesIn) -> list[dict]:
        try:
            return c.request_images(tid, b.prompt, b.aspect, b.quality, b.count, b.seed)
        except ValueError as e:
            raise _bad(e)

    @app.post("/api/content/tasks/{tid}/video", status_code=202)
    async def video(tid: str, b: VideoIn) -> dict:
        try:
            return c.request_video(tid, b.asset_ids, b.narration, b.voice, b.aspect, b.quality)
        except ValueError as e:
            raise _bad(e)

    @app.get("/api/content/jobs")
    def jobs(task_id: str | None = None) -> list[dict]:
        return c.jobs(task_id)

    @app.post("/api/content/jobs/{jid}/cancel")
    async def cancel(jid: str) -> dict:
        return await c.cancel_job(jid)

    @app.get("/api/content/assets")
    def assets(task_id: str | None = None, review: str | None = None) -> list[dict]:
        return c.assets(task_id, review)

    @app.get("/api/content/assets/{aid}/file")
    def asset_file(aid: str):
        p, mime = c.asset_path(aid)
        return FileResponse(p, media_type=mime, headers={"Content-Disposition": f'inline; filename="{aid}{p.suffix}"'})

    @app.post("/api/content/assets/{aid}/review")
    def review(aid: str, b: ReviewIn) -> dict:
        try:
            return c.review(aid, b.decision, b.note)
        except ValueError as e:
            raise _bad(e)

    @app.get("/api/content/usage")
    def usage() -> dict:
        return c.usage()
