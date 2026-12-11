"""Sessions, the gate, the documentation pages, health, the bind address and the host check (feature 035, 035/FR-001,
035/FR-002, 035/FR-036, 035/FR-037, 035/SC-007; contracts/api.md §1, §2), and the secrets scan (035/FR-028, 035/SC-007;
research R-20)."""
from __future__ import annotations

import logging
import re

import pytest

from agent.config import get_settings
from tests.api.conftest import PASSWORD, SESSION
from tests.ui import harness as h
from ui import jobs, view

pytestmark = pytest.mark.integration


# --------------------------------------------------------------------------- sessions (FR-001)
def test_a_session_opens_with_an_unguessable_reference(client):
    first, second = client.post("/sessions"), client.post("/sessions")
    assert first.status_code == second.status_code == 201
    ids = {first.json()["session_id"], second.json()["session_id"]}
    assert len(ids) == 2 and all(re.fullmatch(r"[0-9a-f]{32}", i) for i in ids)
    assert client.get("/health").json()["sessions"] == 2


def test_a_new_session_holds_what_a_browser_session_holds(client, session):
    body = client.get("/session", headers=session).json()
    assert body["session_id"] == session[SESSION] and body["shipment"] is None
    assert body["origin"] == "CN" and body["rules"] == {"threshold": 85, "hybrid": True, "source": "session"}
    assert body["job"] is None and body["queue"] == [] and body["status_line"] == ""
    assert body["cost"] == {"total_tokens": 0, "cost_eur": 0.0}


@pytest.mark.parametrize("method, path", [("GET", "/session"), ("DELETE", "/session")])
def test_a_missing_or_unknown_session_is_not_found(client, method, path):
    assert client.request(method, path).status_code == 404
    assert client.request(method, path).json() == {"detail": "session not found"}
    unknown = {SESSION: "0" * 32}
    assert client.request(method, path, headers=unknown).json() == {"detail": "session not found"}


def all_paths(app) -> list[str]:
    """Every route path, the included routers' nested routes walked too (FastAPI 0.167 keeps them under the router)."""
    found: list[str] = []
    pending = list(app.routes)
    while pending:
        route = pending.pop()
        if hasattr(route, "path"):
            found.append(route.path)
        pending.extend(getattr(route, "routes", []))
        original = getattr(route, "original_router", None)          # an included router's own routes
        if original is not None:
            pending.extend(original.routes)
    return found


def test_no_route_carries_the_session_in_its_path(app):
    paths = all_paths(app)
    assert "/session" in paths and all("session_id" not in p and "{sid" not in p and "/sessions/{" not in p for p in paths)


def test_a_session_is_dropped(client, session):
    dropped = client.delete("/session", headers=session)
    assert dropped.status_code == 204 and "content-length" not in dropped.headers          # RFC 9110 §8.6
    assert client.get("/session", headers=session).status_code == 404
    assert client.get("/health").json()["sessions"] == 0


# --------------------------------------------------------------------------- health, the documentation pages, the schema
def test_health_names_the_model_and_the_snapshot(client, kb):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["model"] == get_settings().chat_model
    assert body["has_key"] == get_settings().has_key and body["sessions"] == 0
    assert body["snapshot_caption"] == view.snapshot_caption(kb) and body["snapshot_caption"].startswith("TARIC snapshot ")
    assert body["freshness_warning"] == view.freshness_warning(kb) and body["fetch_failures"] == {}
    assert get_settings().api_key not in client.get("/health").text if get_settings().api_key else True


def test_the_documentation_pages_are_off_and_the_schema_is_served(client):
    assert client.get("/docs").status_code == 404 and client.get("/redoc").status_code == 404
    schema = client.get("/openapi.json")
    assert schema.status_code == 200 and schema.json()["openapi"].startswith("3.") and "/session" in schema.json()["paths"]
    paths, models = schema.json()["paths"], schema.json()["components"]["schemas"]
    refusal = paths["/session/checks/file"]["post"]["responses"]["409"]["content"]["application/json"]["schema"]
    assert refusal["$ref"].endswith("/ConfirmRefused") and "ConfirmData" in models                 # the replacement refusal (§3)
    assert paths["/session"]["get"]["responses"]["4XX"]["content"]["application/json"]["schema"]["$ref"].endswith("/Detail")
    scheme = schema.json()["components"]["securitySchemes"]["password"]                           # the header, documented only
    assert (scheme["type"], scheme["in"], scheme["name"]) == ("apiKey", "header", "X-CargoLint-Password")
    for path, operations in paths.items():
        for method, operation in operations.items():
            assert operation.get("security") == [{"password": []}], (path, method)


