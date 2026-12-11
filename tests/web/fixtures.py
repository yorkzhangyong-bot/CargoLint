"""The contract fixtures of the React UI's component tests (feature 039, FR-041, FR-047; data-model.md §7; research R-05;
tasks T023).

    python -m tests.web.fixtures --write [--out DIR]

`build()` asks the API's own application, through FastAPI's TestClient, for every answer the front end reads: on the
page harness's knowledge bases and seeded stores (every state of `harness.CN_STATES` and the other states the page
tests use), the picks of contracts/api-additions.md §1, jobs that run, wait, fail and end (the harness's JobRecorder in
the place of `ui.jobs.start`, put back in a `finally`), the sample, both emails, the rules, cost, data, quality, origins
and the refusals. Times, elapsed seconds, ages in days and session references are replaced by fixed values, so a file
changes only when an answer does. The entry point installs the offline guard first and removes the demo password, as
the offline API does; the fixture `refusal.password` alone sets the gate, for its one request. Importing the module
does nothing; tests/web/test_web_fixtures.py keeps the files current."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "web" / "src" / "test" / "fixtures"
SESSION = "X-CargoLint-Session"
FIXED_SESSION = "0123456789abcdef0123456789abcdef"
FIXED_TIME = "2026-12-01T09:00:00+00:00"
FIXED_JOB_SECONDS = 4.2
FIXED_STEP_SECONDS = 0.3
OTHER_STATES = ("ready_taric", "hs6_override", "hs6_override_cn8", "hs6_veto", "edited_ever_flagged",
                "edited_never_flagged")
PICKS = {  # name → (state, the query of the detail): contracts/api-additions.md §1; data-model.md §7
    "review.hs6-second": ("review", {"hs6": "8543.70"}),
    "hs6_veto.hs6-second": ("hs6_veto", {"hs6": "8543.70"}),
    "review.hs6-typed": ("review", {"hs6": "7318.16"}),
    "taric_two.hs6-typed": ("taric_two", {"hs6": "8714.91"}),
    "review.hs6-empty": ("review", {"hs6": ""}),
    "accepted_taric.level-cn8": ("accepted_taric", {"level": "cn8"}),
    "accepted_taric.level-taric10": ("accepted_taric", {"level": "taric10"}),
    "cn8_pending.picked": ("cn8_pending", {"picked": "95030010"}),
    "taric_two.picked": ("taric_two", {"picked": "7318155890"}),
}


# --------------------------------------------------------------------------- the fixed values
_SECONDS_AT_END = re.compile(r"· \d+ s$")                 # a job's label: "… · 3 s"
_CHECKED_IN = re.compile(r" in \d+ s$")                   # the status line: "Checked 12 lines in 1 s"
_CHECKING = re.compile(r"… \d+ s$")                       # the status line of a running check: "Checking 1 line… 0 s"
_STEP_LINE = re.compile(r"· \d+\.\d s$")                  # a step line: "… · 0.4 s"
_AGE = re.compile(r"\b(is|are) \d+ days old")             # the freshness warning counts days from today


def _text(key: str, value: str) -> str:
    if key == "label":
        return _SECONDS_AT_END.sub("· 4 s", value)
    if key == "status_line":
        return _CHECKING.sub("… 4 s", _CHECKED_IN.sub(" in 4 s", value))
    if key == "freshness_warning":
        return _AGE.sub(r"\1 100 days old", value)
    return value


def normalize(value: Any, key: str = "") -> Any:
    """The answer with its times, elapsed seconds, ages and session references replaced by fixed values."""
    if isinstance(value, dict):
        out = {}
        for k, v in value.items():
            if k == "session_id" and isinstance(v, str):
                out[k] = FIXED_SESSION
            elif k in ("created_at", "deleted_at") and isinstance(v, str):
                out[k] = FIXED_TIME
            elif k == "elapsed_s" and isinstance(v, (int, float)):
                out[k] = FIXED_JOB_SECONDS if "label" in value else FIXED_STEP_SECONDS
            elif k == "seconds" and isinstance(v, (int, float)):
                out[k] = FIXED_JOB_SECONDS
            elif k == "step_lines" and isinstance(v, list):
                out[k] = [_STEP_LINE.sub("· 0.3 s", s) for s in v]
            else:
                out[k] = normalize(v, k)
        return out
    if isinstance(value, list):
        return [normalize(v, key) for v in value]
    if isinstance(value, str):
        return _text(key, value)
    return value


# --------------------------------------------------------------------------- the API's answers
@contextmanager
def _recording(running: bool) -> Iterator[Any]:
    """The harness's JobRecorder in the place of ui.jobs.start, without pytest's monkeypatch; put back afterwards."""
    from tests.ui import harness as h
    from ui import jobs

    recorder = h.JobRecorder(running=running)
    real = jobs.start
    jobs.start = recorder.start
    try:
        yield recorder
    finally:
        jobs.start = real


@contextmanager
def _client(kb: Any) -> Iterator[Any]:
    """A fresh application on `kb` behind FastAPI's TestClient, on an allowed host, its lifespan run."""
    from fastapi.testclient import TestClient

    from api.app import create_app

    with TestClient(create_app(kb=kb), base_url="http://127.0.0.1:8000") as client:
        yield client


