# Agent Space backend. Build context: repository root (see infrastructure/docker/docker-compose.yml).
# NOT built or run in the authoring sandbox (no Docker daemon there) - verify with `docker compose build`.
FROM node:22-slim AS web
WORKDIR /w
RUN corepack enable
COPY apps/frontend/package.json apps/frontend/pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile || pnpm install
COPY apps/frontend/ ./
RUN pnpm build

FROM python:3.13-slim
RUN useradd --create-home --uid 10001 agentspace \
 && apt-get update && apt-get install -y --no-install-recommends git openssh-client && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/agent-space
COPY apps/backend/requirements.txt ./apps/backend/requirements.txt
RUN pip install --no-cache-dir -r apps/backend/requirements.txt "psycopg[binary]"
COPY apps/backend/ ./apps/backend/
COPY --from=web /w/dist ./apps/frontend/dist
USER agentspace
ENV AGENT_SPACE_HOME=/home/agentspace/.agent-space AGENT_SPACE_PORT=8787 PYTHONUNBUFFERED=1
WORKDIR /srv/agent-space/apps/backend
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request,sys;urllib.request.urlopen('http://127.0.0.1:8787/api/health',timeout=2)" || exit 1
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8787"]
