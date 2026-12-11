"""The operator's reads (feature 035, contracts/api.md §10): the data statements and the quality rows, as the Admin
page shows them; no session needed, the gate as everywhere."""
from __future__ import annotations

from fastapi import APIRouter, Request

from agent.config import get_settings
from api.schemas import DataView, QualityView
from ui import view

router = APIRouter(prefix="/admin")


@router.get("/data", response_model=DataView)
def data(request: Request) -> dict:
    kb = request.app.state.kb
    return {"rulings": view.rulings_statement(kb), "taric": view.taric_statement(kb), "releases": view.release_statement(kb),
            "model": f"{get_settings().chat_model} via OpenRouter", "knowledge_base": view.kb_statement(kb),
            "snapshot_caption": view.snapshot_caption(kb), "freshness_warning": view.freshness_warning(kb),
            "fetch_failures": dict(kb.fetch_failures)}


@router.get("/quality", response_model=QualityView)
def quality() -> dict:
    history, results = view.quality_files(view.HISTORY, view.RESULTS)
    rows = view.quality_rows(history, results)
    return {"rows": rows, "captions": view.quality_captions(history) if rows else [],
            "empty": None if rows else view.NO_EVALUATION, "history": view.QUALITY_HISTORY}
