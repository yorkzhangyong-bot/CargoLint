"""The request and response models (feature 035, contracts/api.md): Pydantic at the boundary, as the constitution asks.
The texts the responses carry come from the view, the decisions module, the jobs module, the agent and the store; the
models only shape them."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


# --------------------------------------------------------------------------- §2 sessions
class Health(BaseModel):
    status: str
    model: str
    has_key: bool
    snapshot_caption: str
    freshness_warning: str | None = None
    fetch_failures: dict[str, str]
    sessions: int


class SessionOpened(BaseModel):
    session_id: str


class ShipmentSummary(BaseModel):
    reference: str
    file_name: str | None = None
    origin: str
    threshold: int
    hybrid: bool
    line_count: int
    created_at: str


class Rules(BaseModel):
    threshold: int
    hybrid: bool
    source: str


class QueueEntry(BaseModel):
    job_id: str
    kind: str
    line_no: int | None = None


class SessionCost(BaseModel):
    total_tokens: int
    cost_eur: float


# --------------------------------------------------------------------------- §4 jobs
class StepView(BaseModel):
    tool: str
    summary: str
    elapsed_s: float
    ok: bool
    run_by: str


class JobView(BaseModel):
    job_id: str
    kind: str
    state: str
    elapsed_s: float
    label: str
    current_tool: str | None = None
    steps: list[StepView]
    step_lines: list[str]
    note: str | None = None
    text: str | None = None
    error: str | None = None
    line_nos: list[int] | None = None
    line_no: int | None = None
    file_name: str | None = None


class SessionView(BaseModel):
    session_id: str
    shipment: ShipmentSummary | None = None
    origin: str
    rules: Rules
    status_line: str
    job: JobView | None = None
    queue: list[QueueEntry]
    cost: SessionCost


class Detail(BaseModel):
    """FastAPI's own error body: {"detail": "..."}; the replacement refusal adds its confirm data."""

    detail: str
    confirm: dict[str, Any] | None = None


# --------------------------------------------------------------------------- §3 starting a check
class TextCheckRequest(BaseModel):
    descriptions: list[str] = Field(min_length=1)
    origin: str | None = None


class SampleCheckRequest(BaseModel):
    origin: str | None = None
    confirm: bool = False


class JobStarted(BaseModel):
    job_id: str
    state: str
    line_nos: list[int] | None = None


class FileCheckStarted(BaseModel):
    job_id: str
    state: str
    file_name: str


class ConfirmData(BaseModel):
    lines: int
    accepted: int
    ready_to_accept: int
    needs_action: int
    csv: str


# --------------------------------------------------------------------------- §5 the list
class LineRow(BaseModel):
    line_no: int
    version_no: int
    route: str
    badge: str
    colour: str
    status_text: str
    filed: str
    need: str
    code: str
    code_note: str | None = None
    confidence: str
    kind: str | None = None
    action: str | None = None
    selectable: bool
    accepted: bool
    lock_reason: str | None = None
    question: str | None = None
    activity: str | None = None


class Counts(BaseModel):
    ready_to_accept: int
    needs_review: int
    ask_shipper: int


class SummaryView(BaseModel):
    lines: int
    seconds: float
    ready: int
    pick: int
    ask: int
    failed: int
    running: int
    to_accept: int


class LinesView(BaseModel):
    lines: list[LineRow]
    counts: Counts
    to_accept: int
    accept_all_label: str
    summary: SummaryView
    status_line: str
    file_name: str | None = None
