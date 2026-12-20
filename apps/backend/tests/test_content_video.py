import os
import re
import stat
import subprocess
import sys
import time
import wave

import pytest
from fake_comfy import FakeComfy, tiny_png
from test_content import comfy, job_done, new_task, setup, wait  # noqa: F401

HAS_LIBASS = " subtitles " in subprocess.run(["ffmpeg", "-hide_banner", "-filters"], capture_output=True, text=True).stdout
NARR = "Async lets one thread wait on many things. A coroutine yields at every await. The event loop picks the next ready one. Blocking calls freeze everything."


def fake_piper(tmp_path, body=""):
    """A stand-in for the `piper` executable: reads text on stdin, writes a real wav whose length follows the text length."""
    f = tmp_path / "piper"
    f.write_text(f"""#!{sys.executable}
import sys, wave, struct, math, time
args = sys.argv[1:]
if "--help" in args:
    sys.exit(0)
out = args[args.index("--output_file") + 1]
text = sys.stdin.read()
{body}
n = int(22050 * max(0.5, len(text) / 15.0))
w = wave.open(out, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(i / 20))) for i in range(n))); w.close()
""")
    f.chmod(f.stat().st_mode | stat.S_IEXEC)
    model = tmp_path / "voice.onnx"
    model.write_bytes(b"not a real model; the fake piper ignores it")
    return str(f), str(model)


def cfg_voice(env, tmp_path, body=""):
    if os.name == "nt":  # the allow-list accepts piper.exe only; the stand-in here is a script, and widening the list to .cmd is not worth it
        pytest.skip("fake Piper is a script; on Windows only piper.exe / python -m piper are accepted")
    exe, model = fake_piper(tmp_path, body)
    r = env.c.put("/api/content/config", json=dict(piper_cmd=[exe, "--model", "{model}", "--output_file", "{out}"], piper_model=model))
    assert r.status_code == 200, r.text


def approved_images(env, comfy_server, tid, n=2):
    setup(env, comfy_server)
    ids = []
    for j in env.c.post(f"/api/content/tasks/{tid}/images", json=dict(prompt="a server rack", count=n)).json():
        a = job_done(env, j["id"])["asset_id"]
        assert env.c.post(f"/api/content/assets/{a}/review", json=dict(decision="approved")).status_code == 200
        ids.append(a)
    return ids


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,pix_fmt:format=duration", "-of", "default=nw=1", str(path)],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    d = {}
    for k, v in (l.split("=", 1) for l in r.stdout.split()):
        if v != "N/A":
            d.setdefault(k, v)  # first real value wins (the video stream comes first; a subtitle track has no width)
    streams = re.findall(r"codec_name=(\w+)", r.stdout)
    return d, streams


def media_file(env, aid):
    from sqlalchemy.orm import Session
    from app.db import ContentAssetRow
    with Session(env.svc.engine) as s:
        return env.svc.content.media / s.get(ContentAssetRow, aid).path


def render(env, tid, ids, **kw):
    body = dict(asset_ids=ids, narration=NARR, voice=True, quality="preview")
    body.update(kw)
    r = env.c.post(f"/api/content/tasks/{tid}/video", json=body)
    assert r.status_code == 202, r.text
    return r.json()


def test_status_reports_real_tools(env, tmp_path):
    st = env.c.get("/api/content/status").json()
    assert st["ffmpeg"]["found"] and st["ffmpeg"]["zoompan_filter"] and "ffmpeg version" in st["ffmpeg"]["version"]
    assert st["ffmpeg"]["subtitles_mode"] == ("burned_in" if HAS_LIBASS else "soft_track")
    assert st["tts"]["ready"] is False and "not configured" in st["tts"]["reason"]  # nothing is claimed that was not set up
    cfg_voice(env, tmp_path)
    assert env.c.get("/api/content/status").json()["tts"]["ready"] is True


def test_status_probes_that_piper_really_starts(env, tmp_path):
    model = tmp_path / "v.onnx"
    model.write_bytes(b"x")
    r = env.c.put("/api/content/config", json=dict(piper_cmd=[sys.executable, "-m", "piper", "-m", "{model}", "-f", "{out}"], piper_model=str(model)))
    assert r.status_code == 200, r.text
    tts = env.c.get("/api/content/status").json()["tts"]  # this interpreter has no piper module: files exist but the command cannot run
    assert tts["ready"] is False and "does not start" in tts["reason"] and "piper" in tts["reason"].lower()


