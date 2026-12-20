"""Smoke test for a packaged build: start it with an empty data folder, check the real HTTP API and UI, then quit it via the UI's
quit endpoint and make sure the process exits. Usage: python packaging/smoke_test.py <path-to-executable> [port]
Exit code 0 = PASS. Prints every check so CI logs show what was actually verified."""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

# Windows consoles default to cp1252; diagnostics contain Turkish text.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8", errors="replace")
    except AttributeError:
        pass

exe, port = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 8797
home = Path(tempfile.mkdtemp()) / "as-home"
env = {**os.environ, "AGENT_SPACE_HOME": str(home), "AGENT_SPACE_PORT": str(port), "AGENT_SPACE_NO_BROWSER": "1"}
B = f"http://127.0.0.1:{port}"
fails = 0


def check(ok, msg):
    global fails
    print(("PASS " if ok else "FAIL ") + msg, flush=True)
    fails += not ok


def req(path, method="GET", token=None):
    r = urllib.request.Request(B + path, method=method, headers={"X-Agent-Space-Token": token} if token else {})
    try:
        with urllib.request.urlopen(r, timeout=60) as x:  # /api/system and diagnostics probe several tools; slow on CI Windows
            body = x.read()
            return x.status, body
    except urllib.error.HTTPError as e:
        return e.code, e.read()


# Windows: start the windowless exe the way a double-click does - no console and no stdin/stdout/stderr at all. (With redirected
# output the app gets valid streams and a crash that only happens on a real double-click stays hidden.)
WIN = exe.lower().endswith(".exe")
if WIN:
    proc = subprocess.Popen([exe], env=env, stdin=None, stdout=None, stderr=None, close_fds=True,
                            creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP)
else:
    proc = subprocess.Popen([exe], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)


def tail() -> str:
    logf = home / "desktop.log"
    out = logf.read_text(errors="replace")[-3000:] if logf.exists() else "(no desktop.log)"
    if proc.stdout is not None and proc.poll() is not None:
        out += "\n" + proc.stdout.read().decode(errors="replace")[-3000:]
    return out


t0 = time.time()
up = False
while time.time() - t0 < 90:
    try:
        up = req("/api/health")[0] == 200
    except Exception:
        up = False
    if up or proc.poll() is not None:
        break
    time.sleep(0.5)
check(up, f"server answered /api/health in {time.time() - t0:.1f}s")
if not up:
    print(tail() if proc.poll() is not None else "(still running, no answer)\n" + tail())
    proc.kill()
    sys.exit(1)
tok = (home / "token").read_text().strip()
if WIN:
    lg = (home / "desktop.log").read_text(errors="replace") if (home / "desktop.log").exists() else ""
    check("no console" in lg, "started like a double-click (no console, no std streams) and still came up")
check(oct((home / "token").stat().st_mode & 0o777) in ("0o600",) or os.name == "nt", "token file is owner-only")
s, b = req("/")
check(s == 200 and b"<div id=\"root\">" in b, "bundled UI served at /")
check(req("/api/agents")[0] == 401, "API refuses requests without the token")
s, b = req("/api/agents", token=tok)
check(s == 200 and len(json.loads(b)) > 0, "API with token lists agents")
s, b = req("/api/system", token=tok)
check(s == 200 and json.loads(b).get("desktop") is True, "desktop mode reported")
s, b = req("/api/diagnostics", token=tok)
d = json.loads(b) if s == 200 else []
check(s == 200 and any(x["name"] == "Veritabanı" and x["status"] == "ok" for x in d), "diagnostics run; database ok")
for x in d:
    print(f"     {x['status']:4} {x['name']}: {x['detail'][:120]}")
s, b = req("/api/ai-providers", token=tok)
check(s == 200 and all(not p["has_key"] for p in json.loads(b)), "no AI key present by default (no developer key bundled)")
s, b = req("/api/claude-signin/status", token=tok)
st = json.loads(b) if s == 200 else {}
check(s == 200 and st.get("installed") is True and st.get("signed_in") is False,
      "bundled ant CLI found and runs (Claude sign-in available, not signed in)")
s, _ = req("/api/desktop/quit", "POST", token=tok)
check(s == 200, "quit endpoint accepted")
try:
    proc.wait(timeout=20)
    check(True, f"process exited (code {proc.returncode})")
except subprocess.TimeoutExpired:
    proc.kill()
    check(False, "process did not exit after quit")
print("SMOKE TEST", "PASS" if fails == 0 else f"FAIL ({fails})")
sys.exit(1 if fails else 0)
