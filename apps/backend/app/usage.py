"""Token/cost usage per agent, provider, model, day and month, plus an optional monthly budget.

Numbers come only from what providers reported for real runs (task_usage rows). Cost is summed only where the provider returned it;
nothing is estimated from price lists. The budget is enforced before a task is created (queue/start), never by killing a running task.
"""
from __future__ import annotations

import json
import os
import time
from collections import defaultdict
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from .core import Conflict
from .db import TaskRow, TaskUsageRow
from .oshelp import make_private

MODES = ("off", "block")


def _month(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m")


def _day(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


def _when(u: TaskUsageRow, t: TaskRow | None) -> float:
    """Flow steps are not tasks; their usage id carries the time: flow-<unix seconds>-<random>."""
    if t is not None:
        return t.created
    part = u.task_id.split("-")
    return float(part[1]) if part[0] == "flow" and len(part) == 3 and part[1].isdigit() else 0.0


class Usage:
    def __init__(self, svc) -> None:
        self.svc = svc
        self.path = svc.home / "budget.json"

    # ------------------------------------------------------------------ budget
    def budget(self) -> dict:
        try:
            b = json.loads(self.path.read_text())
        except (OSError, ValueError):
            b = {}
        mode = b.get("mode") if b.get("mode") in MODES else "off"
        return dict(mode=mode, monthly_tokens=b.get("monthly_tokens"), monthly_usd=b.get("monthly_usd"))

    def set_budget(self, mode: str, monthly_tokens: int | None, monthly_usd: float | None) -> dict:
        if mode not in MODES:
            raise ValueError(f"mode must be one of {', '.join(MODES)}")
        if monthly_tokens is not None and (not isinstance(monthly_tokens, int) or monthly_tokens < 1):
            raise ValueError("monthly_tokens must be a positive whole number")
        if monthly_usd is not None and monthly_usd < 0:
            raise ValueError("monthly_usd cannot be negative")
        if mode == "block" and monthly_tokens is None and monthly_usd is None:
            raise ValueError("set a token or dollar limit, or choose 'off'")
        b = dict(mode=mode, monthly_tokens=monthly_tokens, monthly_usd=monthly_usd)
        tmp = self.path.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            json.dump(b, fh)
        os.replace(tmp, self.path)
        make_private(self.path)
        self.svc.audit.record("user", "usage.budget", None, detail=b)
        return b

    def enforce(self) -> None:
        """Raise Conflict (HTTP 409) when the monthly budget is used up. Called before any task is created."""
        b = self.budget()
        if b["mode"] != "block":
            return
        m = self._month_totals(_month(time.time()))
        if b["monthly_tokens"] is not None and m["tokens"] >= b["monthly_tokens"]:
            raise Conflict(f"aylık token limiti doldu ({m['tokens']:,} / {b['monthly_tokens']:,}). Kullanım ve Maliyet sayfasından limiti değiştirin")
        if b["monthly_usd"] is not None and m["cost_usd"] >= b["monthly_usd"]:
            raise Conflict(f"aylık maliyet limiti doldu (${m['cost_usd']:.4f} / ${b['monthly_usd']:.2f}, yalnızca sağlayıcının bildirdiği maliyet)")

    # ------------------------------------------------------------------ report
    def _rows(self) -> list[tuple[TaskUsageRow, TaskRow | None]]:
        with Session(self.svc.engine) as s:
            us = s.query(TaskUsageRow).all()
            tasks = {t.id: t for t in s.query(TaskRow).filter(TaskRow.id.in_([u.task_id for u in us]))} if us else {}
            s.expunge_all()
        return [(u, tasks.get(u.task_id)) for u in us]

    def _month_totals(self, month: str) -> dict:
        tok, cost = 0, 0.0
        for u, t in self._rows():
            if _month(_when(u, t)) == month:
                tok += u.input_tokens + u.output_tokens
                cost += u.cost_usd or 0.0
        return dict(tokens=tok, cost_usd=round(cost, 6))

    def report(self) -> dict:
        rows = self._rows()
        groups: dict[str, dict] = {g: defaultdict(lambda: dict(tasks=0, input_tokens=0, output_tokens=0, cost_usd=None)) for g in ("agent", "provider", "model", "day", "month")}
        for u, t in rows:
            ts = _when(u, t)
            keys = dict(agent=t.agent_id if t else "Akışlar" if ts else "?", provider=u.provider, model=u.model or "?", day=_day(ts), month=_month(ts))
            for g, k in keys.items():
                e = groups[g][k]
                e["tasks"] += 1
                e["input_tokens"] += u.input_tokens
                e["output_tokens"] += u.output_tokens
                if u.cost_usd is not None:
                    e["cost_usd"] = round((e["cost_usd"] or 0.0) + u.cost_usd, 6)

        def out(g: str, reverse: bool = False) -> list[dict]:
            return [dict(key=k, **v) for k, v in sorted(groups[g].items(), reverse=reverse)]

        recent = sorted(rows, key=lambda r: _when(*r), reverse=True)[:50]
        return dict(
            month=self._month_totals(_month(time.time())),
            budget=self.budget(),
            note="Token sayıları ve maliyet sağlayıcının yanıtından alınır. Maliyet yalnızca sağlayıcı bildirdiğinde (ör. OpenRouter) toplanır; tahmin yapılmaz.",
            by_agent=out("agent"), by_provider=out("provider"), by_model=out("model"), by_day=out("day", True)[:31], by_month=out("month", True),
            tasks=[dict(task_id=u.task_id, title=(t.title if t else "Akış adımı" if _when(u, t) else None) or u.task_id, agent_id=t.agent_id if t else None, provider=u.provider, model=u.model,
                        input_tokens=u.input_tokens, output_tokens=u.output_tokens, cost_usd=u.cost_usd, created=_when(u, t) or None) for u, t in recent],
        )
