"""Desktop entry point for the packaged Agent Space (macOS .app, Windows .exe, Linux bundle).

It starts the same FastAPI backend that `scripts/start.sh` runs, serves the bundled UI on 127.0.0.1 only, and opens the default
browser. The access token goes in the URL *fragment* (#token=...), which browsers never send to the server and servers never log;
the UI moves it into sessionStorage and removes it from the address bar. Data lives in the same place as a source install
(~/.agent-space, or AGENT_SPACE_HOME), so switching between the two keeps all settings, keys and history.
"""
from __future__ import annotations

import json
import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

APP_NAME = "Agent Space"


def bundle_dir() -> Path:
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[1]))


def home_dir() -> Path:
    return Path(os.environ.get("AGENT_SPACE_HOME") or Path.home() / ".agent-space")


def log(msg: str) -> None:
    h = home_dir()
    h.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd = os.open(h / "desktop.log", os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, "a", encoding="utf-8") as f:
        f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")


def ensure_std_streams() -> bool:
    """A windowless app (Windows .exe started by double-click) has no console, so sys.stdout/sys.stderr are None and anything that
    writes to them (uvicorn's log setup calls sys.stdout.isatty()) crashes. Send them to desktop.log instead. Returns True if it had to."""
    if sys.stdout is not None and sys.stderr is not None:
        return False
    h = home_dir()
    h.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd = os.open(h / "desktop.log", os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    stream = os.fdopen(fd, "a", encoding="utf-8", errors="replace", buffering=1)
    if sys.stdout is None:
        sys.stdout = stream
    if sys.stderr is None:
        sys.stderr = stream
    return True


def running_instance(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1.5) as r:
            return json.load(r).get("status") == "ok"
    except Exception:
        return False


def port_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) != 0


def fail(msg: str) -> None:
    """Show a readable error: a native dialog where possible, always the log file."""
    log("ERROR " + msg)
    if sys.platform == "darwin":
        os.system("osascript -e " + json.dumps(f'display alert "{APP_NAME}" message {json.dumps(msg)} as critical') + " >/dev/null 2>&1")
    elif sys.platform.startswith("win"):
        try:
            import ctypes
            ctypes.windll.user32.MessageBoxW(0, msg, APP_NAME, 0x10)
        except Exception:
            pass
    if sys.stderr is not None:
        print(msg, file=sys.stderr)
    sys.exit(1)


def main() -> None:
    if ensure_std_streams():
        log("no console: output goes to this file")
    port = int(os.environ.get("AGENT_SPACE_PORT", "8787"))
    os.environ["AGENT_SPACE_PORT"] = str(port)
    os.environ.setdefault("AGENT_SPACE_STATIC", str(bundle_dir() / "frontend_dist"))
    os.environ["AGENT_SPACE_DESKTOP"] = "1"  # enables the token-protected "quit" endpoint used by the UI's Quit button
    token_file = home_dir() / "token"
    if running_instance(port):  # already running: just open it
        tok = token_file.read_text().strip() if token_file.exists() else ""
        webbrowser.open(f"http://127.0.0.1:{port}/#token={tok}")
        return
    if not port_free(port):
        fail(f"127.0.0.1:{port} başka bir program tarafından kullanılıyor. O programı kapatın ya da AGENT_SPACE_PORT ile başka bir port seçin.")
    if not (Path(os.environ["AGENT_SPACE_STATIC"]) / "index.html").is_file():
        fail("Paket bozuk: arayüz dosyaları bulunamadı. Uygulamayı yeniden indirin.")

    sys.path.insert(0, str(bundle_dir() / "backend"))
    try:
        import uvicorn
        from app.main import create_app
        app = create_app()
    except Exception as e:  # e.g. the OS vault is selected but locked: say so instead of silently dying
        fail(f"Agent Space başlatılamadı: {e}")

    def open_browser() -> None:
        for _ in range(100):
            if running_instance(port):
                tok = token_file.read_text().strip()
                webbrowser.open(f"http://127.0.0.1:{port}/#token={tok}")
                return
            time.sleep(0.2)
        log("server did not answer within 20 s")

    if os.environ.get("AGENT_SPACE_NO_BROWSER") != "1":  # set by the CI smoke test
        threading.Thread(target=open_browser, daemon=True).start()
    log(f"starting on 127.0.0.1:{port}, data in {home_dir()}")
    try:
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning", access_log=False))
    except Exception as e:
        fail(f"Agent Space başlatılamadı: {e}")
    app.state.quit = lambda: setattr(server, "should_exit", True)  # the UI's "Quit" button (token-protected endpoint)
    server.run()
    log("stopped")


if __name__ == "__main__":
    main()
