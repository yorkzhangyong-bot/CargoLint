"""The session's job slot and queue and the process-wide check slot (feature 035, 035/FR-007, 035/FR-009, 035/SC-012;
research R-05, R-16; data-model §1, §2, §5), on api.sessions directly with the page harness's JobRecorder installed
(no thread runs; a job is run inline or marked done by hand) and no HTTP. The HTTP part, the job view by polling, is
added in Phase 4 (T029)."""
from __future__ import annotations

import threading

import pytest

from agent.config import DEFAULT_THRESHOLD
from agent.store import LineStore
from tests.ui import harness as h
from ui import jobs

pytestmark = pytest.mark.unit

CROSS = "Queued: check, waiting for another session's check"


@pytest.fixture(scope="module")
def kb():
    return h.make_kb("sample")


@pytest.fixture
def registry(kb):
    from api.sessions import Registry

    return Registry(kb)


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


def plant(registry, session, *states, kb=None):
    store, nos = h.store_with(*states, kb=kb)
    session.backend, session.store = store._b, store
    return store, nos


def start(registry, session, entry):
    with session.lock:
        return registry.start_or_queue(session, entry)


def finish(registry, session):
    with session.lock:
        registry.finish_if_done(session)


# --------------------------------------------------------------------------- the session's slot and queue (FR-007, FR-009)
def test_a_session_opens_a_shipment_through_the_agents_function(registry, kb):
    s = registry.create()
    assert registry.get(s.session_id) is s and registry.count() == 1
    assert (s.origin, s.threshold, s.hybrid, s.job, s.queue) == ("CN", DEFAULT_THRESHOLD, True, None, [])
    shipment = registry.open_for_session(s, "PL_1", "us")
    assert s.store.shipment is shipment and shipment.taric_origin == "US" and s.origin == "US"   # the kept origin follows
    assert (shipment.reference, shipment.threshold, shipment.hybrid_search) == ("PL_1", 85, True)
    with pytest.raises(ValueError, match="not 'USA'"):
        registry.open_for_session(s, "PL_2", "USA")
    assert s.store.shipment is shipment and s.origin == "US"                                    # nothing opened
    assert registry.open_for_session(s, "", None).taric_origin == "US"                           # the kept origin
    assert registry.drop(s.session_id) and registry.get(s.session_id) is None and registry.count() == 0


def test_one_job_at_a_time_and_what_the_slot_covers(registry, recorder, kb):
    s = registry.create()
    store, nos = plant(registry, s, "review", "ready", "ics2_term", kb=kb)
    recorder.keep_running()
    ref, state = start(registry, s, ("finer_codes", nos["review"], False))
    assert (ref, state) == ("j1", "running") and s.job is recorder.jobs[-1] and s.slot_taken()
    assert registry.job_state(s, "j1") == "running"
    ref2, state2 = start(registry, s, ("recheck", nos["ics2_term"], "", "Brake pads for bicycles, steel"))
    assert (ref2, state2) == ("j2", "queued") and s.queue == [("recheck", nos["ics2_term"], "", "Brake pads for bicycles, steel")]
    assert store.get_line(nos["ics2_term"]).current.version_no == 1 and registry.job_label(s, "j2") == "Queued: recheck"
    ref3, state3 = start(registry, s, ("check", ["Ceramic coffee mugs", "Wooden chopsticks"]))
    assert (ref3, state3) == ("j3", "queued") and len(store.lines) == 3                         # the lines wait too
    s.job.done = True
    assert s.slot_taken() and registry.job_state(s, "j1") == "done"                             # done, not finished
    finish(registry, s)
    assert s.job is recorder.jobs[-1] and (s.job.kind, s.job.line_no) == ("recheck", nos["ics2_term"])
    assert store.get_line(nos["ics2_term"]).current.created_by.value == "clerk"                 # the edit stored at the start
    assert registry.job_state(s, "j2") == "running" and registry.job_state(s, "j3") == "queued"
    assert s.queue == [("check", ["Ceramic coffee mugs", "Wooden chopsticks"])]
    s.job.done = True
    finish(registry, s)
    assert (s.job.kind, s.job.new_line_nos) == ("check", [4, 5]) and len(store.lines) == 5       # added when it starts
    assert registry.job_state(s, "j3") == "running" and registry.check_running is s and registry.check_job is s.job


