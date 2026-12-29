"""Content Studio milestone 2: narration (Piper TTS), subtitles and an FFmpeg-assembled vertical video from approved images.

What this is and is NOT (the asset metadata says the same thing):
  * the video is **FFmpeg motion graphics** (slow zoom over still images), provenance "ffmpeg_motion_graphics", `ai_video: false`.
    It is not AI-generated video;
  * with a voice, sentence timing is MEASURED from the audio Piper really produced; without a voice, timing is an ESTIMATE
    from text length and is labelled "estimated";
  * nothing is published from here. Every output starts as "pending" review.
"""
from __future__ import annotations

import asyncio
import os
import re
import shutil
import statistics
import time
import uuid
import wave
from pathlib import Path

import psutil
from sqlalchemy import select
from sqlalchemy.orm import Session

from .oshelp import NO_WINDOW, kill_tree
from .db import ContentAssetRow, ContentJobRow

OUTPUTS = {"9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350), "16:9": (1920, 1080)}
FPS = 30
PAUSE_S = 0.3
MAX_IMAGES = 8
MAX_SENTENCES = 40
MAX_SENTENCE_CHARS = 400
MAX_NARRATION_CHARS = 3000
MAX_VIDEO_SECONDS = 90.0  # Instagram Reels / YouTube Shorts class length
MAX_VIDEO_BYTES = 200 * 1024 * 1024
EST_CHARS_PER_SECOND = 14.0  # only used when there is no voice; labelled "estimated"
PIPER_TIMEOUT_S = 180
FFMPEG_TIMEOUT_S = 1800
_SAFE_ENV = ("PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "FONTCONFIG_PATH", "FONTCONFIG_FILE", "SYSTEMROOT")


def split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?…])\s+|\n+", text.replace("\r", ""))
    return [re.sub(r"\s+", " ", p).strip() for p in parts if p and p.strip()]


def check_piper_cmd(cmd) -> list[str]:
    """The TTS command is configuration that gets executed, so it is restricted to Piper itself."""
    if not isinstance(cmd, list) or not cmd or not all(isinstance(x, str) and x and len(x) < 500 for x in cmd) or len(cmd) > 20:
        raise ValueError("piper_cmd must be a list of strings, e.g. [\"piper\", \"--model\", \"{model}\", \"--output_file\", \"{out}\"]")
    base = os.path.basename(cmd[0]).lower()
    if re.fullmatch(r"piper(-tts)?(\.exe)?", base):
        pass
    elif re.fullmatch(r"python[0-9.]*(\.exe)?", base) and cmd[1:3] == ["-m", "piper"]:
        pass
    else:
        raise ValueError("piper_cmd must start with piper, piper-tts or python -m piper")
    joined = "\0".join(cmd)
    if "{out}" not in joined or "{model}" not in joined:
        raise ValueError("piper_cmd must contain the {model} and {out} placeholders; the text is sent on stdin")
    return cmd


def check_ffmpeg_bin(p: str) -> str:
    if not re.fullmatch(r"ffmpeg(\.exe)?", os.path.basename(str(p)).lower()):
        raise ValueError("ffmpeg_bin must be ffmpeg (a name on PATH or an absolute path)")
    return str(p)[:500]


