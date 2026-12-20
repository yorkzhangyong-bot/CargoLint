"""The lines (feature 035, contracts/api.md §5 to §7): the list, the detail and the decisions. Every decision first
refuses a covered line, then asks agent.decisions.availability with the request mapped onto the rule's inputs, and only
then calls the store; a store refusal comes back with the store's text and changes nothing. The updates (§8) follow in
Phase 6."""
from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import ValidationError

from agent import agent, decisions
from agent.schemas import Decision, DecisionRoute
from agent.store import LockedError, UnknownCodeError
from tools.apply_shipper_reply import MAX_REPLY_CHARS
from api import views
from api.auth import current_session
from api.schemas import (AcceptAllResult, AcceptResult, AskRequest, AskResult, DecisionRequest, DecisionResult, Deleted,
                         LineDetail, LineJobStarted, LinesView, RecheckRequest, ReplyRequest)
from api.sessions import Session, session_scope
from ui import actions, conversation, jobs, view

router = APIRouter(prefix="/session/lines")
CurrentSession = Annotated[Session, Depends(current_session)]
PICK_MAX = 16          # feature 039: the cap on what the view's functions are handed; the longest code has ten digits
PickText = Annotated[str | None, Query(max_length=PICK_MAX)]
REFUSED = (LockedError, UnknownCodeError, ValueError)
JOB_RUNNING = views.JOB_RUNNING


def registry_of(request: Request) -> Any:
    return request.app.state.registry


def line_or_404(session: Session, line_no: int) -> Any:
    store = session.store
    if not store.has_shipment():
        raise HTTPException(status_code=404, detail=f"line {line_no} not found")
    try:
        return store.get_line(line_no)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc.args[0])) from None


def uncovered_or_409(session: Session, line_no: int) -> None:
    if jobs.activity(session.job, session.queue, line_no) is not None:
        raise HTTPException(status_code=409, detail=JOB_RUNNING)


def row_of(session: Session, line_no: int) -> dict:
    line = session.store.get_line(line_no)
    return views.line_row(session, line, view.line_status(session.store, line, jobs.activity(session.job, session.queue, line_no)))


def _rule_inputs(session: Session, kb: Any, line: Any) -> dict:
    """What the page's buttons read for the line: its status, the default pick, the plan's form, the offered levels
    and the TARIC view."""
    store = session.store
    status = view.line_status(store, line)
    pick = view.default_pick(store, line, status)
    plan = view.block4_plan(store, line, status, pick.code)
    change_forms = view.change_forms(store, line) if plan.show_decided else []
    return {"status": status, "pick": pick, "tv": agent.line_taric_view(store, kb, line.line_no),
            "offered": decisions.offered_levels(status.colour, status.kind, plan.form, change_forms)}


def _availability(store: Any, line: Any, inputs: dict, *, code: str | None, form: str | None, picked: str | None,
                  level: str | None = None) -> decisions.Availability:
    status = inputs["status"]
    return decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason, code=code,
                                  decided_hs6=store.decided_code(line)[0], form=form, picked=picked,
                                  decided_cn8=store.decided_cn8(line), decided_taric10=store.decided_taric10(line),
                                  has_taric_view=inputs["tv"] is not None, level=level, offered_levels=inputs["offered"])


def _write(store: Any, line_no: int, action: str, code: str | None) -> tuple[int, tuple[str, bool] | None]:
    """The store's write for the rule's action: (lines confirmed, the steps after the pick); a refusal is a 409."""
    try:
        if action == "decide_hs6":
            if not code:
                raise HTTPException(status_code=409, detail=decisions.EMPTY_CODE)
            try:
                store.set_decision(line_no, Decision(route=DecisionRoute.accepted, decided_code=code))
            except ValidationError:
                raise HTTPException(status_code=409, detail=decisions.malformed_code(code)) from None
            return 0, decisions.steps_after_pick(store, store.get_line(line_no), "hs6")
        if action == "confirm_cn8":
            store.confirm_cn8(line_no, code)
            return 0, decisions.steps_after_pick(store, store.get_line(line_no), "cn8")
        if action == "confirm_taric10":
            store.confirm_taric10(line_no, code)
            return 0, None
        if actions.accept_ready(store, [line_no]):                                   # accept_ready
            return 1, None
        raise HTTPException(status_code=409, detail=decisions.NOT_READY)
    except REFUSED as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