def test_a_queued_edit_the_store_refuses_is_dropped_with_its_reason(registry, recorder, kb):
    s = registry.create()
    store, nos = plant(registry, s, "ics2_term", "review", kb=kb)
    recorder.keep_running()
    start(registry, s, ("finer_codes", nos["review"], True))
    bad, _ = start(registry, s, ("recheck", nos["ics2_term"], " ", ""))
    gone, _ = start(registry, s, ("recheck", 99, "", "Brake pads"))
    good, _ = start(registry, s, ("recheck", nos["ics2_term"], "", "Brake pads for bicycles, steel"))
    s.job.done = True
    finish(registry, s)
    assert registry.job_state(s, bad) == "failed"
    assert registry.job_error(s, bad) == f"Line {nos['ics2_term']}: re-check not started: write the goods description"
    assert registry.job_error(s, gone) == "Line 99: re-check not started: line 99 not found"
    assert registry.job_label(s, bad) == registry.job_error(s, bad)                             # a placeholder's label: its reason
    assert registry.job_state(s, good) == "running" and s.job.kind == "recheck"
    assert store.get_line(nos["ics2_term"]).current.version_no == 2


def test_a_second_finer_codes_entry_for_the_same_line_is_one_full_entry(registry, recorder, kb):
    s = registry.create()
    _, nos = plant(registry, s, "review", "cn8_pending", kb=kb)
    recorder.keep_running()
    start(registry, s, ("finer_codes", nos["review"], False))
    first, _ = start(registry, s, ("finer_codes", nos["cn8_pending"], True))
    second, state = start(registry, s, ("finer_codes", nos["cn8_pending"], False))
    assert first == second == "j2" and state == "queued" and s.queue == [("finer_codes", nos["cn8_pending"], False)]
    third, _ = start(registry, s, ("finer_codes", nos["cn8_pending"], True))
    assert third == "j2" and s.queue == [("finer_codes", nos["cn8_pending"], False)]


def test_a_reply_job_starts_when_the_slot_is_free(registry, recorder, kb):
    s = registry.create()
    store, nos = plant(registry, s, "sent", kb=kb)
    recorder.keep_running()
    ref = store.register_reply("steel bobbin cases for industrial sewing machines")
    job = jobs.Job(kind="reply_line", message="", is_check=False, line_no=nos["sent"], reply_ref=ref, new_line_nos=[nos["sent"]])
    assert start(registry, s, ("job", job)) == ("j1", "running") and s.job is job
    assert registry.job_label(s, "j1").startswith(f"Re-checking line {nos['sent']} from the shipper's reply")


def test_a_failed_check_fails_its_pending_lines_and_the_next_entry_starts(registry, recorder, kb):
    s = registry.create()
    store, nos = plant(registry, s, "ready", kb=kb)
    recorder.keep_running()
    ref, state = start(registry, s, ("check", ["Ceramic coffee mugs"]))
    assert state == "running" and len(store.lines) == 2 and s.job.new_line_nos == [2]
    queued, _ = start(registry, s, ("finer_codes", nos["ready"], True))
    s.job.error = "ReadTimeout"
    s.job.done = True
    assert registry.job_state(s, ref) == "failed"
    finish(registry, s)
    line = store.get_line(2)
    assert line.current.status.value == "failed" and line.current.error_reason == "not checked — a step did not run"
    assert registry.job_error(s, ref) == "The check did not finish: ReadTimeout"
    assert registry.job_state(s, queued) == "running" and s.job.kind == "finer_codes"
    assert registry.check_running is None and registry.check_job is None                      # the check slot is free


