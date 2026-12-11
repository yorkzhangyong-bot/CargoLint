"""Updating a line through the API (feature 035, 035/FR-012, 035/FR-016, 035/FR-017, 035/FR-018, 035/SC-008;
contracts/api.md §8): the edit with its re-check, the shipper's reply, the deletion."""
from __future__ import annotations

import csv
import io

import pytest

from agent.schemas import CreatedBy, Route
from tests.api.conftest import SESSION
from tests.ui import harness as h
from ui import jobs, view

pytestmark = pytest.mark.integration

JOB_RUNNING = "a job is running on this line"
CLEAR = "Brake pads for bicycles, steel"
NO_MOTOR = "Plastic toy cars without a motor"
REPLY = "steel bobbin cases for industrial sewing machines"


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


def recheck(client, session, n, text):
    return client.post(f"/session/lines/{n}/recheck", headers=session, json={"description": text})


def others(store, n):
    return [l.model_dump() for l in store.lines if l.line_no != n], [r.model_dump() for r in store.shipment.audit if r.line_no != n]


# --------------------------------------------------------------------------- recheck (FR-016)
def test_an_edit_is_stored_as_a_clerk_version_and_rechecked_from_the_stop_word_check(client, session, planted, recorder, kb):
    store, nos = planted("ics2_term", "review", "ready")
    n = nos["ics2_term"]
    before = others(store, n)
    response = recheck(client, session, n, CLEAR)
    assert response.status_code == 202, response.text
    assert response.json() == {"job_id": "j1", "state": "done", "line_no": n}
    v = store.get_line(n).current
    assert (v.version_no, v.created_by, v.text_en) == (2, CreatedBy.clerk, CLEAR)
    assert [r.note for r in store.shipment.audit if r.line_no == n and r.change.value == "version_added"] == ["description updated by clerk"]
    job = recorder.jobs[-1]
    assert (job.kind, job.line_no) == ("recheck", n)
    recorder.run(store, kb, job)
    line = store.get_line(n)
    assert line.current.computed_route == Route.review and store.ready_to_accept(line)          # ever flagged: never auto
    assert view.line_status(store, line).text.startswith("Confirm: ") and others(store, n) == before
    assert client.get("/session/jobs/j1", headers=session).json()["state"] == "done"


def test_a_never_flagged_line_is_auto_decided_and_runs_the_finer_steps(client, session, planted, recorder, kb):
    store, nos = planted("cn8_question")
    n = nos["cn8_question"]
    recheck(client, session, n, NO_MOTOR)
    recorder.run(store, kb, recorder.jobs[-1])
    line = store.get_line(n)
    assert store.decided_code(line)[0] == "9503.00" and line.current.cn8 is not None and line.current.taric is not None


@pytest.mark.parametrize("text, detail", [("  ", "Write the goods description first."),
                                          ("B" * 301, "Not re-checked: the English text is over 300 characters")])
def test_a_refused_edit_stores_nothing(client, session, planted, recorder, text, detail):
    store, nos = planted("ics2_term")
    n = nos["ics2_term"]
    response = recheck(client, session, n, text)
    assert (response.status_code, response.json()) == (400, {"detail": detail})
    assert store.get_line(n).current.version_no == 1 and not recorder.jobs


def test_with_the_slot_taken_the_edit_waits_as_data(client, session, planted, recorder):
    store, nos = planted("ics2_term", "review")
    recorder.keep_running()
    client.post(f"/session/lines/{nos['review']}/decision", headers=session, json={"level": "hs6", "code": "8543.70"})
    n = nos["ics2_term"]
    response = recheck(client, session, n, CLEAR)
    assert response.status_code == 202 and response.json() == {"job_id": "j2", "state": "queued", "line_no": n}
    assert store.get_line(n).current.version_no == 1                                            # stored when it starts
    rows = {r["line_no"]: r for r in client.get("/session/lines", headers=session).json()["lines"]}
    assert (rows[n]["activity"], rows[n]["status_text"]) == ("recheck_queued", "Queued: re-check")
    assert recheck(client, session, n, CLEAR).json() == {"detail": JOB_RUNNING}                  # the queued entry covers it
    recorder.jobs[0].done = True
    assert client.get("/session/jobs/j2", headers=session).json()["state"] == "running"
    assert store.get_line(n).current.version_no == 2 and recorder.jobs[-1].kind == "recheck"


def test_a_recheck_is_refused_while_a_job_covers_the_line(client, session, planted, recorder):
    store, nos = planted("ics2_term")
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    response = recheck(client, session, nos["ics2_term"], CLEAR)
    assert (response.status_code, response.json()) == (409, {"detail": JOB_RUNNING})
    assert client.post("/session/lines/9/recheck", headers=session, json={"description": CLEAR}).status_code == 404


