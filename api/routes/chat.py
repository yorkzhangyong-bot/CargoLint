"""The chat (feature 040, contracts/api-chat.md): the session's conversation, a message and the quick action. Every rule
is ui/conversation.py's and agent/chat.py's: how a message is sorted, the cap of a question, the entries, the parts and
the texts. A route checks the session's slot, calls those functions and shapes the answer; a question starts as a job
that holds the process-wide slot (api/sessions.py). The API's own text here is none."""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from api import views
from api.auth import current_session
from api.schemas import ChatView, MessageRequest, MessageSent, TermsAdded
from api.sessions import Session, session_scope
from ui import conversation, view

router = APIRouter(prefix="/session/chat")
CurrentSession = Annotated[Session, Depends(current_session)]
STARTED = {202: {"model": MessageSent, "description": "a question: its job started, or waits for another session's turn"}}


def registry_of(request: Request) -> Any:
    return request.app.state.registry


@router.get("", response_model=ChatView)
def read_chat(request: Request, session: CurrentSession) -> dict:
    registry = registry_of(request)
    with session_scope(registry, session):
        return views.chat_view(registry, session, request.app.state.kb)


@router.post("/message", response_model=MessageSent, responses=STARTED)
def send_message(request: Request, response: Response, session: CurrentSession, body: MessageRequest) -> dict:
    """A message: refused while the session's slot is taken, else taken by ui.conversation.take_message, whose answer is
    only mapped here: a refusal is a 400 with its text, a question's job a 202, a message that got a pointer a 200."""
    registry = registry_of(request)
    with session_scope(registry, session):
        if session.slot_taken():
            raise HTTPException(status_code=409, detail=view.WAIT)
        taken = conversation.take_message(session.conversation, body.text, session.store)
        if taken.refusal is not None:
            raise HTTPException(status_code=400, detail=taken.refusal)
        if taken.job is None:
            return {"kind": taken.kind, "job_id": None, "state": None}
        ref, state = registry.start_or_queue(session, ("job", taken.job))
        response.status_code = 202
        return {"kind": taken.kind, "job_id": ref, "state": state}


@router.post("/terms", response_model=TermsAdded)
def add_terms(request: Request, session: CurrentSession) -> dict:
    """The quick action: the clerk's question and the terms answer, with no model call; refused as a message is."""
    registry = registry_of(request)
    with session_scope(registry, session):
        if session.slot_taken():
            raise HTTPException(status_code=409, detail=view.WAIT)
        session.conversation.extend(conversation.terms_entries(request.app.state.kb))
        return {"kind": "terms"}
