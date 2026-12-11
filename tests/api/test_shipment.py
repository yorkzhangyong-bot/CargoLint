"""The shipment through the API (feature 035, 035/FR-006, 035/FR-019, 035/FR-020, 035/FR-021, 035/FR-022; contracts/api.md
§3, §9): the origin change, the replacement's confirm data, the email draft, the CSV and the audit export with their
download headers."""
from __future__ import annotations

from urllib.parse import unquote

import pytest

from agent.schemas import Usage
from tests.api.conftest import SESSION
from tests.ui import harness as h
from ui import shipper_email, view

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def kb():
    return h.make_kb("sample")


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


def sample(client, session, planted, kb):
    store = h.sample_store(kb)
    planted(store=store)
    return store


# --------------------------------------------------------------------------- the origin (FR-019, FR-005)
def test_changing_the_origin_reapplies_the_rules_with_no_model_call(client, session, planted, kb, guard, recorder):
    store = sample(client, session, planted, kb)
    subdivisions = store.get_line(10).current.taric.subdivisions
    store.confirm_taric10(10, subdivisions[-1])
    reapplied = sum(1 for l in store.lines if (c := l.current.cn8) is not None and c.cn8 and not c.question and not c.error
                    and l.current.taric is not None)
    response = client.put("/session/origin", headers=session, json={"origin": "us"})
    assert response.status_code == 200, response.text
    assert response.json() == {"origin": "US", "message": f"Origin US — TARIC rules re-applied to {reapplied} line{'s' if reapplied != 1 else ''}, no model call"}
    assert store.shipment.taric_origin == "US" and guard.calls == 0
    assert store.decided_taric10(store.get_line(10)) == subdivisions[-1]
    assert client.get("/session", headers=session).json()["origin"] == "US"
    assert client.post("/session/checks/sample", headers=session, json={"confirm": True}).status_code == 202
    assert store.shipment.taric_origin == "US"                                                  # the next shipment opens with it


def test_a_refused_origin_changes_nothing(client, session, planted, kb, guard):
    store = sample(client, session, planted, kb)
    response = client.put("/session/origin", headers=session, json={"origin": "USA"})
    assert (response.status_code, response.json()) == (400, {"detail": "Origin not changed: the origin must be two letters, such as CN or US, not 'USA'"})
    assert store.shipment.taric_origin == "CN" and client.get("/session", headers=session).json()["origin"] == "CN"


def test_with_no_shipment_a_valid_origin_is_kept_for_the_next_one(client, session, recorder):
    response = client.put("/session/origin", headers=session, json={"origin": "us"})
    assert response.json() == {"origin": "US", "message": "Origin US kept for the next shipment"}
    assert client.get("/session", headers=session).json()["origin"] == "US"
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    assert client.get("/session", headers=session).json()["shipment"]["origin"] == "US"


# --------------------------------------------------------------------------- the replacement (FR-006)
def test_a_new_file_on_a_checked_shipment_asks_first(client, session, planted, kb, recorder):
    store = sample(client, session, planted, kb)
    store.add_usage(Usage(total_tokens=1000, cost_eur=0.5, calls=2))
    client.post("/session/lines/accept-all", headers=session)
    statuses = {l.line_no: view.line_status(store, l) for l in store.lines}
    s = view.summary(store, statuses)
    response = client.post("/session/checks/sample", headers=session, json={})
    assert response.status_code == 409, response.text
    assert response.json() == {"detail": "A checked shipment is open. Replace it with sample_packing_list.xlsx? Results, counts and cost reset.",
                               "confirm": {"lines": 12, "accepted": s.ready - s.to_accept, "ready_to_accept": s.to_accept,
                                           "needs_action": s.pick + s.ask + s.failed, "csv": "/session/export.csv"}}
    assert response.json()["confirm"]["accepted"] >= 1 and store.shipment.usage.total_tokens >= 1000 and not recorder.jobs
    confirmed = client.post("/session/checks/sample", headers=session, json={"confirm": True})
    assert confirmed.status_code == 202 and [j.kind for j in recorder.jobs] == ["check"]
    cost = client.get("/session/cost", headers=session).json()
    assert cost["session"]["total_tokens"] >= 1000 and cost["shipment"]["total_tokens"] == 0
    assert client.get("/session/lines", headers=session).json()["lines"] == []