# --------------------------------------------------------------------------- reply (FR-017)
def test_a_reply_becomes_a_version_of_that_line_only(client, session, planted, recorder, kb, monkeypatch):
    from agent import llm

    monkeypatch.setattr(llm, "_chat_model_factory", lambda: pytest.fail("no agent turn"))
    store, nos = planted("sent", "review", "ready")
    n = nos["sent"]
    before = others(store, n)
    response = client.post(f"/session/lines/{n}/reply", headers=session, json={"text": REPLY})
    assert response.status_code == 202, response.text
    assert response.json() == {"job_id": "j1", "state": "done", "line_no": n}
    job = recorder.jobs[-1]
    assert (job.kind, job.line_no, job.reply_ref, job.new_line_nos, job.is_check) == ("reply_line", n, "r1", [n], False)
    recorder.run(store, kb, job)
    v = store.get_line(n).current
    assert (v.version_no, v.created_by.value, v.reply_text, v.extracted.material) == (2, "shipper_reply", REPLY, "steel")
    assert v.candidates[0].code == "8452.90" and v.precedents_checked and v.computed_route != Route.auto_accept
    assert v.contradiction_note.startswith("Reply moves the line from chapter 39")
    assert others(store, n) == before
    body = client.get("/session/jobs/j1", headers=session).json()
    assert body["label"].startswith(f"Line {n} updated from the shipper's reply") and body["note"].startswith(f"Applied to line {n}: version 2; contradiction:")
    detail = client.get(f"/session/lines/{n}", headers=session).json()
    assert detail["top"]["contradiction_note"] == v.contradiction_note and detail["top"]["extracted"]["material"] == "steel"
    assert detail["block1"]["description"] == v.display_text and detail["version_no"] == 2


@pytest.mark.parametrize("text, status, detail", [
    ("  ", 400, "write the shipper's reply"),
    ("x" * 1501, 400, "a reply is at most 1500 characters"),
])
def test_a_refused_reply(client, session, planted, recorder, text, status, detail):
    store, nos = planted("sent")
    response = client.post(f"/session/lines/{nos['sent']}/reply", headers=session, json={"text": text})
    assert (response.status_code, response.json()) == (status, {"detail": detail}) and not recorder.jobs


def test_a_reply_for_an_unknown_line_or_while_the_slot_is_taken(client, session, planted, recorder):
    store, nos = planted("sent", "review")
    assert client.post("/session/lines/9/reply", headers=session, json={"text": REPLY}).json() == {"detail": "line 9 not found"}
    recorder.keep_running()
    client.post(f"/session/lines/{nos['review']}/decision", headers=session, json={"level": "hs6", "code": "8543.70"})
    response = client.post(f"/session/lines/{nos['sent']}/reply", headers=session, json={"text": REPLY})
    assert (response.status_code, response.json()) == (409, {"detail": "Wait for the running check"})
    assert len(recorder.jobs) == 1 and client.get("/session", headers=session).json()["queue"] == []


# --------------------------------------------------------------------------- delete (FR-018, SC-008)
def test_a_deleted_line_leaves_everything_but_the_audit(client, session, planted, recorder, kb):
    store, nos = planted("ready", "review", "ics2_term", "sent", "accepted")
    n = nos["ics2_term"]                                                                       # line 3: a red line
    assert n == 3
    draft_before = client.get("/session/email", headers=session).json()
    assert 3 in draft_before["line_nos"]
    response = client.delete("/session/lines/3", headers=session)
    assert response.status_code == 200 and response.json()["line_no"] == 3 and response.json()["deleted_at"]
    listed = client.get("/session/lines", headers=session).json()
    assert [r["line_no"] for r in listed["lines"]] == [4, 2, 1, 5] and listed["summary"]["lines"] == 4
    assert listed["counts"]["ask_shipper"] == 1
    rows = list(csv.DictReader(io.StringIO(client.get("/session/export.csv", headers=session).content.decode("utf-8-sig"))))
    assert [int(r["line_no"]) for r in rows] == [1, 2, 4, 5]
    assert client.get("/session/email", headers=session).json()["line_nos"] == [4]
    audit = list(csv.DictReader(io.StringIO(client.get("/session/audit.csv", headers=session).content.decode("utf-8-sig"))))
    assert any(r["line_no"] == "3" and r["change"] == "line_deleted" and r["actor"] == "clerk" and r["note"] == "deleted by clerk" for r in audit)
    assert any(r["line_no"] == "3" and r["change"] == "route_computed" for r in audit)       # its records stay
    assert client.get("/session/lines/3", headers=session).json() == {"detail": "line 3 not found"}
    assert client.delete("/session/lines/3", headers=session).status_code == 404
    typed = client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    assert typed.json()["line_nos"] == [6]                                                   # never 3 again


def test_a_delete_is_refused_while_a_job_covers_or_queues_the_line(client, session, planted, recorder):
    store, nos = planted("ics2_term", "review")
    recorder.keep_running()
    client.post(f"/session/lines/{nos['review']}/decision", headers=session, json={"level": "hs6", "code": "8543.70"})
    running = client.delete(f"/session/lines/{nos['review']}", headers=session)
    assert (running.status_code, running.json()) == (409, {"detail": JOB_RUNNING})
    recheck(client, session, nos["ics2_term"], CLEAR)                                           # queued behind the job
    queued = client.delete(f"/session/lines/{nos['ics2_term']}", headers=session)
    assert (queued.status_code, queued.json()) == (409, {"detail": JOB_RUNNING})
    assert all(l.deleted_at is None for l in store.shipment.lines)
