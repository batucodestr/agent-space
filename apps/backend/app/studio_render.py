"""Renders a montage with Remotion: a local Node process draws the same component the preview uses in an installed Chrome.

Your media never leaves the machine. One render runs at a time; the rest wait in order. A source install uses the Node and packages
it already has; the packaged app brings the compiled drawing code and fetches the engine once, when asked (studio_engine.py).
"""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import sys
import tempfile
import time
import uuid
from pathlib import Path

from .content_video import kill_tree
from .oshelp import NO_WINDOW
from .studio_engine import StudioEngine, too_old

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
MAX_SECONDS = 30 * 60
KEEP = 20
# Chrome and Node on Windows do not start without these; none of them holds a secret
WIN_ENV = ("USERPROFILE", "LOCALAPPDATA", "APPDATA", "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)", "WINDIR", "COMSPEC", "PATHEXT", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE")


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
        names += [p for p in map(shutil.which, ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable")) if p]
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
        packed = os.environ.get("AGENT_SPACE_RENDER")  # set by the desktop launcher
        self.engine = StudioEngine(svc, svc.home) if packed else None
        self.script = (Path(packed) if packed else FRONTEND / "render") / "render.mjs"
        self.node: str | None = None  # tests point this at a stand-in

    def _node_bin(self) -> str | None:
        return self.node or (str(self.engine.node) if self.engine else shutil.which("node"))

    def status(self) -> dict:
        node, chrome = self._node_bin(), find_chrome()
        why = None
        if self.engine:
            st = self.engine.status()
            if not self.script.is_file():
                why = "Uygulama paketi eksik: video çizim kodu bulunamadı. Uygulamayı yeniden indirip kurun."
            elif st["state"] == "unsupported":
                why = "MP4 çıktısı bu işlemcide desteklenmiyor"
            elif too_old():
                st["state"] = "unsupported"
                why = "MP4 çıktısı macOS 15 (Sequoia) ya da üstünü ister; Remotion kodlayıcısı daha eskisinde çalışmaz"
            elif not chrome:
                why = "MP4 çıktısı için Google Chrome, Chromium ya da Microsoft Edge kurulu olmalı"
            elif st["state"] != "ready":
                why = "MP4 çıktısı için video motoru bir kez indirilmeli"
            return dict(ready=why is None, reason=why, engine=dict(st, chrome=bool(chrome)))
        if not self.script.is_file() or not (FRONTEND / "node_modules" / "@remotion" / "renderer").exists():
            why = "MP4 çıktısı için bağımlılıklar eksik: apps/frontend içinde pnpm install çalıştırın"
        elif not node:
            why = "MP4 çıktısı için Node.js kurulu olmalı"
        elif not chrome:
            why = "MP4 çıktısı için Google Chrome, Chromium ya da Microsoft Edge kurulu olmalı"
        return dict(ready=why is None, reason=why, engine=None)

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
        job = dict(project=project, media=media, mode=mode, frame=max(0, int(frame)), quality=quality, browser=find_chrome(),
                   binaries=str(self.engine.binaries) if self.engine else None)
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
        tmp = None
        try:
            async with self._lock:
                j["status"] = "running"
                work.mkdir(parents=True, mode=0o700)
                # Chrome opens a Unix socket in its temporary folder and aborts when that path passes 107 characters: not inside `work`
                tmp = Path(tempfile.mkdtemp(prefix="as-"))
                out = work / ("out.mp4" if job["mode"] == "video" else "out.png")
                spec = work / "job.json"
                spec.write_text(json.dumps(dict(job, out=str(out))))
                await self._node(j, spec, tmp)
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
            if tmp:
                shutil.rmtree(tmp, ignore_errors=True)

    async def _node(self, j: dict, spec: Path, tmp: Path) -> None:
        p = await asyncio.create_subprocess_exec(self._node_bin(), str(self.script), str(spec), stdin=asyncio.subprocess.DEVNULL,
                                                 stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, cwd=self.script.parent, limit=2**20,
                                                 env={**self.svc.content._env(), **{k: os.environ[k] for k in WIN_ENV if k in os.environ},
                                                      "TMPDIR": str(tmp), "TEMP": str(tmp), "TMP": str(tmp)}, start_new_session=os.name != "nt", **NO_WINDOW)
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
