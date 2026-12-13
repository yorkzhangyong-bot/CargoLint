"""Starting a check through the API (feature 035, 035/FR-003, 035/FR-004, 035/FR-005, 035/FR-007, 035/FR-028;
contracts/api.md §3): typed lines, an uploaded file, the bundled sample, their refusals, the origin on start, the body
limits, the queue while the slot is taken."""
from __future__ import annotations

import json

import pytest

from agent.config import MAX_FILE_BYTES, MAX_JSON_BYTES, MAX_LINES, MULTIPART_ALLOWANCE_BYTES
from tests.api.conftest import SESSION
from tests.ui import harness as h
from ui import jobs

pytestmark = pytest.mark.integration


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


def store_of(client, session):
    return client.app.state.registry.get(session[SESSION]).store


# --------------------------------------------------------------------------- checks/text (FR-003, FR-005)
def test_typed_lines_open_a_shipment_and_start_a_check(client, session, recorder, kb):
    recorder.keep_running()
    response = client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"], "origin": "us"})
    assert response.status_code == 202, response.text
    assert response.json() == {"job_id": "j1", "state": "running", "line_nos": [1]}
    store = store_of(client, session)
    line = store.get_line(1)
    assert (line.current.created_by.value, line.source_ref, line.current.text_en) == ("paste", "typed line 1", "Ceramic coffee mugs")
    assert store.shipment.taric_origin == "US" and client.get("/session", headers=session).json()["origin"] == "US"
    job = recorder.jobs[-1]
    assert (job.kind, job.message, job.new_line_nos, job.is_check) == ("check", "Check line 1", [1], True)
    recorder.run(store, kb, job)                                                       # the check, inline; then it ends
    assert line.current.status.value == "checked" and line.current.flag.kind.value == "ok"
    three = client.post("/session/checks/text", headers=session,
                        json={"descriptions": ["Wooden chopsticks", "塑料玩具车 / Plastic toy cars", "Gift"]})
    assert three.status_code == 202 and three.json()["line_nos"] == [2, 3, 4] and recorder.jobs[-1].message == "Check lines 2–4"
    assert store.get_line(3).current.text_zh == "塑料玩具车" and store.get_line(3).current.text_en == "Plastic toy cars"
    assert client.get("/session", headers=session).json()["shipment"]["line_count"] == 4


@pytest.mark.parametrize("descriptions, detail", [
    (["Ceramic coffee mugs", "  "], "line 2: Write the goods description first."),
    (["B" * 301], "line 1: the English text is over 300 characters"),
    (["刹" * 301 + " Brake pads"], "line 1: the Chinese text is over 300 characters"),
    (["Ceramic coffee mugs\nWooden chopsticks"], "line 1: one line per description"),
    (["Ceramic coffee mugs"] * (MAX_LINES + 1), f"That is {MAX_LINES + 1} lines; a check takes at most {MAX_LINES} lines. Split the list."),
])
def test_a_refused_description_refuses_the_whole_request(client, session, recorder, descriptions, detail):
    response = client.post("/session/checks/text", headers=session, json={"descriptions": descriptions})
    assert (response.status_code, response.json()) == (400, {"detail": detail})
    assert client.get("/session", headers=session).json()["shipment"] is None and not recorder.jobs


def test_two_hundred_lines_are_accepted_and_the_shipment_cap_counts_the_queued_texts(client, session, recorder):
    recorder.keep_running()
    first = client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"] * 150})
    assert first.status_code == 202 and first.json()["state"] == "running" and len(first.json()["line_nos"]) == 150
    waiting = client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks"] * 40})
    assert waiting.status_code == 202 and waiting.json()["state"] == "queued"
    over = client.post("/session/checks/text", headers=session, json={"descriptions": ["Gift"] * 11})
    assert (over.status_code, over.json()) == (400, {"detail": f"the shipment would have more than {MAX_LINES} lines"})
    exact = client.post("/session/checks/text", headers=session, json={"descriptions": ["Gift"] * 10})
    assert exact.status_code == 202 and exact.json()["state"] == "queued"
    fresh = client.post("/sessions").json()["session_id"]
    full = client.post("/session/checks/text", headers={SESSION: fresh}, json={"descriptions": ["Ceramic coffee mugs"] * MAX_LINES})
    assert full.status_code == 202 and full.json()["state"] == "queued"                 # another session's check runs


