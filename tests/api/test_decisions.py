"""Deciding through the API (feature 035, 035/FR-012 to 035/FR-015; contracts/api.md §7): a decision at one level or
"change the code at", the page's Accept with the line's default pick, "Accept all", Ask shipper; every refusal the
rule or the store gives, with its text, and nothing written on a refusal."""
from __future__ import annotations

import pytest

from agent.schemas import Decision, DecisionRoute
from tests.ui import harness as h
from ui import jobs, view

pytestmark = pytest.mark.integration

JOB_RUNNING = "a job is running on this line"
EMPTY = "type the HS-6 code first, e.g. 8452.90"
ACCEPTED = "Accepted; pick another code to change it"


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


def decide(client, session, n, level, code):
    return client.post(f"/session/lines/{n}/decision", headers=session, json={"level": level, "code": code})


def snapshot(store, n):
    return store.get_line(n).current.model_dump(), [r.model_dump() for r in store.shipment.audit if r.line_no == n]


# --------------------------------------------------------------------------- decision at the HS-6
def test_a_candidate_decides_the_hs6_and_queues_the_finer_codes(client, session, planted, recorder):
    store, nos = planted("review")
    n = nos["review"]
    response = decide(client, session, n, "hs6", "8543.70")
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["line_no"], body["level"], body["code"], body["action"], body["chosen_how"]) == (n, "hs6", "8543.70", "decide_hs6", "other_candidate")
    assert (body["job_id"], body["job_state"]) == ("j1", "done")                    # the recorder marks it done at once
    assert [(j.kind, j.line_no, j.taric_only) for j in recorder.jobs] == [("finer_codes", n, False)]
    assert store.get_line(n).current.decision.decided_code == "8543.70"
    assert body["status"]["line_no"] == n and body["status"]["route"] == "accepted"


def test_a_typed_code_and_the_refusals_of_the_typed_field(client, session, planted, recorder):
    store, nos = planted("review")
    n = nos["review"]
    before = snapshot(store, n)
    assert decide(client, session, n, "hs6", "").json() == {"detail": EMPTY}
    assert decide(client, session, n, "hs6", "845290").json() == {"detail": "'845290' is not an HS-6 code; type it as 8452.90"}
    nine = decide(client, session, n, "hs6", "9999.99")
    assert nine.status_code == 409 and "not in the loaded nomenclature" in nine.json()["detail"]
    assert snapshot(store, n) == before and not recorder.jobs
    typed = decide(client, session, n, "hs6", "8452.90")
    assert typed.status_code == 200 and typed.json()["chosen_how"] == "typed"


def test_a_locked_line_is_refused_with_the_rows_lock_reason(client, session, planted, recorder):
    store, nos = planted("ics2_term", "cn8_question", "sent")
    for name, reason in (("ics2_term", "Locked: ICS2 unacceptable term 'spare parts' — update the description and re-check"),
                         ("cn8_question", "Locked: the CN-8 depends on whether the toy cars incorporate a motor — update the description and re-check"),
                         ("sent", "Locked: sent to the shipper — update the description and re-check")):
        n = nos[name]
        before = snapshot(store, n)
        response = decide(client, session, n, "hs6", "8714.91")
        assert (response.status_code, response.json()) == (409, {"detail": reason}), name
        assert snapshot(store, n) == before and not recorder.jobs
        accept = client.post(f"/session/lines/{n}/accept", headers=session)
        assert (accept.status_code, accept.json()) == (409, {"detail": reason})


def test_the_current_code_accepts_a_ready_line_and_is_refused_on_an_accepted_one(client, session, planted, recorder):
    store, nos = planted("ready", "accepted")
    n, m = nos["ready"], nos["accepted"]
    response = decide(client, session, n, "hs6", "9617.00")
    assert response.status_code == 200 and response.json()["action"] == "accept_ready"
    assert response.json()["status"]["badge"] == "Accepted" and view.line_status(store, store.get_line(n)).accepted
    assert not recorder.jobs
    refused = decide(client, session, m, "hs6", "9617.00")
    assert (refused.status_code, refused.json()) == (409, {"detail": ACCEPTED})


