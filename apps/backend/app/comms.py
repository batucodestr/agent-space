"""Agent <-> agent and user <-> agent messages. Persisted; each message also becomes an `agent.message` event (the office shows a meeting)."""
from __future__ import annotations

import time
import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .db import MessageRow
from .events import Event

MAX_TEXT = 4000


def _d(r: MessageRow) -> dict:
    return dict(id=r.id, ts=r.ts, sender=r.sender, recipient=r.recipient, text=r.text, task_id=r.task_id, read=bool(r.read))


class Comms:
    def __init__(self, svc) -> None:
        self.svc = svc

    def _known(self, who: str) -> bool:
        return who == "user" or self.svc.registry.get(who) is not None

    def send(self, sender: str, recipient: str, text: str, task_id: str | None = None) -> dict:
        if not self._known(sender) or not self._known(recipient) or recipient == "user" and sender == "user":
            raise ValueError("unknown sender or recipient")
        if sender == recipient:
            raise ValueError("cannot message yourself")
        text = text.strip()
        if not text:
            raise ValueError("empty message")
        r = MessageRow(id=uuid.uuid4().hex[:12], ts=time.time(), sender=sender, recipient=recipient, text=text[:MAX_TEXT], task_id=task_id, read=0)
        with Session(self.svc.engine) as s:
            s.add(r)
            s.commit()
            out = _d(r)
        actor = sender if sender == "user" else f"agent:{sender}"
        self.svc.audit.record(actor, "message.send", recipient, detail={"id": out["id"], "chars": len(text)})
        self.svc.bus.publish(Event(type="agent.message", source=actor, agent_id=sender if sender != "user" else None,
                                   payload={"from": sender if sender != "user" else None, "to": recipient if recipient != "user" else None, "id": out["id"], "text": out["text"][:200]}))
        return out

    def list(self, agent_id: str | None = None, limit: int = 200) -> list[dict]:
        with Session(self.svc.engine) as s:
            q = select(MessageRow).order_by(MessageRow.ts.desc()).limit(limit)
            if agent_id:
                q = q.where(or_(MessageRow.sender == agent_id, MessageRow.recipient == agent_id))
            return [_d(r) for r in s.scalars(q)]

    def inbox(self, agent_id: str, mark_read: bool = True) -> list[dict]:
        with Session(self.svc.engine) as s:
            rows = list(s.scalars(select(MessageRow).where(MessageRow.recipient == agent_id, MessageRow.read == 0).order_by(MessageRow.ts)))
            out = [_d(r) for r in rows]
            if mark_read:
                for r in rows:
                    r.read = 1
                s.commit()
        return out