@contextmanager
def _gate(password: str) -> Iterator[None]:
    """The demo password set for one request, then taken away again, as tests/api/conftest.py's `gate` does."""
    from agent.config import get_settings

    os.environ["CARGOLINT_APP_PASSWORD"] = password
    get_settings.cache_clear()
    try:
        yield
    finally:
        os.environ.pop("CARGOLINT_APP_PASSWORD", None)
        get_settings.cache_clear()


@contextmanager
def _no_quality_files() -> Iterator[None]:
    from ui import view

    saved = view.HISTORY, view.RESULTS
    view.HISTORY, view.RESULTS = ROOT / "tests" / "web" / "no-history.json", ROOT / "tests" / "web" / "no-results.json"
    try:
        yield
    finally:
        view.HISTORY, view.RESULTS = saved


def _session(client: Any) -> dict:
    response = client.post("/sessions")
    assert response.status_code == 201, response.text
    return {SESSION: response.json()["session_id"]}


def _plant(client: Any, headers: dict, store: Any) -> None:
    session = client.app.state.registry.get(headers[SESSION])
    session.backend, session.store = store._b, store


def _get(client: Any, path: str, headers: dict | None = None, status: int = 200, **params: Any) -> Any:
    response = client.get(path, headers=headers or {}, params=params)
    assert response.status_code == status, (path, response.status_code, response.text[:300])
    return response.json()


def _post(client: Any, path: str, headers: dict, body: Any, status: int) -> Any:
    response = client.post(path, headers=headers, json=body)
    assert response.status_code == status, (path, response.status_code, response.text[:300])
    return response.json()


def _sample_answers(out: dict, kb: Any) -> None:
    from tests.ui import harness as h

    with _client(kb) as c:
        out["health"] = _get(c, "/health")
        out["origins"] = _get(c, "/origins")
        out["data"] = _get(c, "/admin/data")
        out["quality.rows"] = _get(c, "/admin/quality")
        with _no_quality_files():
            out["quality.empty"] = _get(c, "/admin/quality")
        empty = _session(c)
        out["session.empty"] = _get(c, "/session", empty)
        out["lines.empty"] = _get(c, "/session/lines", empty)
        out["rules.session"] = _get(c, "/session/rules", empty)
        out["cost.empty"] = _get(c, "/session/cost", empty)
        out["refusal.session"] = _get(c, "/session", {SESSION: "f" * 32}, status=404)
        checked = _session(c)
        _plant(c, checked, h.sample_store(kb))
        out["session.checked"] = _get(c, "/session", checked)
        out["lines.sample"] = _get(c, "/session/lines", checked)
        out["rules.shipment"] = _get(c, "/session/rules", checked)
        out["cost.checked"] = _get(c, "/session/cost", checked)
        out["email.en"] = _get(c, "/session/email", checked, lang="en")
        out["email.zh"] = _get(c, "/session/email", checked, lang="zh")
        out["refusal.replace"] = _post(c, "/session/checks/sample", checked, {}, 409)
        with _gate("fixture-gate-password"):
            out["refusal.password"] = _get(c, "/health", status=401)


