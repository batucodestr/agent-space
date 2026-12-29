import pytest

from app import dispatch


class A:
    provider = "openai"

    def __init__(self, id, dept): self.id, self.department, self.name = id, dept, id.title()


AG = [A("ceo", "management"), A("developer", "development"), A("researcher", "research"), A("qa", "qa"), A("scriptwriter", "design"),
      A("devops", "operations"), A("designer", "design")]
rt = lambda i: {"verified": i == "developer"}


def test_classify_turkish_phrases():
    assert dispatch.classify("Backend'deki hataları incele")[0] == "dev"
    assert dispatch.classify("Rakiplerimizi araştır.")[0] == "research"
    assert dispatch.classify("Instagram için içerik üret.")[0] == "content"
    assert dispatch.classify("Bu projeye test yaz.")[0] == "qa"
    assert dispatch.classify("Yeni bir landing page hazırla.")[0] == "design"
    assert dispatch.classify("Ben deneme klasörü içine bir python ile basit hesap makinesi istiyorum")[0] == "dev"
    assert dispatch.classify("merhaba nasılsın")[0] is None


def test_keywords_match_word_starts_only():
    assert dispatch.classify("build a quick guide")[0] is None  # "ui" inside "build"/"guide" is not UI design
    assert dispatch.classify("kapıyı aç")[0] is None  # "api" inside "kapı"


def test_mentioned_folders():
    assert dispatch.mentioned_folders("Ben deneme klasörü içine bir python hesap makinesi istiyorum") == ["deneme"]
    assert dispatch.mentioned_folders("'api' projesinde endpoint ekle") == ["api"]
    assert dispatch.mentioned_folders("Bu projeye test yaz.") == []
    assert dispatch.mentioned_folders("add a page in the demo folder") == ["demo"]


def test_unclear_request_goes_to_orchestrator_with_core_team():
    P = [{"id": "p1", "name": "Demo", "agent_ids": []}]
    r = dispatch.plan("merhaba, şu işi halleder misin", AG, P, rt)
    assert r["agent_id"] == "ceo" and r["orchestrated"] and r["ok"] and r["project_id"] == "p1"
    assert set(r["team"]) >= {"developer", "researcher"} and "ceo" in r["assign"]


def test_multi_department_goes_to_orchestrator():
    r = dispatch.plan("Rakiplerimizi araştır, landing sayfası tasarla ve backend kodla", AG, [], rt)
    assert r["agent_id"] == "ceo" and r["orchestrated"] and {"developer", "researcher", "designer"} <= set(r["team"])


def test_orchestrator_mode_and_folder_suggestion():
    ff = lambda name: {"path": f"/roots/{name}", "exists": False}
    r = dispatch.plan("Ben deneme klasörü içine bir python ile basit hesap makinesi istiyorum", AG, [], rt, mode="orchestrator", find_folder=ff)
    assert r["ok"] and r["agent_id"] == "ceo" and r["team"] == ["developer"]
    assert r["folder"] == {"path": "/roots/deneme", "exists": False, "name": "deneme"} and r["assign"] == ["ceo", "developer"]
    d = dispatch.plan("Ben deneme klasörü içine bir python ile basit hesap makinesi istiyorum", AG, [], rt, mode="direct", find_folder=ff)
    assert d["agent_id"] == "developer" and not d["orchestrated"]


def test_named_project_wins():
    P = [{"id": "p1", "name": "Demo", "agent_ids": ["developer"]}, {"id": "p2", "name": "deneme", "agent_ids": []}]
    r = dispatch.plan("deneme klasörüne python hesap makinesi yaz", AG, P, rt, mode="direct")
    assert r["project_id"] == "p2" and r["agent_id"] == "developer" and r["assign"] == ["developer"]


def test_plan_needs_project():
    P = [{"id": "p1", "name": "A", "agent_ids": []}, {"id": "p2", "name": "B", "agent_ids": []}]
    r = dispatch.plan("Backend'deki hataları incele", AG, P, rt, mode="direct")
    assert not r["ok"] and r["reason"] == "no_project" and r["agent_id"] == "developer" and len(r["assignable_projects"]) == 2


def test_plan_ok_and_runtime_note():
    P = [{"id": "p1", "name": "Demo", "agent_ids": ["developer"]}, {"id": "p2", "name": "Other", "agent_ids": []}]
    r = dispatch.plan("Backend'deki hataları incele", AG, P, rt)
    assert r["ok"] and r["project_id"] == "p1" and r["runtime_verified"] and not r["notes"] and r["assign"] == []
    P2 = [{"id": "p1", "name": "Demo", "agent_ids": ["researcher"]}, {"id": "p2", "name": "Other", "agent_ids": []}]
    r = dispatch.plan("Rakipleri araştır", AG, P2, rt)
    assert r["ok"] and r["agent_id"] == "researcher" and r["notes"]


def test_plan_empty_text_rejected():
    with pytest.raises(ValueError):
        dispatch.plan(" ", AG, [], rt)
