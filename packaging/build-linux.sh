#!/usr/bin/env bash
# Builds release/Agent-Space-Linux.sh: a self-extracting installer (no root needed) for glibc Linux on the build machine's
# architecture (x86_64 or aarch64; the installer refuses the other one).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
PY="${PYTHON:-python3}"; VENV="${BUILD_VENV:-$ROOT/.build-venv}"
[ -x "$VENV/bin/python" ] || "$PY" -m venv "$VENV"
"$VENV/bin/pip" install -q -r apps/backend/requirements.txt "pyinstaller>=6.16"
(cd apps/frontend && pnpm install --frozen-lockfile && pnpm build && node render/pack.mjs)
"$VENV/bin/python" packaging/fetch_ant.py
"$VENV/bin/pyinstaller" --noconfirm --clean --distpath build/dist --workpath build/work packaging/agent-space.spec
mkdir -p release
tar -C build/dist -czf build/payload.tgz agent-space
ARCH=$(uname -m); [ "$ARCH" = "arm64" ] && ARCH=aarch64
{ sed "s/@ARCH@/$ARCH/" packaging/linux-installer-head.sh; cat build/payload.tgz; } > release/Agent-Space-Linux.sh
chmod +x release/Agent-Space-Linux.sh
echo "OK: release/Agent-Space-Linux.sh"
