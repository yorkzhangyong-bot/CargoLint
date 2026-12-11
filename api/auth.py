"""The two headers (feature 035; research R-01, R-06): the demo password gate of feature 011, compared as app.py
compares it, and the session reference. Both are dependencies; the gate is on every route."""
from __future__ import annotations

from typing import Annotated

from fastapi import Header, HTTPException, Request

from agent.config import WRONG_PASSWORD, get_settings, password_matches
from api.sessions import Session

SESSION_NOT_FOUND = "session not found"


def require_password(x_cargolint_password: Annotated[str | None, Header()] = None) -> None:
    """When CARGOLINT_APP_PASSWORD is set, every request carries it in X-CargoLint-Password; a missing or wrong one is
    refused with the page's text. No gate when the variable is unset or empty."""
    expected = get_settings().app_password
    if not expected:
        return
    if x_cargolint_password is None or not password_matches(x_cargolint_password, expected):
        raise HTTPException(status_code=401, detail=WRONG_PASSWORD)


def advance_check_slot(request: Request) -> None:
    """Every request hands the process-wide check slot on before it takes its own session's lock (research R-16)."""
    request.app.state.registry.advance_check_slot()


def current_session(request: Request, x_cargolint_session: Annotated[str | None, Header()] = None) -> Session:
    """The session named in X-CargoLint-Session; a missing or unknown reference is not found."""
    session = request.app.state.registry.get(x_cargolint_session)
    if session is None:
        raise HTTPException(status_code=404, detail=SESSION_NOT_FOUND)
    return session
