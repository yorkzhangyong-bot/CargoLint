"""The one live smoke of feature 035 (FR-035, SC-011; research R-13): one typed line through the API on the configured
model, behind a cost guard capped at $0.03 on both model paths. Approved by the author on 2026-12-11 with that hard cap
(estimate $0.0156: a single-line check through the agent turn measured on 2026-12-08, 21 s, 9 model calls). Never part
of the offline suite: marked live, run by hand once the offline suite is green and the coordinator has said go:

    .venv/Scripts/python -m pytest -m live tests/live/test_api_smoke.py -s

It needs OPENROUTER_API_KEY (read by name, never printed) and the store and TARIC snapshot copies the loader opens. It
first runs the free key checks (the key's expiry and the model's endpoints under the key), reads the key's usage
before and after, and prints the shipment's cost and the key's usage difference against the cap in a `finally`,
whatever happened. The embedding calls go through neither factory: they are the uncovered remainder, one request per
check for the line's queries, counted in the key's usage."""
from __future__ import annotations

import time

import pytest
import requests

from agent import llm
from agent.config import OPENROUTER_BASE_URL, get_settings
from agent.llm import OpenRouterRawClient, get_chat_model, load_prices
from tests.cost_guard import CostGuard

pytestmark = [pytest.mark.live, pytest.mark.timeout(600)]

CAP_USD = 0.03
LINE = "Stainless steel vacuum flask, 500 ml"
POLL_DEADLINE_S = 300


def key_report(settings) -> dict:
    """The free checks of the memory note "OpenRouter key checks before paid runs": the key only in the header."""
    headers = {"Authorization": f"Bearer {settings.api_key}"}
    key = requests.get(f"{OPENROUTER_BASE_URL}/key", headers=headers, timeout=30)
    assert key.status_code == 200, f"the key endpoint answered {key.status_code}"
    data = key.json().get("data", {})
    assert data.get("expires_at") is None, f"the key expires: {data.get('expires_at')}"
    endpoints = requests.get(f"{OPENROUTER_BASE_URL}/models/{settings.chat_model}/endpoints", headers=headers, timeout=30)
    assert endpoints.status_code == 200, f"the endpoint list answered {endpoints.status_code}"
    listed = endpoints.json().get("data", {}).get("endpoints", [])
    assert listed, f"no endpoint for {settings.chat_model} under this key"
    print(f"key: expires_at={data.get('expires_at')} usage={data.get('usage')} limit_remaining={data.get('limit_remaining')}; "
          f"{len(listed)} endpoint(s) for {settings.chat_model}")
    return data


def test_one_typed_line_through_the_api_under_the_cap():
    from fastapi.testclient import TestClient

    from api.app import create_app
    from rag.loader import load_knowledge_base

    settings = get_settings()
    assert settings.api_key, "OPENROUTER_API_KEY is not set"
    before = key_report(settings)
    guard = CostGuard(CAP_USD, load_prices(), settings.usd_eur, settings.chat_model)
    real_model = get_chat_model(settings)                                    # built before the factory is installed
    llm.set_client_factory(lambda: guard.structured_client(OpenRouterRawClient(settings)))
    llm.set_chat_model_factory(lambda: guard.chat_model(real_model))
    cost = None
    outcome = "not started"
    try:
        kb = load_knowledge_base(settings)
        assert kb.taric is not None, "the TARIC snapshot copy is not loaded"
        app = create_app(kb=kb)
        headers = {"X-CargoLint-Password": settings.app_password} if settings.app_password else {}
        with TestClient(app, base_url="http://127.0.0.1:8000") as client:      # an allowed host (FR-037)
            opened = client.post("/sessions", headers=headers)
            assert opened.status_code == 201, opened.text
            headers["X-CargoLint-Session"] = opened.json()["session_id"]
            started = client.post("/session/checks/text", headers=headers, json={"descriptions": [LINE], "origin": "CN"})
            assert started.status_code == 202, started.text
            job_id = started.json()["job_id"]
            deadline = time.perf_counter() + POLL_DEADLINE_S
            body = client.get(f"/session/jobs/{job_id}", headers=headers).json()
            while body["state"] in ("queued", "running") and time.perf_counter() < deadline:
                time.sleep(1)
                body = client.get(f"/session/jobs/{job_id}", headers=headers).json()
            outcome = f"job {body['state']}: {body['label']}; steps {[s['tool'] for s in body['steps']]}; error {body['error']}"
            print(outcome)
            listed = client.get("/session/lines", headers=headers).json()
            detail = client.get("/session/lines/1", headers=headers).json()
            cost = client.get("/session/cost", headers=headers).json()
            print(f"line 1: route {listed['lines'][0]['route']}, badge {listed['lines'][0]['badge']}, code {listed['lines'][0]['code']}; "
                  f"candidates {[c['value'] for c in detail['block2']['candidates']]}; taric {detail['block4']['taric'] is not None}")
            if guard.stopped:
                print(f"the guard stopped the run: {guard.refused} call(s) refused after {guard.calls}")
                assert body["state"] in ("done", "failed")
            else:
                assert body["state"] == "done", body
                assert listed["lines"][0]["route"] in ("auto_accept", "accepted", "review", "ask_shipper")
                store = client.app.state.registry.get(headers["X-CargoLint-Session"]).store
                line = store.get_line(1)
                assert line.current.status.value == "checked" and line.current.candidates
                assert line.current.taric is not None or store.decided_code(line)[0] is None   # the TARIC step ran for a decided HS-6
    finally:
        llm.set_client_factory(None)
        llm.set_chat_model_factory(None)
        after = requests.get(f"{OPENROUTER_BASE_URL}/key", headers={"Authorization": f"Bearer {settings.api_key}"}, timeout=30)
        used_after = after.json().get("data", {}).get("usage") if after.status_code == 200 else None
        difference = (used_after - before.get("usage")) if used_after is not None and before.get("usage") is not None else None
        shipment = (cost or {}).get("shipment") or {}
        print(f"cost: guard total ${guard.total_usd:.4f} over {guard.calls} call(s) ({guard.refused} refused); "
              f"shipment ${shipment.get('cost_usd', 0):.4f} / €{shipment.get('cost_eur', 0):.4f} over {shipment.get('calls', 0)} call(s); "
              f"key usage difference {difference} (settles a few minutes late; embeddings, the uncovered remainder, included); "
              f"cap ${CAP_USD:.2f}; {outcome}")
    assert guard.total_usd <= CAP_USD + 0.005, f"the guard let ${guard.total_usd:.4f} through"
