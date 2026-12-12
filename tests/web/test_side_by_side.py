"""Streamlit and the React UI side by side (feature 039, FR-040, SC-009; research R-02): each program keeps its own
sessions, so the sample checked through the API is not in the Streamlit page's store and a line checked on the page is
not in the API's session; the two commands of quickstart.md §2 exist and name their ports, 8000 and 5173."""
from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

from agent.store import LineStore
from tests.ui import harness as h

ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.integration

FEATURE = "039"
SESSION = "X-CargoLint-Session"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture
def api():
    port = free_port()
    env = {**os.environ, "OPENROUTER_API_KEY": "sk-or-v1-dummy-side-by-side"}
    process = subprocess.Popen([sys.executable, "-m", "tests.web.offline_api", "--port", str(port)], cwd=ROOT, env=env,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    client = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    try:
        deadline = time.monotonic() + 180
        while True:
            try:
                if client.get("/health").status_code == 200:
                    break
            except httpx.TransportError:
                pass
            assert process.poll() is None and time.monotonic() < deadline, "the offline API did not start"
            time.sleep(0.3)
        yield client
    finally:
        client.close()
        process.terminate()
        try:
            process.wait(30)
        except subprocess.TimeoutExpired:
            process.kill()


def test_a_shipment_checked_in_one_ui_is_absent_from_the_other(api, monkeypatch):
    session = {SESSION: api.post("/sessions").json()["session_id"]}
    job = api.post("/session/checks/sample", headers=session, json={}).json()["job_id"]
    deadline = time.monotonic() + 60
    while api.get(f"/session/jobs/{job}", headers=session).json()["state"] in ("queued", "running"):
        assert time.monotonic() < deadline
        time.sleep(0.1)
    assert len(api.get("/session/lines", headers=session).json()["lines"]) == 12
    kb = h.make_kb("sample")
    store = LineStore(backend={}, index=h.small_index())
    recorder = h.JobRecorder().install(monkeypatch)
    at = h.app(store, kb).run()
    assert not store.has_shipment()                                   # the API's sample is not in the page's store
    at.text_input(key="single_line").set_value("Wooden chopsticks")
    at.button(key="check_line").click().run()
    assert not at.exception and [j.kind for j in recorder.jobs] == ["check"]
    recorder.run(store, kb)
    at.run()
    assert len(store.lines) == 1 and store.lines[0].current.text_en == "Wooden chopsticks"
    texts = [r["filed"] for r in api.get("/session/lines", headers=session).json()["lines"]]
    assert len(texts) == 12 and not any("Wooden chopsticks" in t for t in texts)   # the page's line is not in the API's
    fresh = {SESSION: api.post("/sessions").json()["session_id"]}
    assert api.get("/session", headers=fresh).json()["shipment"] is None


def test_the_quickstart_commands_exist_and_name_their_ports():
    main = (ROOT / "api" / "__main__.py").read_text(encoding="utf-8")
    assert re.search(r'host="127\.0\.0\.1", port=8000', main)
    package = json.loads((ROOT / "web" / "package.json").read_text(encoding="utf-8"))
    assert package["scripts"]["dev"] == "vite"
    config = (ROOT / "web" / "vite.config.ts").read_text(encoding="utf-8")
    assert re.search(r'server: \{ host: "127\.0\.0\.1", port: 5173, strictPort: true', config)
    assert 'process.env.CARGOLINT_API_URL ?? "http://127.0.0.1:8000"' in config
    quickstart = (ROOT / "specs" / "039-react-frontend" / "quickstart.md").read_text(encoding="utf-8")
    for command in (".venv/Scripts/python -m api", "npm --prefix web run dev"):
        assert command in quickstart
