"""The packaged app's MP4 engine: downloaded once, only from pinned files, and honest when something is wrong."""
import asyncio
import base64
import hashlib
import io
import json
import re
import tarfile
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

import pytest

from app import studio_engine as E

FRONT = Path(__file__).resolve().parents[2] / "frontend"


def tgz(files: dict, mode="w:gz") -> bytes:
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode=mode) as t:
        for name, data in files.items():
            i = tarfile.TarInfo(name)
            i.size = len(data)
            t.addfile(i, io.BytesIO(data))
    return b.getvalue()


NODE = tgz({"node-v1/README.md": b"x", "node-v1/bin/node": b"NODE", "node-v1/LICENSE": b"MIT"}, "w:xz")
PKG = tgz({"package/remotion": b"BIN", "package/LICENSE.md": b"L", "package/../../evil": b"no", "package/lib/a.so": b"SO"})


@pytest.fixture()
def eng(tmp_path, monkeypatch):
    served = {"/node": NODE, "/pkg": PKG}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass

        def do_GET(self):
            b = served.get(self.path)
            self.send_response(200 if b else 503)
            self.send_header("content-length", str(len(b or b"")))
            self.end_headers()
            self.wfile.write(b or b"")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    monkeypatch.setattr(E.sys, "platform", "linux")
    monkeypatch.setattr(E, "target", lambda: "linux-x64")
    monkeypatch.setattr(E, "urls", lambda key: (base + "/node", base + "/pkg"))
    monkeypatch.setitem(E.FILES, "linux-x64", ("linux-x64.tar.xz", hashlib.sha256(NODE).hexdigest(), "compositor", base64.b64encode(hashlib.sha512(PKG).digest()).decode(), 1))
    log = []
    e = E.StudioEngine(SimpleNamespace(audit=SimpleNamespace(record=lambda *a, **k: log.append(a))), tmp_path)
    yield SimpleNamespace(e=e, served=served, log=log, home=tmp_path)
    srv.shutdown()


def run(e):
    async def go():
        e.install()
        assert e.status()["state"] == "downloading"
        await e.task
    asyncio.run(go())


def test_engine_is_installed_once_and_old_versions_go(eng):
    old = eng.home / "engine" / "linux-x64-v0-1"
    old.mkdir(parents=True)
    keep = eng.home / "engine" / "benim-dosyam"
    keep.mkdir()
    assert eng.e.status()["state"] == "missing"
    run(eng.e)
    assert eng.e.status() == dict(state="ready", progress=1.0, error=None, mb=1)
    assert eng.e.node.read_bytes() == b"NODE" and (eng.e.binaries / "remotion").read_bytes() == b"BIN" and (eng.e.binaries / "lib" / "a.so").is_file()
    assert (eng.e.dir / "LICENSE-node").is_file() and eng.log[0][1] == "studio.engine.install"
    assert not old.exists() and keep.exists() and not list(eng.home.rglob("evil"))
    eng.e.install()
    assert eng.e.status()["state"] == "ready"  # nothing to do


@pytest.mark.parametrize("path", ["/node", "/pkg"])
def test_changed_download_is_refused(eng, path):
    eng.served[path] += b"!"
    run(eng.e)
    st = eng.e.status()
    assert st["state"] == "failed" and "özeti" in st["error"]
    assert list((eng.home / "engine").iterdir()) == []


def test_failed_download_can_be_retried(eng):
    node = eng.served.pop("/node")
    run(eng.e)
    assert "503" in eng.e.status()["error"]
    eng.served["/node"] = node
    run(eng.e)
    assert eng.e.status()["state"] == "ready"


def test_windows_archive_gives_node_exe(tmp_path):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("node-v1-win-x64/LICENSE", "MIT")
        z.writestr("node-v1-win-x64/node.exe", "EXE")
    E.unpack_node(b.getvalue(), "win-x64.zip", tmp_path)
    assert (tmp_path / "node.exe").read_text() == "EXE"


def test_pins_match_the_versions_the_app_is_built_with():
    assert json.loads((FRONT / "package.json").read_text())["devDependencies"]["@remotion/renderer"] == E.REMOTION
    lock = (FRONT / "pnpm-lock.yaml").read_text()
    for _, sha, pkg, sri, _ in E.FILES.values():
        assert re.fullmatch("[0-9a-f]{64}", sha)
        assert re.search(re.escape(f"@remotion/{pkg}@{E.REMOTION}") + r"'?:\n\s+resolution: \{integrity: sha512-" + re.escape(sri), lock), pkg


def test_packaged_status_asks_for_the_engine(tmp_path, monkeypatch):
    from app import studio_render as sr
    monkeypatch.setenv("AGENT_SPACE_RENDER", str(tmp_path / "render_dist"))
    monkeypatch.setattr(sr, "find_chrome", lambda: "chrome")
    monkeypatch.setattr(sr, "too_old", lambda: False)
    r = sr.StudioRender(SimpleNamespace(home=tmp_path))
    assert "paketi eksik" in r.status()["reason"]
    r.script.parent.mkdir()
    r.script.write_text("")
    st = r.status()
    assert st["ready"] is False and "indirilmeli" in st["reason"] and st["engine"]["state"] == "missing"
    r.engine.dir.mkdir(parents=True)
    (r.engine.dir / "ok").write_text("")
    monkeypatch.setattr(sr, "too_old", lambda: True)
    assert "macOS 15" in r.status()["reason"] and r.status()["engine"]["state"] == "unsupported"
    monkeypatch.setattr(sr, "too_old", lambda: False)
    assert r.status()["ready"] is True and r._node_bin() == str(r.engine.node)
    monkeypatch.setattr(sr, "find_chrome", lambda: None)
    assert "Chrome" in r.status()["reason"]
