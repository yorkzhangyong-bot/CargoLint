"""The operator's reads and writes (feature 035, 035/FR-023, 035/FR-024, 035/FR-025, 035/FR-026; contracts/api.md §10): the
rules, the data statements, the cost, the quality rows."""
from __future__ import annotations

import json

import pytest

from agent.config import get_settings
from agent.schemas import Usage
from tests.api.conftest import PASSWORD, SESSION
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.integration


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


# --------------------------------------------------------------------------- the rules (FR-023)
def test_the_rules_read_the_shipment_or_the_session(client, session, planted):
    assert client.get("/session/rules", headers=session).json() == {"threshold": 85, "hybrid": True, "source": "session", "floor": 95}
    store, _ = planted("review", "ready")
    store.set_threshold(90)
    assert client.get("/session/rules", headers=session).json() == {"threshold": 90, "hybrid": True, "source": "shipment", "floor": 95}


def test_setting_the_rules_reroutes_the_open_shipment_and_keeps_them_for_the_next(client, session, planted, guard, recorder):
    store, nos = planted("review", "ready", "accepted")
    n = nos["ready"]
    assert store.effective_route(store.get_line(n)) == "auto_accept"                                 # 95 %, over the floor
    accepted_before = store.get_line(nos["accepted"]).current.model_dump()
    response = client.put("/session/rules", headers=session, json={"threshold": 96, "hybrid": False})
    assert response.json() == {"threshold": 96, "hybrid": False, "source": "shipment"} and guard.calls == 0
    assert store.shipment.threshold == 96 and store.shipment.hybrid_search is False
    assert store.effective_route(store.get_line(n)) == "review"                                      # re-routed, no model call
    assert any(r.line_no == n and r.change.value == "threshold_recomputed" for r in store.shipment.audit)
    assert store.get_line(nos["accepted"]).current.model_dump() == accepted_before                 # clerk-confirmed: untouched
    before = store.shipment.id
    assert client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]}).status_code == 202
    replaced = client.post("/session/checks/sample", headers=session, json={"confirm": True})       # a later shipment
    assert replaced.status_code == 202, replaced.text
    later = client.app.state.registry.get(session[SESSION]).store.shipment
    assert later.id != before and later.reference == "HOL-2026-10-0472"
    assert (later.threshold, later.hybrid_search) == (96, False)
    assert client.get("/session/rules", headers=session).json() == {"threshold": 96, "hybrid": False, "source": "shipment", "floor": 95}


@pytest.mark.parametrize("threshold", [59, 100])
def test_an_out_of_range_threshold_is_refused(client, session, planted, threshold):
    store, _ = planted("review")
    response = client.put("/session/rules", headers=session, json={"threshold": threshold})
    assert response.status_code == 422 and store.shipment.threshold == 85


def test_the_rules_set_with_no_shipment_apply_to_the_first_one(client, session, recorder):
    assert client.put("/session/rules", headers=session, json={"threshold": 70}).json() == {"threshold": 70, "hybrid": True, "source": "session"}
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    assert client.get("/session", headers=session).json()["shipment"]["threshold"] == 70


# --------------------------------------------------------------------------- the cost (FR-025)
def test_the_cost_is_the_admin_pages(client, session, planted, recorder):
    store, _ = planted("ready")
    store.add_usage(Usage(prompt_tokens=1000, completion_tokens=500, total_tokens=1500, cost_usd=0.4, cost_eur=0.42, calls=3))
    body = client.get("/session/cost", headers=session).json()
    c = view.cost_view(store, Usage())
    assert body["shipment"] == {"prompt_tokens": 1000, "completion_tokens": 500, "total_tokens": 1500, "cost_usd": 0.4,
                                "cost_eur": 0.42, "calls": 3, "lines": c.lines, "seconds": c.seconds}
    assert body["session"] == {"total_tokens": 1500, "cost_usd": 0.4, "cost_eur": 0.42, "calls": 3}
    client.post("/session/checks/sample", headers=session, json={"confirm": True})                 # a replacement
    after = client.get("/session/cost", headers=session).json()
    assert after["shipment"]["total_tokens"] == 0 and after["session"]["total_tokens"] == 1500
    fresh = {SESSION: client.post("/sessions").json()["session_id"]}
    assert client.get("/session/cost", headers=fresh).json() == {"shipment": None, "session": {"total_tokens": 0, "cost_usd": 0.0, "cost_eur": 0.0, "calls": 0}}


# --------------------------------------------------------------------------- the data and the quality (FR-024, FR-026)
def test_the_data_statements_are_the_admin_pages(client, kb, gate):
    body = client.get("/admin/data").json()
    assert body == {"rulings": view.rulings_statement(kb), "taric": view.taric_statement(kb), "releases": view.release_statement(kb),
                    "model": f"{get_settings().chat_model} via OpenRouter", "knowledge_base": view.kb_statement(kb),
                    "snapshot_caption": view.snapshot_caption(kb), "freshness_warning": view.freshness_warning(kb),
                    "fetch_failures": {}}
    gate("demo-pass")
    assert client.get("/admin/data").status_code == 401 and client.get("/admin/quality").status_code == 401
    assert client.get("/admin/data", headers={PASSWORD: "demo-pass"}).status_code == 200


def test_the_quality_rows_and_captions(client, monkeypatch, tmp_path):
    history = [{"iteration": 3, "change": "word-level evidence", "top1": 91, "n": 120},
               {"iteration": 4, "change": "T060 validation run", "top1": 93, "n": 120}]
    results = {"hybrid": {"mode": "hybrid", "clear_lines": 12, "top1": 10, "top3": 12}}
    (tmp_path / "history.json").write_text(json.dumps(history), encoding="utf-8")
    (tmp_path / "results.json").write_text(json.dumps(results), encoding="utf-8")
    monkeypatch.setattr(view, "HISTORY", tmp_path / "history.json")
    monkeypatch.setattr(view, "RESULTS", tmp_path / "results.json")
    body = client.get("/admin/quality").json()
    assert body == {"rows": view.quality_rows(history, results), "captions": view.quality_captions(history), "empty": None,
                    "history": view.QUALITY_HISTORY}
    monkeypatch.setattr(view, "HISTORY", tmp_path / "missing.json")
    monkeypatch.setattr(view, "RESULTS", tmp_path / "missing.json")
    assert client.get("/admin/quality").json() == {"rows": [], "captions": [], "empty": "No evaluation run yet.",
                                                  "history": view.QUALITY_HISTORY}
