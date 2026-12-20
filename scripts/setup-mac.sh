#!/usr/bin/env bash
# Agent Space + Content Studio M2 setup check for macOS. Non-destructive: it never deletes anything, never resets the database,
# never touches your data folder except to MERGE the Piper settings into ~/.agent-space/content.json (a backup is kept).
#
#   scripts/setup-mac.sh --check-only         only look: installs and changes nothing
#   scripts/setup-mac.sh --with-piper         also install piper-tts (not needed for the base app)
#   scripts/setup-mac.sh                      check everything, install the project's own free dependencies (venv, pip, pnpm)
#   scripts/setup-mac.sh --install-ffmpeg     also run `brew install ffmpeg` if ffmpeg is missing
#   scripts/setup-mac.sh --download-voice tr_TR-dfki-medium
#                                             download that Piper voice AFTER you accepted its licence (see the notice it prints)
set -uo pipefail
cd "$(dirname "$0")/.."
VENV="${AGENT_SPACE_VENV:-$HOME/.agent-space/venv}"  # outside Documents/Desktop: iCloud can evict files there and Python then stalls reading them
ROOT="$PWD"; HOME_DIR="${AGENT_SPACE_HOME:-$HOME/.agent-space}"
INSTALL_FFMPEG=0; VOICE=""; CHECK_ONLY=0; WITH_PIPER=0
while [ $# -gt 0 ]; do case "$1" in --install-ffmpeg) INSTALL_FFMPEG=1;; --check-only) CHECK_ONLY=1;; --with-piper) WITH_PIPER=1;; --download-voice) VOICE="${2:-}"; shift;; *) echo "unknown option $1"; exit 2;; esac; shift; done
ok(){ echo "  OK   $*"; }; warn(){ echo "  WARN $*"; }; bad(){ echo "  FAIL $*"; FAILED=1; }; FAILED=0
echo "== tools"
PY=$(command -v python3 || true); [ -n "$PY" ] && "$PY" -c 'import sys;sys.exit(0 if sys.version_info>=(3,10) else 1)' && ok "python3 $("$PY" --version 2>&1)" || bad "python3 >= 3.10 needed (brew install python)"
command -v node >/dev/null && ok "node $(node --version)" || bad "node missing (brew install node)"
command -v pnpm >/dev/null && ok "pnpm $(pnpm --version)" || bad "pnpm missing (corepack enable, or npm i -g pnpm)"
if ! command -v ffmpeg >/dev/null && [ "$INSTALL_FFMPEG" = 1 ]; then command -v brew >/dev/null && brew install ffmpeg || warn "brew not found"; fi
if command -v ffmpeg >/dev/null; then ok "$(ffmpeg -version | head -1)"
  F=$(ffmpeg -hide_banner -filters 2>/dev/null); for f in subtitles zoompan; do echo "$F" | grep -qE " $f " && ok "ffmpeg filter $f" || warn "ffmpeg lacks filter $f: only the Content Studio video feature needs it (libass build); the base app does not"; done
else warn "ffmpeg missing: only Content Studio video needs it ('brew install ffmpeg' or --install-ffmpeg)"; fi
command -v ffprobe >/dev/null && ok ffprobe || warn "ffprobe missing (verify-video.py skips the stream check)"
echo "== optional services (the app does not require them: SQLite is the default, Redis is not used at all)"
command -v docker >/dev/null && ok "docker present (only needed for the optional PostgreSQL compose file)" || warn "docker not installed (fine)"
command -v psql >/dev/null && ok "psql present" || warn "no local PostgreSQL client (fine)"
command -v redis-server >/dev/null && warn "redis installed but Agent Space does not use Redis" || ok "Redis not needed"
[ "$FAILED" = 1 ] && { echo "Fix the FAIL lines above, then re-run."; exit 1; }
[ "$CHECK_ONLY" = 1 ] && { echo "check-only: nothing was installed or changed."; exit 0; }
echo "== backend environment"
cd apps/backend
[ -x "$VENV/bin/python" ] || { mkdir -p "$(dirname "$VENV")"; "$PY" -m venv "$VENV"; }
"$VENV/bin/pip" install -q -r requirements.txt && ok "backend requirements" || bad "pip install requirements failed"
if [ "$WITH_PIPER" = 1 ] || [ -n "$VOICE" ]; then
  "$VENV/bin/pip" install -q piper-tts && ok "piper-tts in .venv" || bad "pip install piper-tts failed"
  "$VENV/bin/python" -m piper --help >/dev/null 2>&1 && ok "python -m piper starts" || bad "python -m piper does not start"
fi
cd ../frontend
[ -d node_modules ] || pnpm install
[ -f dist/index.html ] || pnpm build
[ -f dist/index.html ] && ok "frontend built" || bad "frontend build failed"
cd "$ROOT"
if [ -n "$VOICE" ]; then
  echo "== voice $VOICE"
  case "$VOICE" in tr_TR-dfki-*) cat <<'LIC'
  LICENCE NOTICE: the Piper model card for tr_TR-dfki lists its training dataset (marytts/dfki-ot-data) under
  CC BY-NC-SA 4.0 = NON-COMMERCIAL, attribution, share-alike. Do not use it for monetised or business content without legal advice.
  Read the current card yourself: https://huggingface.co/rhasspy/piper-voices (tr/tr_TR/dfki/medium/MODEL_CARD).
LIC
  ;; esac
  mkdir -p "$HOME_DIR/voices" && "$VENV/bin/python" -m piper.download_voices --download-dir "$HOME_DIR/voices" "$VOICE" && ok "voice downloaded to $HOME_DIR/voices" || bad "voice download failed"
fi
M=$(ls "$HOME_DIR"/voices/*.onnx 2>/dev/null | head -1 || true)
if [ -n "$M" ]; then
  mkdir -p "$HOME_DIR"; [ -f "$HOME_DIR/content.json" ] && cp "$HOME_DIR/content.json" "$HOME_DIR/content.json.bak"
  VENVPY="$VENV/bin/python" MODEL="$M" CJ="$HOME_DIR/content.json" "$PY" - <<'PYEOF'
import json, os, pathlib
p = pathlib.Path(os.environ["CJ"]); c = json.loads(p.read_text()) if p.is_file() else {}
c.update(piper_cmd=[os.environ["VENVPY"], "-m", "piper", "-m", "{model}", "-f", "{out}"], piper_model=os.environ["MODEL"])
p.write_text(json.dumps(c, indent=1)); os.chmod(p, 0o600)
PYEOF
  ok "Piper settings merged into $HOME_DIR/content.json (model $M)"
else warn "no voice found in $HOME_DIR/voices yet: re-run with --download-voice <name>"; fi
echo "== next"; echo "  1. scripts/start.sh            (first start creates $HOME_DIR/token, mode 600)"; echo "  2. open http://127.0.0.1:8787, paste the token; Content -> Settings: pick the ComfyUI checkpoint"; echo "  3. python3 scripts/verify-video.py"
