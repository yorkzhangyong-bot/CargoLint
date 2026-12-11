"""The list and the detail (feature 035, 035/FR-010, 035/FR-011, 035/FR-012, 035/FR-014; contracts/api.md §5, §6): every
value read from the line store through the existing view; the detail part is added in Phase 5 (T034)."""
from __future__ import annotations

import pytest

from tests.api.conftest import SESSION
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.integration


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


# --------------------------------------------------------------------------- the list (FR-010, FR-012; T030)
def test_the_list_reads_every_row_from_the_view_in_the_pages_order(client, session, planted):
    store, nos = planted(*h.CN_STATES)
    body = client.get("/session/lines", headers=session).json()
    statuses = {l.line_no: view.line_status(store, l) for l in store.lines}
    expected_order = [l.line_no for l in sorted(store.lines, key=lambda l: (view.sort_group(statuses[l.line_no]), l.line_no))]
    assert [r["line_no"] for r in body["lines"]] == expected_order and len(body["lines"]) == len(h.CN_STATES)
    for row in body["lines"]:
        line = store.get_line(row["line_no"])
        s = statuses[row["line_no"]]
        cells = view.row_cells(store, line, s)
        assert row == {"line_no": line.line_no, "version_no": line.current.version_no, "route": store.effective_route(line),
                       "badge": cells.badge, "colour": cells.colour, "status_text": s.text, "filed": cells.filed,
                       "need": cells.need, "code": cells.code, "code_note": cells.note, "confidence": cells.conf,
                       "kind": s.kind, "action": s.action, "selectable": s.selectable, "accepted": s.accepted,
                       "lock_reason": s.lock_reason, "question": s.question, "activity": None}
    s = view.summary(store, statuses)
    cards = view.count_cards(s)
    assert body["counts"] == {"ready_to_accept": cards[0][2], "needs_review": cards[1][2], "ask_shipper": cards[2][2]}
    assert body["to_accept"] == s.to_accept and body["accept_all_label"] == view.accept_all_label(s.to_accept)
    assert body["summary"] == {"lines": s.lines, "seconds": s.seconds, "ready": s.ready, "pick": s.pick, "ask": s.ask,
                               "failed": s.failed, "running": s.running, "to_accept": s.to_accept}
    assert body["status_line"] == view.status_line(s, file_name=None) and body["file_name"] is None
    assert body["counts"]["ask_shipper"] >= 8 and body["to_accept"] >= 1                       # the harness's red and Ready lines


def test_a_line_a_job_covers_reads_grey_with_its_running_step(client, session, planted, recorder):
    store, nos = planted("pending", "ready", "review")
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    rows = {r["line_no"]: r for r in client.get("/session/lines", headers=session).json()["lines"]}
    pending = rows[nos["pending"]]
    assert (pending["activity"], pending["colour"], pending["badge"], pending["status_text"]) == \
        ("running", "gray", "Checking…", "Running stop-word check…")
    assert rows[nos["ready"]]["activity"] == "running" and rows[nos["ready"]]["badge"] == "Ready"   # nothing left to run
    assert rows[4]["status_text"] == "Running stop-word check…"                                      # the typed line
    body = client.get("/session/lines", headers=session).json()
    assert body["status_line"].startswith("Checking 1 line… ") and body["summary"]["running"] == 2


def test_a_session_without_a_shipment_lists_nothing(client, session):
    body = client.get("/session/lines", headers=session).json()
    assert body["lines"] == [] and body["counts"] == {"ready_to_accept": 0, "needs_review": 0, "ask_shipper": 0}
    assert body["to_accept"] == 0 and body["status_line"] == "" and body["file_name"] is None
    assert body["summary"]["lines"] == 0 and body["accept_all_label"] == "Accept all 0 ready"
    assert client.get("/session/lines", headers={SESSION: "0" * 32}).status_code == 404
