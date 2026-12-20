#!/usr/bin/env bash
# Runs the backend test suite against a real PostgreSQL (docker compose). Prints PASS/FAIL honestly.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PG_PASSWORD:?export PG_PASSWORD first}"
export PG_USER="${PG_USER:-agentspace}"
docker compose -f infrastructure/docker/docker-compose.yml up -d --wait postgres
export TEST_DATABASE_URL="postgresql+psycopg://$PG_USER:$PG_PASSWORD@127.0.0.1:5432/agentspace"
cd apps/backend
python -m pip install -q -r requirements.txt "psycopg[binary]"
python -m pytest -q
