"""What went wrong with a model provider, and what to do about it.

transient  the provider or the network is having a moment (429, 5xx, timeouts): retry by itself, never block the agent
auth       the key / sign-in is missing or rejected: the user has to fix it
credit     the account has no credit or quota left
model      the model does not exist for this account, or cannot do what we ask of it
setup      the local tool behind the agent is not installed
request    this one task was refused; the agent itself is fine
"""
from __future__ import annotations

import json
import re

import httpx

PERMANENT = ("auth", "credit", "model", "setup")

_CREDIT = ("insufficient_quota", "credit balance", "insufficient credit", "insufficient balance", "billing_hard_limit", "billing_not_active", "requires more credits")
_AUTH = ("api key not valid", "api_key_invalid", "invalid api key", "incorrect api key", "invalid x-api-key")
_MODEL = re.compile(r"model.{0,120}?(not found|not exist|not a valid|invalid|not support|no longer|deprecated)|(invalid|unknown|not a valid|no such) model|no endpoints found", re.S)


class RuntimeError_(Exception):
    """An expected failure while running an agent; its text is shown to the user."""


class ProviderFailure(RuntimeError_):
    def __init__(self, kind: str, text: str, retry_after: float | None = None) -> None:
        super().__init__(text)
        self.kind, self.retry_after = kind, retry_after


def classify(status: int, body: str) -> str:
    low = body.lower()
    if status == 402 or any(w in low for w in _CREDIT):
        return "credit"
    if status == 401 or any(w in low for w in _AUTH):
        return "auth"
    if status == 403:
        return "request" if "moderation" in low or "flagged" in low else "auth"
    if status in (408, 409, 425, 429) or status >= 500:
        return "transient"
    if status == 404 or _MODEL.search(low):
        return "model"
    return "request"


def _message(body: str) -> str:
    """The provider's own sentence out of its JSON error, whatever shape it has."""
    try:
        e = json.loads(body)
        e = e[0] if isinstance(e, list) and e else e
        e = e.get("error", e) if isinstance(e, dict) else e
        m = e.get("message") if isinstance(e, dict) else e
        return str(m or body)[:300]
    except (ValueError, AttributeError, KeyError):
        return body[:300]


def from_response(r: httpx.Response) -> ProviderFailure:
    try:
        wait = float(r.headers.get("retry-after", ""))
    except ValueError:
        wait = None  # absent, or an HTTP date: our own back-off is good enough
    return ProviderFailure(classify(r.status_code, r.text), f"provider HTTP {r.status_code}: {_message(r.text)}", wait)


def from_exception(e: Exception) -> ProviderFailure:
    return ProviderFailure("transient", f"cannot reach the provider: {type(e).__name__}" + (f": {e}" if str(e) else ""))
