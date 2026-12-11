"""The lines (feature 035, contracts/api.md §5 to §8): the list; the detail and the decisions follow in Phase 5, the
updates in Phase 6."""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request

from api import views
from api.auth import current_session
from api.schemas import LinesView
from api.sessions import Session, session_scope

router = APIRouter(prefix="/session/lines")
CurrentSession = Annotated[Session, Depends(current_session)]


def registry_of(request: Request) -> Any:
    return request.app.state.registry


@router.get("", response_model=LinesView)
def list_lines(request: Request, session: CurrentSession) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        return views.lines_view(registry, session)
