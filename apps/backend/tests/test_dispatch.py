from app import dispatch


class A:
    def __init__(self, id, dept): self.id, self.department, self.name = id, dept, id.title()


AG = [A("developer", "development"), A("researcher", "research"), A("qa", "qa"), A("scriptwriter", "design"), A("devops", "operations"), A("designer", "design")]
rt = lambda i: {"verified": i == "developer"}


def test_classify_turkish_phrases():
    assert dispatch.classify("Backend'deki hataları incele")[0] == "dev"
    assert dispatch.classify("Rakiplerimizi araştır.")[0] == "research"
    assert dispatch.classify("Instagram için içerik üret.")[0] == "content"
    assert dispatch.classify("Bu projeye test yaz.")[0] == "qa"
    assert dispatch.classify("Yeni bir landing page hazırla.")[0] == "design"
    assert dispatch.classify("merhaba nasılsın")[0] is None


def test_plan_needs_project():
    r = dispatch.plan("Backend'deki hataları incele", AG, [], rt)
    assert not r["ok"] and r["reason"] == "no_project" and r["agent_id"] == "developer"


def test_plan_ok_and_runtime_note():
    P = [{"id": "p1", "name": "Demo", "agent_ids": ["developer"]}]
    r = dispatch.plan("Backend'deki hataları incele", AG, P, rt)
    assert r["ok"] and r["project_id"] == "p1" and r["runtime_verified"] and not r["notes"]
    P2 = [{"id": "p1", "name": "Demo", "agent_ids": ["researcher"]}]
    r = dispatch.plan("Rakipleri araştır", AG, P2, rt)
    assert r["ok"] and r["agent_id"] == "researcher" and r["notes"]


def test_plan_empty_text_rejected():
    import pytest
    with pytest.raises(ValueError):
        dispatch.plan(" ", AG, [], rt)