# --------------------------------------------------------------------------- the gate (FR-002)
@pytest.mark.parametrize("method, path, needs_session", [
    ("GET", "/health", False), ("GET", "/openapi.json", False), ("POST", "/sessions", False), ("GET", "/session", True),
])
def test_with_the_gate_set_every_request_needs_the_password(client, gate, method, path, needs_session):
    headers = {}
    if needs_session:
        headers = {SESSION: client.post("/sessions").json()["session_id"]}
    gate('demo"pass\\word')
    assert client.request(method, path, headers=headers).status_code == 401
    assert client.request(method, path, headers=headers).json() == {"detail": "Wrong password."}
    wrong = client.request(method, path, headers={**headers, PASSWORD: "wrong"})
    assert wrong.status_code == 401 and wrong.json() == {"detail": "Wrong password."}
    right = client.request(method, path, headers={**headers, PASSWORD: 'demo"pass\\word'})
    assert right.status_code in (200, 201), right.text
    assert 'demo"pass' not in right.text and "pass\\\\word" not in right.text


def test_the_gate_refuses_before_routing_and_before_the_body_is_read(client, gate):
    from agent.config import MAX_FILE_BYTES, MAX_JSON_BYTES, MULTIPART_ALLOWANCE_BYTES

    gate("demo-pass")
    right = {PASSWORD: "demo-pass"}
    cases = [
        ("a malformed body", lambda h: client.post("/session/checks/text", headers={**h, "Content-Type": "application/json"},
                                                   content=b'{"descriptions": [')),
        ("an unknown path", lambda h: client.get("/nothing", headers=h)),
        ("a wrong method", lambda h: client.patch("/session", headers=h)),
        ("the docs", lambda h: client.get("/docs", headers=h)),
        ("no session", lambda h: client.get("/session", headers=h)),
    ]
    for name, call in cases:
        refused = call({})
        assert (refused.status_code, refused.json()) == (401, {"detail": "Wrong password."}), name
    assert [call(right).status_code for _, call in cases] == [422, 404, 405, 404, 404]
    boundary = "cargolint035gate"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"big.xlsx\"\r\n"
            f"Content-Type: application/octet-stream\r\n\r\n").encode() + b"0" * (MAX_FILE_BYTES + MULTIPART_ALLOWANCE_BYTES + 1)
    chunks = (body[i:i + 1_000_000] for i in range(0, len(body), 1_000_000))                 # chunked: no Content-Length
    unread = client.post("/session/checks/file", headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}, content=chunks)
    assert (unread.status_code, unread.json()) == (401, {"detail": "Wrong password."})      # refused before the limit counts
    declared = client.post("/session/checks/file", files={"file": ("photo.jpg", b"0" * (MAX_JSON_BYTES + 1))})
    assert declared.status_code == 413                                                   # the app's 1 MiB limit sits outside the gate (§1)


def test_without_the_gate_no_header_is_needed(client, gate):
    gate(None)
    assert client.get("/health").status_code == 200 and client.post("/sessions").status_code == 201


# --------------------------------------------------------------------------- the host (FR-037)
def test_a_request_with_another_host_is_refused_before_the_gate(client, gate):
    """035/FR-037: only 127.0.0.1 and localhost, with or without a port; Starlette's own 400, before the gate's 401."""
    evil = client.get("/health", headers={"Host": "evil.example"})
    assert (evil.status_code, evil.text) == (400, "Invalid host header")
    gate("demo-pass")
    assert client.get("/health", headers={"Host": "evil.example"}).status_code == 400          # before the gate
    for url in ("http://127.0.0.1/health", "http://127.0.0.1:8000/health", "http://localhost/health", "http://localhost:8000/health"):
        assert client.get(url, headers={PASSWORD: "demo-pass"}).status_code == 200, url


# --------------------------------------------------------------------------- the bind address (FR-036)
def test_python_m_api_binds_the_loopback_address_on_port_8000(monkeypatch):
    import uvicorn

    from api import __main__ as entry

    calls = []
    monkeypatch.setattr(uvicorn, "run", lambda *args, **kwargs: calls.append((args, kwargs)))
    entry.main()
    assert len(calls) == 1
    (target, *_), kwargs = calls[0]
    assert target == "api.app:create_app" and kwargs.get("factory") is True
    assert (kwargs.get("host"), kwargs.get("port")) == ("127.0.0.1", 8000)


# --------------------------------------------------------------------------- the secrets scan (FR-028, SC-007; research R-20)
KEY = "sk-or-v1-feature035testkeyvalue0000000000000000"
DEMO_PASSWORD = 'pa$$"w\\ord'


class _LeakingClient(h.FakeRawClient):
    """The fake client whose every call fails quoting the API key, as a provider error could."""

    def raw_structured(self, schema, system, user):
        raise RuntimeError(f"provider refused the key {KEY} (simulated)")


