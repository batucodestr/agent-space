"""Keyless "sign in with your Claude account" through Anthropic's official `ant` CLI.

`ant auth login` opens the browser, the user signs in to their Claude Console account and picks a workspace; the CLI stores a short-lived,
workspace-scoped OAuth token on this machine. Agent Space never sees a password or a long-lived key: before each call it asks the CLI for the
current access token (`ant auth print-credentials --access-token`, which renews it when needed) and sends it as `Authorization: Bearer`.
Docs: https://platform.claude.com/docs/en/manage-claude/authentication#sign-in-with-the-cli
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from .oshelp import NO_WINDOW

INSTALL = {
    "brew": "brew install anthropics/tap/ant",
    "curl": "curl -fsSL https://platform.claude.com/install/ant.sh | sh",
    # no Windows installer script exists: the release zip holds ant.exe (Windows ARM: ..._windows_arm64.zip)
    "windows": "github.com/anthropics/anthropic-cli/releases › ant_<sürüm>_windows_amd64.zip içindeki ant.exe'yi PATH'teki bir klasöre koyun",
}
_EXTRA_PATHS = ["/opt/homebrew/bin", "/usr/local/bin", str(Path.home() / ".local/bin"), str(Path.home() / "go/bin"), str(Path.home() / ".ant/bin")]
_login: dict = {"proc": None, "ts": 0.0}
_cache: dict = {"ts": 0.0, "token": None}
TOKEN_TTL = 120  # seconds we reuse a token before asking the CLI again (it is valid much longer and the CLI renews it)


def bundled_ant() -> str | None:
    """The ant CLI shipped inside the desktop package (PyInstaller puts it under <bundle>/ant/)."""
    base = getattr(sys, "_MEIPASS", None)
    if not base:
        return None
    p = Path(base) / "ant" / ("ant.exe" if sys.platform == "win32" else "ant")
    return str(p) if p.is_file() else None


def ant_path() -> str | None:
    """A user-installed ant wins (it may be newer); otherwise the copy bundled with the desktop app."""
    path = os.environ.get("PATH", "") + os.pathsep + os.pathsep.join(_EXTRA_PATHS)
    return shutil.which("ant", path=path) or bundled_ant()


def _env() -> dict:
    # an API key or token in the environment would win over the sign-in (credential precedence): leave them out
    return {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")}


def _run(args: list[str], timeout: float = 20) -> subprocess.CompletedProcess:
    exe = ant_path()
    if exe is None:
        raise FileNotFoundError("ant")
    return subprocess.run([exe, *args], capture_output=True, text=True, timeout=timeout, env=_env(), stdin=subprocess.DEVNULL,
                          **NO_WINDOW)


def access_token(force: bool = False) -> str | None:
    """Current access token, or None when the CLI is missing or nobody is signed in."""
    if not force and _cache["token"] and time.time() - _cache["ts"] < TOKEN_TTL:
        return _cache["token"]
    try:
        r = _run(["auth", "print-credentials", "--access-token"])
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        _cache.update(ts=0.0, token=None)
        return None
    tok = r.stdout.strip().splitlines()[-1].strip() if r.returncode == 0 and r.stdout.strip() else None
    if tok and (" " in tok or len(tok) < 20):
        tok = None
    _cache.update(ts=time.time() if tok else 0.0, token=tok)
    return tok


def cached_signed_in() -> bool:
    """Cheap check for list views (no subprocess)."""
    return bool(_cache["token"]) and time.time() - _cache["ts"] < 3600


def status() -> dict:
    exe = ant_path()
    if exe is None:
        return dict(installed=False, signed_in=False, workspace=None, install=INSTALL)
    tok = access_token(force=True)
    workspace = None
    try:
        out = _run(["auth", "status"], timeout=15).stdout
        for line in out.splitlines():
            if "(active)" in line and "Workspace" in line:
                workspace = line.split("Workspace", 1)[1].strip() or None
    except (subprocess.TimeoutExpired, OSError):
        pass
    return dict(installed=True, signed_in=bool(tok), workspace=workspace, install=INSTALL)


def start_login() -> dict:
    """Start the browser sign-in. The CLI opens the user's browser; the UI polls status() until it is signed in."""
    exe = ant_path()
    if exe is None:
        raise FileNotFoundError("ant")
    old = _login["proc"]
    if old is not None and old.poll() is None:
        if time.monotonic() - _login["ts"] < 15:  # its browser page is only just opening: a second click must not open another one
            return dict(started=True)
        old.terminate()  # the user closed that page and wants a new one
    _login["proc"] = subprocess.Popen([exe, "auth", "login"], env=_env(), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     start_new_session=True, **NO_WINDOW)
    _login["ts"] = time.monotonic()
    _cache.update(ts=0.0, token=None)
    return dict(started=True)


def forget() -> None:
    _cache.update(ts=0.0, token=None)
