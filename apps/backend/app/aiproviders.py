"""Bring-your-own-key AI providers.

The user adds their own API key per provider. Keys are encrypted at rest (SecretStore), are write-only through the API (only a masked
tail is ever returned), are never logged, and the developer's keys are never used: no key means the provider is unusable.
Gemini and OpenRouter are reached through their OpenAI-compatible endpoints, so they reuse the existing, tested `openai_compat` adapter.
Model lists are fetched live from each provider's own API; there is no hard-coded model list.
"""
from __future__ import annotations

import time

import httpx
from sqlalchemy.orm import Session

from . import claude_signin
from .db import AIProviderRow

CATALOG: dict[str, dict] = {
    "openai": dict(label="OpenAI", adapter="openai_compat", base_url="https://api.openai.com/v1", key_url="https://platform.openai.com/api-keys"),
    "gemini": dict(label="Google Gemini", adapter="openai_compat", base_url="https://generativelanguage.googleapis.com/v1beta/openai", key_url="https://aistudio.google.com/apikey"),
    "anthropic": dict(label="Anthropic Claude", adapter="anthropic", base_url="https://api.anthropic.com", key_url="https://console.anthropic.com/settings/keys"),
    "openrouter": dict(label="OpenRouter", adapter="openai_compat", base_url="https://openrouter.ai/api/v1", key_url="https://openrouter.ai/keys"),
    # keyless: the user signs in to their Claude account with Anthropic's `ant` CLI; no API key is created, copied or stored here
    "claude_account": dict(label="Claude hesabıyla giriş (anahtarsız)", adapter="anthropic", base_url="https://api.anthropic.com", auth="signin",
                           key_url="https://platform.claude.com/docs/en/manage-claude/authentication#sign-in-with-the-cli"),
}
# models that cannot do chat/tool use (OpenAI lists everything on the account)
_OPENAI_SKIP = ("embedding", "whisper", "tts", "dall-e", "moderation", "image", "audio", "realtime", "transcribe", "davinci", "babbage", "search", "codex-mini-latest")


class ProviderError(Exception):
    pass


def mask(key: str) -> str:
    return "•" * 8 + key[-4:] if len(key) >= 8 else "•" * 8


def scrub(text: str, *keys: str) -> str:
    for k in keys:
        if k and len(k) >= 6:
            text = text.replace(k, "***")
    return text


