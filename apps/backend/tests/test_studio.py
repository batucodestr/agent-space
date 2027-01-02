"""Shared media, signed links, documents and the render job. Media files are real (made by ffmpeg); the renderer here is a stand-in script."""
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import pytest

from app.studio import sniff

needs_ffmpeg = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")


def png(tmp, w=64, h=32):
    p = tmp / "a.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=red:s={w}x{h}", "-frames:v", "1", str(p)], check=True)
    return p.read_bytes()


def up(env, data, name="a.png", **kw):
    return env.c.post("/api/studio/media", params=dict(name=name, **kw), content=data, headers={"content-type": "application/octet-stream"})


@needs_ffmpeg
def test_upload_is_measured_listed_and_served_by_signed_link(env):
    r = up(env, png(env.tmp))
    assert r.status_code == 201, r.text
    m = r.json()
    assert (m["kind"], m["width"], m["height"], m["name"]) == ("image", 64, 32, "a.png")
    assert [x["id"] for x in env.c.get("/api/studio/media").json()] == [m["id"]]
    bare = {"X-Agent-Space-Token": ""}
    assert env.c.get(m["url"], headers=bare).content[:4] == b"\x89PNG"
    assert env.svc.token not in m["url"]
    assert env.c.get(m["url"][:-1] + ("0" if m["url"][-1] != "0" else "1"), headers=bare).status_code == 403
    assert env.c.get("/api/studio/media", headers=bare).status_code == 401
    part = env.c.get(m["url"], headers={"range": "bytes=0-3"})  # <video> seeking depends on this
    assert part.status_code == 206 and len(part.content) == 4


@needs_ffmpeg
def test_video_duration_audio_and_size_over_the_general_limit(env):
    p = env.tmp / "v.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=160x90:d=2:r=25", "-f", "lavfi", "-i", "sine=d=2", "-shortest", "-pix_fmt", "yuv420p", str(p)], check=True)
    m = up(env, p.read_bytes(), "v.mp4").json()
    assert m["kind"] == "video" and m["has_audio"] and abs(m["duration"] - 2) < 0.15
    big = up(env, png(env.tmp) + b"\0" * (6 * 1024 * 1024))
    assert big.status_code == 201, big.text
    assert env.c.post("/api/studio/docs", content=b" " * (6 * 1024 * 1024)).status_code == 413  # everything else keeps the old limit


@pytest.mark.parametrize("data", [b"<html><script>alert(1)</script></html>", b"<svg xmlns='http://www.w3.org/2000/svg'/>", b"", b"\x89PNG\r\n\x1a\nbroken"])
def test_files_that_are_not_media_are_refused_and_leave_nothing(env, data):
    if data.startswith(b"\x89") and not shutil.which("ffprobe"):
        pytest.skip("needs ffprobe")
    assert up(env, data, "x.png").status_code == 400
    assert list(env.svc.studio.media_dir.iterdir()) == [] and env.c.get("/api/studio/media").json() == []


def test_sniff_tells_containers_apart():
    assert sniff(b"\0\0\0\x20ftypisom")[0] == "video" and sniff(b"\0\0\0\x20ftypM4A ")[0] == "audio" and sniff(b"\0\0\0\x20ftypheic") is None
    assert sniff(b"ID3\x03")[1] == "audio/mpeg" and sniff(b"\xff\xf1\x50")[1] == "audio/aac"


@needs_ffmpeg
def test_content_studio_files_appear_only_once_approved(env):
    from sqlalchemy.orm import Session
    from app.db import ContentAssetRow
    d = env.svc.content.media / "t1"
    d.mkdir(parents=True)
    (d / "x.png").write_bytes(png(env.tmp))
    with Session(env.svc.engine) as s:
        s.add(ContentAssetRow(id="x", task_id="t1", kind="image", path="t1/x.png", mime="image/png", bytes=10, meta={"prompt": "kedi", "width": 64, "height": 32}, created=1.0))
        s.commit()
    assert env.c.get("/api/studio/media").json() == []
    url = env.svc.studio.url("content-x")
    assert env.c.get(url).status_code == 404
    env.c.post("/api/content/assets/x/review", json={"decision": "approved"})
    m = env.c.get("/api/studio/media").json()[0]
    assert m["id"] == "content-x" and m["source"] == "content" and m["name"] == "kedi" and env.c.get(url).status_code == 200
    assert env.c.delete("/api/studio/media/content-x").status_code == 400


def test_documents_roundtrip_with_a_body(env):
    d = env.c.post("/api/studio/docs", json=dict(kind="photo", name="Afiş", data={"w": 10})).json()
    assert env.c.put(f"/api/studio/docs/{d['id']}/body", content=json.dumps({"px": "x" * (6 * 1024 * 1024)})).status_code == 200
    assert len(env.c.get(f"/api/studio/docs/{d['id']}/body").json()["px"]) == 6 * 1024 * 1024
    env.c.put(f"/api/studio/docs/{d['id']}", json=dict(kind="photo", name="Afiş 2", data={"w": 20}))
    assert env.c.get(f"/api/studio/docs/{d['id']}").json()["data"] == {"w": 20}
    assert [x["name"] for x in env.c.get("/api/studio/docs?kind=photo").json()] == ["Afiş 2"] and env.c.get("/api/studio/docs?kind=flow").json() == []
    assert env.c.put(f"/api/studio/docs/{d['id']}", json=dict(kind="flow", name="x", data={})).status_code == 404
    env.c.delete(f"/api/studio/docs/{d['id']}")
    assert env.c.get(f"/api/studio/docs/{d['id']}/body").status_code == 404
    assert env.c.post("/api/studio/docs", json=dict(kind="nope", name="x")).status_code == 400


