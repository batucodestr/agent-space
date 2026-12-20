import time

import pytest
from conftest import db_url_of
from fake_comfy import FakeComfy
from fake_llm import oa_text
from test_runtimes import configure, llm  # noqa: F401

from app.core import Services


@pytest.fixture()
def comfy():
    made = []

    def make(**kw):
        s = FakeComfy(**kw)
        made.append(s)
        return s

    yield make
    for s in made:
        s.stop()


def setup(env, comfy_server, checkpoint="sdxl_base.safetensors"):
    r = env.c.put("/api/content/config", json=dict(comfyui_url=comfy_server.url, checkpoint=checkpoint))
    assert r.status_code == 200, r.text


def wait(fn, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v:
            return v
        time.sleep(0.05)
    raise AssertionError("condition not reached")


def new_task(env, **kw):
    r = env.c.post("/api/content/tasks", json=dict(title="Why async matters", topic="asyncio basics", format="reel", **kw))
    assert r.status_code == 201, r.text
    return r.json()


def job_done(env, jid, want="done"):
    return wait(lambda: (j := env.c.get("/api/content/jobs").json() and next(x for x in env.c.get("/api/content/jobs").json() if x["id"] == jid)) and j["status"] == want and j)


def test_content_agents_exist_at_level_one_and_endpoints_need_the_token(env):
    ids = {a["id"]: a for a in env.c.get("/api/agents").json()}
    for k in ("content_researcher", "content_strategist", "scriptwriter", "visual_director", "media_producer", "content_qa"):
        assert ids[k]["permission_level"] == 1 and ids[k]["status"] == "offline"  # offline until a real runtime is verified
    from fastapi.testclient import TestClient
    anon = TestClient(env.app)
    assert anon.get("/api/content/tasks").status_code == 401


def test_config_validation_and_status_lists_real_checkpoints(env, comfy):
    c = comfy(checkpoints=("a.safetensors", "b.safetensors"))
    assert env.c.put("/api/content/config", json=dict(comfyui_url="http://example.com:8188")).status_code == 400  # cleartext off-box refused
    assert env.c.put("/api/content/config", json=dict(steps=0)).status_code == 400
    setup(env, c, "a.safetensors")
    st = env.c.get("/api/content/status").json()
    assert st["reachable"] and st["checkpoints"] == ["a.safetensors", "b.safetensors"] and st["configured_checkpoint"] == "a.safetensors"
    env.c.put("/api/content/config", json=dict(comfyui_url="http://127.0.0.1:1"))
    down = env.c.get("/api/content/status").json()
    assert down["reachable"] is False and down["error"]


def test_task_validation_and_human_edits(env):
    assert env.c.post("/api/content/tasks", json=dict(title="x", format="tiktok")).status_code == 400
    assert env.c.post("/api/content/tasks", json=dict(title=" ", format="reel")).status_code == 400
    t = new_task(env)
    t2 = env.c.put(f"/api/content/tasks/{t['id']}", json=dict(script="HOOK: hi", title="New title")).json()
    assert t2["script"] == "HOOK: hi" and t2["title"] == "New title" and t2["script_state"] == "none"
    assert env.c.get("/api/content/tasks/nope").status_code == 404


def test_script_goes_through_the_real_agent_runtime_and_a_human_edit_wins(env, llm):
    s = llm(script=[oa_text("1. Hook: asyncio is not threads.\n2. Main explanation: ...")])
    t = new_task(env)
    # no verified runtime yet: the request is accepted but the task waits; nothing is faked
    r = env.c.post(f"/api/content/tasks/{t['id']}/script", json={})
    assert r.status_code == 202 and r.json()["script_state"] == "queued" and r.json()["script"] == ""
    configure(env, s, agent="scriptwriter", verify=False)
    env.c.post("/api/agents/scriptwriter/runtime/check")
    got = wait(lambda: (x := env.c.get(f"/api/content/tasks/{t['id']}").json()) and x["script_state"] == "ready" and x)
    assert got["script"].startswith("1. Hook")
    sent = s.requests[0]["body"]["messages"]
    text = str(sent)
    assert "Batu Codes" in text and "asyncio basics" in text and "Turkish" in text and "Do not invent statistics" in text
    # the scriptwriter only reads: the Content Studio project is level-1 over the media directory
    projects = env.c.get("/api/projects").json()
    assert any(p["name"] == "Batu Codes Content Studio" for p in projects)
    # human edit afterwards is never overwritten by a later sync
    env.c.put(f"/api/content/tasks/{t['id']}", json=dict(script="my own words"))
    assert env.c.get(f"/api/content/tasks/{t['id']}").json()["script"] == "my own words"
    assert env.c.post(f"/api/content/tasks/{t['id']}/script", json=dict(agent_id="developer")).status_code == 400  # only content agents


def test_image_job_end_to_end_with_review_and_measured_usage(env, comfy):
    c = comfy()
    setup(env, c)
    t = new_task(env)
    jobs = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="neon server rack, clean vector style", aspect="9:16", quality="preview", seed=7)).json()
    assert len(jobs) == 1 and jobs[0]["status"] in ("queued", "running")
    j = job_done(env, jobs[0]["id"])
    wf = c.prompts[0]["prompt"]
    assert wf["1"]["inputs"]["ckpt_name"] == "sdxl_base.safetensors" and wf["2"]["inputs"]["text"].startswith("neon server rack")
    assert (wf["4"]["inputs"]["width"], wf["4"]["inputs"]["height"]) == (384, 672) and wf["5"]["inputs"]["seed"] == 7  # preview = half size
    asset = env.c.get("/api/content/assets", params=dict(task_id=t["id"])).json()[0]
    assert asset["id"] == j["asset_id"] and asset["review"] == "pending" and asset["meta"]["provenance"] == "ai_image" and asset["meta"]["generator"] == "comfyui"
    body = env.c.get(f"/api/content/assets/{asset['id']}/file")
    assert body.status_code == 200 and body.content.startswith(b"\x89PNG") and len(body.content) == asset["bytes"]
    assert (env.svc.content.media / t["id"] / f"{asset['id']}.png").is_file()
    assert j["usage"]["duration_s"] >= 0 and j["usage"]["bytes"] == asset["bytes"] and j["usage"]["external_cost_usd"] == 0.0
    assert env.c.post(f"/api/content/assets/{asset['id']}/review", json=dict(decision="maybe")).status_code == 400
    ok = env.c.post(f"/api/content/assets/{asset['id']}/review", json=dict(decision="approved", note="good")).json()
    assert ok["review"] == "approved"
    assert env.c.get("/api/content/assets", params=dict(review="approved")).json()[0]["id"] == asset["id"]
    rej = env.c.post(f"/api/content/assets/{asset['id']}/review", json=dict(decision="rejected", note="text artifacts")).json()
    assert rej["review"] == "rejected" and rej["review_note"] == "text artifacts"
    u = env.c.get("/api/content/usage").json()
    assert u["image_jobs_done"] == 1 and u["external_api_cost_usd"] == 0.0 and u["per_quality"]["preview"]["jobs"] == 1 and u["per_quality"]["final"]["median_s"] is None
    audit = [a["action"] for a in env.c.get("/api/audit").json()]
    assert "content.image.request" in audit and "content.asset.approved" in audit and "content.asset.rejected" in audit