def _state_answers(out: dict, kb: Any) -> None:
    from tests.ui import harness as h

    with _client(kb) as c:
        states = _session(c)
        store, nos = h.store_with(*h.CN_STATES, "hs6_veto", "edited_ever_flagged", "edited_never_flagged", kb=kb)
        _plant(c, states, store)
        out["lines.states"] = _get(c, "/session/lines", states)
        for name, n in nos.items():
            out[f"detail.{name}"] = _get(c, f"/session/lines/{n}", states)
        for name, (state, query) in PICKS.items():
            out[f"detail.{name}"] = _get(c, f"/session/lines/{nos[state]}", states, **query)
        out["refusal.locked"] = _post(c, f"/session/lines/{nos['ics2_term']}/decision", states,
                                      {"level": "hs6", "code": "8714.91"}, 409)
        us = _session(c)
        store, nos = h.store_with("ready_taric", origin="US", kb=kb)
        _plant(c, us, store)
        out["detail.ready_taric"] = _get(c, f"/session/lines/{nos['ready_taric']}", us)
        override = _session(c)
        store, nos = h.store_with("hs6_override", "hs6_override_cn8", kb=kb, hs6_override_min=4)
        _plant(c, override, store)
        for name, n in nos.items():
            out[f"detail.{name}"] = _get(c, f"/session/lines/{n}", override)


def _running_answers(out: dict, kb: Any) -> None:
    """A check that runs with two finished steps and a third one running, and the line it covers."""
    from agent.agent import ProgressEvent
    from tests.ui import harness as h

    with _client(kb) as c, _recording(running=True) as recorder:
        running = _session(c)
        store, nos = h.store_with("review", "ready", "ics2_term", kb=kb)
        _plant(c, running, store)
        _post(c, "/session/checks/text", running, {"descriptions": ["Ceramic coffee mugs"]}, 202)
        job = recorder.jobs[-1]
        job.events.extend([
            ProgressEvent("start", "check_description"),
            ProgressEvent("end", "check_description", "1 line checked: 1 clear, 0 flagged", 0.4),
            ProgressEvent("start", "classify_hs6"),
            ProgressEvent("end", "classify_hs6", "1 line classified: top candidate 6912.00", 1.2),
            ProgressEvent("start", "lookup_precedent"),
        ])
        out["session.running"] = _get(c, "/session", running)
        out["job.running"] = _get(c, "/session/jobs/j1", running)
        out["detail.covered"] = _get(c, f"/session/lines/{nos['ics2_term']}", running)


def _queued_answers(out: dict, kb: Any) -> None:
    """The steps after a decision hold the slot; a re-check with an empty Chinese part, a typed check and more steps
    after a decision wait; a sample check is refused."""
    from tests.ui import harness as h

    with _client(kb) as c, _recording(running=True):
        queued = _session(c)
        store, nos = h.store_with("review", "ics2_term", "cn8_pending", kb=kb)
        _plant(c, queued, store)
        _post(c, f"/session/lines/{nos['review']}/decision", queued, {"level": "hs6", "code": "8543.70"}, 200)
        _post(c, f"/session/lines/{nos['ics2_term']}/recheck", queued, {"description": "Brake pads for bicycles, steel"}, 202)
        _post(c, "/session/checks/text", queued, {"descriptions": ["Wooden chopsticks"]}, 202)
        _post(c, f"/session/lines/{nos['cn8_pending']}/decision", queued, {"level": "cn8", "code": "95030095"}, 200)
        out["session.queued"] = _get(c, "/session", queued)
        out["refusal.wait"] = _post(c, "/session/checks/sample", queued, {}, 409)


