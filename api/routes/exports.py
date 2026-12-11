"""The shipper email draft and the two downloads (feature 035, contracts/api.md §9): the view's bytes under the store's
file names, sent with an ASCII fallback and the encoded name (RFC 6266 and 5987), so that a Chinese file name works and
nothing a client sent can break the header (research R-17)."""
from __future__ import annotations

import re
from typing import Annotated, Any, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from api.auth import current_session
from api.schemas import EmailView
from api.sessions import Session, session_scope
from ui import jobs, shipper_email, view

router = APIRouter(prefix="/session")
CurrentSession = Annotated[Session, Depends(current_session)]
NO_SHIPMENT = "no shipment is open"
_UNSAFE = re.compile(r'[^\x20-\x7e]|["\\]')


def registry_of(request: Request) -> Any:
    return request.app.state.registry


def content_disposition(name: str) -> str:
    """`attachment; filename="{ascii}"; filename*=UTF-8''{encoded}`: every non-ASCII, control, quote and backslash
    character replaced by an underscore in the fallback, the UTF-8 name percent-encoded beside it."""
    return f'attachment; filename="{_UNSAFE.sub("_", name)}"; filename*=UTF-8\'\'{quote(name, safe="")}'


def _shipment_or_404(session: Session) -> None:
    if not session.store.has_shipment():
        raise HTTPException(status_code=404, detail=NO_SHIPMENT)


def _csv(body: bytes, name: str) -> Response:
    return Response(content=body, media_type="text/csv; charset=utf-8", headers={"Content-Disposition": content_disposition(name)})


@router.get("/email", response_model=EmailView)
def email_draft(request: Request, session: CurrentSession, lang: Literal["en", "zh"] = "en") -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        _shipment_or_404(session)
        draft = shipper_email.draft(session.store, request.app.state.kb, lang)
        return {"lang": draft.lang, "subject": draft.subject, "body": draft.body, "text": draft.text, "line_nos": draft.line_nos}


@router.get("/export.csv")
def export_csv(request: Request, session: CurrentSession) -> Response:
    registry = registry_of(request)
    with session_scope(registry, session):
        _shipment_or_404(session)
        if jobs.is_checking(session.job):
            raise HTTPException(status_code=409, detail=view.WAIT)
        return _csv(view.export_csv(session.store), session.store.export_filename("csv"))


@router.get("/audit.csv")
def audit_csv(request: Request, session: CurrentSession) -> Response:
    registry = registry_of(request)
    with session_scope(registry, session):
        _shipment_or_404(session)
        return _csv(view.audit_csv(session.store), view.audit_filename(session.store))
