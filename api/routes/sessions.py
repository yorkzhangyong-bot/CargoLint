"""Sessions (feature 035, contracts/api.md §2, §3, §10): open one, read it, drop it; the origin, the rules and the cost."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from agent import agent
from agent.config import get_settings
from api import views
from api.auth import current_session
from api.schemas import (CostView, OriginChanged, OriginRequest, Origins, Rules, RulesRequest, RulesView, SessionOpened,
                         SessionView)
from api.sessions import Session, session_scope
from ui import view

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
    with session.lock:                       # the queue is emptied first, so nothing of the session starts later
        session.queue.clear()
        session.queue_refs.clear()
        registry_of(request).drop(session.session_id)
    return Response(status_code=204)


# --------------------------------------------------------------------------- §3 the origin, §10 the rules and the cost
ORIGIN_KEPT = "Origin {origin} kept for the next shipment"


@router.put("/session/origin", response_model=OriginChanged)
def change_origin(request: Request, session: CurrentSession, body: OriginRequest) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        change = agent.change_origin(session.store, request.app.state.kb, body.origin, session.origin)
        if change.error is not None:
            raise HTTPException(status_code=400, detail=view.origin_not_changed(change.error))
        session.origin = change.kept
        message = view.origin_toast(change.message) if change.message is not None else ORIGIN_KEPT.format(origin=change.kept)
        return {"origin": change.kept, "message": message}


@router.get("/origins", response_model=Origins)
def origins() -> dict:
    """The codes the Streamlit Origin box offers (feature 039, contracts/api-additions.md §5); no session. A list to pick
    from, not a check: the origin change and the checks keep accepting what agent.check_origin accepts."""
    return {"codes": list(view.ORIGIN_CODES)}


def _rules(session: Session) -> dict:
    threshold, hybrid, source = view.current_rules(session.store, session.threshold, session.hybrid)
    return {"threshold": threshold, "hybrid": hybrid, "source": source}


@router.get("/session/rules", response_model=RulesView)
def read_rules(request: Request, session: CurrentSession) -> dict:
    """The rules with the confidence floor, read-only (feature 039, contracts/api-additions.md §6): the open shipment's,
    else the one agent.open_shipment gives the next shipment."""
    with session_scope(registry_of(request), session):
        store = session.store
        floor = store.shipment.auto_accept_floor if store.has_shipment() else get_settings().auto_accept_floor
        return {**_rules(session), "floor": floor}


@router.put("/session/rules", response_model=Rules)
def set_rules(request: Request, session: CurrentSession, body: RulesRequest) -> dict:
    with session_scope(registry_of(request), session):
        store = session.store
        if body.threshold is not None:
            session.threshold = body.threshold
            if store.has_shipment():
                store.set_threshold(body.threshold)
        if body.hybrid is not None:
            session.hybrid = body.hybrid
            if store.has_shipment():
                store.set_hybrid(body.hybrid)
        return _rules(session)


@router.get("/session/cost", response_model=CostView)
def read_cost(request: Request, session: CurrentSession) -> dict:
    with session_scope(registry_of(request), session):
        cost = view.cost_view(session.store, session.session_usage)
        shipment = None
        if session.store.has_shipment():
            u = cost.usage
            shipment = {"prompt_tokens": u.prompt_tokens, "completion_tokens": u.completion_tokens, "total_tokens": u.total_tokens,
                        "cost_usd": u.cost_usd, "cost_eur": u.cost_eur, "calls": u.calls, "lines": cost.lines, "seconds": cost.seconds}
        return {"shipment": shipment, "session": {"total_tokens": cost.session.total_tokens, "cost_usd": cost.session.cost_usd,
                                                  "cost_eur": cost.session.cost_eur, "calls": cost.session.calls}}