class AIProviders:
    def __init__(self, svc) -> None:
        self.svc = svc

    # -- helpers
    def _check(self, pid: str) -> dict:
        if pid not in CATALOG:
            raise FileNotFoundError(pid)
        return CATALOG[pid]

    def key(self, pid: str) -> str | None:
        if CATALOG.get(pid, {}).get("auth") == "signin":
            return claude_signin.access_token()
        with Session(self.svc.engine) as s:
            r = s.get(AIProviderRow, pid)
            sid = r.secret_id if r else None
        return self.svc.secrets.get(sid).get("api_key") if sid else None

    def _headers(self, pid: str, key: str) -> dict:
        if CATALOG[pid].get("auth") == "signin":
            return {"Authorization": f"Bearer {key}", "anthropic-version": "2023-06-01"}
        if pid == "anthropic":
            return {"x-api-key": key, "anthropic-version": "2023-06-01"}
        return {"Authorization": f"Bearer {key}"}

    # -- views
    def _view(self, pid: str, r: AIProviderRow | None) -> dict:
        c = CATALOG[pid]
        signin = c.get("auth") == "signin"
        if signin:
            k = claude_signin.access_token() if claude_signin.ant_path() else None
        else:
            k = self.key(pid) if r and r.secret_id else None
        return dict(id=pid, label=c["label"], key_url=c["key_url"], has_key=bool(k), masked_key=(None if signin else mask(k)) if k else None,
                    signin=signin, default_model=r.default_model if r else None,
                    verified=bool(r and r.verified), last_error=r.last_error if r else None, last_tested=r.last_tested if r else None)

    def list(self) -> list[dict]:
        with Session(self.svc.engine) as s:
            rows = {r.id: r for r in s.query(AIProviderRow)}
            return [self._view(pid, rows.get(pid)) for pid in CATALOG]

    def get(self, pid: str) -> dict:
        self._check(pid)
        with Session(self.svc.engine) as s:
            return self._view(pid, s.get(AIProviderRow, pid))

    # -- write
    def save(self, pid: str, api_key: str | None = None, default_model: str | None = None) -> dict:
        self._check(pid)
        api_key = (api_key or "").strip() or None
        if api_key and CATALOG[pid].get("auth") == "signin":
            raise ValueError("bu bağlantı anahtar kullanmaz: Claude hesabınızla giriş yapın")
        if api_key and (len(api_key) < 8 or any(ch.isspace() for ch in api_key)):
            raise ValueError("bu bir API anahtarına benzemiyor (boşluk içeriyor ya da çok kısa)")
        with Session(self.svc.engine) as s:
            r = s.get(AIProviderRow, pid)
            sid = r.secret_id if r else None
        if api_key:
            sid = self.svc.secrets.put({"api_key": api_key}, sid)
        with Session(self.svc.engine) as s:
            r = s.get(AIProviderRow, pid)
            if r is None:
                r = AIProviderRow(id=pid, secret_id=sid, default_model=default_model, verified=0, updated=time.time())
                s.add(r)
            else:
                if api_key:
                    r.secret_id, r.verified, r.last_error = sid, 0, None  # a new key must be tested again
                if default_model is not None:
                    r.default_model = default_model or None
                r.updated = time.time()
            s.commit()
        self.svc.audit.record("user", "ai_provider.save", pid, detail={"key_changed": bool(api_key), "default_model": default_model})
        return self.get(pid)

    def delete(self, pid: str) -> dict:
        self._check(pid)
        with Session(self.svc.engine) as s:
            r = s.get(AIProviderRow, pid)
            sid = r.secret_id if r else None
            if r:
                s.delete(r)
                s.commit()
        self.svc.secrets.delete(sid)
        cleared = self.svc.runner.clear_provider(pid)  # agents that used this key lose their configuration
        self.svc.audit.record("user", "ai_provider.delete", pid, detail={"agents_cleared": cleared})
        return dict(ok=True, agents_cleared=cleared)

    # -- real network calls
    async def fetch_models(self, pid: str) -> list[dict]:
        c = self._check(pid)
        key = self.key(pid)
        if not key:
            raise ProviderError("Claude hesabına giriş yapılmamış (ya da ant CLI kurulu değil)" if c.get("auth") == "signin" else "bu sağlayıcı için API anahtarı yok")
        anth = c["adapter"] == "anthropic"
        url = c["base_url"] + ("/v1/models" if anth else "/models")
        params = {"limit": 1000} if anth else None
        try:
            async with httpx.AsyncClient(timeout=20) as cl:
                r = await cl.get(url, headers=self._headers(pid, key), params=params)
        except httpx.HTTPError as e:
            raise ProviderError(f"sağlayıcıya ulaşılamadı: {type(e).__name__}")
        if r.status_code in (401, 403):
            if c.get("auth") == "signin":
                claude_signin.forget()
                raise ProviderError("oturum reddedildi: süresi dolmuş olabilir, yeniden giriş yapın")
            raise ProviderError("sağlayıcı API anahtarını reddetti (geçersiz, süresi dolmuş ya da yetkisiz)")
        if r.status_code == 429:
            raise ProviderError("sağlayıcı istek sınırına ulaşıldığını bildirdi (429); biraz sonra deneyin")
        if r.status_code >= 400:
            raise ProviderError(scrub(f"sağlayıcı HTTP {r.status_code} döndürdü: {r.text[:200]}", key))
        items = r.json().get("data") or []
        out: list[dict] = []
        for m in items:
            mid = str(m.get("id", ""))
            if not mid:
                continue
            if pid == "gemini":
                mid = mid.removeprefix("models/")
                if "gemini" not in mid and "gemma" not in mid:
                    continue
                if any(w in mid for w in ("embedding", "aqa", "imagen", "veo", "tts", "native-audio")):
                    continue
            if pid == "openai" and any(w in mid for w in _OPENAI_SKIP):
                continue
            out.append(dict(id=mid, name=m.get("display_name") or m.get("name") or mid))
        return sorted(out, key=lambda x: x["id"])

    async def test(self, pid: str) -> dict:
        err, n = None, 0
        try:
            n = len(await self.fetch_models(pid))
            if n == 0:
                err = "bağlantı kuruldu ama kullanılabilir model listesi boş döndü"
        except ProviderError as e:
            err = str(e)
        with Session(self.svc.engine) as s:
            r = s.get(AIProviderRow, pid)
            if r is None and CATALOG[pid].get("auth") == "signin":
                r = AIProviderRow(id=pid, secret_id=None, verified=0, updated=time.time())
                s.add(r)
            if r is not None:
                r.verified, r.last_error, r.last_tested = int(err is None), err, time.time()
                s.commit()
        self.svc.audit.record("user", "ai_provider.test", pid, "ok" if err is None else "failed", {"error": err})
        return dict(self.get(pid), models=n)