def test_piper_and_ffmpeg_config_is_restricted(env, tmp_path):
    put = lambda **k: env.c.put("/api/content/config", json=k).status_code
    assert put(piper_cmd=["/bin/sh", "-c", "id", "{model}", "{out}"]) == 400  # only Piper may be configured as the TTS command
    assert put(piper_cmd=["piper", "--model", "m"]) == 400  # placeholders required
    assert put(ffmpeg_bin="/bin/sh") == 400
    assert put(piper_model="voice.bin") == 400
    assert put(piper_cmd=["python3", "-m", "piper", "-m", "{model}", "-f", "{out}"]) == 200


def test_voice_video_end_to_end_measured_and_labelled(env, comfy, tmp_path):
    cfg_voice(env, tmp_path)
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 2)
    job = render(env, tid, ids)
    done = job_done(env, job["id"])
    assert done["usage"]["timing"] == "measured" and done["usage"]["external_cost_usd"] == 0.0
    assets = {a["kind"]: a for a in env.c.get(f"/api/content/assets?task_id={tid}").json() if a["kind"] != "image"}
    assert set(assets) == {"video", "subtitles", "audio"} and all(a["review"] == "pending" for a in assets.values())
    v = assets["video"]
    assert v["meta"]["provenance"] == "ffmpeg_motion_graphics" and v["meta"]["ai_video"] is False and "NOT AI" in v["meta"]["note"]
    assert v["meta"]["voice"] == "piper" and assets["audio"]["meta"]["provenance"] == "tts_piper"
    d, streams = probe(media_file(env, v["id"]))
    assert streams[:1] == ["h264"] and "aac" in streams and d["pix_fmt"] == "yuv420p" and (d["width"], d["height"]) == ("540", "960")
    # video length = measured narration length (sum of the real wav durations plus pauses), within one frame or two
    with wave.open(str(media_file(env, assets["audio"]["id"]))) as w:
        wav_s = w.getnframes() / w.getframerate()
    assert abs(float(d["duration"]) - wav_s) < 0.2, (d["duration"], wav_s)
    srt = env.c.get(f"/api/content/assets/{assets['subtitles']['id']}/file")
    assert srt.status_code == 200 and "-->" in srt.text and "Blocking calls freeze everything." in srt.text and srt.text.count("-->") == 4
    # review/approve works like any asset
    assert env.c.post(f"/api/content/assets/{v['id']}/review", json=dict(decision="approved")).json()["review"] == "approved"
    assert env.c.get(f"/api/content/assets/{v['id']}/file").headers["content-type"] == "video/mp4"
    assert not (env.svc.content.media / ".work" / job["id"]).exists()  # scratch removed
    u = env.c.get("/api/content/usage").json()
    assert u["video_jobs_done"] == 1 and u["median_video_render_seconds"] > 0


@pytest.mark.skipif(not HAS_LIBASS, reason="this ffmpeg has no libass (subtitles filter); see test_soft_subtitle_track_without_libass")
def test_subtitles_are_really_burned_into_the_picture(env, comfy, tmp_path):
    cfg_voice(env, tmp_path)
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 1)
    v = job_done(env, render(env, tid, ids)["id"])["asset_id"]
    path = media_file(env, v)

    def whites(t):  # count near-white pixels in the lower half of the frame at time t
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", str(path), "-frames:v", "1", "-vf", "crop=iw:ih/2:0:ih/2,format=gray", "-f", "rawvideo", "-"], capture_output=True)
        return sum(1 for b in r.stdout if b > 235)
    assert whites(0.8) > 50  # a sentence is on screen, and the plain background is not white


@pytest.mark.skipif(HAS_LIBASS, reason="burn-in path is used when libass is present")
def test_soft_subtitle_track_without_libass(env, comfy, tmp_path):
    cfg_voice(env, tmp_path)
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 1)
    v = job_done(env, render(env, tid, ids)["id"])["asset_id"]
    meta = [a for a in env.c.get(f"/api/content/assets?task_id={tid}").json() if a["id"] == v][0]["meta"]
    assert meta["subtitles"] == "soft_track"  # says what it really did, never claims burned-in captions
    _, streams = probe(media_file(env, v))
    assert "mov_text" in streams and "aac" in streams


def test_without_voice_it_is_silent_and_says_estimated(env, comfy):
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 1)
    done = job_done(env, render(env, tid, ids, voice=False)["id"])
    assert done["usage"]["timing"] == "estimated" and done["usage"]["tts_seconds"] < 1
    kinds = {a["kind"]: a for a in env.c.get(f"/api/content/assets?task_id={tid}").json()}
    assert "audio" not in kinds and kinds["video"]["meta"]["voice"] == "none" and kinds["video"]["meta"]["timing"] == "estimated"
    _, streams = probe(media_file(env, kinds["video"]["id"]))
    assert "aac" not in streams


