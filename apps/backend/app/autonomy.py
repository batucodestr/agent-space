"""How much agents may do without asking.

ask   (default) every risky command, file change and outgoing integration action waits for a human.
auto  the chain chat -> task -> agent -> result runs without waiting. Actions of the guarded kinds still ask; the user can switch
      each guard off. Permission levels, authorized folders, the credentials denylist and the audit log are the same in both modes.
"""
from __future__ import annotations

import json
import os

from .oshelp import make_private

MODES = ("ask", "auto")
GUARDS = ("delete", "publish", "paid", "system")  # what still asks in auto mode; "credentials" always asks and is not listed


class Autonomy:
    def __init__(self, svc) -> None:
        self.svc = svc
        self.path = svc.home / "autonomy.json"
        self._state = self._load()

    def _load(self) -> dict:
        try:
            raw = json.loads(self.path.read_text())
        except (OSError, ValueError):
            raw = {}
        raw = raw if isinstance(raw, dict) else {}
        guards = raw.get("guards") if isinstance(raw.get("guards"), dict) else {}
        # anything missing or unreadable falls back to the careful side
        return dict(mode="auto" if raw.get("mode") == "auto" else "ask", guards={g: guards.get(g) is not False for g in GUARDS})

    def get(self) -> dict:
        return dict(mode=self._state["mode"], guards=dict(self._state["guards"]))

    @property
    def auto(self) -> bool:
        return self._state["mode"] == "auto"

    def asks(self, kinds) -> bool:
        """Does an agent's action of these kinds wait for a human now? No kinds = nothing risky about it."""
        return any(not self.auto or self._state["guards"].get(k, True) for k in kinds)

    def set(self, mode: str, guards: dict | None = None) -> dict:
        if mode not in MODES:
            raise ValueError("mod 'ask' (izinli) ya da 'auto' (tam otomatik) olmalı")
        bad = set(guards or {}) - set(GUARDS)
        if bad:
            raise ValueError(f"bilinmeyen koruma: {', '.join(sorted(bad))}")
        before = self.get()
        new = dict(mode=mode, guards={**before["guards"], **{k: bool(v) for k, v in (guards or {}).items()}})
        tmp = self.path.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            json.dump(new, fh)
        os.replace(tmp, self.path)
        make_private(self.path)
        self._state = new
        if new != before:
            from .events import Event
            self.svc.audit.record("user", "autonomy.change", mode + "".join(f" -{g}" for g in GUARDS if not new["guards"][g]), detail={"before": before, "after": new})
            self.svc.bus.publish(Event(type="autonomy.changed", source="user", payload=new))
        return self.get()
