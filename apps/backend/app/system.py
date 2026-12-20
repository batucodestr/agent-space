from __future__ import annotations

import platform
import shutil
import subprocess

import psutil

TOOLS = {
    "git": ["git", "--version"], "node": ["node", "--version"], "npm": ["npm", "--version"],
    "pnpm": ["pnpm", "--version"], "python": ["python3", "--version"], "docker": ["docker", "--version"],
    "ssh": ["ssh", "-V"], "tailscale": ["tailscale", "version"], "claude": ["claude", "--version"],
}


def _version(cmd: list[str]) -> str | None:
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=5)
        out = (r.stdout or r.stderr).strip().splitlines()
        return out[0] if out else ""
    except Exception:
        return None


def detect_tools() -> dict[str, dict]:
    res = {}
    for name, cmd in TOOLS.items():
        path = shutil.which(cmd[0])
        res[name] = {"installed": path is not None, "path": path, "version": _version(cmd) if path else None}
    return res


def system_info() -> dict:
    return {
        "os": platform.system(), "os_version": platform.release(), "arch": platform.machine(),
        "hostname": platform.node(), "python": platform.python_version(), "cpu_count": psutil.cpu_count(),
    }


def metrics() -> dict:
    vm, du = psutil.virtual_memory(), psutil.disk_usage("/")
    return {"cpu_percent": psutil.cpu_percent(interval=None), "mem_percent": vm.percent,
            "mem_used": vm.used, "mem_total": vm.total, "disk_percent": du.percent}


def docker_info() -> dict:
    if not shutil.which("docker"):
        return {"available": False, "contexts": []}
    try:
        r = subprocess.run(["docker", "context", "ls", "--format", "{{.Name}}\t{{.DockerEndpoint}}\t{{.Current}}"],
                           capture_output=True, text=True, timeout=5)
        ctx = [dict(zip(("name", "endpoint", "current"), l.split("\t"))) for l in r.stdout.splitlines() if l]
        d = subprocess.run(["docker", "info", "--format", "{{.ServerVersion}}"], capture_output=True, text=True, timeout=8)
        return {"available": True, "daemon_running": d.returncode == 0 and bool(d.stdout.strip()), "contexts": ctx}
    except Exception:
        return {"available": True, "daemon_running": False, "contexts": []}
