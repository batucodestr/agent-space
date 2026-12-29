"""Third-party integrations: messaging (Slack, Discord, Teams, Telegram, ntfy, e-mail, webhooks), developer tools (GitHub, GitLab,
Linear, Jira), knowledge (Notion), web search (Tavily, Brave) and web page reading, plus an incoming webhook that turns an HTTP call into
an office-chat task.

Rules, same as the AI provider keys:
- tokens are write-only through the API (only a masked tail is returned), encrypted at rest in the SecretStore and never logged;
- every "Test" is a real call to the service; nothing is faked;
- agents only see an integration's tools when its policy allows it. Policy "ask" (the default) lets agents read freely but every
  write action (posting a message, opening an issue...) waits for a human in the approval list; "auto" runs everything; "off" hides it.
"""
from __future__ import annotations

import asyncio
import ipaddress
import secrets as pysecrets
import smtplib
import socket
import time
import uuid
from email.message import EmailMessage
from urllib.parse import quote, urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from .aiproviders import mask, scrub
from .core import AccessDenied
from .db import IntegrationActionRow, IntegrationRow
from .events import Event

TIMEOUT = 20
MAX_RESULT = 8000


def F(key: str, label: str, secret: bool = False, required: bool = True, placeholder: str = "", default: str | None = None, kind: str = "text") -> dict:
    return dict(key=key, label=label, secret=secret, required=required, placeholder=placeholder, default=default, kind=kind)


def P(**props) -> dict:
    """JSON schema for an action's parameters. A trailing '?' in the type marks an optional parameter."""
    out, req = {}, []
    for k, v in props.items():
        t, desc = v
        opt = t.endswith("?")
        t = t.rstrip("?")
        out[k] = {"type": t, "description": desc}
        if not opt:
            req.append(k)
    return {"type": "object", "properties": out, "required": req}


CATEGORIES = {"messaging": "Mesajlaşma ve bildirim", "dev": "Geliştirme", "knowledge": "Bilgi ve proje yönetimi", "search": "Web ve arama",
              "automation": "Otomasyon"}

