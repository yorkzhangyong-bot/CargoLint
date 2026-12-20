"""The chat's contract fixtures for the React UI's component tests (feature 040, tasks T020; spec FR-017, SC-006;
research R-10).

    python -m tests.web.chat_fixtures --write [--out DIR]

`build()` asks the API's own application, through FastAPI's TestClient, for the chat's answers: the welcome both ways,
the conversation after a sample check, a typed check, a question, the pointers, the quick action, a failed question and
a reply from Check shipment, the progress of a running question and a running check, a question that waits for
another session's turn, hostile text, and the answers of a send and its refusals. A job's work runs inline with a
scripted agent on the page harness's recorded client; no model is called. The helpers are feature 039's
(tests/web/fixtures.py: the client, the session, the planted stores, the recorder and the fixed values), used by import,
and that generator and its test stay as they are: these files go into a folder of their own,
web/src/test/fixtures/chat/. The entry point installs the offline guard first and removes the demo password. Importing
the module does nothing; tests/web/test_chat_fixtures.py keeps the files current."""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "web" / "src" / "test" / "fixtures" / "chat"
QUESTION = "Why is line 2 in review?"
ANSWER = "Line 2 is in review: the nearest rulings do not agree with the model.\n\nNothing was changed."
THREE = ["Ceramic coffee mugs", "Spare parts", "Gift"]
TWO_LINES = "Wooden chopsticks\nPlastic toy cars"
REPLY = "line 3 is steel bobbin cases for industrial sewing machines"
IMG = "<img src=x onerror=alert(1)>"
SCRIPT = "<script>alert(1)</script>"
MARKDOWN = "**bold** [click](javascript:alert(1))"
HOSTILE = f"{IMG} {SCRIPT} {MARKDOWN}"


def _work(recorder: Any, client: Any, headers: dict, kb: Any, script: list | None = None, error: str | None = None) -> None:
    """The last recorded job's work, inline with a scripted agent, or its failure; it ends at the fixed time, and the
    next request of the session finishes it."""
    from tests.ui import harness as h
    from tests.web import fixtures as base
    from ui import jobs

    job = recorder.jobs[-1]
    if error is None:
        store = client.app.state.registry.get(headers[base.SESSION]).store
        with h.ModelGuard(script=script):
            jobs.run_job(job, store, kb)
    else:
        job.error = error
    job.ended = job.started + base.FIXED_JOB_SECONDS
    job.done = True


def _check_steps() -> list:
    from tests.web.offline_api import turn_script

    return turn_script([])                              # the five steps after parsing, then the closing answer


def _answer(text: str = ANSWER) -> list:
    from langchain_core.messages import AIMessage

    return [AIMessage(content=text)]


def _chat(client: Any, headers: dict) -> Any:
    from tests.web import fixtures as base

    return base._get(client, "/session/chat", headers)


def _say(client: Any, headers: dict, text: str, status: int) -> Any:
    from tests.web import fixtures as base

    return base._post(client, "/session/chat/message", headers, {"text": text}, status)


def _welcome_and_sample(out: dict, kb: Any) -> None:
    from tests.ui import harness as h
    from tests.web import fixtures as base

    with base._client(kb) as c, base._recording(running=True) as recorder:
        out["chat.empty"] = _chat(c, base._session(c))
        lines = base._session(c)
        base._plant(c, lines, h.sample_store(kb))
        out["chat.lines"] = _chat(c, lines)
        sample = base._session(c)
        base._post(c, "/session/checks/sample", sample, {}, 202)
        _work(recorder, c, sample, kb, h.sample_script(recorder.jobs[-1].file_ref))
        out["chat.sample"] = _chat(c, sample)
        terms = base._session(c)
        base._post(c, "/session/chat/terms", terms, None, 200)
        out["chat.terms"] = _chat(c, terms)


def _typed_answers(out: dict, kb: Any) -> None:
    """A typed check of three descriptions; then a question about line 2; in another session, the same check and then a
    paste of descriptions and a reply, which get their pointers."""
    from tests.web import fixtures as base

    with base._client(kb) as c, base._recording(running=True) as recorder:
        typed = base._session(c)
        base._post(c, "/session/checks/text", typed, {"descriptions": THREE}, 202)
        _work(recorder, c, typed, kb, _check_steps())
        out["chat.typed"] = _chat(c, typed)
        _say(c, typed, QUESTION, 202)
        _work(recorder, c, typed, kb, _answer())
        out["chat.history"] = _chat(c, typed)
        pointed = base._session(c)
        base._post(c, "/session/checks/text", pointed, {"descriptions": THREE}, 202)
        _work(recorder, c, pointed, kb, _check_steps())
        out["sent.pointer"] = _say(c, pointed, TWO_LINES, 200)
        _say(c, pointed, REPLY, 200)
        out["chat.pointers"] = _chat(c, pointed)


