"""The queue rules moved into ui/jobs.py (feature 035, 035/FR-007, 035/FR-009, 035/FR-030; research R-05; data-model
§5, §7), pure over (job, queue) values and the store, so that the page's runner and the API run one set of rules. Page
tests that pin the rules and must pass unchanged: tests/unit/test_runner.py (all); tests/ui/test_main_page.py
`test_load_the_sample_then_check_all_lines`, `test_check_a_single_line`,
`test_a_single_line_joins_the_open_shipment_or_waits_in_the_queue`, `test_the_upload_tab_waits_while_any_job_runs`,
`test_recheck_with_no_job_running`, `test_recheck_while_a_job_runs_waits_as_data`,
`test_a_recheck_changes_only_its_row`, `test_accept_returns_at_once_and_the_later_steps_run_in_the_background`."""
from __future__ import annotations

import time

import pytest

from agent.schemas import CreatedBy
from tests.ui import harness as h
from ui import jobs, runner
from ui.jobs import Job

pytestmark = pytest.mark.unit


def job(kind, line_no=None, done=False, error=None, new_line_nos=None, taric_only=False):
    j = Job(kind=kind, message="", is_check=kind == "check", line_no=line_no, new_line_nos=new_line_nos,
            taric_only=taric_only)
    j.done, j.error = done, error
    return j


@pytest.fixture(scope="module")
def kb():
    return h.make_kb()


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


# --------------------------------------------------------------------------- the moved pure parts
def test_activity_and_fail_pending_are_the_runners_own():
    assert runner.activity is jobs.activity and runner.fail_pending is jobs.fail_pending


def test_activity_covers_what_the_runner_covered():
    assert all(jobs.activity(job("check"), [], n) == "running" for n in (1, 2, 7))
    assert jobs.activity(job("finer_codes", line_no=3), [], 3) == "running"
    assert jobs.activity(job("finer_codes", line_no=3), [], 4) is None
    assert jobs.activity(job("reply", new_line_nos=[5]), [], 5) == "running"
    assert jobs.activity(job("recheck", line_no=3), [], 3) == "running"
    assert jobs.activity(job("reply_line", line_no=3), [], 3) == "running"
    assert jobs.activity(job("reply_line", line_no=3), [], 4) is None
    queue = [("recheck", 4, "", "Brake pads"), ("finer_codes", 5, False)]
    assert jobs.activity(job("check"), queue, 4) == "recheck_queued"
    assert jobs.activity(None, queue, 5) == "queued"
    assert jobs.activity(job("check", done=True), [], 1) is None


def test_fail_pending_fails_what_a_failed_job_left_pending(kb):
    store, nos = h.store_with("pending", "ready", kb=kb)
    jobs.fail_pending(store, job("check", done=True, error="ReadTimeout"))
    line = store.get_line(nos["pending"])
    assert line.current.status.value == "failed" and line.current.error_reason == "not checked — a step did not run"
    assert store.get_line(nos["ready"]).current.status.value == "checked"
    store2, nos2 = h.store_with("pending", "review", kb=kb)
    jobs.fail_pending(store2, job("recheck", line_no=nos2["pending"], done=True, error="ReadTimeout"))
    assert store2.get_line(nos2["pending"]).current.error_reason == "re-check failed: ReadTimeout"


@pytest.mark.parametrize("kind, line_no, taric_only, text", [
    ("check", None, False, "The check did not finish: boom"),
    ("recheck", 3, False, "Line 3: the re-check did not finish: boom"),
    ("reply_line", 3, False, "Line 3: the re-check did not finish: boom"),
    ("finer_codes", 3, False, "Line 3: the CN-8 and TARIC steps did not finish: boom"),
    ("finer_codes", 3, True, "Line 3: the TARIC step did not finish: boom"),
    ("question", None, False, "That did not finish: boom"),
])
def test_error_text(kind, line_no, taric_only, text):
    assert jobs.error_text(job(kind, line_no=line_no, done=True, error="boom", taric_only=taric_only)) == text


# --------------------------------------------------------------------------- the check jobs and the typed lines
def test_check_job_for_a_file_and_for_lines(kb):
    store, _ = h.store_with(kb=kb)
    j = jobs.check_job_for_file(store, "f1")
    assert (j.kind, j.message, j.is_check, j.file_ref, j.new_line_nos) == \
        ("check", "Check the packing list for INV-TEST.", True, "f1", None)
    store.shipment.reference = ""
    assert jobs.check_job_for_file(store, "f2").message == "Check the packing list."
    one = jobs.check_job_for_lines([3])
    assert (one.kind, one.message, one.is_check, one.new_line_nos, one.file_ref) == ("check", "Check line 3", True, [3], None)
    assert jobs.check_job_for_lines([3, 4, 5]).message == "Check lines 3–5"


