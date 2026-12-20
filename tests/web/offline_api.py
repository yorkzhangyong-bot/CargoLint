"""The offline API the React UI's browser tests run against (feature 039, FR-042, FR-047; research R-08; tasks T021).

    python -m tests.web.offline_api --port 8010

The API's own code (`api.app.create_app`) on test data: the page harness's knowledge base with the sample TARIC fixture,
the harness's recorded structured outputs, and a scripted agent that replays the harness's tool calls for the turn it
is given (the six steps of SAMPLE_SCRIPT with the turn's file reference for a file, the five steps after parsing for
typed lines). A check runs as a real job and is polled by the real front end. The entry point installs the offline
guard before anything else (no key, no real client), removes the demo password so that the API starts with no gate,
writes the settings its shipments open with to web/test-results/offline-api-<port>.json, and serves on 127.0.0.1.

Only on this app instance, three test routes: `POST /__test__/gate` sets or clears the demo password, `POST
/__test__/delay` sets the delay before each step of the scripted agent and before each answer of the recorded client
(a re-check, a reply and the steps after a decision make no agent turn, so only the call delay keeps them running long
enough to be seen), and `GET /__test__/state` reports whether a key is in the environment and how many real clients
were reached. They sit behind the gate like every path. Nothing here is imported by `api/`; importing the module does
nothing."""
from __future__ import annotations

import argparse
import json
import os
import re
import time
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "web" / "test-results"
FILE_REFERENCE = re.compile(r"FILE REFERENCE: (\S+)")
PENDING_LINES = "PENDING LINES:"                  # the request of a check that has lines to check (agent.run_turn)
QUESTION_ANSWER = "This is the offline API's scripted answer; no model was called."   # feature 040: any question's answer


class Delays:
    """The test control's delays, in seconds."""

    step: float = 0.0
    call: float = 0.0


class GateBody(BaseModel):
    password: str | None = None


class DelayBody(BaseModel):
    step: float = 0.0
    call: float = 0.0


def turn_script(messages: list) -> list:
    """The scripted agent's answers for one turn: the sample's six tool calls with the turn's file reference when the
    request names one, else the five steps after parsing, for typed lines; then a closing answer. A request that names
    no file reference and no pending line is a question of the chat (feature 040): one fixed answer, no tool call. With
    no message at all there is no request to read, and the five steps stay (feature 039's fixture generator asks so)."""
    from langchain_core.messages import AIMessage

    from tests.fakes import ai_tool_call
    from tests.ui import harness as h

    text = "\n".join(str(getattr(m, "content", "")) for m in messages)
    found = FILE_REFERENCE.search(text)
    if found:
        return h.sample_script(found.group(1))
    if messages and PENDING_LINES not in text:
        return [AIMessage(content=QUESTION_ANSWER)]
    steps = [ai_tool_call(name, dict(args), f"c{i}") for i, (name, args) in enumerate(h.SAMPLE_SCRIPT[1:], 1)]
    return steps + [AIMessage(content="All lines checked.")]


@lru_cache(maxsize=1)
def _turn_model_class() -> type:
    from tests.fakes import ScriptedChatModel

    class TurnModel(ScriptedChatModel):
        """A scripted chat model whose script is chosen by the turn's first request; it waits the step delay first."""

        def _generate(self, messages, stop=None, run_manager=None, **kwargs):  # type: ignore[override]
            if self.cursor == 0 and not self.responses:
                self.responses = turn_script(messages)
            if Delays.step:
                time.sleep(Delays.step)
            return super()._generate(messages, stop, run_manager, **kwargs)

    return TurnModel


def install_fakes() -> Any:
    """The harness's recorded client, waiting the call delay before each answer, and the scripted agent, one model per
    turn; returns the recorded client."""
    from agent import llm
    from tests.ui import harness as h

    client = h.fake_client()
    answer = client.raw_structured

    def raw_structured(schema: type, system: str, user: str) -> Any:
        if Delays.call:
            time.sleep(Delays.call)
        return answer(schema, system, user)

    client.raw_structured = raw_structured            # type: ignore[method-assign]
    llm.set_client_factory(lambda: client)
    llm.set_chat_model_factory(lambda: _turn_model_class()(responses=[], seen=[]))
    return client


def opening_settings(kb: Any) -> dict:
    """The settings a session's first shipment opens with: the session's defaults through agent.open_shipment."""
    from agent import agent
    from agent.config import DEFAULT_THRESHOLD
    from agent.store import LineStore

    s = agent.open_shipment(LineStore(backend={}, index=kb.index), reference="settings", threshold=DEFAULT_THRESHOLD,
                            hybrid=True, origin="CN")
    return {"threshold": s.threshold, "hybrid_search": s.hybrid_search, "hs6_override_min": s.hs6_override_min,
            "auto_accept_floor": s.auto_accept_floor, "taric_origin": s.taric_origin}


def build_app(guard: Any) -> Any:
    """The API's application on the harness's sample knowledge base, with the three test routes."""
    from agent.config import get_settings
    from api.app import create_app
    from tests.ui import harness as h

    kb = h.make_kb("sample")
    app = create_app(kb=kb)
    app.state.opening_settings = opening_settings(kb)

    def set_gate(body: GateBody) -> dict:
        if body.password:
            os.environ["CARGOLINT_APP_PASSWORD"] = body.password
        else:
            os.environ.pop("CARGOLINT_APP_PASSWORD", None)
        get_settings.cache_clear()
        return {"gate": bool(body.password)}

    def set_delay(body: DelayBody) -> dict:
        Delays.step, Delays.call = max(body.step, 0.0), max(body.call, 0.0)
        return {"step": Delays.step, "call": Delays.call}

    def state() -> dict:
        return {"has_key": bool(os.environ.get("OPENROUTER_API_KEY")), "real_client_calls": guard.calls}

    app.add_api_route("/__test__/gate", set_gate, methods=["POST"])
    app.add_api_route("/__test__/delay", set_delay, methods=["POST"])
    app.add_api_route("/__test__/state", state, methods=["GET"])
    return app


def main(argv: list[str] | None = None) -> None:
    from tests.web import offline_guard

    guard = offline_guard.install()                   # first: no key and no real client in this process
    parser = argparse.ArgumentParser(prog="python -m tests.web.offline_api")
    parser.add_argument("--port", type=int, required=True)
    args = parser.parse_args(argv)

    import uvicorn

    from agent.config import get_settings

    os.environ.pop("CARGOLINT_APP_PASSWORD", None)     # the gate is set on purpose only, through its test control
    get_settings.cache_clear()
    install_fakes()
    app = build_app(guard)
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / f"offline-api-{args.port}.json").write_text(json.dumps(app.state.opening_settings, indent=2) + "\n",
                                                          encoding="utf-8", newline="\n")
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
