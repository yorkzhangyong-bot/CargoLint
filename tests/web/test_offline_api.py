"""The offline API the React UI's browser tests run against (feature 039, FR-042, FR-047, SC-005; research R-08): started
as `python -m tests.web.offline_api --port N` with a dummy key and a dummy demo password in its environment, it checks
the sample and typed lines with the recorded outputs and the scripted agent, holds no key, reaches no real client, starts
with no gate, and offers its test controls: the gate and the two delays."""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.integration

FEATURE = "039"
SESSION = "X-CargoLint-Session"
PASSWORD = "X-CargoLint-Password"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture
def offline_api():
    port = free_port()
    env = {**os.environ, "OPENROUTER_API_KEY": "sk-or-v1-dummy-offline-api", "CARGOLINT_APP_PASSWORD": "dummy-demo-pass"}
    process = subprocess.Popen([sys.executable, "-m", "tests.web.offline_api", "--port", str(port)], cwd=ROOT, env=env,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    client = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    try:
        deadline = time.monotonic() + 180
        while True:
            try:
                if client.get("/health").status_code == 200:
                    break
            except httpx.TransportError:
                pass
            if process.poll() is not None or time.monotonic() > deadline:
                raise AssertionError(process.stdout.read().decode(errors="replace")[-3000:] if process.stdout else "")
            time.sleep(0.3)
        yield client, port
    finally:
        client.close()
        process.terminate()
        try:
            process.wait(30)
        except subprocess.TimeoutExpired:
            process.kill()


def wait_done(client, session, job_id) -> dict:
    deadline = time.monotonic() + 60
    body = client.get(f"/session/jobs/{job_id}", headers=session).json()
    while body["state"] in ("queued", "running"):
        assert time.monotonic() < deadline, body
        time.sleep(0.1)
        body = client.get(f"/session/jobs/{job_id}", headers=session).json()
    return body


def open_session(client, headers=None) -> dict:
    response = client.post("/sessions", headers=headers or {})
    assert response.status_code == 201, response.text
    return {**(headers or {}), SESSION: response.json()["session_id"]}


def test_the_offline_api_checks_offline_with_no_key_and_its_controls(offline_api):
    client, port = offline_api
    session = open_session(client)                                           # no gate: the dummy password is gone
    started = client.post("/session/checks/sample", headers=session, json={})
    assert started.status_code == 202, started.text
    assert wait_done(client, session, started.json()["job_id"])["state"] == "done"
    listed = client.get("/session/lines", headers=session).json()
    assert len(listed["lines"]) == 12
    assert listed["counts"] == {"ready_to_accept": 1, "needs_review": 7, "ask_shipper": 4}
    typed = open_session(client)
    started = client.post("/session/checks/text", headers=typed, json={"descriptions": ["Ceramic coffee mugs", "Wooden chopsticks"]})
    assert started.status_code == 202 and started.json()["line_nos"] == [1, 2]
    done = wait_done(client, typed, started.json()["job_id"])
    assert done["state"] == "done" and [s["tool"] for s in done["steps"]][:2] == ["check_description", "classify_hs6"]
    rows = client.get("/session/lines", headers=typed).json()["lines"]
    assert len(rows) == 2 and all(r["badge"] != "Checking…" for r in rows)
    assert client.get("/__test__/state").json() == {"has_key": False, "real_client_calls": 0}
    settings = json.loads((ROOT / "web" / "test-results" / f"offline-api-{port}.json").read_text(encoding="utf-8"))
    assert set(settings) == {"threshold", "hybrid_search", "hs6_override_min", "auto_accept_floor", "taric_origin"}
    assert (settings["threshold"], settings["hybrid_search"], settings["taric_origin"]) == (85, True, "CN")
    # the gate, set and cleared through its test control
    assert client.post("/__test__/gate", json={"password": "pw-039"}).status_code == 200
    assert client.get("/health").status_code == 401
    assert client.get("/health", headers={PASSWORD: "pw-039"}).status_code == 200
    assert client.post("/__test__/gate", headers={PASSWORD: "pw-039"}, json={"password": None}).status_code == 200
    assert client.get("/health").status_code == 200
    # a step delay keeps a check running; a call delay keeps a re-check running
    assert client.post("/__test__/delay", json={"step": 1.0, "call": 0}).status_code == 200
    slow = open_session(client)
    started = client.post("/session/checks/sample", headers=slow, json={})
    assert client.get(f"/session/jobs/{started.json()['job_id']}", headers=slow).json()["state"] == "running"
    client.post("/__test__/delay", json={"step": 0, "call": 0})
    assert wait_done(client, slow, started.json()["job_id"])["state"] == "done"
    assert client.post("/__test__/delay", json={"step": 0, "call": 1.0}).status_code == 200
    recheck = client.post("/session/lines/1/recheck", headers=typed, json={"description": "Ceramic dinner plates"})
    assert recheck.status_code == 202, recheck.text
    assert client.get(f"/session/jobs/{recheck.json()['job_id']}", headers=typed).json()["state"] == "running"
    client.post("/__test__/delay", json={"step": 0, "call": 0})
    assert wait_done(client, typed, recheck.json()["job_id"])["state"] == "done"
    assert client.get("/__test__/state").json() == {"has_key": False, "real_client_calls": 0}