def _assert_clean(text: str) -> None:
    for value in (KEY, DEMO_PASSWORD, DEMO_PASSWORD.replace('"', '\\"').replace("\\", "\\\\"), DEMO_PASSWORD.replace('"', '""')):
        assert value not in text, text[:300]


@pytest.fixture
def secrets(monkeypatch, gate):
    monkeypatch.setenv("OPENROUTER_API_KEY", KEY)
    gate(DEMO_PASSWORD)
    return {PASSWORD: DEMO_PASSWORD}


def test_the_secrets_never_reach_a_response_or_a_log_record(client, secrets, caplog):
    """Phase 3's part: every Phase 3 route, a success and each refusal, and the log records of the app's loggers; the
    later phases extend this scan with their routes and a failed job's error (T026)."""
    caplog.set_level(logging.DEBUG)
    with h.ModelGuard():
        opened = client.post("/sessions", headers=secrets)
        headers = {**secrets, SESSION: opened.json()["session_id"]}
        responses = [opened, client.get("/health", headers=secrets), client.get("/openapi.json", headers=secrets),
                     client.get("/session", headers=headers), client.get("/session", headers=secrets),
                     client.get("/session", headers={**headers, PASSWORD: "wrong"}),
                     client.delete("/session", headers=headers)]
        for name in ("agent", "tools", "api", "uvicorn.error"):
            log = logging.getLogger(name)
            log.warning("failed: %s", RuntimeError(f"the key {KEY} and the password {DEMO_PASSWORD} leaked"))
            try:
                raise ValueError(f"key {KEY} in a traceback")
            except ValueError:
                log.error("boom %s", DEMO_PASSWORD, exc_info=True)
    for response in responses:
        _assert_clean(response.text)
        _assert_clean(str(response.headers))
    _assert_clean(caplog.text)
    for record in caplog.records:
        _assert_clean(record.getMessage())
        _assert_clean(record.exc_text or "")
    assert any("[redacted]" in r.getMessage() for r in caplog.records)


def test_a_uvicorn_access_record_holding_a_value_is_scrubbed_and_still_formats(client, secrets):
    """The access formatter unpacks five arguments of its own records: the scrub keeps their number (round 1, finding 7)."""
    from uvicorn.logging import AccessFormatter

    log = logging.getLogger("uvicorn.access")
    args = ("127.0.0.1:50000", "GET", f"/session/email?lang={KEY}", "1.1", 404)
    record = log.makeRecord(log.name, logging.INFO, __file__, 1, '%s - "%s %s HTTP/%s" %d', args, None)
    assert len(record.args) == 5
    text = AccessFormatter(fmt='%(client_addr)s - "%(request_line)s" %(status_code)s', use_colors=False).format(record)
    assert text == '127.0.0.1:50000 - "GET /session/email?lang=[redacted] HTTP/1.1" 404 Not Found'
    _assert_clean(text)
    flat = log.makeRecord(log.name, logging.WARNING, __file__, 1, "failed: %s", (RuntimeError(f"the key {KEY}"),), None)
    assert flat.args == () and flat.getMessage() == "failed: the key [redacted]"    # a value inside a non-string argument


def test_a_record_whose_format_fails_leaks_no_value_to_stderr(client, secrets, capsys):
    """logging's handleError prints a record's arguments to stderr when its format fails (round 2, finding 1)."""
    log = logging.getLogger("api.format_failure")
    handler = logging.StreamHandler()                                                # sys.stderr, captured by capsys
    log.addHandler(handler)
    try:
        log.warning("failed: %d", RuntimeError(f"provider refused the key {KEY}"))
    finally:
        log.removeHandler(handler)
    err = capsys.readouterr().err
    assert KEY not in err and "Logging error" not in err and "[redacted]" in err


def test_a_file_name_holding_a_value_is_scrubbed_from_the_download_header(client, session, planted, gate):
    store, _ = planted("review")
    store.shipment.reference = "PL_pa$$word"
    gate("pa$$word")
    response = client.get("/session/export.csv", headers={**session, PASSWORD: "pa$$word"})
    header = response.headers["content-disposition"]
    assert response.status_code == 200 and "pa$$word" not in header and "pa%24%24word" not in header   # raw and percent-encoded
    fallback, ext_value = header.split('filename="', 1)[1].split('"', 1)[0], header.split("filename*=UTF-8''", 1)[1]
    assert fallback.startswith("cargolint_PL_[redacted]_") and ext_value.startswith("cargolint_PL_%5Bredacted%5D_")
    assert re.fullmatch(r"[A-Za-z0-9!#$&+.^_`|~%-]+", ext_value)                       # RFC 8187: attr-char and pct-encoded only
    assert header.count("[redacted]") == 1


