"""Fixtures of the API tests (feature 035, research R-08): the app on the page harness's knowledge base, FastAPI's
TestClient run as a context manager (the lifespan's start-up and shutdown), the fakes of the page harness, a session
header, planted stores and the joining of every job thread a test starts, before the fakes go."""
from __future__ import annotations

import logging

import pytest

from agent.config import get_settings
from tests.ui import harness as h

SESSION = "X-CargoLint-Session"
PASSWORD = "X-CargoLint-Password"


@pytest.fixture(autouse=True)
def _no_gate(monkeypatch):
    """The demo password is an operating-system variable on the author's machine: the API tests start with no gate and
    set one through `gate`; the settings cache is cleared on both sides."""
    monkeypatch.delenv("CARGOLINT_APP_PASSWORD", raising=False)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture(scope="module")
def kb():
    """The small TARIC fixture, as the page harness's seeded states need; the sample tests override it."""
    return h.make_kb()


@pytest.fixture
def app(kb):
    from api.app import create_app

    return create_app(kb=kb)


@pytest.fixture
def client(app):
    """The test client over the app's lifespan, on an allowed host (the default `testserver` is refused, FR-037); the
    log record factory the start-up installs is gone afterwards."""
    from fastapi.testclient import TestClient

    before = logging.getLogRecordFactory()
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        yield client
    assert logging.getLogRecordFactory() is before


@pytest.fixture
def guard():
    with h.ModelGuard() as guard:
        yield guard


@pytest.fixture
def session(client) -> dict[str, str]:
    """A fresh session: its header."""
    response = client.post("/sessions")
    assert response.status_code == 201, response.text
    return {SESSION: response.json()["session_id"]}


@pytest.fixture
def gate(monkeypatch):
    """Sets the demo password for the rest of the test (None: no gate)."""
    def use(password: str | None) -> None:
        if password is None:
            monkeypatch.delenv("CARGOLINT_APP_PASSWORD", raising=False)
        else:
            monkeypatch.setenv("CARGOLINT_APP_PASSWORD", password)
        get_settings.cache_clear()
    return use


@pytest.fixture
def planted(client, session, kb):
    """Replaces the session's store by `harness.store_with(...)`'s through the registry; returns (store, numbers)."""
    def plant(*states: str, origin: str = "CN", hs6_override_min: int | None = None, store=None):
        if store is None:
            store, nos = h.store_with(*states, origin=origin, kb=kb, hs6_override_min=hs6_override_min)
        else:
            nos = {}
        current = client.app.state.registry.get(session[SESSION])
        current.backend, current.store = store._b, store
        return store, nos
    return plant


@pytest.fixture
def joined_jobs(monkeypatch):
    """Records every Job started through ui.jobs.start (the real threads run) and joins each before the fakes go."""
    from ui import jobs

    started: list = []
    real = jobs.start

    def start(job, store, kb):
        real(job, store, kb)
        started.append(job)
        return job
    monkeypatch.setattr(jobs, "start", start)
    yield started
    for job in started:
        if job.thread is not None:
            job.thread.join(30)
