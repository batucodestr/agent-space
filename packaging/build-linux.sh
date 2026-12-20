#!/usr/bin/env bash
# Builds release/Agent-Space-Linux.sh: a self-extracting installer (no root needed) for x86_64 glibc Linux.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
PY="${PYTHON:-python3}"; VENV="${BUILD_VENV:-$ROOT/.build-venv}"
[ -x "$VENV/bin/python" ] || "$PY" -m venv "$VENV"
"$VENV/bin/pip" install -q -r apps/backend/requirements.txt "pyinstaller>=6.16"
(cd apps/frontend && pnpm install --frozen-lockfile && pnpm build)
"$VENV/bin/pyinstaller" --noconfirm --clean --distpath build/dist --workpath build/work packaging/agent-space.spec
mkdir -p release
tar -C build/dist -czf build/payload.tgz agent-space
cat packaging/linux-installer-head.sh build/payload.tgz > release/Agent-Space-Linux.sh
chmod +x release/Agent-Space-Linux.sh
echo "OK: release/Agent-Space-Linux.sh"