# --------------------------------------------------------------------------- the levels
def test_a_level_the_detail_does_not_offer_is_refused(client, session, planted, recorder):
    store, nos = planted("taric_two", "cn8_pending", "ready")
    for name, level, code in (("taric_two", "cn8", "73181558"), ("cn8_pending", "taric10", "9503009500"), ("ready", "cn8", "96170000")):
        n = nos[name]
        before = snapshot(store, n)
        response = decide(client, session, n, level, code)
        assert (response.status_code, response.json()) == (409, {"detail": f"the detail offers no {level} choice for this line"}), name
        assert snapshot(store, n) == before
    assert not recorder.jobs


def test_a_cn8_pick_confirms_and_queues_the_taric_step(client, session, planted, recorder):
    store, nos = planted("cn8_pending")
    n = nos["cn8_pending"]
    outside = decide(client, session, n, "cn8", "87149110")
    assert outside.status_code == 409 and "is not a CN 2026 line under 9503.00" in outside.json()["detail"]
    assert store.decided_cn8(store.get_line(n)) is None and not recorder.jobs
    response = decide(client, session, n, "cn8", "95030095")
    assert response.status_code == 200 and response.json()["action"] == "confirm_cn8"
    assert store.decided_cn8(store.get_line(n)) == "95030095"
    assert [(j.kind, j.line_no, j.taric_only) for j in recorder.jobs] == [("finer_codes", n, True)]
    assert response.json()["job_id"] == "j1"


def test_a_taric10_pick_confirms_the_subdivision_and_its_cn8_with_no_job(client, session, planted, recorder):
    store, nos = planted("taric_two")
    n = nos["taric_two"]
    outside = decide(client, session, n, "taric10", "7318159999")
    assert outside.status_code == 409 and "is not a subdivision of CN-8" in outside.json()["detail"]
    response = decide(client, session, n, "taric10", "7318155890")
    assert response.status_code == 200 and response.json()["action"] == "confirm_taric10"
    line = store.get_line(n)
    assert store.decided_taric10(line) == "7318155890" and line.current.cn8.written_by.value == "clerk"
    assert response.json()["status"]["badge"] == "Accepted" and response.json()["job_id"] is None and not recorder.jobs


def test_with_the_slot_taken_the_steps_queue_and_a_second_decision_on_that_line_is_refused(client, session, planted, recorder):
    store, nos = planted("review", "cn8_pending", "ready")
    recorder.keep_running()
    first = decide(client, session, nos["review"], "hs6", "8543.70")
    assert first.json()["job_state"] == "done" or first.json()["job_state"] == "running"
    queued = decide(client, session, nos["cn8_pending"], "cn8", "95030095")
    assert queued.status_code == 200 and queued.json()["job_state"] == "queued" and queued.json()["job_id"] == "j2"
    again = decide(client, session, nos["cn8_pending"], "hs6", "9503.00")
    assert again.status_code == 409 and again.json() == {"detail": JOB_RUNNING}          # the queued entry covers the line
    registry = client.app.state.registry
    s = registry.get(session["X-CargoLint-Session"])
    assert s.queue == [("finer_codes", nos["cn8_pending"], True)]


# --------------------------------------------------------------------------- accept: the page's Accept with the default pick
def test_accept_on_a_ready_line_confirms_its_codes(client, session, planted, recorder, kb):
    store, nos = planted("ready", "ready_to_accept")
    n = nos["ready"]
    response = client.post(f"/session/lines/{n}/accept", headers=session)
    assert response.status_code == 200 and response.json()["confirmed"] == 1 and response.json()["action"] == "accept_ready"
    assert response.json()["status"]["badge"] == "Accepted" and not recorder.jobs
    m = nos["ready_to_accept"]
    store.set_decision(m, Decision(route=DecisionRoute.accepted, decided_code="8518.30"))   # a typed HS-6 on a Ready line
    h._cn8(store, m, "8518.30", "85183000", conf=100)
    h._taric(store, kb, m)
    assert view.line_status(store, store.get_line(m)).selectable
    typed = client.post(f"/session/lines/{m}/accept", headers=session)
    assert typed.status_code == 200 and typed.json()["action"] == "accept_ready" and typed.json()["status"]["badge"] == "Accepted"


