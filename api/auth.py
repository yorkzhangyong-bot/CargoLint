"""The two headers (feature 035; research R-01, R-06): the demo password gate of feature 011, compared as app.py
compares it, as a pure ASGI middleware on every path, and the session reference as a dependency."""
from __future__ import annotations

import json
from typing import Annotated, Any, Callable

from fastapi import Header, HTTPException, Request
from fastapi.security import APIKeyHeader

from agent.config import WRONG_PASSWORD, get_settings, password_matches
from api.sessions import Session

SESSION_NOT_FOUND = "session not found"
WRONG_BODY = json.dumps({"detail": WRONG_PASSWORD}).encode()
password_header = APIKeyHeader(name="X-CargoLint-Password", scheme_name="password", auto_error=False,
                               description="The demo password, when CARGOLINT_APP_PASSWORD is set; the gate middleware "
                                           "checks it on every path. Declared here for the schema only.")


def password_ok(headers: list[tuple[bytes, bytes]]) -> bool:
    """When CARGOLINT_APP_PASSWORD is set, the request carries it in X-CargoLint-Password; no gate when the variable
    is unset or empty."""
    expected = get_settings().app_password
    if not expected:
        return True
    sent = next((value for name, value in headers if name.lower() == b"x-cargolint-password"), None)
    return sent is not None and password_matches(sent.decode("latin-1"), expected)


class PasswordGate:
    """A pure ASGI middleware, the outermost: a missing or wrong password is refused with the page's text on every
    path, before routing and before the body is read (an unknown path, a wrong method, a malformed or oversized body
    alike)."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: Callable, send: Callable) -> None:
        if scope["type"] == "http" and not password_ok(scope.get("headers", [])):
            await send({"type": "http.response.start", "status": 401,
                        "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(WRONG_BODY)).encode())]})
            await send({"type": "http.response.body", "body": WRONG_BODY, "more_body": False})
            return
        await self.app(scope, receive, send)


def advance_check_slot(request: Request) -> None:
    """Every request hands the process-wide check slot on before it takes its own session's lock (research R-16)."""
    request.app.state.registry.advance_check_slot()


def current_session(request: Request, x_cargolint_session: Annotated[str | None, Header()] = None) -> Session:
    """The session named in X-CargoLint-Session; a missing or unknown reference is not found."""
    session = request.app.state.registry.get(x_cargolint_session)
    if session is None:
        raise HTTPException(status_code=404, detail=SESSION_NOT_FOUND)
    return session
