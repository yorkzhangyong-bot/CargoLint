"""Starting a check and reading a job (feature 035, contracts/api.md §3, §4): typed lines, an uploaded file, the
bundled sample, the job status by polling. Every write goes through the agent's functions, the store and the jobs
module; the API's own texts here are the cap, line-break and origin refusals."""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from agent import agent
from agent.config import MAX_FILE_BYTES, MAX_LINES, MULTIPART_ALLOWANCE_BYTES
from api import views
from api.auth import current_session
from api.schemas import ConfirmData, ConfirmRefused, FileCheckStarted, JobStarted, JobView, SampleCheckRequest, TextCheckRequest
from api.sessions import SHIPMENT_FULL, Session, session_scope
from tools.parsers import ParseError, check_caps
from ui import conversation, jobs, view

router = APIRouter(prefix="/session")
CurrentSession = Annotated[Session, Depends(current_session)]
REPLACE_REFUSED = {409: {"model": ConfirmRefused, "description": "the replacement needs confirmation, or a job runs"}}

TOO_MANY = "That is {n} lines; a check takes at most {cap} lines. Split the list."
LINE_BREAK = "line {i}: one line per description"
ORIGIN_OF_OPEN_SHIPMENT = "the origin of an open shipment is changed with PUT /session/origin"
JOB_NOT_FOUND = "job not found"
CSV_PATH = "/session/export.csv"


def registry_of(request: Request) -> Any:
    return request.app.state.registry


def checked_origin(value: str | None) -> str | None:
    """The request's origin as the store takes it, or the store's refusal as a 400; None when none was sent."""
    if value is None:
        return None
    try:
        return agent.check_origin(value)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None


def _waiting_texts(session: Session) -> int:
    return sum(len(entry[1]) if isinstance(entry[1], list) else 1 for entry in session.queue if entry[0] == "check")


# --------------------------------------------------------------------------- §3 typed lines
@router.post("/checks/text", status_code=202, response_model=JobStarted)
def check_text(request: Request, session: CurrentSession, body: TextCheckRequest) -> dict:
    texts = list(body.descriptions)
    if len(texts) > MAX_LINES:
        raise HTTPException(status_code=400, detail=TOO_MANY.format(n=len(texts), cap=MAX_LINES))
    for i, text in enumerate(texts, 1):
        if "\n" in text or "\r" in text:
            raise HTTPException(status_code=400, detail=LINE_BREAK.format(i=i))
        problem = view.edit_problem(*view.split_description(text))
        if problem:
            raise HTTPException(status_code=400, detail=f"line {i}: {problem}")
    registry = registry_of(request)
    with session_scope(registry, session):
        store = session.store
        origin = checked_origin(body.origin)
        present = len(store.lines) if store.has_shipment() else 0
        if present + _waiting_texts(session) + len(texts) > MAX_LINES:
            raise HTTPException(status_code=400, detail=SHIPMENT_FULL.format(cap=MAX_LINES))
        if store.has_shipment():
            if origin is not None and origin != store.shipment.taric_origin:
                raise HTTPException(status_code=409, detail=ORIGIN_OF_OPEN_SHIPMENT)
        else:
            registry.open_for_session(session, "", origin)
        ref, state = registry.start_or_queue(session, ("check", texts))
        job = session.jobs.get(ref)
        return {"job_id": ref, "state": state, "line_nos": job.new_line_nos if job is not None else None}


# --------------------------------------------------------------------------- §3 a file, the sample
def _check_file_bytes(request: Request, session: Session, data: bytes, name: str, reference: str,
                      origin: str | None, confirm: bool) -> Any:
    try:
        check_caps(data, name)
    except ParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    registry = registry_of(request)
    with session_scope(registry, session):
        if session.slot_taken():
            raise HTTPException(status_code=409, detail=view.WAIT)
        checked = checked_origin(origin)
        store = session.store
        if agent.needs_confirmation(store) and not confirm:
            s = view.summary(store, views.statuses_of(session))
            refused = ConfirmRefused(detail=view.replace_question(name),
                                     confirm=ConfirmData(lines=s.lines, accepted=s.ready - s.to_accept, ready_to_accept=s.to_accept,
                                                         needs_action=s.pick + s.ask + s.failed, csv=CSV_PATH))
            return JSONResponse(status_code=409, content=refused.model_dump())
        registry.open_for_session(session, reference, checked)
        file_ref = store.register_file(data, name)
        job = jobs.check_job_for_file(store, file_ref)
        conversation.open_file_check(session.conversation, job, name)   # feature 040: a new shipment empties the chat
        ref, state = registry.start_or_queue(session, ("job", job))
        return {"job_id": ref, "state": state, "file_name": name}


@router.post("/checks/file", status_code=202, response_model=FileCheckStarted, responses=REPLACE_REFUSED,
             max_body_size=MAX_FILE_BYTES + MULTIPART_ALLOWANCE_BYTES)
def check_file(request: Request, session: CurrentSession, file: UploadFile,
               origin: Annotated[str | None, Form()] = None, confirm: Annotated[bool, Form()] = False) -> Any:
    data = file.file.read()
    name = file.filename or ""
    return _check_file_bytes(request, session, data, name, agent.file_reference(name), origin, confirm)


@router.post("/checks/sample", status_code=202, response_model=FileCheckStarted, responses=REPLACE_REFUSED)
def check_sample(request: Request, session: CurrentSession, body: SampleCheckRequest | None = None) -> Any:
    body = body or SampleCheckRequest()
    return _check_file_bytes(request, session, agent.SAMPLE_PATH.read_bytes(), agent.SAMPLE_PATH.name,
                             agent.SAMPLE_REFERENCE, body.origin, body.confirm)


# --------------------------------------------------------------------------- §4 a job
@router.get("/jobs/{job_id}", response_model=JobView)
def read_job(request: Request, session: CurrentSession, job_id: str) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        if registry.job_state(session, job_id) is None:
            raise HTTPException(status_code=404, detail=JOB_NOT_FOUND)
        return views.job_view(registry, session, job_id)