CATALOG: dict[str, dict] = {
    # ---- messaging
    "slack": dict(label="Slack", category="messaging", color="#4A154B", docs="https://api.slack.com/messaging/webhooks",
                  desc="Ajanlar bir Slack kanalına mesaj gönderir (Incoming Webhook).",
                  fields=[F("webhook_url", "Incoming Webhook URL", secret=True, placeholder="https://hooks.slack.com/services/…")],
                  test_note="Test, kanala kısa bir deneme mesajı gönderir.",
                  actions={"send_message": dict(desc="Send a message to the connected Slack channel.", write=True, params=P(text=("string", "Message text (Slack markdown).")))}),
    "discord": dict(label="Discord", category="messaging", color="#5865F2", docs="https://support.discord.com/hc/en-us/articles/228383668",
                    desc="Ajanlar bir Discord kanalına webhook ile mesaj gönderir.",
                    fields=[F("webhook_url", "Webhook URL", secret=True, placeholder="https://discord.com/api/webhooks/…")],
                    test_note="Test mesaj göndermez; webhook bilgisini okur.",
                    actions={"send_message": dict(desc="Send a message to the connected Discord channel.", write=True, params=P(text=("string", "Message text (max 2000 chars).")))}),
    "teams": dict(label="Microsoft Teams", category="messaging", color="#5059C9", docs="https://learn.microsoft.com/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook",
                  desc="Ajanlar bir Teams kanalına (Workflows/Incoming Webhook) mesaj gönderir.",
                  fields=[F("webhook_url", "Webhook URL", secret=True, placeholder="https://….webhook.office.com/…")],
                  test_note="Test, kanala kısa bir deneme mesajı gönderir.",
                  actions={"send_message": dict(desc="Send a message to the connected Microsoft Teams channel.", write=True, params=P(text=("string", "Message text.")))}),
    "telegram": dict(label="Telegram", category="messaging", color="#229ED9", docs="https://core.telegram.org/bots#how-do-i-create-a-bot",
                     desc="Bir Telegram botu üzerinden size veya bir gruba mesaj gönderir.",
                     fields=[F("bot_token", "Bot token (BotFather)", secret=True, placeholder="123456:ABC…"), F("chat_id", "Chat ID", placeholder="ör. 123456789 veya @kanal")],
                     test_note="Test mesaj göndermez; botun kimliğini doğrular (getMe).",
                     actions={"send_message": dict(desc="Send a Telegram message to the configured chat.", write=True, params=P(text=("string", "Message text.")))}),
    "ntfy": dict(label="ntfy (anlık bildirim)", category="messaging", color="#317F6F", docs="https://docs.ntfy.sh/publish/",
                 desc="Telefonunuza anlık bildirim (ntfy.sh ya da kendi sunucunuz). Hesap gerekmez.",
                 fields=[F("topic_url", "Konu adresi", placeholder="https://ntfy.sh/benim-gizli-konum"), F("token", "Erişim token'ı (isteğe bağlı)", secret=True, required=False)],
                 test_note="Test, konuya bir deneme bildirimi gönderir.",
                 actions={"notify": dict(desc="Push a notification to the user's phone.", write=True, params=P(message=("string", "Notification text."), title=("string?", "Short title.")))}),
    "email": dict(label="E-posta (SMTP)", category="messaging", color="#EA4335", docs="https://support.google.com/mail/answer/185833",
                  desc="Ajanlar kendi SMTP hesabınızdan e-posta gönderir (Gmail için uygulama şifresi).",
                  fields=[F("host", "SMTP sunucusu", placeholder="smtp.gmail.com"), F("port", "Port", default="587"), F("username", "Kullanıcı adı"),
                          F("password", "Şifre / uygulama şifresi", secret=True), F("sender", "Gönderen adresi", placeholder="ben@ornek.com"),
                          F("allowed_to", "İzinli alıcılar (virgülle, boş = yalnızca gönderen)", required=False)],
                  test_note="Test mesaj göndermez; SMTP oturumu açıp kapatır.",
                  actions={"send_email": dict(desc="Send an e-mail. Recipients must be in the allowed list configured by the user.", write=True,
                                              params=P(to=("string", "Recipient address."), subject=("string", "Subject."), body=("string", "Plain-text body.")))}),
    # ---- developer tools
    "github": dict(label="GitHub", category="dev", color="#24292F", docs="https://github.com/settings/personal-access-tokens",
                   desc="Issue okur/açar, yorum yazar, depo ve pull request bilgisini okur.",
                   fields=[F("token", "Personal access token", secret=True, placeholder="github_pat_…"), F("default_repo", "Varsayılan depo", required=False, placeholder="kullanici/depo")],
                   actions={"list_issues": dict(desc="List issues of a repository (owner/name).", write=False, params=P(repo=("string?", "owner/name; default repo if empty."), state=("string?", "open | closed | all"))),
                            "list_pull_requests": dict(desc="List pull requests of a repository.", write=False, params=P(repo=("string?", "owner/name"), state=("string?", "open | closed | all"))),
                            "create_issue": dict(desc="Open a new issue.", write=True, params=P(title=("string", "Issue title."), body=("string?", "Markdown body."), repo=("string?", "owner/name"))),
                            "comment": dict(desc="Comment on an issue or pull request.", write=True, params=P(number=("integer", "Issue/PR number."), body=("string", "Comment."), repo=("string?", "owner/name")))}),
    "gitlab": dict(label="GitLab", category="dev", color="#FC6D26", docs="https://docs.gitlab.com/user/profile/personal_access_tokens/",
                   desc="GitLab issue'larını okur ve açar (gitlab.com ya da kendi sunucunuz).",
                   fields=[F("token", "Personal access token", secret=True, placeholder="glpat-…"), F("base_url", "Sunucu", default="https://gitlab.com"),
                           F("default_project", "Varsayılan proje", required=False, placeholder="grup/proje")],
                   actions={"list_issues": dict(desc="List open issues of a project (group/name).", write=False, params=P(project=("string?", "group/name"))),
                            "create_issue": dict(desc="Open a new issue.", write=True, params=P(title=("string", "Title."), description=("string?", "Markdown."), project=("string?", "group/name")))}),
    "linear": dict(label="Linear", category="dev", color="#5E6AD2", docs="https://linear.app/settings/account/security",
                   desc="Linear takımlarını listeler, issue açar.",
                   fields=[F("api_key", "Personal API key", secret=True, placeholder="lin_api_…")],
                   actions={"list_teams": dict(desc="List Linear teams (id, key, name).", write=False, params=P()),
                            "create_issue": dict(desc="Create a Linear issue.", write=True, params=P(team_id=("string", "Team id from list_teams."), title=("string", "Title."), description=("string?", "Markdown.")))}),
    "jira": dict(label="Jira", category="dev", color="#0052CC", docs="https://id.atlassian.com/manage-profile/security/api-tokens",
                 desc="Jira Cloud'da JQL ile arar ve issue açar.",
                 fields=[F("base_url", "Site", placeholder="https://firma.atlassian.net"), F("email", "Atlassian e-postası"), F("api_token", "API token", secret=True)],
                 actions={"search": dict(desc="Search issues with JQL.", write=False, params=P(jql=("string", "JQL query, e.g. project = ABC AND status = 'To Do'"))),
                          "create_issue": dict(desc="Create a Jira issue.", write=True, params=P(project_key=("string", "Project key, e.g. ABC."), summary=("string", "Summary."), description=("string?", "Plain text."), issue_type=("string?", "Task | Bug | Story")))}),
    # ---- knowledge
    "notion": dict(label="Notion", category="knowledge", color="#000000", docs="https://www.notion.so/profile/integrations",
                   desc="Notion'da arar, sayfa okur ve yeni sayfa oluşturur (entegrasyonu sayfalarla paylaşmayı unutmayın).",
                   fields=[F("token", "Internal integration secret", secret=True, placeholder="ntn_…"), F("default_parent", "Varsayılan üst sayfa ID", required=False)],
                   actions={"search": dict(desc="Search pages and databases shared with the integration.", write=False, params=P(query=("string", "Search text."))),
                            "read_page": dict(desc="Read the text blocks of a page.", write=False, params=P(page_id=("string", "Page id."))),
                            "create_page": dict(desc="Create a page under a parent page.", write=True, params=P(title=("string", "Title."), content=("string", "Plain text; blank lines separate paragraphs."), parent_id=("string?", "Parent page id.")))}),
    # ---- web & search
    "tavily": dict(label="Tavily web araması", category="search", color="#2D6AE3", docs="https://app.tavily.com/home",
                   desc="Ajanlara güncel web araması yeteneği verir (araştırma ajanları için önerilir).",
                   fields=[F("api_key", "API key", secret=True, placeholder="tvly-…")],
                   actions={"web_search": dict(desc="Search the web; returns titles, URLs and snippets.", write=False, params=P(query=("string", "Search query."), max_results=("integer?", "1-10")))}),
    "brave": dict(label="Brave Search", category="search", color="#FB542B", docs="https://api-dashboard.search.brave.com/",
                  desc="Brave Search API ile web araması.",
                  fields=[F("api_key", "API key", secret=True)],
                  actions={"web_search": dict(desc="Search the web with Brave; returns titles, URLs and snippets.", write=False, params=P(query=("string", "Search query."), count=("integer?", "1-10")))}),
    "web": dict(label="Web sayfası okuyucu", category="search", color="#0F766E", docs="",
                desc="Ajanlar herkese açık bir web sayfasının metnini okur. Anahtar gerekmez; yerel ağ adresleri engellenir.",
                fields=[], keyless=True,
                actions={"fetch_url": dict(desc="Download a public web page and return its readable text.", write=False, params=P(url=("string", "https:// URL")))}),
    # ---- automation
    "webhook": dict(label="Giden webhook", category="automation", color="#7C3AED", docs="",
                    desc="Ajanlar bir adrese JSON olay gönderir (n8n, Zapier, Make, Activepieces, kendi servisiniz).",
                    fields=[F("url", "Webhook URL", secret=True, placeholder="https://…"), F("header", "Ek başlık (isteğe bağlı, Ad: değer)", secret=True, required=False)],
                    test_note="Test, adrese {\"event\": \"agent_space.test\"} gönderir.",
                    actions={"send_event": dict(desc="POST a JSON event to the configured automation webhook.", write=True,
                                                params=P(event=("string", "Event name, e.g. report.ready"), data=("object?", "Any JSON payload.")))}),
    "incoming": dict(label="Gelen webhook (görev tetikleyici)", category="automation", color="#B45309", docs="",
                     desc="Bu bilgisayardaki bir betik, n8n akışı ya da cron işi tek bir HTTP isteğiyle ofise görev verebilir; görev orkestratöre gider.",
                     fields=[F("project_id", "Görevin çalışacağı proje", kind="project")], keyless=True, trigger=True,
                     actions={}),
}


