#!/usr/bin/env bash
# Builds release/Agent-Space-macOS.dmg on a Mac. UNSIGNED unless you set up Developer ID signing yourself (see INSTALL.md).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
PY="${PYTHON:-python3}"; VENV="${BUILD_VENV:-$ROOT/.build-venv}"
[ -x "$VENV/bin/python" ] || "$PY" -m venv "$VENV"
"$VENV/bin/pip" install -q -r apps/backend/requirements.txt "pyinstaller>=6.16"
(cd apps/frontend && pnpm install --frozen-lockfile && pnpm build && node render/pack.mjs)
"$VENV/bin/python" packaging/fetch_ant.py
"$VENV/bin/pyinstaller" --noconfirm --clean --distpath build/dist --workpath build/work packaging/agent-space.spec
mkdir -p release build/dmg && rm -rf build/dmg/* release/Agent-Space-macOS.dmg
cp -R "build/dist/Agent Space.app" build/dmg/ && ln -s /Applications build/dmg/Applications
cp packaging/README-macOS.txt build/dmg/"BENİ OKU.txt"
hdiutil create -volname "Agent Space" -srcfolder build/dmg -ov -format UDZO release/Agent-Space-macOS.dmg
echo "OK: release/Agent-Space-macOS.dmg (imzasız)"