def test_a_short_password_leaves_the_structural_headers_alone(client, session, gate):
    gate("json")
    response = client.get("/session/rules", headers={**session, PASSWORD: "json"})
    assert response.status_code == 200 and response.headers["content-type"] == "application/json"
    assert int(response.headers["content-length"]) == len(response.content)


def test_the_secrets_never_reach_the_detail_the_exports_or_a_failed_job(client, secrets, kb, caplog, monkeypatch):
    """The later phases' part of the scan: a re-check whose fake client fails quoting the key (the value lands in the
    line's error reason, the reason line, the CSV's note and the audit), a check job failed with the key in its error,
    and every route of the API, read with both secrets set."""
    from agent import llm

    caplog.set_level(logging.DEBUG)
    recorder = h.JobRecorder().install(monkeypatch)
    opened = client.post("/sessions", headers=secrets)
    headers = {**secrets, SESSION: opened.json()["session_id"]}
    store, nos = h.store_with("review", "ready", "sent", "taric_two", kb=kb)
    current = client.app.state.registry.get(headers[SESSION])
    current.backend, current.store = store._b, store
    n = nos["review"]
    assert client.post(f"/session/lines/{n}/recheck", headers=headers, json={"description": "Brake pads for bicycles, steel"}).status_code == 202
    leaking = _LeakingClient()
    llm.set_client_factory(lambda: leaking)
    try:
        jobs.run_job(recorder.jobs[-1], store, kb)                              # the check fails per line, quoting the key
    finally:
        llm.set_client_factory(None)
    assert KEY in (store.get_line(n).current.error_reason or "")                # the store keeps the text as written
    assert client.post("/session/checks/text", headers=headers, json={"descriptions": ["Ceramic coffee mugs"]}).status_code == 202
    failed = recorder.jobs[-1]
    failed.error, failed.done = f"The app hit an internal error ({KEY} / {DEMO_PASSWORD})", True
    for name in ("agent", "tools", "api"):
        logging.getLogger(name).warning("failed: %s", RuntimeError(f"the key {KEY} and the password {DEMO_PASSWORD} leaked"))
    responses = {
        "job1": client.get("/session/jobs/j1", headers=headers), "job2": client.get("/session/jobs/j2", headers=headers),
        "session": client.get("/session", headers=headers), "lines": client.get("/session/lines", headers=headers),
        "detail": client.get(f"/session/lines/{n}", headers=headers),
        "detail_b": client.get(f"/session/lines/{nos['taric_two']}", headers=headers),
        "csv": client.get("/session/export.csv", headers=headers), "audit": client.get("/session/audit.csv", headers=headers),
        "email": client.get("/session/email", headers=headers), "rules": client.get("/session/rules", headers=headers),
        "cost": client.get("/session/cost", headers=headers), "data": client.get("/admin/data", headers=secrets),
        "quality": client.get("/admin/quality", headers=secrets),
        "refused": client.post(f"/session/lines/{nos['sent']}/decision", headers=headers, json={"level": "hs6", "code": "8452.90"}),
        "wrong": client.get("/session", headers={**headers, PASSWORD: "wrong"}),
        "rules_put": client.put("/session/rules", headers=headers, json={"threshold": 90}),
        "origin_put": client.put("/session/origin", headers=headers, json={"origin": "US"}),
        "accept": client.post(f"/session/lines/{nos['ready']}/accept", headers=headers),
        "accept_all": client.post("/session/lines/accept-all", headers=headers),
        "ask": client.post(f"/session/lines/{nos['taric_two']}/ask-shipper", headers=headers, json={}),
        "reply": client.post(f"/session/lines/{nos['sent']}/reply", headers=headers, json={"text": "steel bobbin cases"}),
        "delete_line": client.delete(f"/session/lines/{n}", headers=headers),
        "file": client.post("/session/checks/file", headers=headers, files={"file": ("PL.xlsx", h.SAMPLE_XLSX.read_bytes())},
                            data={"confirm": "true"}),
        "sample": client.post("/session/checks/sample", headers=headers, json={"confirm": True}),
        "dropped": client.delete("/session", headers=headers),
    }
    written = ("rules_put", "origin_put", "accept", "accept_all", "ask", "reply", "delete_line", "file", "sample", "dropped")
    assert [responses[k].status_code for k in written] == [200, 200, 200, 200, 200, 202, 200, 202, 202, 204]
    for name, response in responses.items():
        _assert_clean(response.text), name
        _assert_clean(str(response.headers))
    assert "[redacted]" in responses["detail"].json()["block1"]["reason_line"]
    assert "[redacted]" in responses["csv"].text and "[redacted]" in responses["job2"].json()["error"]
    _assert_clean(caplog.text)
    for record in caplog.records:
        _assert_clean(record.getMessage())
