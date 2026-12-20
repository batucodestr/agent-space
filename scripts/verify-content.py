#!/usr/bin/env python3
"""Real-hardware check for Content Studio milestone 1. Needs: Agent Space running, ComfyUI running with one checkpoint.
It makes ONE real preview image through the Agent Space API and reports what was measured. Nothing is mocked here.

  python3 scripts/verify-content.py [--api http://127.0.0.1:8787] [--comfy http://127.0.0.1:8188] [--checkpoint NAME.safetensors]
The access token is read from ~/.agent-space/token (or AGENT_SPACE_TOKEN)."""
import argparse, json, os, pathlib, sys, time, urllib.request

ap = argparse.ArgumentParser()
ap.add_argument("--api", default="http://127.0.0.1:8787"); ap.add_argument("--comfy", default="http://127.0.0.1:8188"); ap.add_argument("--checkpoint")
ap.add_argument("--token-file"); ap.add_argument("--timeout", type=int, default=900)
a = ap.parse_args()

def find_token() -> str:
    """The token is created by the BACKEND the first time it starts (file `token` in its data folder, mode 600). Nothing here invents one."""
    if os.environ.get("AGENT_SPACE_TOKEN"):
        return os.environ["AGENT_SPACE_TOKEN"].strip()
    cands = [pathlib.Path(a.token_file).expanduser()] if a.token_file else []
    if os.environ.get("AGENT_SPACE_HOME"):
        cands.append(pathlib.Path(os.environ["AGENT_SPACE_HOME"]).expanduser() / "token")
    cands.append(pathlib.Path.home() / ".agent-space" / "token")
    for c in cands:
        if c.is_file():
            return c.read_text().strip()
    try:
        urllib.request.urlopen(a.api + "/api/health", timeout=5)
        why = "The backend answers, but its token file is not in the places above: it uses another data folder. Start it with AGENT_SPACE_HOME unset, or pass --token-file <its data folder>/token."
    except Exception:
        why = f"No Agent Space backend answers at {a.api}. Start it first (scripts/start.sh): the first start creates the token file."
    sys.exit("Token file not found. Looked in: " + ", ".join(str(c) for c in cands) + "\n" + why)


token = find_token()
H = {"X-Agent-Space-Token": token, "content-type": "application/json"}


def call(m, p, b=None, raw=False):
    r = urllib.request.Request(a.api + p, method=m, headers=H, data=json.dumps(b).encode() if b is not None else None)
    with urllib.request.urlopen(r, timeout=60) as x:
        return x.read() if raw else json.load(x)


def step(ok, msg):
    print(("PASS " if ok else "FAIL ") + msg, flush=True)
    if not ok:
        sys.exit(1)


call("PUT", "/api/content/config", {"comfyui_url": a.comfy})
st = call("GET", "/api/content/status")
step(st["reachable"], f"ComfyUI reachable at {a.comfy}" + (f" ({st['error']})" if st.get("error") else ""))
step(bool(st["checkpoints"]), f"{len(st['checkpoints'])} checkpoint(s) installed: {st['checkpoints'][:5]}")
ck = a.checkpoint or st["configured_checkpoint"] or st["checkpoints"][0]
step(ck in st["checkpoints"], f"using checkpoint {ck}")
call("PUT", "/api/content/config", {"checkpoint": ck})
t = call("POST", "/api/content/tasks", {"title": "verify-content", "topic": "hardware check", "format": "reel"})
jobs = call("POST", f"/api/content/tasks/{t['id']}/images", {"prompt": "a minimal flat illustration of a server rack, dark blue background", "aspect": "1:1", "quality": "preview", "seed": 1})
jid, end = jobs[0]["id"], time.time() + a.timeout
while time.time() < end:
    j = next(x for x in call("GET", f"/api/content/jobs?task_id={t['id']}") if x["id"] == jid)
    if j["status"] in ("done", "failed", "cancelled"):
        break
    time.sleep(2)
step(j["status"] == "done", f"job finished: {j['status']} {j.get('error') or ''}")
img = call("GET", f"/api/content/assets/{j['asset_id']}/file", raw=True)
step(img.startswith(b"\x89PNG") and len(img) > 2000, f"real PNG returned, {len(img)} bytes")
print(json.dumps(dict(duration_s=j["usage"]["duration_s"], bytes=j["usage"]["bytes"], host_ram_mb=[j["usage"]["host_ram_used_before_mb"], j["usage"]["host_ram_used_after_mb"]], size=f"{j['params']['width']}x{j['params']['height']}"), indent=1))
print("Open Agent Space → Content → the 'verify-content' task and look at the image yourself: a PNG is not proof the picture is good.")
