"""Sessions (feature 035, contracts/api.md §2): open one, read it, drop it."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from api import views
from api.auth import current_session
from api.schemas import SessionOpened, SessionView
from api.sessions import Session, session_scope

router = APIRouter()
CurrentSession = Annotated[Session, Depends(current_session)]


def registry_of(request: Request):
    return request.app.state.registry


@router.post("/sessions", status_code=201, response_model=SessionOpened)
def open_session(request: Request) -> dict:
    return {"session_id": registry_of(request).create().session_id}


@router.get("/session", response_model=SessionView)
def read_session(request: Request, session: CurrentSession) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        return views.session_view(registry, session)


@router.delete("/session", status_code=204)
def drop_session(request: Request, session: CurrentSession) -> Response:
    registry_of(request).drop(session.session_id)
    return Response(status_code=204)
