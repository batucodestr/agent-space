"""Flow engine against a scripted model server and a stand-in for the search service."""
import time

import pytest
from fake_llm import oa_text
from test_aiproviders import fake  # noqa: F401
from test_runtimes import llm  # noqa: F401

from app import flows


def n(i, kind, **c):
    return dict(id=i, kind=kind, config=c)


def e(*pairs):
    return [dict(source=a, target=b) for a, b in pairs]


def run(env, nodes, edges=(), until=lambda r: r["finished"], t=10):
    r = env.c.post("/api/flows/run", json=dict(nodes=nodes, edges=list(edges)))
    assert r.status_code == 202, r.text
    end = time.time() + t
    while time.time() < end:
        v = env.c.get(f"/api/flows/runs/{r.json()['id']}").json()
        if until(v):
            return v
        time.sleep(0.02)
    raise AssertionError(v)


@pytest.fixture()
def ai(env, fake):  # noqa: F811
    env.fake = fake
    r = env.c.put("/api/ai-providers/openai", json={"api_key": fake.key})
    assert r.status_code == 200, r.text
    return env


AI = dict(provider="openai", model="m")


def test_each_output_becomes_the_next_input(ai):
    ai.fake.script = [oa_text("ÖZET"), oa_text("ÇEVİRİ")]
    v = run(ai, [n("t", "text", text="uzun metin"), n("a", "ai", prompt="Özetle: {{girdi}}", **AI), n("b", "ai", prompt="Çevir", **AI), n("r", "result")],
            e(("t", "a"), ("a", "b"), ("b", "r")))
    assert v["status"] == "done" and v["steps"]["r"]["output"] == "ÇEVİRİ"
    sent = [q["body"]["messages"][-1]["content"] for q in ai.fake.requests]
    assert sent == ["Özetle: uzun metin", "Çevir\n\nÖZET"]
    assert all("tools" not in q["body"] for q in ai.fake.requests)


def test_two_inputs_are_joined(env):
    v = run(env, [n("a", "text", text="bir"), n("b", "text", text="iki"), n("r", "result")], e(("a", "r"), ("b", "r")))
    assert v["steps"]["r"]["output"] == "bir\n\n---\n\niki"


def test_cycles_unknown_nodes_and_dangling_edges_are_refused(env):
    def post(nodes, edges=()):
        return env.c.post("/api/flows/run", json=dict(nodes=nodes, edges=list(edges)))
    r = post([n("a", "text"), n("b", "text")], e(("a", "b"), ("b", "a")))
    assert r.status_code == 400 and "döngü" in r.json()["detail"]
    assert post([]).status_code == 400 and post([n("a", "shell")]).status_code == 400
    assert post([n("a", "text")], e(("a", "x"))).status_code == 400 and post([n("a", "text"), n("a", "text")]).status_code == 400


def test_a_failure_skips_what_follows_but_not_other_branches(env):
    v = run(env, [n("a", "ai", prompt="x", **AI), n("b", "result"), n("c", "text", text="ok"), n("d", "result")], e(("a", "b"), ("c", "d")))
    s = v["steps"]
    assert v["status"] == "failed" and "anahtar yok" in s["a"]["error"]
    assert s["b"]["status"] == "skipped" and s["d"]["output"] == "ok"


def test_usage_is_counted_and_the_budget_stops_the_flow(ai):
    resp = oa_text("tamam")
    resp["usage"] = {"prompt_tokens": 11, "completion_tokens": 5}
    ai.fake.script = [resp]
    run(ai, [n("a", "ai", prompt="x", **AI)])
    u = ai.c.get("/api/usage").json()
    assert u["month"]["tokens"] == 16 and u["by_agent"][0]["key"] == "Akışlar"
    ai.svc.usage.set_budget("block", 10, None)
    r = ai.c.post("/api/flows/run", json=dict(nodes=[n("a", "ai", prompt="x", **AI)]))
    assert r.status_code == 409 and "limit" in r.json()["detail"]


def test_research_searches_first_and_passes_sources_to_the_model(ai, monkeypatch):
    seen = {}

    async def fake_run(iid, action, a, cfg, sec):
        seen.update(a, iid=iid)
        return "Başlık\nhttps://ornek.com\nbilgi"
    v = run(ai, [n("q", "search", query="kedi")])
    assert "Entegrasyonlar" in v["steps"]["q"]["error"]
    monkeypatch.setattr(ai.svc.flows, "_search", lambda: "tavily")
    monkeypatch.setattr(ai.svc.integrations, "run", fake_run)
    ai.fake.script = [oa_text("rapor")]
    v = run(ai, [n("q", "research", topic="kedi", count=3, **AI)])
    assert v["steps"]["q"]["output"] == "rapor" and seen == dict(query="kedi", max_results=3, iid="tavily")
    assert "https://ornek.com" in ai.fake.requests[-1]["body"]["messages"][-1]["content"]


def test_webpage_step_cannot_reach_this_machine(env):
    v = run(env, [n("w", "webpage", url="http://127.0.0.1:8787/api/health")])
    assert v["steps"]["w"]["status"] == "failed" and "local" in v["steps"]["w"]["error"]


def test_cancel_marks_unfinished_steps(ai):
    ai.fake.script, ai.fake.delay = [oa_text("geç")], 1.5
    r = ai.c.post("/api/flows/run", json=dict(nodes=[n("a", "ai", prompt="x", **AI), n("b", "result")], edges=e(("a", "b")))).json()
    v = ai.c.post(f"/api/flows/runs/{r['id']}/cancel").json()
    assert v["status"] == "cancelled" and {s["status"] for s in v["steps"].values()} == {"cancelled"}


def test_template_and_youtube_addresses():
    assert flows.fill("A {{ input }} B", r"x\1") == r"A x\1 B" and flows.fill("", "x") == "x" and flows.fill("y", "") == "y"
    for u in ("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3", "https://youtu.be/dQw4w9WgXcQ?si=1", "https://youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"):
        assert flows.video_id(u) == "dQw4w9WgXcQ"
    assert flows.video_id("https://example.com/x") is None
