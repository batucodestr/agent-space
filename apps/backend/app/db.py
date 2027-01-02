from __future__ import annotations

from sqlalchemy import JSON, Float, Integer, String, Text, create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class RootRow(Base):
    __tablename__ = "allowed_roots"
    path: Mapped[str] = mapped_column(String, primary_key=True)
    level: Mapped[int] = mapped_column(Integer)  # max level granted inside this root (1..3)


class ProjectRow(Base):
    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    path: Mapped[str] = mapped_column(String, index=True)
    server_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)  # None = local project
    agent_ids: Mapped[list] = mapped_column(JSON, default=list)
    config: Mapped[dict] = mapped_column(JSON, default=dict)  # test/dev/deploy commands etc.
    created: Mapped[float] = mapped_column(Float)


class AuditRow(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[float] = mapped_column(Float)
    actor: Mapped[str] = mapped_column(String)
    action: Mapped[str] = mapped_column(String)
    target: Mapped[str] = mapped_column(Text)
    outcome: Mapped[str] = mapped_column(String)
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    prev_hash: Mapped[str] = mapped_column(String, default="")
    hash: Mapped[str] = mapped_column(String, default="")


class ApprovalRow(Base):
    __tablename__ = "approvals"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    ts: Mapped[float] = mapped_column(Float)
    actor: Mapped[str] = mapped_column(String)
    kind: Mapped[str] = mapped_column(String)
    command: Mapped[str] = mapped_column(Text)
    cwd: Mapped[str] = mapped_column(Text)
    reasons: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String)  # pending | approved | rejected
    resolved_ts: Mapped[float | None] = mapped_column(Float, nullable=True)
    run_id: Mapped[str | None] = mapped_column(String, nullable=True)


class ChangeRow(Base):
    __tablename__ = "file_changes"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    ts: Mapped[float] = mapped_column(Float)
    path: Mapped[str] = mapped_column(Text)
    actor: Mapped[str] = mapped_column(String)
    before_sha: Mapped[str] = mapped_column(String)
    new_content: Mapped[str] = mapped_column(Text)
    diff: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String)  # pending | applied | rejected


def make_engine(url: str) -> Engine:
    kw = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {}
    return create_engine(url, **kw)


class SecretRow(Base):
    __tablename__ = "secrets"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    ciphertext: Mapped[str] = mapped_column(Text)


class ServerRow(Base):
    __tablename__ = "servers"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True)
    host: Mapped[str] = mapped_column(String)
    port: Mapped[int] = mapped_column(Integer, default=22)
    username: Mapped[str] = mapped_column(String)
    auth_type: Mapped[str] = mapped_column(String)  # password | key | agent
    key_path: Mapped[str | None] = mapped_column(String, nullable=True)
    secret_id: Mapped[str | None] = mapped_column(String, nullable=True)
    pinned_fp: Mapped[str | None] = mapped_column(String, nullable=True)
    max_level: Mapped[int] = mapped_column(Integer, default=1)  # server-level cap on every remote root (1..3)
    allow_root: Mapped[bool] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String, default="unknown")  # unknown | online | offline | error
    last_check: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    info: Mapped[dict] = mapped_column(JSON, default=dict)
    created: Mapped[float] = mapped_column(Float)


class RemoteRootRow(Base):
    __tablename__ = "remote_roots"
    server_id: Mapped[str] = mapped_column(String, primary_key=True)
    path: Mapped[str] = mapped_column(String, primary_key=True)
    level: Mapped[int] = mapped_column(Integer)


class AgentRuntimeRow(Base):
    __tablename__ = "agent_runtimes"
    agent_id: Mapped[str] = mapped_column(String, primary_key=True)
    provider: Mapped[str] = mapped_column(String)  # anthropic | openai_compat | cli
    config: Mapped[dict] = mapped_column(JSON)  # no secrets in here
    secret_id: Mapped[str | None] = mapped_column(String, nullable=True)
    verified: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)


class TaskRow(Base):
    __tablename__ = "tasks"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    agent_id: Mapped[str] = mapped_column(String, index=True)
    project_id: Mapped[str | None] = mapped_column(String, nullable=True)
    prompt: Mapped[str] = mapped_column(Text)
    title: Mapped[str | None] = mapped_column(String, nullable=True)
    parent_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    created_by: Mapped[str] = mapped_column(String, default="user")
    status: Mapped[str] = mapped_column(String)  # queued | running | done | failed | cancelled
    result: Mapped[str | None] = mapped_column(Text, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    steps: Mapped[list] = mapped_column(JSON, default=list)
    created: Mapped[float] = mapped_column(Float)
    finished: Mapped[float | None] = mapped_column(Float, nullable=True)


class MessageRow(Base):
    __tablename__ = "agent_messages"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    ts: Mapped[float] = mapped_column(Float, index=True)
    sender: Mapped[str] = mapped_column(String)  # "user" or an agent id
    recipient: Mapped[str] = mapped_column(String, index=True)
    text: Mapped[str] = mapped_column(Text)
    task_id: Mapped[str | None] = mapped_column(String, nullable=True)
    read: Mapped[int] = mapped_column(Integer, default=0)


class AgentRow(Base):
    """Persists what a human decided about agents: custom agents and permission levels. Status/runtime state is never persisted here."""
    __tablename__ = "agents"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    data: Mapped[dict] = mapped_column(JSON)
    custom: Mapped[int] = mapped_column(Integer, default=0)


class ContentTaskRow(Base):
    __tablename__ = "content_tasks"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str] = mapped_column(String)
    topic: Mapped[str] = mapped_column(Text, default="")
    format: Mapped[str] = mapped_column(String, default="reel")
    language: Mapped[str] = mapped_column(String, default="Turkish")
    script: Mapped[str] = mapped_column(Text, default="")  # the human-editable script; written by the human or copied from a finished agent task
    script_task_id: Mapped[str | None] = mapped_column(String, nullable=True)  # the agent task that is drafting/drafted it
    script_synced: Mapped[int] = mapped_column(Integer, default=0)  # 1 once that task's result was copied into `script`
    created: Mapped[float] = mapped_column(Float)
    updated: Mapped[float] = mapped_column(Float)


