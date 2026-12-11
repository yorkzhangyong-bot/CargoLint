"""The end-to-end comparison (feature 035, 035/FR-032, 035/SC-002; research R-18): the bundled sample invoice checked
through the API as a real job, against the Streamlit path driven through the page's own controls, on the same recorded
outputs and the same scripted agent; every line's route, badge and status text and the counts equal, both shipments
carrying the same settings."""
from __future__ import annotations

import time

import pytest

from agent.store import LineStore
from tests.api.conftest import SESSION
from tests.ui import harness as h
from ui import jobs, view

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def kb():
    return h.make_kb("sample")                      # the sample TARIC fixture, on both paths


def page_store(kb, monkeypatch) -> LineStore:
    """The Streamlit baseline: "Load sample invoice", "Check all lines", the recorded job run inline under the scripted
    agent, inside a monkeypatch context that scopes the JobRecorder to this part."""
    store = LineStore(backend={}, index=h.small_index())
    with monkeypatch.context() as m:
        recorder = h.JobRecorder().install(m)
        at = h.app(store, kb).run()
        at.button(key="sample").click().run()
        at.button(key="check_all").click().run()
        assert not at.exception and [j.kind for j in recorder.jobs] == ["check"]
        job = recorder.jobs[-1]
        with h.ModelGuard(script=h.sample_script(job.file_ref)):
            jobs.run_job(job, store, kb)
        job.done = True
        at.run()
    return store


def test_the_sample_through_the_api_ends_as_the_streamlit_path_ends(client, session, kb, monkeypatch, joined_jobs):
    page = page_store(kb, monkeypatch)
    with h.ModelGuard(script=h.sample_script("f1")):
        response = client.post("/session/checks/sample", headers=session, json={})
        assert response.status_code == 202 and response.json()["state"] == "running", response.text
        job_id = response.json()["job_id"]
        deadline = time.perf_counter() + 30
        body = client.get(f"/session/jobs/{job_id}", headers=session).json()
        while body["state"] in ("queued", "running") and time.perf_counter() < deadline:
            time.sleep(0.05)
            body = client.get(f"/session/jobs/{job_id}", headers=session).json()
        assert body["state"] == "done", body
        listed = client.get("/session/lines", headers=session).json()
    api = client.app.state.registry.get(session[SESSION]).store
    assert len(page.lines) == 12 and len(listed["lines"]) == 12 and len(api.lines) == 12           # two empty stores never pass
    for row in listed["lines"]:
        line = page.get_line(row["line_no"])
        status = view.line_status(page, line)
        assert (row["route"], row["badge"], row["status_text"]) == (page.effective_route(line), view.row_cells(page, line, status).badge, status.text), row
    statuses = {l.line_no: view.line_status(page, l) for l in page.lines}
    s = view.summary(page, statuses)
    cards = view.count_cards(s)
    assert listed["counts"] == {"ready_to_accept": cards[0][2], "needs_review": cards[1][2], "ask_shipper": cards[2][2]}
    assert listed["to_accept"] == s.to_accept
    assert {k: v for k, v in listed["summary"].items() if k != "seconds"} == {k: v for k, v in s.__dict__.items() if k != "seconds"}
    assert s.failed == 0 and (s.ready, s.pick, s.ask) == (1, 7, 4)                                  # a real mix on both paths
    assert {row["route"] for row in listed["lines"]} == {"auto_accept", "review", "ask_shipper"}
    for field in ("threshold", "hybrid_search", "hs6_override_min", "auto_accept_floor", "taric_origin"):
        assert getattr(api.shipment, field) == getattr(page.shipment, field), field
