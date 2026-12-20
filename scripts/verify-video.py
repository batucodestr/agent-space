#!/usr/bin/env python3
"""Real-hardware check for Content Studio milestone 2 (voice + video). Needs: Agent Space running, ComfyUI running with a checkpoint,
Piper installed and configured in Content -> Settings, ffmpeg installed. It renders ONE short video with a Turkish test narration through the
Agent Space API and prints what was measured. It approves its own two test images; nothing is published.

  python3 scripts/verify-video.py [--api http://127.0.0.1:8787] [--out ~/Desktop/verify-video.mp4]
Afterwards WATCH the video and LISTEN to it: a valid mp4 does not mean the voice is good Turkish or the captions look right."""
import argparse, json, os, pathlib, re, shutil, subprocess, sys, time, urllib.request

ap = argparse.ArgumentParser()
ap.add_argument("--api", default="http://127.0.0.1:8787"); ap.add_argument("--out", default=str(pathlib.Path.home() / "Desktop" / "verify-video.mp4"))
ap.add_argument("--token-file"); ap.add_argument("--timeout", type=int, default=1800)
a = ap.parse_args()

def find_token() -> str:
    """The token is created by the BACKEND the first time it starts (file `token` in its data folder, mode 600). Nothing here invents one."""
    if os.environ.get("AGENT_SPACE_TOKEN"):
        return os.environ["AGENT_SPACE_TOKEN"].strip()
    cands = [pathlib.Path(a.token_file).expanduser()] if a.token_file else []
    if os.environ.get("AGENT_SPACE_HOME"):
        cands.append(pathlib.Path(os.environ["AGENT_SPACE_HOME"]).expanduser() / "token")
    cands.append(pathlib.Path.home() / ".agent-space" / "token")
    for c in cands:
        if c.is_file():
            return c.read_text().strip()
    try:
        urllib.request.urlopen(a.api + "/api/health", timeout=5)
        why = "The backend answers, but its token file is not in the places above: it uses another data folder. Start it with AGENT_SPACE_HOME unset, or pass --token-file <its data folder>/token."
    except Exception:
        why = f"No Agent Space backend answers at {a.api}. Start it first (scripts/start.sh): the first start creates the token file."
    sys.exit("Token file not found. Looked in: " + ", ".join(str(c) for c in cands) + "\n" + why)


token = find_token()
H = {"X-Agent-Space-Token": token, "content-type": "application/json"}


def call(m, p, b=None, raw=False):
    r = urllib.request.Request(a.api + p, method=m, headers=H, data=json.dumps(b).encode() if b is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=60) as x:
            return x.read() if raw else json.load(x)
    except urllib.error.HTTPError as e:
        print("FAIL", m, p, e.read().decode()[:400]); sys.exit(1)


def step(ok, msg):
    print(("PASS " if ok else "FAIL ") + msg, flush=True)
    if not ok:
        sys.exit(1)


def wait_job(jid):
    end = time.time() + a.timeout
    while time.time() < end:
        j = next(x for x in call("GET", "/api/content/jobs") if x["id"] == jid)
        if j["status"] in ("done", "failed", "cancelled"):
            return j
        time.sleep(2)
    step(False, "job timed out")


st = call("GET", "/api/content/status")
step(st["ffmpeg"]["found"] and st["ffmpeg"]["subtitles_filter"], f"ffmpeg ok: {st['ffmpeg']['version']}")
step(st["tts"]["ready"], f"Piper ready ({st['tts'].get('reason') or 'configured'})")
step(st["reachable"] and bool(st["configured_checkpoint"]), "ComfyUI reachable and a checkpoint is chosen")
t = call("POST", "/api/content/tasks", {"title": "verify-video", "topic": "hardware check", "format": "reel", "language": "Turkish"})
ids = []
for i, p in enumerate(["a minimal flat illustration of a server rack, dark blue", "a minimal flat illustration of a laptop with code, dark blue"]):
    j = wait_job(call("POST", f"/api/content/tasks/{t['id']}/images", {"prompt": p, "aspect": "9:16", "quality": "preview", "seed": 7 + i})[0]["id"])
    step(j["status"] == "done", f"image {i + 1}: {j['status']} {j.get('error') or ''}")
    call("POST", f"/api/content/assets/{j['asset_id']}/review", {"decision": "approved", "note": "verify-video test image"})
    ids.append(j["asset_id"])