def test_a_refused_origin_opens_nothing_and_an_open_shipment_keeps_its_origin(client, session, recorder):
    bad = client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"], "origin": "USA"})
    assert (bad.status_code, bad.json()) == (400, {"detail": "the origin must be two letters, such as CN or US, not 'USA'"})
    assert client.get("/session", headers=session).json()["shipment"] is None and not recorder.jobs
    assert client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]}).status_code == 202
    other = client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks"], "origin": "US"})
    assert (other.status_code, other.json()) == (409, {"detail": "the origin of an open shipment is changed with PUT /session/origin"})
    same = client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks"], "origin": " cn "})
    assert same.status_code == 202 and same.json()["line_nos"] == [2]


def test_with_the_slot_taken_the_lines_wait_as_data_and_are_added_when_the_entry_starts(client, session, recorder):
    recorder.keep_running()
    first = client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    second = client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks", "Gift"]})
    assert second.status_code == 202 and second.json() == {"job_id": "j2", "state": "queued", "line_nos": None}
    store = store_of(client, session)
    assert len(store.lines) == 1
    body = client.get("/session", headers=session).json()
    assert body["queue"] == [{"job_id": "j2", "kind": "check", "line_no": None, "texts": ["Wooden chopsticks", "Gift"]}] and body["job"]["job_id"] == "j1"
    recorder.jobs[0].done = True                                                       # the first check ends
    assert client.get("/session", headers=session).json()["job"]["job_id"] == "j2"     # finished, the next one started
    assert len(store.lines) == 3 and recorder.jobs[-1].new_line_nos == [2, 3] and recorder.jobs[-1].message == "Check lines 2–3"
    assert first.json()["job_id"] == "j1"


def test_a_check_whose_thread_cannot_start_answers_failed_with_its_line_numbers(client, session, recorder, monkeypatch):
    def boom(job, store, kb):
        raise RuntimeError("can't start thread")
    monkeypatch.setattr(jobs, "start", boom)                                            # after the recorder: the lines are added first
    response = client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs", "Wooden chopsticks"]})
    assert response.status_code == 202, response.text
    assert response.json() == {"job_id": "j1", "state": "failed", "line_nos": [1, 2]}
    body = client.get("/session/jobs/j1", headers=session).json()
    assert (body["state"], body["line_nos"], body["error"]) == ("failed", [1, 2], "The check did not finish: can't start thread")
    assert body["label"] == body["error"] and body["elapsed_s"] == 0.0
    rows = client.get("/session/lines", headers=session).json()["lines"]
    assert [r["status_text"] for r in rows] == ["Check failed", "Check failed"] and not recorder.jobs


# --------------------------------------------------------------------------- checks/file (FR-004, FR-028)
def upload(client, session, name, data, **fields):
    return client.post("/session/checks/file", headers=session, files={"file": (name, data)}, data=fields)


def multipart(name: str, data: bytes) -> tuple[bytes, str]:
    boundary = "cargolint035boundary"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\n"
            f"Content-Type: application/octet-stream\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
    return body, f"multipart/form-data; boundary={boundary}"


def test_a_body_over_the_limit_is_refused_as_it_is_read(client, session, recorder):
    too_big = b"0" * (MAX_FILE_BYTES + MULTIPART_ALLOWANCE_BYTES + 1)
    assert upload(client, session, "big.xlsx", too_big).status_code == 413              # with a Content-Length
    body, content_type = multipart("big.xlsx", too_big)
    chunks = (body[i:i + 1_000_000] for i in range(0, len(body), 1_000_000))
    chunked = client.post("/session/checks/file", headers={**session, "Content-Type": content_type}, content=chunks)
    assert chunked.status_code == 413                                                   # chunked, no Content-Length
    assert client.get("/session", headers=session).json()["shipment"] is None and not recorder.jobs