def test_accept_on_a_review_line_decides_the_preselected_candidate(client, session, planted, recorder):
    store, nos = planted("review", "no_candidate")
    n = nos["review"]
    response = client.post(f"/session/lines/{n}/accept", headers=session)
    assert response.status_code == 200
    assert (response.json()["action"], response.json()["confirmed"], response.json()["job_id"]) == ("decide_hs6", 0, "j1")
    assert store.get_line(n).current.decision.chosen_how.value == "top"
    assert [(j.kind, j.line_no) for j in recorder.jobs] == [("finer_codes", n)]
    m = nos["no_candidate"]
    before = snapshot(store, m)
    refused = client.post(f"/session/lines/{m}/accept", headers=session)
    assert (refused.status_code, refused.json()) == (409, {"detail": EMPTY}) and snapshot(store, m) == before


def test_accept_on_an_overridden_line_decides_the_overrides_candidate(client, session, planted, recorder):
    store, nos = planted("hs6_override", hs6_override_min=4)
    n = nos["hs6_override"]
    assert view.line_status(store, store.get_line(n)).kind == "a_change"               # auto-decided at candidate 2
    response = client.post(f"/session/lines/{n}/accept", headers=session)
    assert response.status_code == 200 and response.json()["action"] == "accept_ready"
    assert store.decided_code(store.get_line(n))[0] == "9405.21"


def test_accept_at_the_cn8_step_confirms_the_suggestion_and_keeps_the_decided_hs6(client, session, planted, recorder):
    store, nos = planted("cn8_pending")
    n = nos["cn8_pending"]
    store.set_decision(n, Decision(route=DecisionRoute.accepted, decided_code="9503.00"))
    assert store.decided_code(store.get_line(n)) == ("9503.00", "top")
    response = client.post(f"/session/lines/{n}/accept", headers=session)
    assert response.status_code == 200 and response.json()["action"] == "confirm_cn8"
    line = store.get_line(n)
    assert store.decided_code(line) == ("9503.00", "top") and store.decided_cn8(line) == "95030095"
    assert [(j.kind, j.taric_only) for j in recorder.jobs] == [("finer_codes", True)] and response.json()["job_id"] == "j1"


def test_accept_at_the_taric_step_confirms_the_suggested_subdivision(client, session, planted, recorder):
    from agent.schemas import TaricSuggestion

    store, nos = planted("taric_two")
    n = nos["taric_two"]
    t = store.get_line(n).current.taric
    store.set_taric_result(n, t.model_copy(update={"suggestion": TaricSuggestion(code="7318155890", confidence=70)}))
    response = client.post(f"/session/lines/{n}/accept", headers=session)
    assert response.status_code == 200 and response.json()["action"] == "confirm_taric10"
    assert store.decided_taric10(store.get_line(n)) == "7318155890" and response.json()["status"]["badge"] == "Accepted"
    assert not recorder.jobs


def test_accept_is_refused_on_a_locked_or_accepted_line(client, session, planted, recorder):
    store, nos = planted("ics2_term", "accepted")
    locked = client.post(f"/session/lines/{nos['ics2_term']}/accept", headers=session)
    assert locked.status_code == 409 and locked.json()["detail"].startswith("Locked: ICS2 unacceptable term 'spare parts'")
    done = client.post(f"/session/lines/{nos['accepted']}/accept", headers=session)
    assert (done.status_code, done.json()) == (409, {"detail": ACCEPTED}) and not recorder.jobs


def test_accept_all_confirms_every_ready_line_and_waits_for_a_check(client, session, planted, recorder):
    store, nos = planted("ready", "ready_to_accept", "review", "accepted")
    response = client.post("/session/lines/accept-all", headers=session)
    assert (response.status_code, response.json()) == (200, {"confirmed": 1})
    assert view.line_status(store, store.get_line(nos["ready"])).accepted
    assert client.post("/session/lines/accept-all", headers=session).json() == {"confirmed": 0}
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    waiting = client.post("/session/lines/accept-all", headers=session)
    assert (waiting.status_code, waiting.json()) == (409, {"detail": "Wait for the running check"})