def _question_answers(out: dict, kb: Any) -> None:
    """On the checked sample: a question answered, one that runs with a finished and a failed step, one that failed,
    and the refusals of a send."""
    from agent.agent import ProgressEvent
    from tests.ui import harness as h
    from tests.web import fixtures as base

    with base._client(kb) as c, base._recording(running=True) as recorder:
        asked = base._session(c)
        base._plant(c, asked, h.sample_store(kb))
        out["refusal.chat-long"] = _say(c, asked, "Why " + "x" * 1497, 400)
        _say(c, asked, QUESTION, 202)
        _work(recorder, c, asked, kb, _answer())
        out["chat.question"] = _chat(c, asked)
        failed = base._session(c)
        base._plant(c, failed, h.sample_store(kb))
        _say(c, failed, QUESTION, 202)
        _work(recorder, c, failed, kb, error="the model did not answer (TimeoutError: timed out)")
        out["chat.failed"] = _chat(c, failed)
        running = base._session(c)                       # last: its question keeps the process-wide slot
        base._plant(c, running, h.sample_store(kb))
        out["sent.question"] = _say(c, running, QUESTION, 202)
        recorder.jobs[-1].events.extend([
            ProgressEvent("start", "check_description"),
            ProgressEvent("end", "check_description", "1 line checked: 1 clear, 0 flagged", 0.4),
            ProgressEvent("start", "classify_hs6"),
            ProgressEvent("error", "classify_hs6", "TimeoutError: the model did not answer", 1.2, "app"),
            ProgressEvent("start", "lookup_precedent"),
        ])
        out["chat.running"] = _chat(c, running)
        out["refusal.chat-wait"] = _say(c, running, QUESTION, 409)


def _progress_answers(out: dict, kb: Any) -> None:
    """A check that runs with two of three lines classified, and a question that waits for another session's turn."""
    from tests.ui import harness as h
    from tests.web import fixtures as base

    with base._client(kb) as c, base._recording(running=True):
        checking = base._session(c)
        base._plant(c, checking, h.store_with("review", "ready", kb=kb)[0])
        base._post(c, "/session/checks/text", checking, {"descriptions": ["Ceramic coffee mugs"]}, 202)
        out["chat.check-running"] = _chat(c, checking)
        waiting = base._session(c)                       # the first session's check holds the process-wide slot
        _say(c, waiting, "Which terms does customs reject?", 202)
        out["chat.queued"] = _chat(c, waiting)


def _reply_answers(out: dict, kb: Any) -> None:
    """A shipper's reply applied from Check shipment: the clerk's entry and the record of the reply job."""
    from tests.ui import harness as h
    from tests.web import fixtures as base

    with base._client(kb) as c, base._recording(running=True) as recorder:
        replied = base._session(c)
        store, nos = h.store_with("sent", "review", kb=kb)
        base._plant(c, replied, store)
        base._post(c, f"/session/lines/{nos['sent']}/reply", replied, {"text": "steel bobbin cases for industrial sewing machines"}, 202)
        _work(recorder, c, replied, kb)
        out["chat.reply"] = _chat(c, replied)


def _hostile_answers(out: dict, kb: Any) -> None:
    """Markup, a script and Markdown in a file's name, a source's title, a description, a question and an answer."""
    from tests.ui import harness as h
    from tests.web import fixtures as base

    with base._client(kb) as c, base._recording(running=True) as recorder:
        hostile = base._session(c)
        files = {"file": (f"{IMG} & PL.xlsx", h.SAMPLE_XLSX.read_bytes())}
        response = c.post("/session/checks/file", headers=hostile, files=files)
        assert response.status_code == 202, response.text[:300]
        _work(recorder, c, hostile, kb, h.sample_script(recorder.jobs[-1].file_ref))
        store = c.app.state.registry.get(hostile[base.SESSION]).store
        first = store.get_line(2).current.sources[0]
        store.get_line(2).current.sources[0] = first.model_copy(update={"title": HOSTILE})
        base._post(c, "/session/checks/text", hostile, {"descriptions": [f"Ceramic coffee mugs {HOSTILE}"]}, 202)
        _work(recorder, c, hostile, kb, _check_steps())
        _say(c, hostile, f"{HOSTILE} why is line 2 in review?", 202)
        _work(recorder, c, hostile, kb, _answer(f"{HOSTILE}\n\nsecond paragraph"))
        out["chat.hostile"] = _chat(c, hostile)


def build() -> dict[str, Any]:
    """Name → the API's answer, with feature 039's fixed values in place of times and elapsed seconds."""
    from tests.ui import harness as h
    from tests.web import fixtures as base

    out: dict[str, Any] = {}
    with h.ModelGuard():
        sample, small = h.make_kb("sample"), h.make_kb()
        _welcome_and_sample(out, sample)
        _typed_answers(out, sample)
        _question_answers(out, sample)
        _progress_answers(out, small)
        _reply_answers(out, small)
        _hostile_answers(out, sample)
    return {name: base.normalize(body) for name, body in sorted(out.items())}


def main(argv: list[str] | None = None) -> int:
    from tests.web import offline_guard

    guard = offline_guard.install()                   # first: no key and no real client in this process
    parser = argparse.ArgumentParser(prog="python -m tests.web.chat_fixtures")
    parser.add_argument("--write", action="store_true", help="write the fixtures (without it, nothing is written)")
    parser.add_argument("--out", type=Path, default=FIXTURES)
    args = parser.parse_args(argv)
    from agent.config import get_settings
    from tests.web import fixtures as base

    os.environ.pop("CARGOLINT_APP_PASSWORD", None)     # no gate: the run's requests are the API's answers
    get_settings.cache_clear()
    fixtures = build()
    if args.write:
        base.write(fixtures, args.out)
    removed = "OPENROUTER_API_KEY" not in os.environ
    print(f"{len(fixtures)} chat fixtures {'written to ' + str(args.out) if args.write else 'built'}; "
          f"OPENROUTER_API_KEY removed: {removed}; real clients reached: {guard.calls}")
    return 1 if guard.calls else 0


if __name__ == "__main__":
    sys.exit(main())