def test_requests_are_validated(env, comfy, tmp_path):
    tid = new_task(env)["id"]
    c = comfy()
    setup(env, c)
    j = env.c.post(f"/api/content/tasks/{tid}/images", json=dict(prompt="x", count=2)).json()
    a1, a2 = (job_done(env, x["id"])["asset_id"] for x in j)
    post = lambda **k: env.c.post(f"/api/content/tasks/{tid}/video", json=dict(narration=NARR, voice=False, **k))
    assert post(asset_ids=[a1]).status_code == 400 and "pending" in post(asset_ids=[a1]).text  # unapproved images are refused
    env.c.post(f"/api/content/assets/{a1}/review", json=dict(decision="rejected"))
    assert "rejected" in post(asset_ids=[a1]).text
    env.c.post(f"/api/content/assets/{a1}/review", json=dict(decision="approved"))
    env.c.post(f"/api/content/assets/{a2}/review", json=dict(decision="approved"))
    assert post(asset_ids=[]).status_code == 400 and post(asset_ids=[a1, a1]).status_code == 400 and post(asset_ids=["nope"]).status_code == 400
    assert env.c.post(f"/api/content/tasks/{tid}/video", json=dict(asset_ids=[a1, a2], narration="One only.", voice=False)).status_code == 400  # fewer sentences than images
    assert env.c.post(f"/api/content/tasks/{tid}/video", json=dict(asset_ids=[a1], narration="  ", voice=False)).status_code == 400
    assert post(asset_ids=[a1], aspect="3:2").status_code == 400 and post(asset_ids=[a1], quality="ultra").status_code == 400
    r = env.c.post(f"/api/content/tasks/{tid}/video", json=dict(asset_ids=[a1], narration=NARR, voice=True))  # voice wanted but Piper not set up
    assert r.status_code == 400 and "Piper is not configured" in r.text
    long = " ".join(["This sentence is padded to be fairly long for estimation purposes only."] * 30)
    assert "estimated length" in env.c.post(f"/api/content/tasks/{tid}/video", json=dict(asset_ids=[a1], narration=long, voice=False)).text
    other = new_task(env)["id"]  # an image of another task cannot be used
    assert env.c.post(f"/api/content/tasks/{other}/video", json=dict(asset_ids=[a1], narration=NARR, voice=False)).status_code == 400
    assert env.c.get("/api/content/jobs").json() == [j for j in env.c.get("/api/content/jobs").json() if j["kind"] == "image"]  # nothing queued by refused requests


def test_piper_failure_leaves_no_video_and_says_why(env, comfy, tmp_path):
    cfg_voice(env, tmp_path, 'if "Blocking" in text:\n    sys.stderr.write("voice model exploded\\n"); sys.exit(3)')
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 1)
    j = job_done(env, render(env, tid, ids)["id"], "failed")
    assert "Piper failed on sentence 4" in j["error"] and "voice model exploded" in j["error"]
    assert [a for a in env.c.get(f"/api/content/assets?task_id={tid}").json() if a["kind"] != "image"] == []
    assert not (env.svc.content.media / ".work" / j["id"]).exists()


def test_overlong_voice_video_is_refused_after_measuring(env, comfy, tmp_path):
    cfg_voice(env, tmp_path, "text = text * 8")  # the fake speaks eight times longer than the text suggests
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 1)
    narr = " ".join(["A sentence of a reasonable size that takes a while to say aloud."] * 10)
    j = job_done(env, render(env, tid, ids, narration=narr)["id"], "failed")
    assert "limit is 90 s" in j["error"]


def test_cancel_kills_the_running_process(env, comfy, tmp_path):
    cfg_voice(env, tmp_path, "open(out + '.pid', 'w').write(str(__import__('os').getpid()))\ntime.sleep(60)")
    tid = new_task(env)["id"]
    ids = approved_images(env, comfy(), tid, 1)
    job = render(env, tid, ids)
    wait(lambda: env.c.get("/api/content/jobs").json()[0]["status"] == "running")
    pidf = wait(lambda: next(iter((env.svc.content.media / ".work" / job["id"]).glob("*.pid")), None))
    pid = int(wait(lambda: pidf.read_text() or None))
    assert env.c.post(f"/api/content/jobs/{job['id']}/cancel").status_code == 200
    job_done(env, job["id"], "cancelled")
    def gone():
        try:
            os.kill(pid, 0)
            return False
        except ProcessLookupError:
            return True
    wait(gone, 5)