# --------------------------------------------------------------------------- ask-shipper
def ask(client, session, n, level=None):
    return client.post(f"/session/lines/{n}/ask-shipper", headers=session, json={} if level is None else {"level": level})


def test_ask_shipper_sets_the_route_and_returns_the_question(client, session, planted, recorder):
    store, nos = planted("review")
    n = nos["review"]
    response = ask(client, session, n)
    assert response.status_code == 200, response.text
    line = store.get_line(n)
    assert response.json()["route"] == "ask_shipper" and store.effective_route(line) == "ask_shipper"
    assert response.json()["question"] == view.question(store, line, "en") and response.json()["status"]["badge"] == "Ask shipper"
    assert response.json()["line_no"] == n and not recorder.jobs


def test_ask_shipper_at_the_taric_step_stores_the_taric_question(client, session, planted, recorder, kb):
    store, nos = planted("taric_two", "taric_two")
    for n, level in ((nos["taric_two"], None), (nos["taric_two"], "taric10")):
        store2, nos2 = planted("taric_two")
        m = nos2["taric_two"]
        response = ask(client, session, m, level)
        assert response.status_code == 200, response.text
        line = store2.get_line(m)
        assert line.current.taric.question == h.TARIC_QUESTION and store2.effective_route(line) == "ask_shipper"
        assert response.json()["question"] == h.TARIC_QUESTION
    store3, nos3 = planted("taric_two")
    plain = ask(client, session, nos3["taric_two"], "hs6")
    line = store3.get_line(nos3["taric_two"])
    assert plain.status_code == 200 and line.current.taric.question is None and store3.effective_route(line) == "ask_shipper"
    assert plain.json()["question"] == "Please state the exact product name, the material and the intended use."


def test_ask_shipper_refusals(client, session, planted, recorder):
    store, nos = planted("cn8_pending", "review", "failed", "ics2_term", "sent")
    for name in ("cn8_pending", "review"):
        before = snapshot(store, nos[name])
        response = ask(client, session, nos[name], "taric10")
        assert (response.status_code, response.json()) == (409, {"detail": "the detail offers no taric10 choice for this line"}), name
        assert snapshot(store, nos[name]) == before
    failed = ask(client, session, nos["failed"])
    assert (failed.status_code, failed.json()) == (409, {"detail": "The check failed: re-check the line first"})
    for name in ("ics2_term", "sent"):
        response = ask(client, session, nos[name])
        assert (response.status_code, response.json()) == (409, {"detail": "This line asks the shipper already"}), name


def test_every_decision_is_refused_while_a_job_covers_the_line(client, session, planted, recorder):
    store, nos = planted("review", "cn8_pending")
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})   # covers every line
    n = nos["review"]
    before = snapshot(store, n)
    for response in (decide(client, session, n, "hs6", "8543.70"), client.post(f"/session/lines/{n}/accept", headers=session),
                     ask(client, session, n)):
        assert (response.status_code, response.json()) == (409, {"detail": JOB_RUNNING})
    assert snapshot(store, n) == before and len(recorder.jobs) == 1


def test_a_typed_code_is_stripped_as_the_page_strips_it(client, session, planted, recorder):
    store, nos = planted("review")
    n = nos["review"]
    response = decide(client, session, n, "hs6", " 8452.90 ")
    assert response.status_code == 200, response.text
    assert (response.json()["code"], response.json()["chosen_how"]) == ("8452.90", "typed")
    assert store.get_line(n).current.decision.decided_code == "8452.90"


def test_a_decision_accept_or_ask_on_an_unknown_or_deleted_line_is_not_found(client, session, planted, recorder):
    store, nos = planted("review", "ready")
    store.delete_line(nos["ready"])
    for n in (9, nos["ready"]):
        for response in (decide(client, session, n, "hs6", "8543.70"), client.post(f"/session/lines/{n}/accept", headers=session),
                         ask(client, session, n)):
            assert (response.status_code, response.json()) == (404, {"detail": f"line {n} not found"})
    assert not recorder.jobs