def test_final_quality_uses_full_size_and_limits_hold(env, comfy):
    c = comfy()
    setup(env, c)
    t = new_task(env)
    pid = f"/api/content/tasks/{t['id']}/images"
    assert env.c.post(pid, json=dict(prompt="x", aspect="3:2")).status_code == 400
    assert env.c.post(pid, json=dict(prompt="x", count=9)).status_code == 422  # no mass variations
    assert env.c.post(pid, json=dict(prompt="", aspect="1:1")).status_code == 400
    assert env.c.post(pid, json=dict(prompt="x" * 2001)).status_code == 400
    assert env.c.post(pid, json=dict(prompt="x", quality="ultra")).status_code == 400
    j = env.c.post(pid, json=dict(prompt="ok", aspect="4:5", quality="final")).json()[0]
    job_done(env, j["id"])
    w = c.prompts[0]["prompt"]["4"]["inputs"]
    assert (w["width"], w["height"]) == (896, 1120)


def test_missing_checkpoint_is_a_clear_error(env, comfy):
    c = comfy()
    env.c.put("/api/content/config", json=dict(comfyui_url=c.url))
    t = new_task(env)
    r = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="x"))
    assert r.status_code == 400 and "checkpoint" in r.json()["detail"]


@pytest.mark.parametrize("mode,needle", [("error", "CUDA out of memory"), ("reject", "rejected the workflow"), ("badbytes", "not a PNG")])
def test_failures_are_reported_and_never_leave_an_asset(env, comfy, mode, needle):
    c = comfy(mode=mode, polls=0)
    setup(env, c)
    t = new_task(env)
    j = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="x")).json()[0]
    done = job_done(env, j["id"], "failed")
    assert needle in done["error"] and done["asset_id"] is None
    assert env.c.get("/api/content/assets").json() == []
    assert not list(env.svc.content.media.rglob("*.png"))