def _check_url(url: str, what: str = "URL") -> str:
    u = urlparse(url.strip())
    host = u.hostname or ""
    local = host == "localhost" or (_ip(host) is not None and _ip(host).is_loopback)
    if u.scheme == "https" or (u.scheme == "http" and local):
        return url.strip()
    raise ValueError(f"{what} https:// ile başlamalı (http yalnızca localhost için)")


def _ip(host: str):
    try:
        return ipaddress.ip_address(host)
    except ValueError:
        return None


def _public_only(url: str) -> str:
    """For the web reader: agents must not reach this machine or the local network through it."""
    u = urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise ValueError("only http(s) URLs")
    for info in socket.getaddrinfo(u.hostname, u.port or (443 if u.scheme == "https" else 80)):
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise AccessDenied("local / private network addresses are blocked")
    return url


def _clip(s: str) -> str:
    return s if len(s) <= MAX_RESULT else s[:MAX_RESULT] + f"\n…[{len(s) - MAX_RESULT} karakter kesildi]"


def _html_text(html: str) -> str:
    import re
    html = re.sub(r"(?is)<(script|style|noscript|svg|head)[^>]*>.*?</\1>", " ", html)
    html = re.sub(r"(?i)<br\s*/?>|</(p|div|li|h[1-6]|tr)>", "\n", html)
    text = re.sub(r"<[^>]+>", " ", html)
    import html as h
    text = h.unescape(text)
    return "\n".join(line.strip() for line in re.sub(r"[ \t]+", " ", text).splitlines() if line.strip())


class IntegrationError(Exception):
    pass


