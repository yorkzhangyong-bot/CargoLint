"""The test routes of the offline API exist there only (FR-040, FR-041, SC-009; research R-13): the API as the clerk
runs it, `python -m api`, has no path under /__test__/ and answers the three test routes "not found"; nothing under
api/ imports from the tests; and the offline API's application, built in-process, has the three routes, behind the
password gate like every path."""
from __future__ import annotations

import os
from pathlib import Path
from types import SimpleNamespace

import pytest

from tests.api.test_guardrails import violations

pytestmark = pytest.mark.unit

FEATURE = "038"
ROOT = Path(__file__).resolve().parents[2]
PASSWORD = "X-CargoLint-Password"
SECRET = "pw-test-routes"
TEST_ROUTES = (("POST", "/__test__/gate", {"password": None}), ("POST", "/__test__/delay", {"step": 0, "call": 0}),
               ("GET", "/__test__/state", None))


def paths(routes, prefix: str = "") -> list[str]:
    """Every path an application serves: its routes, an included router's and a mounted application's."""
    found = []
    for route in routes:
        included = getattr(route, "original_router", None)            # a router FastAPI includes as one entry
        if included is not None:
            found.extend(paths(included.routes, prefix + route.include_context.prefix))
            continue
        path = prefix + getattr(route, "path", "")
        found.append(path)
        nested = getattr(route, "routes", None)                        # a mounted application or router
        if nested:
            found.extend(paths(nested, path))
    return found


def call(client, method: str, path: str, body, headers=None):
    return client.request(method, path, json=body, headers=headers or {})


def test_the_api_as_the_clerk_runs_it_has_no_test_route(app, client):
    # FR-040, SC-009: `python -m api` serves api.app:create_app, which has no path under /__test__/
    served = paths(app.routes)
    assert "/sessions" in served and not [path for path in served if path.startswith("/__test__")]
    for method, path, body in TEST_ROUTES:
        assert call(client, method, path, body).status_code == 404, path
    assert '"api.app:create_app"' in (ROOT / "api" / "__main__.py").read_text(encoding="utf-8")


def test_nothing_under_api_imports_from_the_tests(tmp_path):
    # FR-040: the parsed import scan of the API package, for the one module `tests`; a planted package is refused
    assert violations(ROOT / "api", ROOT, modules=("tests",), names=()) == []
    planted = tmp_path / "planted"
    planted.mkdir()
    (planted / "__init__.py").write_text("", encoding="utf-8")
    (planted / "app.py").write_text("from tests.web.offline_api import build_app\n", encoding="utf-8")
    assert violations(planted, tmp_path, modules=("tests",), names=()) == [
        "planted/app.py: tests.web.offline_api", "planted/app.py: tests.web.offline_api.build_app"]


def test_the_offline_api_has_the_three_test_routes_behind_the_password_gate(monkeypatch):
    # FR-041: each route answers; with a password set through the gate's route, each is refused without it
    from fastapi.testclient import TestClient

    from agent.config import get_settings
    from tests.web.offline_api import build_app

    monkeypatch.delenv("CARGOLINT_APP_PASSWORD", raising=False)
    get_settings.cache_clear()
    with TestClient(build_app(SimpleNamespace(calls=0)), base_url="http://127.0.0.1:8000") as client:
        for method, path, body in TEST_ROUTES:
            assert call(client, method, path, body).status_code == 200, path
        assert client.post("/__test__/gate", json={"password": SECRET}).status_code == 200
        try:
            for method, path, body in TEST_ROUTES:
                body = {"password": SECRET} if path == "/__test__/gate" else body   # the gate stays set
                assert call(client, method, path, body).status_code == 401, path
                assert call(client, method, path, body, {PASSWORD: SECRET}).status_code == 200, path
        finally:
            client.post("/__test__/gate", headers={PASSWORD: SECRET}, json={"password": None})
    assert "CARGOLINT_APP_PASSWORD" not in os.environ
    get_settings.cache_clear()