# --------------------------------------------------------------------------- the email draft (FR-020)
def test_the_email_draft_in_both_languages(client, session, planted, kb):
    store = sample(client, session, planted, kb)
    for lang in ("en", "zh"):
        body = client.get("/session/email", headers=session, params={"lang": lang}).json()
        draft = shipper_email.draft(store, kb, lang)
        assert body == {"lang": lang, "subject": draft.subject, "body": draft.body, "text": draft.text, "line_nos": draft.line_nos}
        assert body["line_nos"]
    assert client.get("/session/email", headers=session).json()["lang"] == "en"
    assert client.get("/session/email", headers=session, params={"lang": "de"}).status_code == 422


def test_the_email_needs_a_shipment(client, session):
    assert client.get("/session/email", headers=session).status_code == 404
    assert client.get("/session/export.csv", headers=session).status_code == 404
    assert client.get("/session/audit.csv", headers=session).status_code == 404


# --------------------------------------------------------------------------- the downloads (FR-021, FR-022)
def disposition(response) -> tuple[str, str]:
    header = response.headers["content-disposition"]
    assert header.startswith('attachment; filename="')
    ascii_part = header.split('filename="', 1)[1].split('"', 1)[0]
    encoded = header.split("filename*=UTF-8''", 1)[1]
    return ascii_part, unquote(encoded)


def test_the_csv_is_the_pages_download(client, session, planted, kb, recorder):
    store = sample(client, session, planted, kb)
    response = client.get("/session/export.csv", headers=session)
    assert response.status_code == 200 and response.headers["content-type"].startswith("text/csv")
    assert response.content == view.export_csv(store) and response.content.startswith("﻿".encode("utf-8"))
    name = store.export_filename("csv")
    ascii_part, decoded = disposition(response)
    assert ascii_part[:-9] == name[:-9] and decoded[:-9] == name[:-9] and ascii_part.endswith(".csv")
    assert "clerk_changed" in response.text.splitlines()[0]
    recorder.keep_running()
    client.post("/session/checks/sample", headers=session, json={"confirm": True})
    waiting = client.get("/session/export.csv", headers=session)
    assert (waiting.status_code, waiting.json()) == (409, {"detail": "Wait for the running check"})


@pytest.mark.parametrize("reference, expected_ascii", [
    ("装箱单", "___"),
    ('a"b\\c\r\nd', "a_b_c__d"),
])
def test_a_hostile_file_name_cannot_break_the_header(client, session, planted, kb, reference, expected_ascii):
    store = sample(client, session, planted, kb)
    store.shipment.reference = reference
    response = client.get("/session/export.csv", headers=session)
    assert response.status_code == 200
    header = response.headers["content-disposition"]
    assert "\n" not in header and "\r" not in header and header.count('"') == 2
    ascii_part, decoded = disposition(response)
    assert ascii_part.startswith("cargolint_" + expected_ascii + "_") and decoded.startswith("cargolint_" + reference + "_")
    assert ascii_part.isascii()


def test_the_audit_export_is_the_admin_pages_download(client, session, planted, kb):
    store = sample(client, session, planted, kb)
    response = client.get("/session/audit.csv", headers=session)
    assert response.status_code == 200 and response.content == view.audit_csv(store)
    ascii_part, decoded = disposition(response)
    assert ascii_part.startswith("cargolint_audit_HOL-2026-10-0472_") and decoded == ascii_part
    assert response.text.splitlines()[0].lstrip("﻿") == "at,line_no,version_no,change,previous,new,actor,note"