class Integrations:
    def __init__(self, svc) -> None:
        self.svc = svc

    # ------------------------------------------------------------------ storage
    def _spec(self, iid: str) -> dict:
        if iid not in CATALOG:
            raise FileNotFoundError(iid)
        return CATALOG[iid]

    def _row(self, s: Session, iid: str) -> IntegrationRow | None:
        return s.get(IntegrationRow, iid)

    def _secret(self, iid: str) -> dict:
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            sid = r.secret_id if r else None
        return self.svc.secrets.get(sid) if sid else {}

    def _view(self, iid: str, r: IntegrationRow | None) -> dict:
        spec = CATALOG[iid]
        sec = self.svc.secrets.get(r.secret_id) if r and r.secret_id else {}
        cfg = dict(r.config or {}) if r else {}
        fields = []
        for f in spec["fields"]:
            v = dict(f)
            if f["secret"]:
                v["set"] = bool(sec.get(f["key"]))
                v["masked"] = mask(sec[f["key"]]) if sec.get(f["key"]) else None
            else:
                v["value"] = cfg.get(f["key"], f["default"])
            fields.append(v)
        connected = bool(r) and (spec.get("keyless") or any(sec.values()))
        out = dict(id=iid, label=spec["label"], category=spec["category"], category_label=CATEGORIES[spec["category"]], color=spec["color"],
                   desc=spec["desc"], docs=spec["docs"], fields=fields, test_note=spec.get("test_note"), connected=connected,
                   enabled=bool(r and r.enabled), policy=cfg.get("policy", "ask"), verified=bool(r and r.verified),
                   last_error=r.last_error if r else None, last_tested=r.last_tested if r else None, trigger=bool(spec.get("trigger")),
                   actions=[dict(name=n, desc=a["desc"], write=a["write"]) for n, a in spec["actions"].items()])
        if spec.get("trigger") and r:
            out["hook_path"] = f"/hooks/{cfg.get('hook_token')}" if cfg.get("hook_token") else None
        return out

    def list(self) -> list[dict]:
        with Session(self.svc.engine) as s:
            rows = {r.id: r for r in s.scalars(select(IntegrationRow))}
            return [self._view(i, rows.get(i)) for i in CATALOG]

    def get(self, iid: str) -> dict:
        self._spec(iid)
        with Session(self.svc.engine) as s:
            return self._view(iid, self._row(s, iid))

    def save(self, iid: str, values: dict, policy: str | None = None, enabled: bool | None = None) -> dict:
        spec = self._spec(iid)
        if policy is not None and policy not in ("off", "ask", "auto"):
            raise ValueError("policy must be off, ask or auto")
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            sec = self.svc.secrets.get(r.secret_id) if r and r.secret_id else {}
            cfg = dict(r.config or {}) if r else {}
        changed = False
        for f in spec["fields"]:
            if f["key"] not in values:
                continue
            v = values[f["key"]]
            v = (str(v).strip() if v is not None else "")
            if f["key"] in ("webhook_url", "url", "topic_url", "base_url") and v:
                v = _check_url(v, f["label"]).rstrip("/")
            if f["secret"]:
                if v:
                    sec[f["key"]], changed = v, True
                elif values.get(f["key"]) == "" and not f["required"]:
                    sec.pop(f["key"], None)
            else:
                cfg[f["key"]], changed = v, changed or cfg.get(f["key"]) != v
        if spec.get("trigger") and not cfg.get("hook_token"):
            cfg["hook_token"] = pysecrets.token_urlsafe(24)
        if policy is not None:
            cfg["policy"] = policy
        missing = [f["label"] for f in spec["fields"] if f["required"] and not (sec.get(f["key"]) if f["secret"] else cfg.get(f["key"]) or f["default"])]
        if missing:
            raise ValueError("eksik alan: " + ", ".join(missing))
        sid = self.svc.secrets.put(sec, r.secret_id if r else None) if sec else (r.secret_id if r else None)
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            if r is None:
                r = IntegrationRow(id=iid, enabled=1, verified=0, config={}, updated=time.time())
                s.add(r)
            r.secret_id, r.config, r.updated = sid, cfg, time.time()
            if changed:
                r.verified, r.last_error = 0, None
            if enabled is not None:
                r.enabled = int(enabled)
            s.commit()
        self.svc.audit.record("user", "integration.save", iid, detail={"policy": cfg.get("policy", "ask"), "fields_changed": changed})
        return self.get(iid)

    def rotate_hook(self, iid: str) -> dict:
        if not self._spec(iid).get("trigger"):
            raise ValueError("not a trigger integration")
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            if r is None:
                raise FileNotFoundError(iid)
            r.config = {**(r.config or {}), "hook_token": pysecrets.token_urlsafe(24)}
            s.commit()
        self.svc.audit.record("user", "integration.hook_rotate", iid)
        return self.get(iid)

    def delete(self, iid: str) -> dict:
        self._spec(iid)
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            sid = r.secret_id if r else None
            if r:
                s.delete(r)
                s.commit()
        self.svc.secrets.delete(sid)
        self.svc.audit.record("user", "integration.delete", iid)
        return dict(ok=True)

    def hook_target(self, token: str) -> dict | None:
        with Session(self.svc.engine) as s:
            for r in s.scalars(select(IntegrationRow).where(IntegrationRow.enabled == 1)):
                t = (r.config or {}).get("hook_token")
                if t and CATALOG.get(r.id, {}).get("trigger") and pysecrets.compare_digest(t, token):
                    return dict(id=r.id, **(r.config or {}))
        return None

    # ------------------------------------------------------------------ agent tools
    def _active(self) -> list[tuple[str, dict, str]]:
        out = []
        with Session(self.svc.engine) as s:
            for r in s.scalars(select(IntegrationRow).where(IntegrationRow.enabled == 1)):
                spec = CATALOG.get(r.id)
                pol = (r.config or {}).get("policy", "ask")
                if spec and spec["actions"] and pol != "off":
                    out.append((r.id, spec, pol))
        return out

    def _asks(self, action: dict, policy: str) -> bool:
        """Sending something out of this machine waits for a human, unless the user let this integration or (auto mode, publish guard off) all of them run."""
        return action["write"] and policy == "ask" and self.svc.autonomy.asks(["publish"])

    def tool_specs(self) -> list[dict]:
        out = []
        for iid, spec, pol in self._active():
            for name, a in spec["actions"].items():
                note = " Needs human approval before it runs." if self._asks(a, pol) else ""
                out.append(dict(name=f"{iid}__{name}", description=f"[{spec['label']}] {a['desc']}{note}", parameters=a["params"]))
        return out

    async def agent_call(self, tool: str, args: dict, actor: str, task_id: str | None) -> str:
        iid, _, action = tool.partition("__")
        active = {i: (s, p) for i, s, p in self._active()}
        if iid not in active or action not in active[iid][0]["actions"]:
            raise AccessDenied(f"integration tool {tool} is not enabled")
        spec, pol = active[iid]
        a = spec["actions"][action]
        aid = uuid.uuid4().hex[:12]
        with Session(self.svc.engine) as s:
            s.add(IntegrationActionRow(id=aid, ts=time.time(), integration=iid, action=action, args=args, actor=actor, task_id=task_id,
                                       status="pending" if self._asks(a, pol) else "running"))
            s.commit()
        if self._asks(a, pol):
            self.svc.audit.record(actor, "integration.approval_requested", f"{iid}.{action}", "pending", {"action_id": aid})
            self.svc.bus.publish(Event(type="approval.requested", source=actor, agent_id=actor[6:] if actor.startswith("agent:") else None,
                                       payload=dict(integration_action=aid, integration=iid, action=action)))
            return (f"NOT executed yet: {spec['label']} {action} is waiting for human approval (id {aid}). "
                    "You will get a message with the result once a human decides. Continue with other work.")
        return await self._execute(aid)

    def actions(self, status: str | None = None, limit: int = 100) -> list[dict]:
        with Session(self.svc.engine) as s:
            q = select(IntegrationActionRow).order_by(IntegrationActionRow.ts.desc()).limit(limit)
            if status:
                q = q.where(IntegrationActionRow.status == status)
            return [dict(id=r.id, ts=r.ts, integration=r.integration, label=CATALOG.get(r.integration, {}).get("label", r.integration), action=r.action,
                         args=r.args, actor=r.actor, task_id=r.task_id, status=r.status, result=r.result, resolved_ts=r.resolved_ts) for r in s.scalars(q)]

    async def resolve(self, aid: str, approve: bool) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(IntegrationActionRow, aid)
            if r is None or r.status != "pending":
                raise FileNotFoundError(aid)
            if not approve:
                r.status, r.resolved_ts = "rejected", time.time()
            actor, iid, action, task_id = r.actor, r.integration, r.action, r.task_id
            s.commit()
        self.svc.audit.record("user", "integration.approve" if approve else "integration.reject", f"{iid}.{action}", detail={"action_id": aid})
        self.svc.bus.publish(Event(type="approval.resolved", payload=dict(integration_action=aid, approved=approve)))
        if approve:
            res = await self._execute(aid)
        else:
            res = "rejected by the user"
        if actor.startswith("agent:") and self.svc.registry.get(actor[6:]):
            self.svc.comms.send("user", actor[6:], f"[{CATALOG[iid]['label']} {action}] {'approved: ' + res[:600] if approve else 'rejected by the user.'}", task_id)
        return next(x for x in self.actions(limit=500) if x["id"] == aid)

    async def _execute(self, aid: str) -> str:
        with Session(self.svc.engine) as s:
            r = s.get(IntegrationActionRow, aid)
            iid, action, args, actor = r.integration, r.action, dict(r.args or {}), r.actor
        sec = self._secret(iid)
        with Session(self.svc.engine) as s:
            row = self._row(s, iid)
            cfg = dict(row.config or {}) if row else {}
        status = "done"
        try:
            result = await self.run(iid, action, args, cfg, sec)
        except (IntegrationError, ValueError, AccessDenied, httpx.HTTPError, OSError, smtplib.SMTPException, KeyError, TypeError) as e:
            status, result = "failed", f"ERROR: {type(e).__name__}: {e}"
        result = _clip(scrub(result, *[v for v in sec.values() if isinstance(v, str)]))
        with Session(self.svc.engine) as s:
            r = s.get(IntegrationActionRow, aid)
            r.status, r.result, r.resolved_ts = status, result, time.time()
            s.commit()
        self.svc.audit.record(actor, "integration.run", f"{iid}.{action}", "ok" if status == "done" else "error", {"action_id": aid})
        self.svc.bus.publish(Event(type="integration.action", source=actor, payload=dict(action_id=aid, integration=iid, action=action, status=status)))
        return result

    # ------------------------------------------------------------------ test
    async def test(self, iid: str) -> dict:
        spec = self._spec(iid)
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            if r is None:
                raise ValueError("önce kaydedin")
            cfg = dict(r.config or {})
        sec = self._secret(iid)
        ok, err, info = True, None, ""
        try:
            info = await self._test(iid, cfg, sec)
        except (IntegrationError, ValueError, AccessDenied, httpx.HTTPError, OSError, smtplib.SMTPException) as e:
            ok, err = False, scrub(f"{type(e).__name__}: {e}", *[v for v in sec.values() if isinstance(v, str)])
        with Session(self.svc.engine) as s:
            r = self._row(s, iid)
            r.verified, r.last_error, r.last_tested = int(ok), err, time.time()
            s.commit()
        self.svc.audit.record("user", "integration.test", iid, "ok" if ok else "error")
        return dict(self.get(iid), info=info) if ok else dict(self.get(iid), info=None)

    async def _test(self, iid: str, cfg: dict, sec: dict) -> str:
        if iid == "slack":
            await self._post(sec["webhook_url"], {"text": "Agent Space bağlantı testi ✅"})
            return "Deneme mesajı gönderildi."
        if iid == "discord":
            d = await self._get(sec["webhook_url"])
            return f"Webhook: {d.get('name')} (kanal {d.get('channel_id')})"
        if iid == "teams":
            await self._post(sec["webhook_url"], {"text": "Agent Space bağlantı testi ✅"})
            return "Deneme mesajı gönderildi."
        if iid == "telegram":
            d = await self._get(f"https://api.telegram.org/bot{sec['bot_token']}/getMe")
            return f"Bot: @{d['result']['username']}"
        if iid == "ntfy":
            await self.run(iid, "notify", {"message": "Agent Space bağlantı testi", "title": "Agent Space"}, cfg, sec)
            return "Deneme bildirimi gönderildi."
        if iid == "email":
            await asyncio.to_thread(self._smtp, cfg, sec, None)
            return "SMTP oturumu açıldı."
        if iid == "github":
            d = await self._get("https://api.github.com/user", self._gh(sec))
            return f"Kullanıcı: {d['login']}"
        if iid == "gitlab":
            d = await self._get(f"{cfg.get('base_url') or 'https://gitlab.com'}/api/v4/user", {"PRIVATE-TOKEN": sec["token"]})
            return f"Kullanıcı: {d['username']}"
        if iid == "linear":
            d = await self._linear(sec, "{ viewer { name email } }")
            return f"Kullanıcı: {d['viewer']['name']}"
        if iid == "jira":
            d = await self._get(f"{cfg['base_url']}/rest/api/3/myself", auth=(cfg["email"], sec["api_token"]))
            return f"Kullanıcı: {d.get('displayName')}"
        if iid == "notion":
            d = await self._get("https://api.notion.com/v1/users/me", self._notion(sec))
            return f"Entegrasyon: {d.get('name') or d.get('bot', {}).get('workspace_name') or 'bağlı'}"
        if iid in ("tavily", "brave"):
            out = await self.run(iid, "web_search", {"query": "Agent Space", "max_results": 1, "count": 1}, cfg, sec)
            return "Arama çalışıyor: " + out.splitlines()[0][:80] if out else "Arama çalışıyor."
        if iid == "web":
            await self.run(iid, "fetch_url", {"url": "https://example.com"}, cfg, sec)
            return "example.com okundu."
        if iid == "webhook":
            await self.run(iid, "send_event", {"event": "agent_space.test", "data": {}}, cfg, sec)
            return "Test olayı gönderildi."
        if iid == "incoming":
            if not cfg.get("project_id") or not self.svc.projects.get(cfg["project_id"]):
                raise ValueError("geçerli bir proje seçin")
            return "Tetikleyici hazır."
        raise IntegrationError("test not implemented")

    # ------------------------------------------------------------------ http helpers
    async def _req(self, method: str, url: str, headers: dict | None = None, **kw) -> httpx.Response:
        async with httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False) as cl:
            r = await cl.request(method, url, headers={"User-Agent": "AgentSpace", **(headers or {})}, **kw)
        if r.status_code >= 400:
            raise IntegrationError(f"HTTP {r.status_code}: {r.text[:300]}")
        return r

    async def _get(self, url: str, headers: dict | None = None, **kw) -> dict:
        r = await self._req("GET", url, headers, **kw)
        return r.json() if r.content else {}

    async def _post(self, url: str, body, headers: dict | None = None, **kw):
        r = await self._req("POST", url, headers, json=body, **kw)
        try:
            return r.json()
        except ValueError:
            return {"text": r.text[:500]}

    @staticmethod
    def _gh(sec: dict) -> dict:
        return {"Authorization": f"Bearer {sec['token']}", "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}

    @staticmethod
    def _notion(sec: dict) -> dict:
        return {"Authorization": f"Bearer {sec['token']}", "Notion-Version": "2022-06-28"}

    async def _linear(self, sec: dict, query: str, variables: dict | None = None) -> dict:
        d = await self._post("https://api.linear.app/graphql", {"query": query, "variables": variables or {}}, {"Authorization": sec["api_key"]})
        if d.get("errors"):
            raise IntegrationError(d["errors"][0].get("message", "Linear error"))
        return d["data"]

    def _smtp(self, cfg: dict, sec: dict, msg: EmailMessage | None) -> None:
        port = int(cfg.get("port") or 587)
        cls = smtplib.SMTP_SSL if port == 465 else smtplib.SMTP
        with cls(cfg["host"], port, timeout=TIMEOUT) as c:
            if port != 465:
                c.starttls()
            c.login(cfg["username"], sec["password"])
            if msg is not None:
                c.send_message(msg)

    # ------------------------------------------------------------------ actions
    async def run(self, iid: str, action: str, a: dict, cfg: dict, sec: dict) -> str:
        if iid in ("slack", "teams"):
            await self._post(sec["webhook_url"], {"text": a["text"][:30000]})
            return "message sent"
        if iid == "discord":
            await self._post(sec["webhook_url"], {"content": a["text"][:2000]})
            return "message sent"
        if iid == "telegram":
            await self._post(f"https://api.telegram.org/bot{sec['bot_token']}/sendMessage", {"chat_id": cfg["chat_id"], "text": a["text"][:4096]})
            return "message sent"
        if iid == "ntfy":
            h = {"Title": a.get("title") or "Agent Space"}
            if sec.get("token"):
                h["Authorization"] = f"Bearer {sec['token']}"
            await self._req("POST", cfg["topic_url"], h, content=a["message"].encode())
            return "notification sent"
        if iid == "email":
            allowed = {x.strip().lower() for x in (cfg.get("allowed_to") or "").split(",") if x.strip()} | {cfg["sender"].lower()}
            if a["to"].strip().lower() not in allowed:
                raise AccessDenied("recipient is not in the allowed list set by the user")
            m = EmailMessage()
            m["From"], m["To"], m["Subject"] = cfg["sender"], a["to"].strip(), a["subject"][:200]
            m.set_content(a["body"])
            await asyncio.to_thread(self._smtp, cfg, sec, m)
            return f"e-mail sent to {a['to']}"
        if iid == "github":
            repo = (a.get("repo") or cfg.get("default_repo") or "").strip()
            if not repo or repo.count("/") != 1:
                raise ValueError("repo must be owner/name (no default repo configured)")
            base, h = f"https://api.github.com/repos/{repo}", self._gh(sec)
            if action == "list_issues":
                d = await self._get(f"{base}/issues", h, params={"state": a.get("state") or "open", "per_page": 30})
                return "\n".join(f"#{i['number']} [{i['state']}] {i['title']}{' (PR)' if 'pull_request' in i else ''}" for i in d) or "(no issues)"
            if action == "list_pull_requests":
                d = await self._get(f"{base}/pulls", h, params={"state": a.get("state") or "open", "per_page": 30})
                return "\n".join(f"#{p['number']} [{p['state']}] {p['title']} ({p['head']['ref']} → {p['base']['ref']})" for p in d) or "(no pull requests)"
            if action == "create_issue":
                d = await self._post(f"{base}/issues", {"title": a["title"], "body": a.get("body") or ""}, h)
                return f"issue #{d['number']} created: {d['html_url']}"
            if action == "comment":
                d = await self._post(f"{base}/issues/{int(a['number'])}/comments", {"body": a["body"]}, h)
                return f"comment posted: {d['html_url']}"
        if iid == "gitlab":
            proj = (a.get("project") or cfg.get("default_project") or "").strip()
            if not proj:
                raise ValueError("project is required (no default project configured)")
            base, h = f"{cfg.get('base_url') or 'https://gitlab.com'}/api/v4/projects/{quote(proj, safe='')}", {"PRIVATE-TOKEN": sec["token"]}
            if action == "list_issues":
                d = await self._get(f"{base}/issues", h, params={"state": "opened", "per_page": 30})
                return "\n".join(f"#{i['iid']} {i['title']}" for i in d) or "(no issues)"
            if action == "create_issue":
                d = await self._post(f"{base}/issues", {"title": a["title"], "description": a.get("description") or ""}, h)
                return f"issue #{d['iid']} created: {d['web_url']}"
        if iid == "linear":
            if action == "list_teams":
                d = await self._linear(sec, "{ teams { nodes { id key name } } }")
                return "\n".join(f"{t['id']}  {t['key']}  {t['name']}" for t in d["teams"]["nodes"]) or "(no teams)"
            if action == "create_issue":
                d = await self._linear(sec, "mutation($i: IssueCreateInput!) { issueCreate(input: $i) { success issue { identifier url } } }",
                                       {"i": {"teamId": a["team_id"], "title": a["title"], "description": a.get("description") or ""}})
                iss = d["issueCreate"]["issue"]
                return f"issue {iss['identifier']} created: {iss['url']}"
        if iid == "jira":
            base, auth = cfg["base_url"], (cfg["email"], sec["api_token"])
            if action == "search":
                d = await self._get(f"{base}/rest/api/3/search/jql", params={"jql": a["jql"], "maxResults": 30, "fields": "summary,status"}, auth=auth)
                return "\n".join(f"{i['key']} [{i['fields']['status']['name']}] {i['fields']['summary']}" for i in d.get("issues", [])) or "(no issues)"
            if action == "create_issue":
                desc = {"type": "doc", "version": 1, "content": [{"type": "paragraph", "content": [{"type": "text", "text": a.get("description") or a["summary"]}]}]}
                d = await self._post(f"{base}/rest/api/3/issue", {"fields": {"project": {"key": a["project_key"]}, "summary": a["summary"], "description": desc,
                                                                             "issuetype": {"name": a.get("issue_type") or "Task"}}}, auth=auth)
                return f"issue {d['key']} created: {base}/browse/{d['key']}"
        if iid == "notion":
            h = self._notion(sec)
            if action == "search":
                d = await self._post("https://api.notion.com/v1/search", {"query": a["query"], "page_size": 15}, h)
                out = []
                for it in d.get("results", []):
                    title = ""
                    for p in (it.get("properties") or {}).values():
                        if p.get("type") == "title" and p.get("title"):
                            title = "".join(t.get("plain_text", "") for t in p["title"])
                    if not title and it.get("title"):
                        title = "".join(t.get("plain_text", "") for t in it["title"])
                    out.append(f"{it['object']} {it['id']}  {title or '(untitled)'}  {it.get('url', '')}")
                return "\n".join(out) or "(nothing shared with the integration matches)"
            if action == "read_page":
                d = await self._get(f"https://api.notion.com/v1/blocks/{a['page_id']}/children", h, params={"page_size": 100})
                lines = []
                for b in d.get("results", []):
                    rich = (b.get(b["type"]) or {}).get("rich_text") or []
                    if rich:
                        lines.append("".join(t.get("plain_text", "") for t in rich))
                return "\n".join(lines) or "(no text blocks)"
            if action == "create_page":
                parent = a.get("parent_id") or cfg.get("default_parent")
                if not parent:
                    raise ValueError("parent_id is required (no default parent configured)")
                paras = [p.strip() for p in a["content"].split("\n\n") if p.strip()][:90]
                body = {"parent": {"page_id": parent}, "properties": {"title": {"title": [{"text": {"content": a["title"][:200]}}]}},
                        "children": [{"object": "block", "type": "paragraph", "paragraph": {"rich_text": [{"text": {"content": p[:1900]}}]}} for p in paras]}
                d = await self._post("https://api.notion.com/v1/pages", body, h)
                return f"page created: {d.get('url')}"
        if iid == "tavily":
            d = await self._post("https://api.tavily.com/search", {"query": a["query"], "max_results": max(1, min(int(a.get("max_results") or 5), 10))},
                                 {"Authorization": f"Bearer {sec['api_key']}"})
            return "\n\n".join(f"{r['title']}\n{r['url']}\n{(r.get('content') or '')[:400]}" for r in d.get("results", [])) or "(no results)"
        if iid == "brave":
            d = await self._get("https://api.search.brave.com/res/v1/web/search", {"X-Subscription-Token": sec["api_key"], "Accept": "application/json"},
                                params={"q": a["query"], "count": max(1, min(int(a.get("count") or 5), 10))})
            return "\n\n".join(f"{r['title']}\n{r['url']}\n{(r.get('description') or '')[:400]}" for r in d.get("web", {}).get("results", [])) or "(no results)"
        if iid == "web":
            url = _public_only(a["url"].strip())
            async with httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False) as cl:
                for _ in range(4):  # follow redirects by hand so every hop is checked against the local-network block
                    r = await cl.get(url, headers={"User-Agent": "AgentSpace (web reader)"})
                    if r.is_redirect and r.headers.get("location"):
                        url = _public_only(str(r.url.join(r.headers["location"])))
                        continue
                    break
            if r.status_code >= 400:
                raise IntegrationError(f"HTTP {r.status_code}")
            ctype = r.headers.get("content-type", "")
            text = _html_text(r.text) if "html" in ctype else r.text if ("text" in ctype or "json" in ctype) else f"(binary content: {ctype})"
            return f"{url}\n\n{text}"
        if iid == "webhook":
            h = {}
            if sec.get("header") and ":" in sec["header"]:
                k, v = sec["header"].split(":", 1)
                h[k.strip()] = v.strip()
            await self._post(sec["url"], {"event": a["event"], "data": a.get("data") or {}, "source": "agent-space", "ts": time.time()}, h)
            return "event sent"
        raise IntegrationError(f"unknown action {iid}.{action}")


def tool_name_is_integration(name: str) -> bool:
    return "__" in name and name.split("__", 1)[0] in CATALOG


__all__ = ["CATALOG", "CATEGORIES", "Integrations", "tool_name_is_integration"]