def test_a_json_body_over_the_limit_is_refused(client, session, recorder):
    huge = json.dumps({"descriptions": ["x" * 300] * (MAX_JSON_BYTES // 300 + 10)})
    response = client.post("/session/checks/text", headers={**session, "Content-Type": "application/json"}, content=huge)
    assert response.status_code == 413 and not recorder.jobs


@pytest.mark.parametrize("name, data, detail", [
    ("big.xlsx", b"0" * 21_000_000, "the file is 21.0 MB; the limit is 21 MB"),       # the parser's own text
    ("list.docx", b"PK", "unsupported file type '.docx' — use XLSX, CSV, PDF, JPG or PNG"),
])
def test_a_file_the_caps_refuse_stores_nothing(client, session, recorder, name, data, detail):
    response = upload(client, session, name, data)
    assert (response.status_code, response.json()) == (400, {"detail": detail})
    assert client.get("/session", headers=session).json()["shipment"] is None and not recorder.jobs
    assert not store_of(client, session).has_shipment()


def test_a_file_check_waits_for_no_one_it_is_refused_while_a_job_runs(client, session, recorder):
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    response = upload(client, session, "PL_HF_0472.xlsx", h.SAMPLE_XLSX.read_bytes())
    assert (response.status_code, response.json()) == (409, {"detail": "Wait for the running check"})
    assert len(recorder.jobs) == 1 and store_of(client, session).shipment.reference == ""


def test_a_valid_file_is_registered_and_its_check_starts(client, session, recorder):
    recorder.keep_running()
    response = upload(client, session, "PL_HF_0472.xlsx", h.SAMPLE_XLSX.read_bytes(), origin="us")
    assert response.status_code == 202, response.text
    assert response.json() == {"job_id": "j1", "state": "running", "file_name": "PL_HF_0472.xlsx"}
    store = store_of(client, session)
    job = recorder.jobs[-1]
    assert (job.kind, job.message, job.file_ref, job.is_check) == ("check", "Check the packing list for PL_HF_0472.", "f1", True)
    assert store.get_file("f1")[1] == "PL_HF_0472.xlsx" and store.shipment.reference == "PL_HF_0472"
    assert store.shipment.taric_origin == "US" and client.get("/session", headers=session).json()["shipment"]["file_name"] == "PL_HF_0472.xlsx"


def test_a_file_with_a_refused_origin_opens_nothing(client, session, recorder):
    response = upload(client, session, "PL_HF_0472.xlsx", h.SAMPLE_XLSX.read_bytes(), origin="USA")
    assert response.status_code == 400 and response.json()["detail"].endswith("not 'USA'")
    assert not store_of(client, session).has_shipment() and not recorder.jobs


# --------------------------------------------------------------------------- checks/sample
def test_the_sample_is_checked_to_the_end(client, session, recorder, kb):
    recorder.keep_running()
    response = client.post("/session/checks/sample", headers=session, json={})
    assert response.status_code == 202 and response.json() == {"job_id": "j1", "state": "running", "file_name": "sample_packing_list.xlsx"}
    store = store_of(client, session)
    assert store.shipment.reference == "HOL-2026-10-0472"
    job = recorder.jobs[-1]
    with h.ModelGuard(script=h.sample_script(job.file_ref)):
        jobs.run_job(job, store, kb)
    job.done = True
    body = client.get("/session/lines", headers=session).json()
    assert len(body["lines"]) == 12 and body["file_name"] == "sample_packing_list.xlsx"
    assert client.get("/session/jobs/j1", headers=session).json()["state"] == "done"