# ---- render job
FAKE = '''
import json, os, pathlib, shutil, sys, time
job = json.load(open(sys.argv[2]))
pathlib.Path(job["project"]["copy"] + ".tmpdir").write_text(os.environ["TMPDIR"])
print(json.dumps({"progress": 0.5}), flush=True)
if job["project"].get("boom"): print(json.dumps({"error": "sahne cizilemedi"})); sys.exit(1)
if job["project"].get("slow"): time.sleep(60)
assert all(m["url"].startswith("http://testserver/studio-media/") for m in job["media"].values())
shutil.copy(job["project"]["copy"], job["out"])
'''


@pytest.fixture()
def rend(env, monkeypatch):
    fake = env.tmp / "fake.py"
    fake.write_text(FAKE)
    sh = env.tmp / "node"
    sh.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{fake}" "$@"\n')
    sh.chmod(0o755)
    R = env.svc.studio_render
    R.node = str(sh)
    monkeypatch.setattr(R, "status", lambda: dict(ready=True, reason=None))
    return env


def proj(mid, **kw):
    return dict(width=640, height=360, fps=30, clips=[{"id": "c", "type": "image", "name": "Kapak", "mediaId": mid, "from": 0, "dur": 30}], **kw)


def wait(env, jid, until, t=10):
    end = time.time() + t
    while time.time() < end:
        j = env.c.get(f"/api/studio/render/{jid}").json()
        if until(j):
            return j
        time.sleep(0.05)
    raise AssertionError(j)


@needs_ffmpeg
@pytest.mark.skipif(sys.platform == "win32", reason="the stand-in is a shell script")
def test_render_result_joins_the_library_and_failures_say_why(rend):
    data = png(rend.tmp)
    (rend.tmp / "src.png").write_bytes(data)
    mid = up(rend, data).json()["id"]
    p = proj(mid, copy=str(rend.tmp / "src.png"))
    j = rend.c.post("/api/studio/render", json=dict(project=p, mode="still", name="Kare")).json()
    j = wait(rend, j["id"], lambda j: j["finished"])
    assert j["status"] == "done", j["error"]
    assert j["media"]["source"] == "frame" and j["media"]["width"] == 64
    used = Path((rend.tmp / "src.png.tmpdir").read_text())  # Chrome aborts on Linux when its socket path passes 107 characters
    assert len(f"{used}/com.google.Chrome.XXXXXX/SingletonSocket") <= 107 and used.parent == Path(tempfile.gettempdir()) and not used.exists()
    bad = rend.c.post("/api/studio/render", json=dict(project=dict(p, boom=True))).json()
    bad = wait(rend, bad["id"], lambda j: j["finished"])
    assert bad["status"] == "failed" and "sahne cizilemedi" in bad["error"]
    slow = rend.c.post("/api/studio/render", json=dict(project=dict(p, slow=True))).json()
    wait(rend, slow["id"], lambda j: j["progress"] == 0.5)
    assert rend.c.post(f"/api/studio/render/{slow['id']}/cancel").json()["status"] == "cancelled"
    assert list((rend.svc.studio.dir / "work").iterdir()) == []


@needs_ffmpeg
def test_render_refuses_bad_projects_and_names_the_missing_clip(rend):
    def post(p):
        return rend.c.post("/api/studio/render", json=dict(project=p))
    r = post(proj("yok"))
    assert r.status_code == 400 and "Kapak" in r.json()["detail"]
    mid = up(rend, png(rend.tmp)).json()["id"]
    assert post(dict(proj(mid), clips=[])).status_code == 400
    assert post(dict(proj(mid), width=641)).status_code == 400
    assert post(dict(proj(mid), width=99999)).status_code == 400
    assert post(dict(proj(mid), fps=0)).status_code == 400
    rend.c.post("/api/studio/docs", json=dict(kind="montage", name="Tanıtım", data=proj(mid)))
    r = rend.c.delete(f"/api/studio/media/{mid}")
    assert r.status_code == 409 and "Tanıtım" in r.json()["detail"]
    assert rend.c.delete(f"/api/studio/media/{mid}?force=true").status_code == 200


def test_render_status_says_what_is_missing(tmp_path, monkeypatch):
    from app import studio_render as sr
    monkeypatch.setattr(sr, "FRONTEND", tmp_path)
    r = sr.StudioRender.__new__(sr.StudioRender)
    r.script, r.node, r.engine = tmp_path / "render" / "render.mjs", "node", None
    st = r.status()
    assert "pnpm install" in st["reason"] and st["ready"] is False and st["engine"] is None  # a clone without its dependencies
