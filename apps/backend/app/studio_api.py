from __future__ import annotations

import re
from urllib.parse import quote

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .studio import MAX_DOC_BODY, MAX_MEDIA

_BODY = re.compile(r"/api/studio/docs/[0-9a-f]{32}/body")


def streams_body(method: str, path: str) -> bool:
    """Uploads that may exceed the general request limit. They are written to disk in chunks with their own limit."""
    return (method == "POST" and path == "/api/studio/media") or (method == "PUT" and _BODY.fullmatch(path) is not None)


class DocIn(BaseModel):
    kind: str
    name: str
    data: dict = {}


class FlowIn(BaseModel):
    nodes: list[dict]
    edges: list[dict] = []


class RenderIn(BaseModel):
    project: dict
    mode: str = "video"  # video | still
    frame: int = 0
    quality: str = "high"  # high | draft
    name: str = "Montaj"


def register(app: FastAPI, svc) -> None:
    st, fl, rd = svc.studio, svc.flows, svc.studio_render

    # ---- media
    @app.get("/api/studio/media")
    def media() -> list[dict]:
        return st.list_media()

    @app.post("/api/studio/media", status_code=201)
    async def upload(request: Request, name: str = "", source: str = "upload") -> dict:
        import asyncio
        if source not in ("upload", "photo"):
            raise ValueError("geçersiz kaynak")
        tmp = await st.receive(request.stream(), MAX_MEDIA)
        return await asyncio.to_thread(st.add_file, tmp, name, source)

    @app.delete("/api/studio/media/{mid}")
    def delete(mid: str, force: bool = False) -> dict:
        from .core import Conflict
        used = st.used_by(mid)
        if used and not force:
            raise Conflict("bu dosya şu montajlarda kullanılıyor: " + ", ".join(used))
        return st.delete(mid)

    @app.get("/studio-media/{mid}/{sig}")
    def file(mid: str, sig: str, download: str | None = None):
        p, mime = st.open_signed(mid, sig)
        disp = f"attachment; filename*=UTF-8''{quote(download[:120])}" if download else "inline"
        return FileResponse(p, media_type=mime, headers={"Content-Disposition": disp, "Cache-Control": "private, max-age=3600"})

    # ---- documents
    @app.get("/api/studio/docs")
    def docs(kind: str) -> list[dict]:
        return st.docs(kind)

    @app.post("/api/studio/docs", status_code=201)
    def create(b: DocIn) -> dict:
        return st.save_doc(None, b.kind, b.name, b.data)

    @app.get("/api/studio/docs/{did}")
    def get(did: str) -> dict:
        return st.doc(did)

    @app.put("/api/studio/docs/{did}")
    def put(did: str, b: DocIn) -> dict:
        return st.save_doc(did, b.kind, b.name, b.data)

    @app.delete("/api/studio/docs/{did}")
    def drop(did: str) -> dict:
        return st.delete_doc(did)

    @app.put("/api/studio/docs/{did}/body")
    async def put_body(did: str, request: Request) -> dict:
        return st.put_body(did, await st.receive(request.stream(), MAX_DOC_BODY))

    @app.get("/api/studio/docs/{did}/body")
    def get_body(did: str):
        return FileResponse(st.body(did), media_type="application/json")

    # ---- flows
    @app.get("/api/flows/options")
    def flow_options() -> dict:
        return fl.options()

    @app.post("/api/flows/run", status_code=202)
    async def flow_run(b: FlowIn) -> dict:
        return fl.start(b.nodes, b.edges)

    @app.get("/api/flows/runs/{rid}")
    def flow_get(rid: str) -> dict:
        return fl.get(rid)

    @app.post("/api/flows/runs/{rid}/cancel")
    async def flow_cancel(rid: str) -> dict:
        return await fl.cancel(rid)

    # ---- render
    @app.get("/api/studio/render/status")
    def render_status() -> dict:
        return rd.status()

    @app.post("/api/studio/engine/install", status_code=202)
    async def engine_install() -> dict:
        if rd.engine is None:
            raise HTTPException(404, "yalnızca indirilen pakette gerekir")
        rd.engine.install()
        return rd.status()

    @app.post("/api/studio/engine/cancel")
    async def engine_cancel() -> dict:
        if rd.engine is not None:
            await rd.engine.cancel()
        return rd.status()

    @app.post("/api/studio/render", status_code=202)
    async def render(b: RenderIn, request: Request) -> dict:
        return rd.start(b.project, b.mode, b.frame, b.quality, b.name, str(request.base_url).rstrip("/"))

    @app.get("/api/studio/render/{jid}")
    def render_get(jid: str) -> dict:
        return rd.get(jid)

    @app.post("/api/studio/render/{jid}/cancel")
    async def render_cancel(jid: str) -> dict:
        return await rd.cancel(jid)