@pytest.mark.parametrize("entry, error", [
    (("recheck", 3, "", "Brake pads for bicycles, steel"), "Line 3: the re-check did not finish: boom"),
    (("finer_codes", 3, False), "Line 3: the CN-8 and TARIC steps did not finish: boom"),
    (("finer_codes", 3, True), "Line 3: the TARIC step did not finish: boom"),
])
def test_the_error_sentences_of_the_other_kinds(registry, recorder, kb, entry, error):
    s = registry.create()
    plant(registry, s, "review", "ready", "ics2_term", kb=kb)                                  # line 3: ics2_term
    recorder.keep_running()
    ref, _ = start(registry, s, entry)
    s.job.error = "boom"
    s.job.done = True
    finish(registry, s)
    assert registry.job_state(s, ref) == "failed" and registry.job_error(s, ref) == error
    reply = jobs.Job(kind="reply_line", message="", is_check=False, line_no=3, reply_ref="r1", new_line_nos=[3])
    ref2, _ = start(registry, s, ("job", reply))
    reply.error, reply.done = "boom", True
    finish(registry, s)
    assert registry.job_error(s, ref2) == "Line 3: the re-check did not finish: boom"


def test_job_references_and_states(registry, recorder, kb):
    s = registry.create()
    _, nos = plant(registry, s, "review", "ready", kb=kb)
    assert registry.job_state(s, "j1") is None
    recorder.keep_running()
    assert start(registry, s, ("finer_codes", nos["review"], False)) == ("j1", "running")
    assert start(registry, s, ("finer_codes", nos["ready"], False)) == ("j2", "queued")
    assert (registry.job_state(s, "j1"), registry.job_state(s, "j2")) == ("running", "queued")
    s.job.done = True
    finish(registry, s)
    assert (registry.job_state(s, "j1"), registry.job_state(s, "j2")) == ("done", "running")
    assert registry.job_label(s, "j1").startswith(f"Line {nos['review']}: CN-8 and TARIC updated")


# --------------------------------------------------------------------------- the process-wide check slot (FR-007, SC-012; R-16)
@pytest.fixture
def two(registry, recorder, kb):
    """Session A's check held running, session B with a store and no job."""
    a, b = registry.create(), registry.create()
    plant(registry, a, "ready", kb=kb)
    plant(registry, b, "ready", kb=kb)
    recorder.keep_running()
    ref, state = start(registry, a, ("check", ["Ceramic coffee mugs"]))
    assert state == "running" and registry.check_running is a and registry.check_job is a.job
    return a, b


def test_a_second_sessions_typed_check_waits_at_the_head_of_its_queue(registry, recorder, two):
    a, b = two
    ref, state = start(registry, b, ("check", ["Wooden chopsticks"]))
    assert (ref, state) == ("j1", "queued") and registry.job_label(b, ref) == CROSS
    assert len(b.store.lines) == 1 and b.job is None and b.queue == [("check", ["Wooden chopsticks"])]
    assert registry.check_waiting == [b] and b.slot_taken()
    rc, rstate = start(registry, b, ("recheck", 1, "", "Stainless steel vacuum flask, 500 ml"))   # queues behind it
    assert rstate == "queued" and b.queue[0] == ("check", ["Wooden chopsticks"]) and b.store.get_line(1).current.version_no == 1
    a.job.done = True
    registry.advance_check_slot()                                                                  # B's next request
    assert a.job is None and b.job is recorder.jobs[-1] and (b.job.kind, b.job.new_line_nos) == ("check", [2])
    assert len(b.store.lines) == 2 and b.store.get_line(2).current.text_en == "Wooden chopsticks"
    assert registry.check_running is b and registry.check_job is b.job and registry.check_waiting == []
    assert registry.job_state(b, ref) == "running" and registry.job_state(b, rc) == "queued"
    assert b.store.get_line(1).current.version_no == 1                                             # nothing else of B started


def test_a_file_check_that_must_wait_is_prepared_at_request_time(registry, recorder, two, kb):
    a, b = two
    registry.open_for_session(b, "PL_B", None)
    file_ref = b.store.register_file(h.SAMPLE_XLSX.read_bytes(), "PL_B.xlsx")
    job = jobs.check_job_for_file(b.store, file_ref)
    ref, state = start(registry, b, ("job", job))
    assert state == "queued" and b.queue == [("job", job)] and registry.job_label(b, ref) == CROSS
    assert b.store.shipment.reference == "PL_B" and b.store.get_file(file_ref)[1] == "PL_B.xlsx"
    assert job not in recorder.jobs
    a.job.done = True
    registry.advance_check_slot()
    assert b.job is job and job in recorder.jobs and registry.check_job is job
    assert a.store.has_shipment() and len(a.store.lines) == 2 and len(b.store.lines) == 0        # each in its own store