class ContentJobRow(Base):
    __tablename__ = "content_jobs"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    task_id: Mapped[str] = mapped_column(String, index=True)
    kind: Mapped[str] = mapped_column(String)  # "image" (M1)
    status: Mapped[str] = mapped_column(String)  # queued | running | done | failed | cancelled
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    asset_id: Mapped[str | None] = mapped_column(String, nullable=True)
    model: Mapped[str | None] = mapped_column(String, nullable=True)
    created: Mapped[float] = mapped_column(Float)
    started: Mapped[float | None] = mapped_column(Float, nullable=True)
    finished: Mapped[float | None] = mapped_column(Float, nullable=True)
    usage: Mapped[dict] = mapped_column(JSON, default=dict)  # measured, never estimated: duration, bytes, host RAM before/after


class ContentAssetRow(Base):
    __tablename__ = "content_assets"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    task_id: Mapped[str] = mapped_column(String, index=True)
    kind: Mapped[str] = mapped_column(String)
    path: Mapped[str] = mapped_column(String)  # relative to the media directory
    mime: Mapped[str] = mapped_column(String)
    bytes: Mapped[int] = mapped_column(Integer)
    meta: Mapped[dict] = mapped_column(JSON, default=dict)  # prompt, seed, model, size, provenance label
    review: Mapped[str] = mapped_column(String, default="pending")  # pending | approved | rejected
    review_note: Mapped[str] = mapped_column(Text, default="")
    created: Mapped[float] = mapped_column(Float)


class AIProviderRow(Base):
    """One row per BYOK provider (openai | gemini | anthropic | openrouter). The key itself is only in the encrypted secret store."""
    __tablename__ = "ai_providers"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    secret_id: Mapped[str | None] = mapped_column(String, nullable=True)
    default_model: Mapped[str | None] = mapped_column(String, nullable=True)
    verified: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_tested: Mapped[float | None] = mapped_column(Float, nullable=True)
    updated: Mapped[float] = mapped_column(Float, default=0.0)


class TaskUsageRow(Base):
    """Which provider/model ran a task and what the provider reported (tokens; cost only if the provider returns it)."""
    __tablename__ = "task_usage"
    task_id: Mapped[str] = mapped_column(String, primary_key=True)
    provider: Mapped[str] = mapped_column(String)
    model: Mapped[str | None] = mapped_column(String, nullable=True)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float | None] = mapped_column(Float, nullable=True)


class IntegrationRow(Base):
    """A connected third-party service (Slack, GitHub, Notion, ...). Tokens live only in the encrypted secret store; `config` holds
    non-secret fields (chat id, base url, default repo) and the agent access policy (off | ask | auto)."""
    __tablename__ = "integrations"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    secret_id: Mapped[str | None] = mapped_column(String, nullable=True)
    config: Mapped[dict] = mapped_column(JSON, default=dict)
    enabled: Mapped[int] = mapped_column(Integer, default=1)
    verified: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_tested: Mapped[float | None] = mapped_column(Float, nullable=True)
    updated: Mapped[float] = mapped_column(Float, default=0.0)


class IntegrationActionRow(Base):
    """An integration action an agent asked for (send a Slack message, open a GitHub issue...). Write actions under the 'ask'
    policy wait here for a human; everything that ran is kept as history."""
    __tablename__ = "integration_actions"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    ts: Mapped[float] = mapped_column(Float)
    integration: Mapped[str] = mapped_column(String)
    action: Mapped[str] = mapped_column(String)
    args: Mapped[dict] = mapped_column(JSON, default=dict)
    actor: Mapped[str] = mapped_column(String)
    task_id: Mapped[str | None] = mapped_column(String, nullable=True)
    status: Mapped[str] = mapped_column(String)  # pending | rejected | done | failed
    result: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_ts: Mapped[float | None] = mapped_column(Float, nullable=True)


class StudioMediaRow(Base):
    """A file in the studio's shared media library (uploads, photo exports, rendered videos, grabbed frames)."""
    __tablename__ = "studio_media"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    kind: Mapped[str] = mapped_column(String)  # image | video | audio
    path: Mapped[str] = mapped_column(String)  # file name inside the studio media directory
    mime: Mapped[str] = mapped_column(String)
    bytes: Mapped[int] = mapped_column(Integer)
    meta: Mapped[dict] = mapped_column(JSON, default=dict)  # width, height, duration, has_audio
    source: Mapped[str] = mapped_column(String, default="upload")  # upload | photo | render | frame
    created: Mapped[float] = mapped_column(Float)


class StudioDocRow(Base):
    """A saved flow, montage or photo project. Photo projects carry pixels, so their body is a file next to the media."""
    __tablename__ = "studio_docs"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    kind: Mapped[str] = mapped_column(String, index=True)  # flow | montage | photo
    name: Mapped[str] = mapped_column(String)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created: Mapped[float] = mapped_column(Float)
    updated: Mapped[float] = mapped_column(Float)
