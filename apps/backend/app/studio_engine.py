"""The MP4 engine of the packaged app: a Node binary and Remotion's encoder, fetched once when the user asks for it.

They are not inside the package because the encoder's FFmpeg build combines GPL code with FDK-AAC, which may not be redistributed.
The app therefore takes both files straight from their publishers (nodejs.org and the npm registry). Every file's checksum is pinned
here: a download that does not match is thrown away. A source install never uses this; it has both from `pnpm install`.
To update: bump @remotion/* in apps/frontend, then copy the compositor hashes from pnpm-lock.yaml (a test compares them) and the Node
hashes from https://nodejs.org/dist/<version>/SHASUMS256.txt.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import io
import os
import platform
import shutil
import sys
import tarfile
import time
import uuid
import zipfile
from pathlib import Path, PurePosixPath

import httpx

NODE = "v24.24.0"
REMOTION = "4.0.553"
MAX_BYTES = 150 * 1024 * 1024
# platform: (node archive, its sha256, npm package of the encoder, its sha512 in base64, rough download in MB)
FILES = {
    "darwin-arm64": ("darwin-arm64.tar.xz", "b44dda7ea8b483f634fc68905757ce3f75f20a52467d748a12dfc364eb605960",
                     "compositor-darwin-arm64", "aszy11PaM7FcvWjgAlbu7ljFCPfq++y0Em1aa8YKz+AgopYLhaOVTO17Y21L83ctSI3Vvuo5WO0Q+JUL4WaUFQ==", 35),
    "darwin-x64": ("darwin-x64.tar.xz", "9f749d88dc6e897408052afabe47634f9543b3f79a1e019324cbc8adba4c4862",
                   "compositor-darwin-x64", "tIyX+o50vAHE7N43Yj+IOH+kIxfurAYneiKoNj7YLXpcZhMGE1/cw0m/KB8Enu/fNQJgBTPVVj/81hCdWDvj7Q==", 40),
    "linux-arm64": ("linux-arm64.tar.xz", "1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31",
                    "compositor-linux-arm64-gnu", "TT+AVUIQIaWLSTsv44ulhx8ehqapflclXNa7VhDbXAR1pcA0KMCxfVIN5l4uOdf89BlWiesYNNBE1KmAb5EkOQ==", 40),
    "linux-x64": ("linux-x64.tar.xz", "e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17",
                  "compositor-linux-x64-gnu", "gOoEHh1hnsoyF8BQutZxdOxUhVJUi5GLlHfM+A+sLn4ix9MfSf12WyybcqpHljKp1bfaxes+qIKNcKdWB8vuBQ==", 45),
    # no ARM encoder exists for Windows; Windows 11 on ARM runs the x64 pair through its built-in emulation
    "win32-x64": ("win-x64.zip", "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc",
                  "compositor-win32-x64-msvc", "SgWcz4sBgWi4f7ReTdeFRX06imYjWIAo62J5KjMFxIJmkYQNxBzfeHElrI0LmbFncnWrldi9S4ifH9kxIqiYDw==", 50),
}


def too_old() -> bool:
    """Remotion builds its macOS encoder for macOS 15 (LC_BUILD_VERSION minos 15.0 in its libav*.dylib)."""
    return sys.platform == "darwin" and int((platform.mac_ver()[0] or "0").split(".")[0]) < 15


def target() -> str | None:
    arm = platform.machine().lower() in ("arm64", "aarch64")
    key = "win32-x64" if sys.platform == "win32" else f"{'linux' if sys.platform.startswith('linux') else sys.platform}-{'arm64' if arm else 'x64'}"
    return key if key in FILES else None


def urls(key: str) -> tuple[str, str]:
    node, _, pkg, _, _ = FILES[key]
    return f"https://nodejs.org/dist/{NODE}/node-{NODE}-{node}", f"https://registry.npmjs.org/@remotion/{pkg}/-/{pkg}-{REMOTION}.tgz"


def unpack_node(data: bytes, name: str, out: Path) -> None:
    """Only the program and its license are taken from the archive."""
    exe = "node.exe" if name.endswith(".zip") else "node"
    if name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            root = z.namelist()[0].split("/")[0]
            (out / exe).write_bytes(z.read(f"{root}/node.exe"))
            (out / "LICENSE-node").write_bytes(z.read(f"{root}/LICENSE"))
    else:
        want = {"bin/node": exe, "LICENSE": "LICENSE-node"}
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:*") as t:
            for m in t:
                dest = want.pop(m.name.partition("/")[2], None) if m.isfile() else None
                if dest:
                    (out / dest).write_bytes(t.extractfile(m).read())
                if not want:
                    break
        if want:
            raise ValueError("Node arşivi beklenen dosyaları içermiyor")
    (out / exe).chmod(0o755)


def unpack_package(data: bytes, out: Path) -> None:
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
        for m in t:
            parts = PurePosixPath(m.name).parts[1:]  # "package/…"
            if not m.isfile() or not parts or ".." in parts:
                continue
            f = out.joinpath(*parts)
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(t.extractfile(m).read())
            f.chmod(0o755)


class StudioEngine:
    def __init__(self, svc, home: Path) -> None:
        self.svc = svc
        self.key = target()
        self.root = Path(home) / "engine"
        self.dir = self.root / f"{self.key}-{NODE}-{REMOTION}"
        self.progress = 0.0
        self.error: str | None = None
        self.task: asyncio.Task | None = None

    @property
    def node(self) -> Path:
        return self.dir / ("node.exe" if sys.platform == "win32" else "node")

    @property
    def binaries(self) -> Path:
        return self.dir / "compositor"

    def status(self) -> dict:
        busy = self.task is not None and not self.task.done()
        state = "unsupported" if not self.key else "downloading" if busy else "ready" if (self.dir / "ok").is_file() else "failed" if self.error else "missing"
        return dict(state=state, progress=round(self.progress, 3), error=self.error, mb=FILES[self.key][4] if self.key else 0)

    def install(self) -> dict:
        if self.status()["state"] in ("missing", "failed"):
            self.error, self.progress = None, 0.0
            self.task = asyncio.create_task(self._install())
        return self.status()

    async def cancel(self) -> dict:
        if self.task and not self.task.done():
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        return self.status()

    async def _install(self) -> None:
        node, node_sha, _, pkg_sha, mb = FILES[self.key]
        tmp = self.root / f".part-{uuid.uuid4().hex[:8]}"
        try:
            shutil.rmtree(tmp, ignore_errors=True)
            (tmp / "compositor").mkdir(parents=True, mode=0o700)
            total, done = mb * 1e6, 0

            async def get(url: str, algo: str, want: str) -> bytes:
                nonlocal done
                buf, h = bytearray(), hashlib.new(algo)
                async with client.stream("GET", url) as r:
                    if r.status_code != 200:
                        raise ValueError(f"{httpx.URL(url).host} HTTP {r.status_code} döndürdü")
                    async for chunk in r.aiter_raw():
                        buf += chunk
                        h.update(chunk)
                        done += len(chunk)
                        if len(buf) > MAX_BYTES:
                            raise ValueError("indirilen dosya beklenenden büyük")
                        self.progress = min(0.95, done / total * 0.95)
                if h.hexdigest() != want:
                    raise ValueError(f"{httpx.URL(url).host} dosyasının özeti beklenenle aynı değil; dosya kullanılmadı")
                return bytes(buf)

            # Accept-Encoding: the checksum is of the archive itself, so no transport compression
            async with httpx.AsyncClient(timeout=httpx.Timeout(30, read=60), headers={"Accept-Encoding": "identity"}) as client:
                a, b = urls(self.key)
                data = await get(a, "sha256", node_sha)
                await asyncio.to_thread(unpack_node, data, node, tmp)
                data = await get(b, "sha512", base64.b64decode(pkg_sha).hex())
                await asyncio.to_thread(unpack_package, data, tmp / "compositor")
            (tmp / "ok").write_text(time.strftime("%Y-%m-%d"))
            shutil.rmtree(self.dir, ignore_errors=True)
            for i in range(10):  # a virus scanner may still hold a fresh .exe open on Windows
                try:
                    os.replace(tmp, self.dir)
                    break
                except PermissionError:
                    if i == 9:
                        raise
                    await asyncio.sleep(0.5)
            for old in self.root.iterdir():  # engines of earlier versions
                if old != self.dir and old.name.startswith((".part-", *FILES)):
                    shutil.rmtree(old, ignore_errors=True)
            self.progress = 1.0
            self.svc.audit.record("user", "studio.engine.install", self.dir.name)
        except httpx.HTTPError as e:
            self.error = f"indirilemedi, internet bağlantınızı kontrol edin ({type(e).__name__})"
        except (OSError, ValueError, KeyError, tarfile.TarError, zipfile.BadZipFile) as e:
            self.error = str(e)[:300] or type(e).__name__
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
