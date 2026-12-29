#!/usr/bin/env bash
# Production-style single process: builds the UI once, serves it + the API on 127.0.0.1:8787.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f apps/frontend/dist/index.html ] || (cd apps/frontend && pnpm install && pnpm build)
PORT="${AGENT_SPACE_PORT:-8787}"
if curl -fs -m 2 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then  # a second backend on the same database would mark the first one's running tasks as failed
  echo "Agent Space zaten çalışıyor: http://127.0.0.1:$PORT"; exit 0
fi
cd apps/backend
PY=python3
for v in "${AGENT_SPACE_VENV:-$HOME/.agent-space/venv}" .venv; do [ -x "$v/bin/python" ] && { PY="$v/bin/python"; break; }; done  # venv made by setup-mac.sh (kept outside iCloud-synced folders)
exec "$PY" -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port "$PORT"
