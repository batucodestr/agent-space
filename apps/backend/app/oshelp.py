"""Small OS-specific helpers: owner-only files and killing a whole process tree.

POSIX uses mode bits and process groups. Windows has neither: mode bits only carry the read-only flag, so owner-only
access is enforced with the file's ACL (icacls), and a child started through cmd.exe is stopped with `taskkill /T`,
which also stops the commands cmd.exe started."""
from __future__ import annotations

import os
import re
import signal
import stat
import subprocess
from pathlib import Path

WINDOWS = os.name == "nt"
# Pass **NO_WINDOW to every subprocess call. The packaged Windows app has no console, so each console program it starts would
# otherwise open a window of its own: they pop up one after another.
NO_WINDOW: dict = {"creationflags": 0x08000000} if WINDOWS else {}  # CREATE_NO_WINDOW


def _run(argv: list[str], cwd: Path | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(argv, cwd=cwd, capture_output=True, timeout=15, **NO_WINDOW)


def _win_user() -> str:
    dom, user = os.environ.get("USERDOMAIN", ""), os.environ.get("USERNAME", "")
    return f"{dom}\\{user}" if dom else user


def restrict_to_owner(path: Path) -> None:
    """Make a file (0600) or directory (0700) reachable only by the current user. Raises if that cannot be done."""
    path = Path(path)
    if not WINDOWS:
        os.chmod(path, 0o700 if path.is_dir() else 0o600)
        return
    grant = f"{_win_user()}:(OI)(CI)F" if path.is_dir() else f"{_win_user()}:F"
    r = _run(["icacls", str(path), "/inheritance:r", "/grant:r", grant])
    if r.returncode == 0:
        # Explicit entries survive /inheritance:r. Python's mkdir(mode=0o700) on Windows adds SYSTEM, Administrators and
        # OWNER RIGHTS; remove those (by SID, so it works on any Windows language) and CREATOR OWNER.
        r = _run(["icacls", str(path), "/remove:g", "*S-1-5-18", "*S-1-5-32-544", "*S-1-3-4", "*S-1-3-0"])
    if r.returncode != 0:
        raise PermissionError(f"icacls could not restrict {path}: {r.stdout.decode(errors='replace').strip()[-300:]}")


_ACE = re.compile(r"^(.*?):((?:\([^)]*\))+)\s*$")


def acl_principals(path: Path) -> list[tuple[str, str]] | None:
    """Windows only: [(principal, rights)] of a file's ACL, or None if it cannot be read."""
    path = Path(path)
    r = _run(["icacls", path.name], cwd=path.parent)  # relative name: the first output line starts with it, whatever the path's encoding
    if r.returncode != 0:
        return None
    out = []
    for i, line in enumerate(r.stdout.decode(errors="replace").splitlines()):
        line = line[len(path.name):] if i == 0 and line.startswith(path.name) else line
        m = _ACE.match(line.strip())
        if m:
            out.append((m.group(1).strip(), m.group(2)))
    return out


def owner_only(path: Path) -> bool:
    """True if only the current user can open the file (POSIX: no group/other bits; Windows: every ACE, explicit or
    inherited from the owner-only data folder, is the current user's)."""
    path = Path(path)
    if not WINDOWS:
        return stat.S_IMODE(path.stat().st_mode) & 0o077 == 0
    aces = acl_principals(path)
    me = _win_user().lower()
    return bool(aces) and all(p.lower() == me for p, _ in aces)


def make_private(path: Path) -> None:
    """Call right after writing a secret file. POSIX files are already created 0600; on Windows the ACL is set
    explicitly rather than trusting inheritance from the data folder."""
    if WINDOWS:
        restrict_to_owner(path)


def describe_access(path: Path) -> str:
    """Human/test-readable access summary: the mode on POSIX, the ACL entries on Windows."""
    if not WINDOWS:
        return oct(stat.S_IMODE(Path(path).stat().st_mode))
    return f"user={_win_user()!r} acl={acl_principals(path)!r}"


def kill_tree(proc, hard: bool = True) -> None:
    """Stop a child started with start_new_session=True (POSIX) and everything it started."""
    try:
        if WINDOWS:
            _run(["taskkill", "/PID", str(proc.pid), "/T", "/F"])
            if proc.returncode is None:
                proc.kill()
        else:
            os.killpg(proc.pid, signal.SIGKILL if hard else signal.SIGTERM)
    except (ProcessLookupError, PermissionError, OSError):
        try:
            proc.kill()
        except ProcessLookupError:
            pass