def srt_time(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def clean_cue(s: str) -> str:
    return re.sub(r"[{}<>\\]", "", s).strip()  # no markup/override tags can reach the subtitle renderer


def build_srt(cues: list[tuple[float, float, str]]) -> str:
    return "\n".join(f"{i}\n{srt_time(a)} --> {srt_time(b)}\n{clean_cue(t)}\n" for i, (a, b, t) in enumerate(cues, 1))


def wav_info(p: Path) -> tuple[tuple[int, int, int], bytes]:
    with wave.open(str(p), "rb") as w:
        return (w.getnchannels(), w.getsampwidth(), w.getframerate()), w.readframes(w.getnframes())


class VideoMixin:
    """Mixed into Content (uses its config, media dir, engine, GPU lock, audit and event helpers)."""

    # ------------------------------------------------------------------ tool discovery
    def _env(self) -> dict:
        return {k: os.environ[k] for k in _SAFE_ENV if k in os.environ}  # never hand the access token or API keys to a child process

    def _ffmpeg(self) -> str | None:
        return shutil.which(self.config()["ffmpeg_bin"])

    def _piper_ready(self, cfg: dict) -> str | None:
        """None if narration can run, otherwise the reason it cannot."""
        if not cfg.get("piper_cmd"):
            return "Piper is not configured (Content → Settings → voice)"
        if not shutil.which(cfg["piper_cmd"][0]):
            return f"Piper command not found: {cfg['piper_cmd'][0]}"
        m = cfg.get("piper_model")
        if not m or not str(m).endswith(".onnx") or not Path(m).is_file():
            return "Piper voice model (.onnx file) is not set or does not exist"
        return None

    async def _tools_status(self) -> dict:
        cfg = self.config()
        ff = self._ffmpeg()
        out = dict(ffmpeg=dict(found=bool(ff), version=None, subtitles_filter=False, zoompan_filter=False, subtitles_mode=None, error=None),
                   tts=dict(ready=False, reason=self._piper_ready(cfg), model=cfg.get("piper_model")))
        if ff:
            try:
                rc, o = await self._run([ff, "-hide_banner", "-version"], timeout=15)
                out["ffmpeg"]["version"] = o.splitlines()[0][:120] if o else None
                rc, o = await self._run([ff, "-hide_banner", "-filters"], timeout=15, keep=200000)
                out["ffmpeg"]["subtitles_filter"] = bool(re.search(r"\bsubtitles\b", o))  # burn-in needs an ffmpeg built with libass
                out["ffmpeg"]["zoompan_filter"] = bool(re.search(r"\bzoompan\b", o))
                out["ffmpeg"]["subtitles_mode"] = "burned_in" if out["ffmpeg"]["subtitles_filter"] else "soft_track"
            except (RuntimeError, OSError) as e:
                out["ffmpeg"]["error"] = str(e)[:200]
        else:
            out["ffmpeg"]["error"] = "ffmpeg not found on PATH"
        if out["tts"]["reason"] is None:  # the files exist; does the command actually start? (catches "python3 -m piper" without piper installed)
            cmd = cfg["piper_cmd"]
            probe = (cmd[:3] if re.fullmatch(r"python[0-9.]*(\.exe)?", os.path.basename(cmd[0]).lower()) else cmd[:1]) + ["--help"]
            try:
                rc, o = await self._run(probe, timeout=60)
                if rc != 0:
                    out["tts"]["reason"] = f"Piper command does not start (exit {rc}): {o.strip().splitlines()[-1][:200] if o.strip() else 'no output'}"
            except (RuntimeError, OSError) as e:
                out["tts"]["reason"] = f"Piper command does not start: {e}"[:300]
        out["tts"]["ready"] = out["tts"]["reason"] is None
        return out

    async def _run(self, argv: list[str], *, stdin: bytes | None = None, cwd: Path | None = None, timeout: float = 60, keep: int = 3000) -> tuple[int, str]:
        """Run a child process without a shell. Returns (rc, combined output tail). Kills it on timeout or cancellation."""
        p = await asyncio.create_subprocess_exec(*argv, stdin=asyncio.subprocess.PIPE if stdin is not None else asyncio.subprocess.DEVNULL,
                                                 stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, cwd=cwd, env=self._env(),
                                                 start_new_session=os.name != "nt", **NO_WINDOW)
        try:
            out, _ = await asyncio.wait_for(p.communicate(stdin), timeout)
        except asyncio.TimeoutError:
            kill_tree(p)
            await p.wait()
            raise RuntimeError(f"{os.path.basename(argv[0])} timed out after {int(timeout)}s")
        except BaseException:  # includes CancelledError: never leave an encoder running after a cancel
            if p.returncode is None:
                kill_tree(p)
                await p.wait()
            raise
        return p.returncode, out.decode("utf-8", "replace")[-keep:]

    # ------------------------------------------------------------------ request
    def request_video(self, tid: str, asset_ids: list[str], narration: str, voice: bool = True, aspect: str = "9:16", quality: str = "preview") -> dict:
        self.get_task(tid)
        cfg = self.config()
        if aspect not in OUTPUTS:
            raise ValueError(f"aspect must be one of {sorted(OUTPUTS)}")
        if quality not in ("preview", "final"):
            raise ValueError("quality must be preview or final")
        if not isinstance(asset_ids, list) or not 1 <= len(asset_ids) <= MAX_IMAGES or len(set(asset_ids)) != len(asset_ids):
            raise ValueError(f"choose 1..{MAX_IMAGES} different approved images")
        if len(narration) > MAX_NARRATION_CHARS:
            raise ValueError(f"narration is longer than {MAX_NARRATION_CHARS} characters")
        sents = split_sentences(narration)
        if not sents:
            raise ValueError("narration is empty")
        if len(sents) > MAX_SENTENCES or any(len(s) > MAX_SENTENCE_CHARS for s in sents):
            raise ValueError(f"narration must be at most {MAX_SENTENCES} sentences of {MAX_SENTENCE_CHARS} characters; split long sentences")
        if len(sents) < len(asset_ids):
            raise ValueError("need at least as many sentences as images (each image is shown while its sentences are spoken)")
        with Session(self.svc.engine) as s:
            for a in asset_ids:
                r = s.get(ContentAssetRow, a)
                if r is None or r.task_id != tid or r.kind != "image":
                    raise ValueError(f"{a} is not an image of this content task")
                if r.review != "approved":
                    raise ValueError(f"image {a} is {r.review}: only approved images go into a video")
        if not self._ffmpeg():
            raise ValueError("ffmpeg was not found: install it (macOS: brew install ffmpeg) or set ffmpeg_bin")
        if voice:
            why = self._piper_ready(cfg)
            if why:
                raise ValueError(f"voice requested but {why}. Fix Piper in Settings, or render without a voice")
        elif sum(len(x) for x in sents) / EST_CHARS_PER_SECOND > MAX_VIDEO_SECONDS:
            raise ValueError(f"estimated length exceeds {int(MAX_VIDEO_SECONDS)} s")
        jid = uuid.uuid4().hex[:12]
        params = dict(asset_ids=asset_ids, narration=narration.strip(), sentences=len(sents), voice=bool(voice), aspect=aspect, quality=quality,
                      width=OUTPUTS[aspect][0] // (2 if quality == "preview" else 1) // 2 * 2, height=OUTPUTS[aspect][1] // (2 if quality == "preview" else 1) // 2 * 2)
        with Session(self.svc.engine) as s:
            s.add(ContentJobRow(id=jid, task_id=tid, kind="video", status="queued", params=params, model="piper" if voice else "none", created=time.time(), usage={}))
            s.commit()
        self.svc.audit.record("user", "content.video.request", jid, detail={"task": tid, "images": len(asset_ids), "voice": bool(voice), "quality": quality})
        self._emit(jid)
        self._launch(jid)
        return self.job(jid)

    # ------------------------------------------------------------------ render
    async def _synthesize(self, cfg: dict, sents: list[str], work: Path) -> tuple[list[float], Path]:
        """One Piper call per sentence, so every sentence duration is measured from real audio. Returns durations and the joined wav."""
        cmd = cfg["piper_cmd"]
        fmt = None
        chunks: list[bytes] = []
        durs: list[float] = []
        for i, text in enumerate(sents):
            out = work / f"s{i}.wav"
            argv = [a.replace("{model}", cfg["piper_model"]).replace("{out}", str(out)) for a in cmd]
            rc, log = await self._run(argv, stdin=text.encode(), cwd=work, timeout=PIPER_TIMEOUT_S)
            if rc != 0 or not out.is_file():
                raise RuntimeError(f"Piper failed on sentence {i + 1} (exit {rc}): {log[-300:].strip()}")
            try:
                f, frames = wav_info(out)
            except (wave.Error, EOFError) as e:
                raise RuntimeError(f"Piper produced an unreadable wav for sentence {i + 1}: {e}")
            if not frames:
                raise RuntimeError(f"Piper produced no audio for sentence {i + 1}")
            if fmt is None:
                fmt = f
            elif f != fmt:
                raise RuntimeError("Piper produced wavs with different formats; cannot join them")
            ch, sw, rate = fmt
            pause = b"\x00" * (int(PAUSE_S * rate) * ch * sw)
            chunks += [frames, pause]
            durs.append(len(frames) / (ch * sw * rate) + PAUSE_S)
        joined = work / "narration.wav"
        with wave.open(str(joined), "wb") as w:
            w.setnchannels(fmt[0]); w.setsampwidth(fmt[1]); w.setframerate(fmt[2])
            w.writeframes(b"".join(chunks))
        return durs, joined

    async def _render(self, jid: str, p: dict, tid: str, cfg: dict) -> tuple[str, dict]:
        ff = self._ffmpeg()
        sents = split_sentences(p["narration"])
        n_img = len(p["asset_ids"])
        work = self.media / ".work" / jid
        work.mkdir(parents=True, exist_ok=True, mode=0o700)
        t0 = time.time()
        try:
            for i, a in enumerate(p["asset_ids"]):
                src, _ = self.asset_path(a)
                shutil.copyfile(src, work / f"img{i}.png")
            if p["voice"]:
                durs, wav = await self._synthesize(cfg, sents, work)
                timing = "measured"
            else:
                durs, wav, timing = [max(1.5, len(s) / EST_CHARS_PER_SECOND) + PAUSE_S for s in sents], None, "estimated"
            tts_s = time.time() - t0
            total = sum(durs)
            if total > MAX_VIDEO_SECONDS:
                raise RuntimeError(f"the video would be {total:.0f} s long; the limit is {int(MAX_VIDEO_SECONDS)} s. Shorten the narration")
            # subtitles: one cue per sentence, ending before the pause
            cues, t = [], 0.0
            for d, text in zip(durs, sents):
                cues.append((t, t + d - PAUSE_S, text))
                t += d
            (work / "subs.srt").write_text(build_srt(cues), encoding="utf-8")
            # contiguous groups of sentences per image; the image stays while its sentences play
            W, H = p["width"], p["height"]
            lines = []
            f0 = time.time()
            for i in range(n_img):
                lo, hi = i * len(sents) // n_img, (i + 1) * len(sents) // n_img
                frames = max(FPS, round(sum(durs[lo:hi]) * FPS))
                z = f"1+0.15*on/{frames}" if i % 2 == 0 else f"1.15-0.15*on/{frames}"
                vf = (f"scale={W * 2}:{H * 2}:force_original_aspect_ratio=increase,crop={W * 2}:{H * 2},"
                      f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS},format=yuv420p")
                rc, log = await self._run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", f"img{i}.png", "-vf", vf, "-frames:v", str(frames),
                                           "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", f"clip{i}.mp4"], cwd=work, timeout=FFMPEG_TIMEOUT_S)
                if rc != 0:
                    raise RuntimeError(f"ffmpeg failed on scene {i + 1}: {log[-400:].strip()}")
                lines.append(f"file 'clip{i}.mp4'")
            (work / "list.txt").write_text("\n".join(lines) + "\n")
            mv = 70 if p["aspect"] == "9:16" else 20  # keep captions above the platform UI on vertical video
            style = f"FontSize=14,Outline=2,Shadow=0,Alignment=2,MarginV={mv},PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,BorderStyle=1"
            _, flt = await self._run([ff, "-hide_banner", "-filters"], timeout=15, keep=200000)
            burn = bool(re.search(r"\bsubtitles\b", flt))  # without libass the captions go in as a selectable mov_text track instead (stated in meta)
            argv = [ff, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "list.txt"]
            if wav:
                argv += ["-i", "narration.wav"]
            if burn:
                argv += ["-vf", f"subtitles=subs.srt:force_style='{style}'"]
            else:
                argv += ["-i", "subs.srt", "-map", "0:v:0"] + (["-map", "1:a:0"] if wav else []) + ["-map", f"{2 if wav else 1}:s:0", "-c:s", "mov_text"]
            argv += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS)]
            argv += ["-c:a", "aac", "-b:a", "160k"] if wav else ["-an"]
            argv += ["-movflags", "+faststart", "out.mp4"]
            rc, log = await self._run(argv, cwd=work, timeout=FFMPEG_TIMEOUT_S)
            if rc != 0:
                raise RuntimeError(f"ffmpeg failed while assembling: {log[-400:].strip()}")
            ff_s = time.time() - f0
            out = work / "out.mp4"
            size = out.stat().st_size if out.is_file() else 0
            with out.open("rb") as fh:
                head = fh.read(12)
            if size < 1000 or head[4:8] != b"ftyp" or size > MAX_VIDEO_BYTES:
                raise RuntimeError("ffmpeg output is not a valid mp4 within the size limit; discarded")
            _, o = await self._run([ff, "-hide_banner", "-i", "out.mp4"], cwd=work, timeout=30)
            m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", o)
            video_s = int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else None
            # store results
            d = self.media / tid
            d.mkdir(parents=True, exist_ok=True, mode=0o700)
            vid, sid = uuid.uuid4().hex[:12], uuid.uuid4().hex[:12]
            shutil.copyfile(out, d / f"{vid}.mp4")
            shutil.copyfile(work / "subs.srt", d / f"{sid}.srt")
            base = dict(job_id=jid, source_assets=p["asset_ids"], timing=timing)
            rows = [ContentAssetRow(id=vid, task_id=tid, kind="video", path=f"{tid}/{vid}.mp4", mime="video/mp4", bytes=size, created=time.time(),
                                    meta=dict(base, provenance="ffmpeg_motion_graphics", ai_video=False, motion="ken_burns_zoompan_on_still_images", width=W, height=H,
                                              fps=FPS, seconds=video_s, voice="piper" if wav else "none", subtitles="burned_in" if burn else "soft_track", aspect=p["aspect"], quality=p["quality"],
                                              note="Still images with FFmpeg zoom. This is NOT AI-generated video."), review="pending"),
                    ContentAssetRow(id=sid, task_id=tid, kind="subtitles", path=f"{tid}/{sid}.srt", mime="text/plain", bytes=(d / f"{sid}.srt").stat().st_size, created=time.time(),
                                    meta=dict(base, provenance="derived_from_script", cues=len(cues), video_asset=vid), review="pending")]
            if wav:
                aid = uuid.uuid4().hex[:12]
                shutil.copyfile(wav, d / f"{aid}.wav")
                rows.append(ContentAssetRow(id=aid, task_id=tid, kind="audio", path=f"{tid}/{aid}.wav", mime="audio/wav", bytes=(d / f"{aid}.wav").stat().st_size, created=time.time(),
                                            meta=dict(base, provenance="tts_piper", model=os.path.basename(cfg["piper_model"]), video_asset=vid), review="pending"))
            with Session(self.svc.engine) as s:
                s.add_all(rows)
                s.commit()
            self.svc.audit.record("content", "content.video.done", vid, detail={"job": jid, "bytes": size, "voice": bool(wav), "timing": timing})
            return vid, dict(tts_seconds=round(tts_s, 2), ffmpeg_seconds=round(ff_s, 2), video_seconds=video_s, bytes=size, timing=timing)
        finally:
            shutil.rmtree(work, ignore_errors=True)

    def _video_usage(self) -> dict:
        with Session(self.svc.engine) as s:
            done = [r for r in s.scalars(select(ContentJobRow).where(ContentJobRow.status == "done", ContentJobRow.kind == "video"))]
        durs = [r.usage.get("duration_s", 0) for r in done if r.usage]
        return dict(video_jobs_done=len(done), median_video_render_seconds=round(statistics.median(durs), 2) if durs else None,
                    video_seconds_produced=round(sum((r.usage.get("video_seconds") or 0) for r in done), 1))

    def _ram(self) -> int:
        return psutil.virtual_memory().used