def test_the_hand_over_in_two_steps_with_a_third_session_in_between(registry, recorder, two, kb):
    a, b = two
    c = registry.create()
    plant(registry, c, "ready", kb=kb)
    start(registry, b, ("check", ["Wooden chopsticks"]))
    a.job.done = True
    registry.hand_over()                                                                           # step 3 done
    from api.sessions import RESERVED

    assert registry.check_running is b and registry.check_job is RESERVED and a.job is None
    ref_c, state_c = start(registry, c, ("check", ["Plastic toy figures"]))                        # between the steps
    assert state_c == "queued" and registry.check_waiting == [c] and c.job is None
    registry.start_handed_over()                                                                   # step 4
    assert b.job is not None and registry.check_job is b.job and c.job is None
    assert registry.job_label(c, ref_c) == CROSS
    b.job.done = True
    registry.advance_check_slot()
    assert c.job is not None and registry.check_running is c and registry.check_job is c.job
    assert len(c.store.lines) == 2 and len(b.store.lines) == 2


def test_a_session_whose_next_entry_is_another_check_joins_the_end_of_the_line(registry, recorder, two):
    a, b = two
    start(registry, b, ("check", ["Wooden chopsticks"]))
    again, state = start(registry, a, ("check", ["Plastic toy figures"]))                         # behind A's own job
    assert state == "queued" and registry.job_label(a, again) == "Queued: check"
    a.job.done = True
    registry.advance_check_slot()
    assert registry.check_running is b and registry.check_waiting == [a] and a.job is None
    assert registry.job_label(a, again) == CROSS
    b.job.done = True
    registry.advance_check_slot()
    assert registry.check_running is a and a.job is not None and a.job.new_line_nos == [3]


def test_a_waiting_session_deleted_between_the_steps_is_skipped(registry, recorder, two, kb):
    a, b = two
    c = registry.create()
    plant(registry, c, "ready", kb=kb)
    start(registry, b, ("check", ["Wooden chopsticks"]))
    start(registry, c, ("check", ["Plastic toy figures"]))
    assert registry.check_waiting == [b, c]
    a.job.done = True
    registry.hand_over()
    assert registry.check_running is b
    registry.drop(b.session_id)
    registry.start_handed_over()
    assert registry.check_running is c and c.job is not None and registry.check_job is c.job
    assert b.job is None and len(b.store.lines) == 1


def test_deleting_a_waiting_session_drops_its_wait(registry, recorder, two):
    a, b = two
    start(registry, b, ("check", ["Wooden chopsticks"]))
    assert registry.check_waiting == [b]
    assert registry.drop(b.session_id) and registry.check_waiting == []
    a.job.done = True
    registry.advance_check_slot()
    assert registry.check_running is None and registry.check_job is None


def test_deleting_the_session_whose_check_runs_hands_the_slot_on_when_it_ends(registry, recorder, two):
    a, b = two
    start(registry, b, ("check", ["Wooden chopsticks"]))
    registry.drop(a.session_id)
    assert registry.check_running is a and a.job is not None                                      # its job ends on its own
    a.job.done = True
    registry.advance_check_slot()                                                                  # B's next request
    assert registry.check_running is b and b.job is not None and registry.check_job is b.job