def test_unreachable_comfyui_fails_visibly(env):
    env.c.put("/api/content/config", json=dict(comfyui_url="http://127.0.0.1:1", checkpoint="x.safetensors"))
    t = new_task(env)
    j = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="x")).json()[0]
    assert job_done(env, j["id"], "failed")["error"]


def test_timeout_interrupts_comfyui(env, comfy):
    c = comfy(mode="never")
    setup(env, c)
    env.svc.content.set_config(timeout_s=1)
    t = new_task(env)
    j = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="x")).json()[0]
    d = job_done(env, j["id"], "failed")
    assert "exceeded" in d["error"] and c.interrupts >= 1


def test_jobs_run_one_at_a_time_and_a_running_job_can_be_cancelled(env, comfy):
    c = comfy(polls=0, job_seconds=0.6)
    setup(env, c)
    t = new_task(env)
    js = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="x", count=3)).json()
    wait(lambda: any(j["status"] == "running" for j in env.c.get("/api/content/jobs").json()))
    third = js[2]["id"]
    assert env.c.post(f"/api/content/jobs/{third}/cancel").json()["status"] in ("cancelled", "running", "queued")
    for j in js[:2]:
        job_done(env, j["id"])
    job_done(env, third, "cancelled")
    assert c.max_active == 1  # never two heavy jobs at once
    assert env.c.post(f"/api/content/jobs/{js[0]['id']}/cancel").status_code == 409  # already finished


def test_restart_fails_interrupted_jobs_and_asset_paths_cannot_escape(env, comfy):
    c = comfy(mode="never")
    setup(env, c)
    t = new_task(env)
    j = env.c.post(f"/api/content/tasks/{t['id']}/images", json=dict(prompt="x")).json()[0]
    wait(lambda: env.c.get("/api/content/jobs").json()[0]["status"] == "running")
    svc2 = Services(env.svc.home, db_url=db_url_of(env.svc))
    assert svc2.content.job(j["id"])["status"] == "failed" and "restart" in svc2.content.job(j["id"])["error"]
    # tampered DB row pointing outside the media folder is refused
    from sqlalchemy.orm import Session
    from app.db import ContentAssetRow
    with Session(env.svc.engine) as s:
        s.add(ContentAssetRow(id="evil", task_id=t["id"], kind="image", path="../../token", mime="image/png", bytes=1, created=time.time(), meta={}))
        s.commit()
    assert env.c.get("/api/content/assets/evil/file").status_code == 403