def _steps(registry: Any, session: Session, line_no: int, steps: tuple[str, bool] | None) -> tuple[str | None, str | None]:
    if steps is None:
        return None, None
    return registry.start_or_queue(session, ("finer_codes", line_no, steps[1]))


# --------------------------------------------------------------------------- §5, §6
@router.get("", response_model=LinesView)
def list_lines(request: Request, session: CurrentSession) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        return views.lines_view(registry, session)


@router.get("/{line_no}", response_model=LineDetail)
def read_line(request: Request, session: CurrentSession, line_no: int, hs6: PickText = None,
              level: Literal["cn8", "taric10"] | None = None, picked: PickText = None) -> dict:
    """The detail, for the clerk's pick when the query names one (feature 039, contracts/api-additions.md §1)."""
    registry = registry_of(request)
    with session_scope(registry, session):
        return views.line_detail(registry, session, request.app.state.kb, line_or_404(session, line_no), hs6=hs6,
                                 level=level, picked=picked)


# --------------------------------------------------------------------------- §7 deciding
@router.post("/{line_no}/decision", response_model=DecisionResult)
def decide(request: Request, session: CurrentSession, line_no: int, body: DecisionRequest) -> dict:
    registry, kb = registry_of(request), request.app.state.kb
    with session_scope(registry, session):
        line = line_or_404(session, line_no)
        uncovered_or_409(session, line_no)
        store = session.store
        inputs = _rule_inputs(session, kb, line)
        code = body.code.strip()                               # as the page's selected_code strips a typed code
        if body.level == "hs6":
            a = _availability(store, line, inputs, code=code, form=None, picked=None, level="hs6")
        else:
            a = _availability(store, line, inputs, code=store.decided_code(line)[0], form=body.level, picked=code,
                              level=body.level)
        if a.accept_action is None:
            raise HTTPException(status_code=409, detail=a.accept_reason)
        _, steps = _write(store, line_no, a.accept_action, code)
        job_id, job_state = _steps(registry, session, line_no, steps)
        decision = store.get_line(line_no).current.decision
        return {"line_no": line_no, "level": body.level, "code": code, "action": a.accept_action,
                "chosen_how": decision.chosen_how.value if decision is not None and decision.chosen_how else None,
                "job_id": job_id, "job_state": job_state, "status": row_of(session, line_no)}


@router.post("/accept-all", response_model=AcceptAllResult)
def accept_all(request: Request, session: CurrentSession) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        if jobs.is_checking(session.job):
            raise HTTPException(status_code=409, detail=view.WAIT)
        return {"confirmed": actions.accept_ready(session.store)}


@router.post("/{line_no}/accept", response_model=AcceptResult)
def accept(request: Request, session: CurrentSession, line_no: int) -> dict:
    registry, kb = registry_of(request), request.app.state.kb
    with session_scope(registry, session):
        line = line_or_404(session, line_no)
        uncovered_or_409(session, line_no)
        store = session.store
        inputs = _rule_inputs(session, kb, line)
        pick = inputs["pick"]
        a = _availability(store, line, inputs, code=pick.code, form=pick.form, picked=pick.picked)
        if a.accept_action is None:
            raise HTTPException(status_code=409, detail=a.accept_reason)
        code = pick.code if a.accept_action == "decide_hs6" else pick.picked
        confirmed, steps = _write(store, line_no, a.accept_action, code)
        job_id, job_state = _steps(registry, session, line_no, steps)
        return {"confirmed": confirmed, "action": a.accept_action, "job_id": job_id, "job_state": job_state,
                "status": row_of(session, line_no)}


