"""Renders a montage with Remotion: a local Node process draws the same component the preview uses in an installed Chrome.

Nothing is downloaded and nothing leaves the machine. One render runs at a time; the rest wait in order.
"""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import sys
import time
import uuid
from pathlib import Path

from .content_video import kill_tree
from .oshelp import NO_WINDOW

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
MAX_SECONDS = 30 * 60
KEEP = 20


def find_chrome() -> str | None:
    env = os.environ.get("AGENT_SPACE_CHROME")
    names = [env] if env else []
    if sys.platform == "darwin":
        for base in ("/Applications", str(Path.home() / "Applications")):
            names += [f"{base}/Google Chrome.app/Contents/MacOS/Google Chrome", f"{base}/Chromium.app/Contents/MacOS/Chromium",
                      f"{base}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
    elif sys.platform == "win32":
        for v in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            if os.environ.get(v):
                names += [os.path.join(os.environ[v], "Google", "Chrome", "Application", "chrome.exe"), os.path.join(os.environ[v], "Microsoft", "Edge", "Application", "msedge.exe")]
    else:
        names += [p for p in map(shutil.which, ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")) if p]
    return next((n for n in names if n and Path(n).is_file()), None)


def _num(v, lo: float, hi: float, what: str) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not lo <= v <= hi:
        raise ValueError(f"{what} {lo:g} ile {hi:g} arasında olmalı")
    return v


class StudioRender:
    def __init__(self, svc) -> None:
        self.svc = svc
        self.jobs: dict[str, dict] = {}
        self.tasks: dict[str, asyncio.Task] = {}
        self._lock: asyncio.Lock | None = None
        self.script = FRONTEND / "render" / "render.mjs"
        self.node: str | None = None  # tests point this at a stand-in

    def status(self) -> dict:
        node, chrome = self.node or shutil.which("node"), find_chrome()
        why = None
        if not self.script.is_file():  # the downloaded package: neither Node nor the render code is inside
            why = "MP4 çıktısı şimdilik yalnızca kaynaktan çalıştırılan sürümde var. Montajınız kaydedilir; kurulumu README'de."
        elif not (FRONTEND / "node_modules" / "@remotion" / "renderer").exists():
            why = "MP4 çıktısı için bağımlılıklar eksik: apps/frontend içinde pnpm install çalıştırın"
        elif not node:
            why = "MP4 çıktısı için Node.js kurulu olmalı"
        elif not chrome:
            why = "MP4 çıktısı için Google Chrome kurulu olmalı"
        return dict(ready=why is None, reason=why)

    def check(self, p: dict, origin: str) -> dict:
        """Validate the project and turn media ids into links the renderer can open."""
        for k in ("width", "height"):
            if int(_num(p.get(k), 16, 3840, k)) % 2:
                raise ValueError("genişlik ve yükseklik çift sayı olmalı")
        fps = _num(p.get("fps"), 1, 60, "fps")
        clips = p.get("clips")
        if not isinstance(clips, list) or not clips:
            raise ValueError("montaj boş: zaman çizelgesine en az bir klip ekleyin")
        media: dict[str, dict] = {}
        end = 0
        for c in clips:
            name = str(c.get("name") or "adsız klip")[:80]
            end = max(end, _num(c.get("from"), 0, 1e7, f"'{name}' başlangıcı") + _num(c.get("dur"), 1, 1e7, f"'{name}' süresi"))
            mid = c.get("mediaId")
            if c.get("type") == "text":
                continue
            if mid not in media:
                try:
                    self.svc.studio.path(str(mid))
                except FileNotFoundError:
                    raise ValueError(f"'{name}' klibinin dosyası medya kitaplığında yok; klibi kaldırın ya da değiştirin") from None
                media[mid] = dict(url=origin + self.svc.studio.url(mid))
        if end / fps > MAX_SECONDS:
            raise ValueError(f"montaj en fazla {MAX_SECONDS // 60} dakika olabilir")
        return media

    def start(self, project: dict, mode: str, frame: int, quality: str, name: str, origin: str) -> dict:
        if mode not in ("video", "still") or quality not in ("high", "draft"):
            raise ValueError("geçersiz çıktı seçeneği")
        st = self.status()
        if not st["ready"]:
            raise ValueError(st["reason"])
        media = self.check(project, origin)
        jid = uuid.uuid4().hex
        self.jobs[jid] = dict(id=jid, mode=mode, name=name[:120], status="queued", progress=0.0, error=None, media=None, created=time.time(), finished=None)
        for old in [j["id"] for j in sorted(self.jobs.values(), key=lambda j: j["created"])[:-KEEP] if j["finished"]]:
            self.jobs.pop(old, None)
        job = dict(project=project, media=media, mode=mode, frame=max(0, int(frame)), quality=quality, browser=find_chrome())
        self.tasks[jid] = asyncio.create_task(self._run(jid, job))
        return self.jobs[jid]

    def get(self, jid: str) -> dict:
        if jid not in self.jobs:
            raise FileNotFoundError(jid)
        return self.jobs[jid]

    async def cancel(self, jid: str) -> dict:
        j, t = self.get(jid), self.tasks.get(jid)
        if t and not t.done():
            t.cancel()
            await asyncio.gather(t, return_exceptions=True)
            if j["status"] in ("queued", "running"):  # cancelled before its first step
                j.update(status="cancelled", finished=time.time())
        return j

    async def _run(self, jid: str, job: dict) -> None:
        j = self.jobs[jid]
        self._lock = self._lock or asyncio.Lock()
        work = self.svc.studio.dir / "work" / jid
        try:
            async with self._lock:
                j["status"] = "running"
                work.mkdir(parents=True, mode=0o700)
                out = work / ("out.mp4" if job["mode"] == "video" else "out.png")
                spec = work / "job.json"
                spec.write_text(json.dumps(dict(job, out=str(out))))
                await self._node(j, spec, work)
                if not out.is_file():
                    raise RuntimeError("Remotion bitti ama çıktı dosyası oluşmadı")
                ext, src = (".mp4", "render") if job["mode"] == "video" else (".png", "frame")
                part = self.svc.studio.media_dir / f"{jid}.part"
                shutil.move(out, part)
                j["media"] = await asyncio.to_thread(self.svc.studio.add_file, part, j["name"] + ext, src)
                j.update(status="done", progress=1.0)
                self.svc.audit.record("user", "studio.render", j["name"], detail={"mode": job["mode"], "bytes": j["media"]["bytes"]})
        except asyncio.CancelledError:
            j.update(status="cancelled")
        except Exception as e:
            j.update(status="failed", error=str(e)[:800] or type(e).__name__)
        finally:
            j["finished"] = time.time()
            self.tasks.pop(jid, None)
            shutil.rmtree(work, ignore_errors=True)

    async def _node(self, j: dict, spec: Path, work: Path) -> None:
        p = await asyncio.create_subprocess_exec(self.node or shutil.which("node"), str(self.script), str(spec), stdin=asyncio.subprocess.DEVNULL,
                                                 stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, cwd=self.script.parent, limit=2**20,
                                                 env={**self.svc.content._env(), "TMPDIR": str(work)}, start_new_session=os.name != "nt", **NO_WINDOW)
        tail: list[str] = []
        err = None
        try:
            async for raw in p.stdout:
                line = raw.decode("utf-8", "replace").strip()
                try:
                    m = json.loads(line) if line.startswith("{") else None
                except ValueError:
                    m = None
                if isinstance(m, dict) and "progress" in m:
                    j["progress"] = round(min(0.99, float(m["progress"])), 3)
                elif isinstance(m, dict) and "error" in m:
                    err = str(m["error"])
                elif line:
                    tail = (tail + [line])[-8:]
            rc = await p.wait()
        except BaseException:
            if p.returncode is None:
                kill_tree(p)
                await p.wait()
            raise
        if rc != 0 or err:
            raise RuntimeError("video oluşturulamadı: " + (err or " | ".join(tail) or f"çıkış kodu {rc}"))
