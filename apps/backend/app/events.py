"""Central event system. Every state change in Agent Space is an Event.

The frontend only renders state derived from these events and from snapshots
of the registries; nothing in the UI is hardcoded activity.
"""
from __future__ import annotations

import asyncio
import time
import uuid
from collections import deque
from typing import Any, Literal

from pydantic import BaseModel, Field

EventType = Literal[
    "agent.created",
    "agent.status",
    "agent.message",
    "task.created",
    "task.progress",
    "task.completed",
    "tool.executed",
    "terminal.output",
    "file.changed",
    "server.metrics",
    "project.event",
    "approval.requested",
    "approval.resolved", "content.job", "content.asset", "integration.action", "autonomy.changed",
]


class Event(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex)
    ts: float = Field(default_factory=time.time)
    type: EventType
    source: str = "system"
    agent_id: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class EventBus:
    def __init__(self, history: int = 500) -> None:
        self._subs: set[asyncio.Queue[Event]] = set()
        self._history: deque[Event] = deque(maxlen=history)

    def subscribe(self) -> asyncio.Queue[Event | None]:
        q: asyncio.Queue[Event | None] = asyncio.Queue(maxsize=1000)
        self._subs.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue[Event | None]) -> None:
        self._subs.discard(q)

    def publish(self, event: Event) -> Event:
        self._history.append(event)
        for q in list(self._subs):
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                # slow consumer: forget its backlog and leave a `None` marker. The websocket handler closes the socket when it sees it,
                # so the client reconnects, gets a fresh snapshot and resyncs (instead of silently showing stale state forever).
                self._subs.discard(q)
                while not q.empty():
                    q.get_nowait()
                q.put_nowait(None)
        return event

    def recent(self, limit: int = 100) -> list[Event]:
        return list(self._history)[-limit:]