def _ended_answers(out: dict, kb: Any) -> None:
    """A typed check of one line that ended (its steps run inline under the scripted agent), and one that failed."""
    from tests.ui import harness as h
    from tests.web.offline_api import turn_script
    from ui import jobs

    with _client(kb) as c, _recording(running=False) as recorder:
        done = _session(c)
        _post(c, "/session/checks/text", done, {"descriptions": ["Ceramic coffee mugs"]}, 202)
        job = recorder.jobs[-1]
        store = c.app.state.registry.get(done[SESSION]).store
        with h.ModelGuard(script=turn_script([])):
            jobs.run_job(job, store, kb)
        job.ended = job.started + FIXED_JOB_SECONDS
        _get(c, "/session", done)                                     # the finishing step
        out["job.done"] = _get(c, "/session/jobs/j1", done)
        failed = _session(c)
        _post(c, "/session/checks/text", failed, {"descriptions": ["Wooden chopsticks"]}, 202)
        job = recorder.jobs[-1]
        job.error = "the model did not answer (TimeoutError: timed out)"
        job.ended = job.started + FIXED_JOB_SECONDS
        _get(c, "/session", failed)
        out["job.failed"] = _get(c, "/session/jobs/j1", failed)


def _cross_answers(out: dict, kb: Any) -> None:
    """A sample check that waits for another session's check."""
    with _client(kb) as c, _recording(running=True):
        first, second = _session(c), _session(c)
        _post(c, "/session/checks/text", first, {"descriptions": ["Ceramic coffee mugs"]}, 202)
        waiting = _post(c, "/session/checks/sample", second, {}, 202)
        out["job.queued-cross"] = _get(c, f"/session/jobs/{waiting['job_id']}", second)


def build() -> dict[str, Any]:
    """Name → the API's answer, normalized, for every fixture of data-model.md §7."""
    from tests.ui import harness as h

    out: dict[str, Any] = {}
    with h.ModelGuard():
        sample, small = h.make_kb("sample"), h.make_kb()
        _sample_answers(out, sample)
        _state_answers(out, small)
        _running_answers(out, small)
        _queued_answers(out, small)
        _ended_answers(out, small)
        _cross_answers(out, sample)
    return {name: normalize(body) for name, body in sorted(out.items())}


def write(fixtures: dict[str, Any], folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for name, body in fixtures.items():
        (folder / f"{name}.json").write_text(json.dumps(body, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
                                             newline="\n")


def main(argv: list[str] | None = None) -> int:
    from tests.web import offline_guard

    guard = offline_guard.install()                   # first: no key and no real client in this process
    parser = argparse.ArgumentParser(prog="python -m tests.web.fixtures")
    parser.add_argument("--write", action="store_true", help="write the fixtures (without it, nothing is written)")
    parser.add_argument("--out", type=Path, default=FIXTURES)
    args = parser.parse_args(argv)
    from agent.config import get_settings

    os.environ.pop("CARGOLINT_APP_PASSWORD", None)     # no gate: the run's requests are the API's answers
    get_settings.cache_clear()
    fixtures = build()
    if args.write:
        write(fixtures, args.out)
    removed = "OPENROUTER_API_KEY" not in os.environ
    print(f"{len(fixtures)} fixtures {'written to ' + str(args.out) if args.write else 'built'}; "
          f"OPENROUTER_API_KEY removed: {removed}; real clients reached: {guard.calls}")
    return 1 if guard.calls else 0


if __name__ == "__main__":
    sys.exit(main())