def test_a_start_that_fails_releases_the_slot(registry, recorder, kb, monkeypatch):
    a, b = registry.create(), registry.create()
    plant(registry, a, "ready", kb=kb)
    plant(registry, b, "ready", kb=kb)
    recorder.keep_running()
    real = jobs.start
    failures = {"left": 1}

    def start_thread(job, store, kb):                                          # the lines are added, then the thread fails
        if failures["left"]:
            failures["left"] -= 1
            raise RuntimeError("can't start thread")
        return real(job, store, kb)
    monkeypatch.setattr(jobs, "start", start_thread)
    ref, state = start(registry, a, ("check", ["Ceramic coffee mugs"]))                            # the claim's start raises
    assert state == "failed" and registry.job_state(a, ref) == "failed"
    assert registry.job_error(a, ref) == "The check did not finish: can't start thread"
    assert registry.job_label(a, ref) == "The check did not finish: can't start thread"            # a placeholder's label
    line = a.store.get_line(2)                                                                     # FR-009: the typed line fails
    assert line.current.status.value == "failed" and line.current.error_reason == "not checked — a step did not run"
    assert a.job is None and registry.check_running is None and registry.check_job is None
    ref_b, state_b = start(registry, b, ("check", ["Wooden chopsticks"]))
    assert state_b == "running" and registry.check_running is b
    failures["left"] = 1                                                                           # again, in the hand-over
    ref_a2, state_a2 = start(registry, a, ("check", ["Plastic toy figures"]))
    assert state_a2 == "queued" and registry.check_waiting == [a]
    c = registry.create()
    plant(registry, c, "ready", kb=kb)
    ref_c, _ = start(registry, c, ("check", ["Cotton T-shirts, knitted"]))
    b.job.done = True
    registry.advance_check_slot()
    assert registry.job_state(a, ref_a2) == "failed" and registry.job_error(a, ref_a2) == "The check did not finish: can't start thread"
    assert registry.check_running is c and c.job is not None and registry.check_job is c.job
    assert a.store.get_line(3).current.status.value == "failed"                                     # the hand-over's lines too


def test_a_typed_check_over_the_cap_when_it_starts_is_failed_with_the_cap(registry, recorder, kb):
    """A file check parsed in between can fill the shipment: the cap is checked again as the typed entry starts."""
    s = registry.create()
    store = h.sample_store(kb)                                                                     # 12 lines
    s.backend, s.store = store._b, store
    recorder.keep_running()
    start(registry, s, ("finer_codes", 1, False))                                                  # holds the session's slot
    ref, state = start(registry, s, ("check", ["Ceramic coffee mugs"] * 189))                      # 12 + 189 lines
    assert state == "queued"
    s.job.done = True
    finish(registry, s)
    assert registry.job_state(s, ref) == "failed" and len(store.lines) == 12
    assert registry.job_error(s, ref) == "The check did not finish: the shipment would have more than 200 lines"
    assert s.job is None and registry.check_running is None and registry.check_job is None


def test_a_dropped_sessions_queued_entries_never_start_and_the_slot_passes_on(registry, recorder, two):
    a, b = two
    start(registry, a, ("finer_codes", 1, False))                                                  # behind A's check
    start(registry, b, ("check", ["Wooden chopsticks"]))
    assert registry.drop(a.session_id) and a.queue == [("finer_codes", 1, False)]
    a.job.done = True
    registry.advance_check_slot()                                                                  # B's next request
    assert [j.kind for j in recorder.jobs] == ["check", "check"] and a.job is None                 # nothing for a store no one reaches
    assert registry.check_running is b and registry.check_job is b.job and registry.check_waiting == []


def test_the_session_holding_the_reservation_claims_it_and_never_joins_the_line(registry, recorder, two):
    from api.sessions import RESERVED

    a, b = two
    start(registry, b, ("check", ["Wooden chopsticks"]))
    a.job.done = True
    registry.hand_over()                                                                           # step 3: B holds the reservation
    assert registry.check_running is b and registry.check_job is RESERVED
    second, state = start(registry, b, ("check", ["Plastic toy figures"]))                        # B's own request before step 4
    assert b.job is not None and registry.check_job is b.job and b.job.new_line_nos == [2]         # its head check, by the claim
    assert state == "queued" and registry.check_waiting == []                                      # B is not in line behind itself
    registry.start_handed_over()                                                                   # step 4 finds it started
    assert registry.check_job is b.job and registry.check_waiting == []


def test_a_request_that_raises_still_starts_the_handed_over_check(registry, recorder, two):
    from api.sessions import session_scope

    a, b = two
    start(registry, b, ("check", ["Wooden chopsticks"]))
    a.job.done = True
    with pytest.raises(KeyError):
        with session_scope(registry, a):                    # the finishing step hands the slot to B; then the route raises
            raise KeyError("line 99 not found")
    assert a.job is None and b.job is not None and registry.check_running is b and registry.check_job is b.job