@router.post("/{line_no}/ask-shipper", response_model=AskResult)
def ask_shipper(request: Request, session: CurrentSession, line_no: int, body: AskRequest | None = None) -> dict:
    registry, kb = registry_of(request), request.app.state.kb
    level = body.level if body is not None else None
    with session_scope(registry, session):
        line = line_or_404(session, line_no)
        uncovered_or_409(session, line_no)
        store = session.store
        inputs = _rule_inputs(session, kb, line)
        pick = inputs["pick"]
        form = pick.form if level is None else (None if level == "hs6" else level)
        a = _availability(store, line, inputs, code=pick.code, form=form, picked=pick.picked if level is None else None,
                          level=level)
        if a.ask_action is None:
            raise HTTPException(status_code=409, detail=a.ask_reason)
        try:
            if a.ask_action == "ask_for_taric":
                store.ask_shipper_for_taric(line_no, view.taric_question(inputs["tv"]))
            else:
                store.set_decision(line_no, Decision(route=DecisionRoute.ask_shipper))
        except REFUSED as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from None
        line = store.get_line(line_no)
        return {"line_no": line_no, "route": store.effective_route(line), "question": view.question(store, line, "en"),
                "status": row_of(session, line_no)}


# --------------------------------------------------------------------------- §8 updating
WRITE_REPLY = "write the shipper's reply"
REPLY_TOO_LONG = f"a reply is at most {MAX_REPLY_CHARS} characters"


@router.post("/{line_no}/recheck", status_code=202, response_model=LineJobStarted)
def recheck(request: Request, session: CurrentSession, line_no: int, body: RecheckRequest) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        line_or_404(session, line_no)
        uncovered_or_409(session, line_no)
        zh, en = view.split_description(body.description)
        problem = view.recheck_problem(zh, en)
        if problem is not None:
            raise HTTPException(status_code=400, detail=problem)
        if session.slot_taken():
            ref, state = registry.start_or_queue(session, ("recheck", line_no, zh, en))     # the edit waits as data
        else:
            try:
                session.store.update_description(line_no, zh, en)
            except (ValueError, KeyError) as exc:
                reason = str(exc.args[0]) if isinstance(exc, KeyError) and exc.args else str(exc)
                raise HTTPException(status_code=400, detail=f"Not re-checked: {reason}") from None
            ref, state = registry.start_or_queue(session, ("job", jobs.Job(kind="recheck", message="", is_check=False, line_no=line_no)))
        return {"job_id": ref, "state": state, "line_no": line_no}


@router.post("/{line_no}/reply", status_code=202, response_model=LineJobStarted)
def reply(request: Request, session: CurrentSession, line_no: int, body: ReplyRequest) -> dict:
    text = body.text
    if not text.strip():
        raise HTTPException(status_code=400, detail=WRITE_REPLY)
    if len(text) > MAX_REPLY_CHARS:
        raise HTTPException(status_code=400, detail=REPLY_TOO_LONG)
    registry = registry_of(request)
    with session_scope(registry, session):
        line_or_404(session, line_no)
        if session.slot_taken():
            raise HTTPException(status_code=409, detail=view.WAIT)                        # a reply is never queued
        reply_ref = session.store.register_reply(text)
        session.conversation.append(conversation.reply_entry(line_no, text))   # feature 040: the chat's entry
        job = jobs.Job(kind="reply_line", message="", is_check=False, line_no=line_no, reply_ref=reply_ref, new_line_nos=[line_no])
        ref, state = registry.start_or_queue(session, ("job", job))
        return {"job_id": ref, "state": state, "line_no": line_no}


@router.delete("/{line_no}", response_model=Deleted)
def delete_line(request: Request, session: CurrentSession, line_no: int) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        line_or_404(session, line_no)
        uncovered_or_409(session, line_no)
        line = session.store.delete_line(line_no)
        return {"line_no": line_no, "deleted_at": line.deleted_at.isoformat()}
