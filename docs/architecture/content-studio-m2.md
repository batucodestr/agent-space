# Content Studio, milestone 2: voice, subtitles, video

Approved images + narration text → a vertical mp4 with narration (Piper) and burned-in subtitles. **Nothing is published from here.**

## What it is, honestly
- The video is **FFmpeg motion graphics**: a slow zoom over still images. Asset metadata says `provenance: ffmpeg_motion_graphics`, `ai_video: false`. It is not AI-generated video (that would be M3, hardware permitting).
- With a voice: Piper is called once per sentence, so every sentence length is **measured** from the audio it produced; subtitles follow those timings. The narration wav is stored as its own asset so you can listen to it.
- Without a voice: the video is silent and subtitle timing is **estimated** from text length (14 characters/second). The asset says `timing: estimated`.
- Subtitles are a sentence per cue (`.srt` stored as an asset, also burned into the picture).
- Output: H.264 yuv420p, 30 fps, AAC audio (when voiced), `+faststart`. Sizes: 9:16 1080×1920, 1:1 1080×1080, 4:5 1080×1350, 16:9 1920×1080; `preview` = half size. Max 90 s, 8 images, 40 sentences.
- Only **approved** images of the same task can be used. The video, the narration and the subtitles each start as `pending` and go through the same approval queue.
- Images generated in preview size are upscaled in the video; use `final` quality images for a final render.

## Setup (macOS, Apple Silicon)
Quick path: `bash scripts/setup-mac.sh` (checks tools, creates `apps/backend/.venv`, installs requirements and `piper-tts`, builds the UI; `--install-ffmpeg` runs `brew install ffmpeg`; `--download-voice tr_TR-dfki-medium` downloads that voice and merges the Piper settings into `~/.agent-space/content.json`). Then `scripts/start.sh`.

The Piper command shape `python -m piper -m {model} -f {out}` with the text on stdin was verified against piper-tts 1.9.2 (pip) on Linux ARM64 with a real test voice. Turkish quality is still unverified.

**Turkish voice licence:** the model card of `tr_TR-dfki` lists its dataset under CC BY-NC-SA 4.0 (non-commercial). Not for monetised content without legal advice.

**Token:** `~/.agent-space/token` is created by the backend on its first start (mode 600). `verify-*.py` read it (or `AGENT_SPACE_TOKEN`, `--token-file`); start the backend first.

Manual steps:
1. `brew install ffmpeg` (check: `ffmpeg -filters | grep -E "subtitles|zoompan"` must list both).
2. Install Piper (https://github.com/OHF-Voice/piper1-gpl, GPL-3.0; the older rhasspy/piper binary also works with the same command shape) and download a voice (`.onnx` + `.onnx.json`). **Each voice has its own licence, and Turkish voice availability/quality is unverified: check the voice card, and listen before you rely on it.**
3. Content → Settings → Voice and video: one argument per line, for example
   ```
   piper
   --model
   {model}
   --output_file
   {out}
   ```
   (or `python3` / `-m` / `piper` / `-m` / `{model}` / `-f` / `{out}`). The text is sent on stdin. Set the voice model path (`.onnx`). Only a command starting with `piper`, `piper-tts` or `python -m piper` is accepted; no shell is involved.
4. Verify on your machine: `python3 scripts/verify-video.py`, then watch and listen to the file it saves.

## Recovery
- Piper/ffmpeg fail: the job shows the real error (sentence number and Piper's own message, or ffmpeg's last lines); nothing is stored; the scratch folder `~/.agent-space/media/.work/<job>` is removed. Fix the tool and render again; nothing retries automatically.
- Cancel kills the running Piper/ffmpeg process.
- Backend restarted mid-render: the job is marked failed.
- Child processes get a minimal environment (no access token, no API keys).

## Tested here (automatically)
9 backend tests with a **fake Piper** (a stand-in executable that writes real wav files) and the **real ffmpeg 6.1** from the authoring sandbox: video streams/size/pixel format via ffprobe, video length equals measured audio length, subtitles verified burned into the pixels, silent mode, validation, failures, over-length refusal, cancel kills the process, config restrictions. Real Chrome plays the result.

## NOT verified
- Real Piper and any real voice (including Turkish quality and licence), on any machine.
- ffmpeg on your Mac (version, libass fonts: Turkish letters rendered correctly in the sandbox; the Mac font fallback is unchecked).
- Render times on Apple Silicon at `final` quality. The sandbox only measured tiny preview renders.
- Upload/publishing: out of scope by design.