def test_add_typed_lines_splits_the_texts_and_numbers_after_a_deleted_line(kb):
    store, nos = h.store_with("ready", "review", kb=kb)
    store.delete_line(nos["review"])
    assert jobs.add_typed_lines(store, ["铝合金自行车架 / Aluminium alloy bicycle frames", "Gift"]) == [3, 4]
    first, second = store.get_line(3), store.get_line(4)
    assert (first.current.text_zh, first.current.text_en, first.current.created_by) == \
        ("铝合金自行车架", "Aluminium alloy bicycle frames", CreatedBy.paste)
    assert (second.current.text_zh, second.current.text_en, second.current.created_by) == ("", "Gift", CreatedBy.paste)
    assert (first.source_ref, second.source_ref) == ("typed line 3", "typed line 4")
    assert [l.line_no for l in store.lines] == [1, 3, 4]


def test_merge_finer_codes():
    q: list = []
    assert jobs.merge_finer_codes(q, 3, True) is q and q == [("finer_codes", 3, True)]
    jobs.merge_finer_codes(q, 3, True)
    assert q == [("finer_codes", 3, True)]                                  # one entry per line
    jobs.merge_finer_codes(q, 3, False)
    assert q == [("finer_codes", 3, False)]                                 # a full run replaces a TARIC-only one
    jobs.merge_finer_codes(q, 3, True)
    assert q == [("finer_codes", 3, False)]                                 # not the reverse
    jobs.merge_finer_codes(q, 4, True)
    assert q == [("finer_codes", 3, False), ("finer_codes", 4, True)]


def test_is_checking():
    assert jobs.is_checking(job("check")) and not jobs.is_checking(job("check", done=True))
    assert not jobs.is_checking(job("finer_codes", line_no=1)) and not jobs.is_checking(None)


# --------------------------------------------------------------------------- starting a queued entry
def test_start_entry_starts_each_kind(kb, recorder):
    store, nos = h.store_with("ics2_term", "review", kb=kb)
    n, m = nos["ics2_term"], nos["review"]
    recorder.keep_running()
    fc = jobs.start_entry(("finer_codes", m, True), store, kb)
    assert (fc.kind, fc.line_no, fc.taric_only, fc.is_check) == ("finer_codes", m, True, False)
    one = jobs.start_entry(("check", "Ceramic dinner plates"), store, kb)            # the page's entry: one string
    assert (one.kind, one.new_line_nos, one.message, one.is_check) == ("check", [3], "Check line 3", True)
    assert store.get_line(3).current.text_en == "Ceramic dinner plates" and store.get_line(3).current.created_by == CreatedBy.paste
    many = jobs.start_entry(("check", ["a", "b"]), store, kb)                        # the API's entry: a list
    assert (many.new_line_nos, many.message) == ([4, 5], "Check lines 4–5")
    prepared = Job(kind="check", message="Check the packing list for X.", is_check=True, file_ref="f9")
    assert jobs.start_entry(("job", prepared), store, kb) is prepared               # the API's prepared file check
    rc = jobs.start_entry(("recheck", n, "", "Brake pads for bicycles, steel"), store, kb)
    assert (rc.kind, rc.line_no) == ("recheck", n)
    v = store.get_line(n).current
    assert (v.version_no, v.created_by, v.text_en) == (2, CreatedBy.clerk, "Brake pads for bicycles, steel")
    assert [j.kind for j in recorder.jobs] == ["finer_codes", "check", "check", "check", "recheck"]


def test_start_entry_returns_the_reason_for_a_refused_edit(kb, recorder):
    store, nos = h.store_with("ics2_term", kb=kb)
    n = nos["ics2_term"]
    assert jobs.start_entry(("recheck", n, " ", ""), store, kb) == f"Line {n}: re-check not started: write the goods description"
    assert jobs.start_entry(("recheck", 99, "", "Brake pads"), store, kb) == "Line 99: re-check not started: line 99 not found"
    assert store.get_line(n).current.version_no == 1 and not recorder.jobs


def test_start_sets_started_as_the_thread_starts(monkeypatch):
    monkeypatch.setattr(jobs, "run_job", lambda job, store, kb: None)
    j = Job(kind="check", message="Check", is_check=True)
    time.sleep(0.2)                                                        # a job prepared at request time, started later
    assert j.ended is None and jobs.start(j, None, None).elapsed < 0.1
    j.thread.join(5)
    assert j.done and j.ended is not None and 0 <= j.ended - j.started < 0.1   # set as the thread ends (035, review r1 f1)


def test_finish_label_takes_a_final_time_for_the_api_and_the_page_passes_none():
    store, _ = h.store_with("ready", "review")
    j = Job(kind="finer_codes", message="", is_check=False, line_no=3)
    j.started -= 7.6                                                       # the page's own reading: time so far
    assert jobs.finish_label(j, store) == "Line 3: CN-8 and TARIC updated · 8 s"
    assert jobs.finish_label(j, store, elapsed=41.0) == "Line 3: CN-8 and TARIC updated · 41 s"
    c = Job(kind="check", message="Check", is_check=True)
    assert jobs.finish_label(c, store, elapsed=2.4) == "2 lines checked · 0 tools · 2 s"