narr = "Merhaba, bu bir deneme anlatımıdır. Asenkron programlama, bekleme sürelerini verimli kullanmayı sağlar. Olay döngüsü, hazır olan görevi seçer. Engelleyen çağrılar her şeyi dondurur."
j = wait_job(call("POST", f"/api/content/tasks/{t['id']}/video", {"asset_ids": ids, "narration": narr, "voice": True, "aspect": "9:16", "quality": "preview"})["id"])
step(j["status"] == "done", f"video job: {j['status']} {j.get('error') or ''}")
data = call("GET", f"/api/content/assets/{j['asset_id']}/file", raw=True)
step(data[4:8] == b"ftyp" and len(data) > 10000, f"mp4 returned, {len(data)} bytes")
out = pathlib.Path(a.out).expanduser(); out.write_bytes(data)
print(json.dumps({k: j["usage"].get(k) for k in ("tts_seconds", "ffmpeg_seconds", "video_seconds", "duration_s", "timing", "host_ram_used_before_mb", "host_ram_used_after_mb")}, indent=1))
# save the companion assets next to the video and check the file with ffprobe/ffmpeg
assets = {x["kind"]: x for x in call("GET", f"/api/content/assets?task_id={t['id']}") if x["meta"].get("job_id") == j["id"]}
srt_text = call("GET", f"/api/content/assets/{assets['subtitles']['id']}/file", raw=True).decode()
out.with_suffix(".srt").write_text(srt_text)
if "audio" in assets:
    out.with_suffix(".wav").write_bytes(call("GET", f"/api/content/assets/{assets['audio']['id']}/file", raw=True))
step(set(assets) >= {"video", "subtitles", "audio"}, f"video, subtitles and audio stored as separate assets ({sorted(assets)})")
step(assets["video"]["meta"]["ai_video"] is False and assets["video"]["meta"]["provenance"] == "ffmpeg_motion_graphics", "video is labelled FFmpeg motion graphics, not AI video")
fp = shutil.which("ffprobe")
if fp:
    pr = json.loads(subprocess.run([fp, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(out)], capture_output=True, text=True).stdout)
    v = next(s for s in pr["streams"] if s["codec_type"] == "video"); au = next((s for s in pr["streams"] if s["codec_type"] == "audio"), None)
    fr = eval(v["r_frame_rate"]) if re.fullmatch(r"\d+/\d+", v["r_frame_rate"]) else 0
    print(f"ffprobe: video {v['codec_name']} {v['width']}x{v['height']} {v['pix_fmt']} {fr:.2f}fps; audio {au['codec_name'] if au else None}; duration {float(pr['format']['duration']):.2f}s")
    step(v["codec_name"] == "h264" and abs(fr - 30) < 0.01 and au and au["codec_name"] == "aac" and v["height"] > v["width"] and float(pr["format"]["duration"]) <= 90, "H.264 + AAC, 30 fps, vertical, <= 90 s")
else:
    print("NOTE ffprobe not found; skipped the stream check")
# sync check: Piper speech has a gap at every cue end (our 0.3 s pause); the silence found in the audio must start where each cue ends
cues = [(m[1], m[2], m[3].strip()) for m in re.finditer(r"(\d\d:\d\d:\d\d,\d+) --> (\d\d:\d\d:\d\d,\d+)\n(.+?)(?:\n\n|\Z)", srt_text, re.S)]
sec = lambda t: (lambda h, m, s: int(h) * 3600 + int(m) * 60 + float(s.replace(",", ".")))(*t.split(":"))
log = subprocess.run([shutil.which("ffmpeg"), "-hide_banner", "-i", str(out), "-af", "silencedetect=noise=-40dB:d=0.2", "-f", "null", "-"], capture_output=True, text=True).stderr
silences = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
bad = []
for (a_, b_, txt) in cues[:-1]:
    if not any(abs(s_ - sec(b_)) < 0.25 for s_ in silences):
        bad.append((b_, txt[:30]))
step(len(cues) >= 2 and not bad, f"audio/subtitle sync: pauses in the audio match {len(cues) - 1} cue ends within 0.25 s" + (f" (not matching: {bad})" if bad else ""))
print(f"Saved {out} (+ .srt, .wav). Now watch and listen: check the Turkish pronunciation, caption legibility (Turkish letters), and that nothing is cut off.")