class _Recorded:
    """A lock that records every acquisition per thread and asserts the one nesting order (research R-16)."""

    held: dict[int, list[str]] = {}
    guard = threading.Lock()
    problems: list[str] = []

    def __init__(self, name):
        self.name = name
        self._lock = threading.Lock()

    def __enter__(self):
        self._lock.acquire()
        with self.guard:
            stack = self.held.setdefault(threading.get_ident(), [])
            if self.name == "registry":
                if "registry" in stack or sum(1 for n in stack if n != "registry") > 1:
                    self.problems.append(f"registry lock taken while holding {stack}")
            elif stack:
                self.problems.append(f"session lock {self.name} taken while holding {stack}")
            stack.append(self.name)
        return self

    def __exit__(self, *exc):
        with self.guard:
            self.held[threading.get_ident()].remove(self.name)
        self._lock.release()


def test_two_requests_racing_on_the_finishing_step_give_one_finish_and_one_hand_over(registry, recorder, two):
    a, b = two
    start(registry, b, ("check", ["Wooden chopsticks"]))
    _Recorded.held.clear()
    _Recorded.problems.clear()
    registry.lock = _Recorded("registry")
    for session in (a, b):
        session.lock = _Recorded(session.session_id[:4])
    a.job.done = True
    started = threading.Barrier(2)

    def race():
        started.wait()
        registry.advance_check_slot()
    threads = [threading.Thread(target=race) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(10)
    assert not any(t.is_alive() for t in threads), "a deadlock"
    assert _Recorded.problems == []
    assert a.job is None and b.job is not None and registry.check_running is b and registry.check_job is b.job
    assert [j.kind for j in recorder.jobs] == ["check", "check"] and len(b.store.lines) == 2          # one start


# --------------------------------------------------------------------------- the job view by polling (035/FR-008, 035/FR-009, 035/SC-005; T029)
import time  # noqa: E402

from tests.api.conftest import SESSION  # noqa: E402
from ui import view  # noqa: E402

LINE = "Ceramic coffee mugs"


def test_a_running_job_reads_running_with_the_pages_label(client, session, recorder):
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": [LINE]})
    body = client.get("/session/jobs/j1", headers=session).json()
    store = client.app.state.registry.get(session[SESSION]).store
    assert (body["job_id"], body["kind"], body["state"], body["current_tool"], body["steps"]) == ("j1", "check", "running", None, [])
    assert body["label"] == jobs.running_label(recorder.jobs[-1], store) and body["label"].startswith("Checking 1 line… · ")
    assert body["line_nos"] == [1] and body["error"] is None and body["file_name"] is None
    assert client.get("/session/jobs/j9", headers=session).json() == {"detail": "job not found"}


def test_a_done_job_reads_its_steps_and_its_text(client, session, recorder, kb):
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Steel bobbin cases for industrial sewing machines"]})
    store = client.app.state.registry.get(session[SESSION]).store
    recorder.run(store, kb, recorder.jobs[-1])                                        # the completeness guard runs every step
    body = client.get("/session/jobs/j1", headers=session).json()
    assert body["state"] == "done" and body["label"] == jobs.finish_label(recorder.jobs[-1], store)
    assert body["label"].startswith("1 line checked · ")
    tools = [s["tool"] for s in body["steps"]]
    assert tools[:3] == ["check_description", "classify_hs6", "lookup_precedent"]
    assert all(set(s) == {"tool", "summary", "elapsed_s", "ok", "run_by"} and s["ok"] and s["run_by"] == "app" for s in body["steps"])
    assert body["step_lines"] == recorder.jobs[-1].step_lines() and body["text"] == "(script exhausted)"
    assert body["error"] is None and body["note"] is None


def test_deleting_a_session_whose_check_runs_drops_its_queue_and_its_place_in_the_line(client, session, recorder):
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": [LINE]})
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks"]})   # queued behind it
    other = {SESSION: client.post("/sessions").json()["session_id"]}
    client.post("/session/checks/text", headers=other, json={"descriptions": ["Gift"]})                 # waits for the slot
    registry = client.app.state.registry
    dropped = registry.get(session[SESSION])
    assert client.delete("/session", headers=session).status_code == 204
    assert dropped.queue == [] and dropped.queue_refs == [] and registry.check_running is dropped       # its check ends on its own
    recorder.jobs[0].done = True
    assert client.get("/session/jobs/j1", headers=other).json()["state"] == "running"                   # the other's check started
    assert [j.kind for j in recorder.jobs] == ["check", "check"] and registry.check_waiting == []
    assert registry.check_running is registry.get(other[SESSION])


def test_a_queued_job_reads_queued_with_its_label_and_a_waiting_check_names_the_other_session(client, session, recorder):
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": [LINE]})
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks"]})
    queued = client.get("/session/jobs/j2", headers=session).json()
    assert (queued["state"], queued["label"], queued["elapsed_s"], queued["line_nos"]) == ("queued", "Queued: check", 0.0, None)
    other = {SESSION: client.post("/sessions").json()["session_id"]}
    waiting = client.post("/session/checks/text", headers=other, json={"descriptions": ["Gift"]})
    assert waiting.json()["state"] == "queued"
    body = client.get("/session/jobs/j1", headers=other).json()
    assert (body["state"], body["label"]) == ("queued", "Queued: check, waiting for another session's check")


class _Clock:
    """A fake perf_counter for ui.jobs: time passes only when the test says so."""

    def __init__(self, now: float = 1000.0) -> None:
        self.now = now

    def perf_counter(self) -> float:
        return self.now


def test_a_done_job_keeps_its_elapsed_time_and_its_label(client, session, planted, guard, joined_jobs, monkeypatch):
    """FR-008: a finished job stays readable as it ended; the time and the label do not grow with the clock."""
    clock = _Clock()
    monkeypatch.setattr(jobs, "time", clock)
    real = jobs.run_job

    def run_and_tick(job, store, kb):
        clock.now += 2.4                                                                       # the thread's work
        real(job, store, kb)
    monkeypatch.setattr(jobs, "run_job", run_and_tick)
    store, nos = planted("review")
    n = nos["review"]
    assert client.post(f"/session/lines/{n}/decision", headers=session, json={"level": "hs6", "code": "8543.70"}).status_code == 200
    joined_jobs[-1].thread.join(30)
    first = client.get("/session/jobs/j1", headers=session).json()
    assert first["state"] == "done" and (first["elapsed_s"], first["label"]) == (2.4, f"Line {n}: CN-8 and TARIC updated · 2 s")
    clock.now += 61
    second = client.get("/session/jobs/j1", headers=session).json()
    assert (second["elapsed_s"], second["label"]) == (first["elapsed_s"], first["label"])


def test_a_check_that_fails_leaves_every_unchecked_line_failed(client, session, guard, joined_jobs, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("the model never answered")
    monkeypatch.setattr(jobs, "run_turn", boom)
    client.post("/session/checks/text", headers=session, json={"descriptions": [LINE, "Wooden chopsticks"]})
    joined_jobs[-1].thread.join(30)
    body = client.get("/session/jobs/j1", headers=session).json()
    assert body["state"] == "failed" and body["error"].startswith("The check did not finish: ")
    assert "the model never answered" in body["error"]
    rows = client.get("/session/lines", headers=session).json()["lines"]
    assert [r["status_text"] for r in rows] == ["Check failed", "Check failed"]
    store = client.app.state.registry.get(session[SESSION]).store
    assert all(l.current.error_reason == "not checked — a step did not run" for l in store.lines)
    assert [r["need"] for r in rows] == ["check failed", "check failed"]


def test_polling_a_real_thread_to_its_end(client, session, guard, joined_jobs):
    assert client.post("/session/checks/text", headers=session, json={"descriptions": [LINE]}).status_code == 202
    deadline = time.perf_counter() + 30
    body = client.get("/session/jobs/j1", headers=session).json()
    while body["state"] in ("queued", "running") and time.perf_counter() < deadline:
        time.sleep(0.05)
        body = client.get("/session/jobs/j1", headers=session).json()
    assert body["state"] == "done", body
    assert body["steps"] and body["label"].startswith("1 line checked")
    store = client.app.state.registry.get(session[SESSION]).store
    assert store.get_line(1).current.status.value == "checked"
    listed = client.get("/session/lines", headers=session).json()
    assert listed["lines"][0]["badge"] == view.row_cells(store, store.get_line(1), view.line_status(store, store.get_line(1))).badge
    assert client.get("/session", headers=session).json()["job"] is None
