"""The request and response models (feature 035, contracts/api.md): Pydantic at the boundary, as the constitution asks.
The texts the responses carry come from the view, the decisions module, the jobs module, the agent and the store; the
models only shape them."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from agent.config import THRESHOLD_MAX, THRESHOLD_MIN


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


class RulesView(Rules):
    """The answer of GET /session/rules (feature 039, contracts/api-additions.md §6): the rules with the confidence
    floor, read-only; PUT /session/rules and the rules inside GET /session keep the three fields."""

    floor: int


class QueueEntry(BaseModel):
    job_id: str
    kind: str
    line_no: int | None = None
    texts: list[str] | None = None     # feature 039 (contracts/api-additions.md §4): what a typed check or an edit waits with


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
    """Every refusal's body (contracts/api.md §1): {"detail": "{reason}"}, the app's default 4XX response."""

    detail: str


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


class ConfirmRefused(Detail):
    """The 409 of checks/file and checks/sample (contracts/api.md §3): the replacement question with the open
    shipment's counts; the route's other 409, "Wait for the running check", carries no confirm data."""

    confirm: ConfirmData | None = None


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


# --------------------------------------------------------------------------- §6 the detail
class ExtractedView(BaseModel):
    material: str
    part_name: str
    use: str


class Top(BaseModel):
    contradiction_note: str | None = None
    extracted: ExtractedView | None = None


class Block1(BaseModel):
    original: str
    stop_word_check: str
    reason_is_stop_word: bool
    wording_caption: str | None = None
    reason_line: str | None = None
    question: str | None = None
    description: str


class PrecedentView(BaseModel):
    reference: str
    member_state: str
    code: str
    valid_from: str | None = None
    valid_to: str | None = None
    description: str
    url: str | None = None


class CitationNoteView(BaseModel):
    reference: str
    kind: str
    ruling_hs6: str | None = None


class CandidateView(BaseModel):
    code: str
    value: str
    description: str
    label: str
    confidence: int | None = None
    rationale: str | None = None
    reasoning_text: str | None = None
    citation_notes: list[CitationNoteView]
    history_only: bool
    precedent: PrecedentView | None = None


class Block2(BaseModel):
    candidates: list[CandidateView]
    preselected: str | None = None
    held_code: str
    other_preselected: bool
    estimate_caption: str


class VoteLine(BaseModel):
    chosen: bool
    code: str
    countries: str


class Block3(BaseModel):
    votes: list[VoteLine]
    captions: list[str]
    explanation: str | None = None


class PlanView(BaseModel):
    form: str | None = None
    show_cn8_lines: bool
    show_follow: bool
    show_decided: bool
    show_tariff: bool
    caption: str | None = None


class Cn8Line(BaseModel):
    code: str
    label: str


class Cn8RowView(BaseModel):
    code: str
    value: str
    description: str
    confidence: int | None = None
    rationale: str | None = None
    history_only: bool
    precedent: PrecedentView | None = None


class SuggestionView(BaseModel):
    code: str
    confidence: int


class SubdivisionRowView(BaseModel):
    code: str
    value: str
    description: str
    duty: str
    anti_dumping: str
    has_trade_defence: bool
    suggested: bool


class MeasureView(BaseModel):
    sid: int
    measure_type: str
    measure_type_label: str
    geo_area: str
    geo_area_name: str
    additional_code: str | None = None
    duty: str
    regulation_id: str
    regulation_ref: str


class TaricBlock(BaseModel):
    snapshot_date: str | None = None
    origin: str
    rule: str | None = None
    suggestion: SuggestionView | None = None
    suggestion_error: str | None = None
    taric10: str | None = None
    explain_b: list[str] | None = None
    rows: list[SubdivisionRowView]
    measures: dict[str, dict[str, list[MeasureView]]]
    requirements_text: dict[str, str]
    eu_taric_url: dict[str, str]
    ezt_url: str
    ezt_code: str | None = None
    duty_line: str | None = None
    caption: str
    suggested_caption: str | None = None


class Block4(BaseModel):
    origin: str
    plan: PlanView
    cn8_lines: list[Cn8Line] | None = None
    follow: str | None = None
    explain_a: list[str] | None = None
    cn8_rows: list[Cn8RowView] | None = None
    preselected_cn8: str | None = None
    taric: TaricBlock | None = None
    preselected_taric10: str | None = None
    cn8_precedent: PrecedentView | None = None     # feature 039 (contracts/api-additions.md §3): at the TARIC-10 pick
    decided_line: str | None = None
    change_forms: list[str]
    change_note: str | None = None
    offered_levels: list[str]
    note_8_digits: str | None = None


class Actions(BaseModel):
    accept_action: str | None = None
    accept_label: str
    accept_reason: str | None = None
    ask_action: str | None = None
    ask_reason: str | None = None


class Decided(BaseModel):
    """Feature 039 (contracts/api-additions.md §2): the written codes in the store's own form, None while undecided."""

    hs6: str | None = None
    cn8: str | None = None
    taric10: str | None = None


class LineDetail(BaseModel):
    line_no: int
    version_no: int
    decided: Decided
    status: LineRow
    top: Top
    block1: Block1
    block2: Block2
    block3: Block3
    block4: Block4
    actions: Actions


# --------------------------------------------------------------------------- §7 deciding
class DecisionRequest(BaseModel):
    level: Literal["hs6", "cn8", "taric10"]
    code: str


class DecisionResult(BaseModel):
    line_no: int
    level: str
    code: str
    action: str
    chosen_how: str | None = None
    job_id: str | None = None
    job_state: str | None = None
    status: LineRow


class AcceptResult(BaseModel):
    confirmed: int
    action: str
    job_id: str | None = None
    job_state: str | None = None
    status: LineRow


class AcceptAllResult(BaseModel):
    confirmed: int


class AskRequest(BaseModel):
    level: Literal["hs6", "cn8", "taric10"] | None = None


class AskResult(BaseModel):
    line_no: int
    route: str
    question: str | None = None
    status: LineRow


# --------------------------------------------------------------------------- §8 updating
class RecheckRequest(BaseModel):
    description: str


class ReplyRequest(BaseModel):
    text: str


class LineJobStarted(BaseModel):
    job_id: str
    state: str
    line_no: int


class Deleted(BaseModel):
    line_no: int
    deleted_at: str


# --------------------------------------------------------------------------- §3, §9, §10 the shipment and admin
class OriginRequest(BaseModel):
    origin: str


class OriginChanged(BaseModel):
    origin: str
    message: str


class Origins(BaseModel):
    """Feature 039 (contracts/api-additions.md §5): the codes of the Streamlit Origin box, in its order."""

    codes: list[str]


class EmailView(BaseModel):
    lang: str
    subject: str
    body: str
    text: str
    line_nos: list[int]


class RulesRequest(BaseModel):
    threshold: int | None = Field(default=None, ge=THRESHOLD_MIN, le=THRESHOLD_MAX)
    hybrid: bool | None = None


class ShipmentCost(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    cost_usd: float
    cost_eur: float
    calls: int
    lines: int
    seconds: float


class SessionTotals(BaseModel):
    total_tokens: int
    cost_usd: float
    cost_eur: float
    calls: int


class CostView(BaseModel):
    shipment: ShipmentCost | None = None
    session: SessionTotals


class DataView(BaseModel):
    rulings: str
    taric: str
    releases: str | None = None
    model: str
    knowledge_base: str
    snapshot_caption: str
    freshness_warning: str | None = None
    fetch_failures: dict[str, str]


class QualityView(BaseModel):
    rows: list[dict[str, str]]
    captions: list[str]
    empty: str | None = None
    history: str


# --------------------------------------------------------------------------- the chat (feature 040, contracts/api-chat.md)
class MessageRequest(BaseModel):
    text: str = Field(pattern=r"\S")          # not only white space: an empty message fails here, with FastAPI's own 422


class MessageSent(BaseModel):
    kind: str                                 # question, lines or reply, as the message was sorted
    job_id: str | None = None                 # a question's job
    state: str | None = None


class TermsAdded(BaseModel):
    kind: str


class SegmentView(BaseModel):
    style: str                                # "" for plain text, "strong" or "em"
    text: str


class WelcomeView(BaseModel):
    segments: list[SegmentView]


class QuickActionView(BaseModel):
    id: str
    label: str
    hint: str
    button: str


class StatementView(BaseModel):
    title: str
    segments: list[SegmentView]


class BadgeView(BaseModel):
    key: str
    word: str
    colour: str


class CountView(BaseModel):
    label: str
    value: int
    help: str | None = None


class NeedItemView(BaseModel):
    line_no: int
    text: str
    flag: BadgeView | None = None
    ask: str


class NeedsYouView(BaseModel):
    title: str
    items: list[NeedItemView]
    more: str | None = None
    none: str | None = None


class TermsView(BaseModel):
    segments: list[SegmentView]
    columns: list[str]
    rows: list[list[str]]


class CardCandidateView(BaseModel):
    code: str
    label: str
    confidence: int
    extras: list[str]


class LineCardView(BaseModel):
    line_no: int
    text: str
    flag: BadgeView | None = None
    route: BadgeView | None = None
    flag_note: str | None = None
    failed_note: str | None = None
    candidates: list[CardCandidateView]
    no_candidate: str | None = None
    route_note: str


class CardsView(BaseModel):
    folded: bool
    label: str | None = None
    estimate: str
    items: list[LineCardView]


class SourceItemView(BaseModel):
    id: str
    title: str


class SourceGroupView(BaseModel):
    name: str
    items: list[SourceItemView]
    more: str | None = None


class SourcesView(BaseModel):
    label: str
    groups: list[SourceGroupView]


class RetrievalItemView(BaseModel):
    name: str
    qualifier: str | None = None
    text: str


class RetrievalView(BaseModel):
    label: str
    items: list[RetrievalItemView]


class ClerkEntry(BaseModel):
    role: Literal["user"]
    text: str
    file: str | None = None
    pasted: str | None = None                 # the pasted text under a bracketed summary, its first 300 characters


class AgentEntry(BaseModel):
    role: Literal["assistant"]
    kind: str                                 # check, recheck, reply_line, question, terms or pointer
    latest: bool
    label: str | None = None
    steps: list[StepView]
    text: str | None = None
    notes: str | None = None
    error: str | None = None
    counts: list[CountView] | None = None
    needs_you: NeedsYouView | None = None
    terms: TermsView | None = None
    cards: CardsView | None = None
    sources: SourcesView | None = None
    retrieval: RetrievalView | None = None


class ClassifiedView(BaseModel):
    done: int
    of: int
    text: str


class ChatProgressView(BaseModel):
    job_id: str
    state: str
    label: str
    steps: list[StepView]
    classified: ClassifiedView | None = None


class ChatView(BaseModel):
    compact: bool
    welcome: WelcomeView
    quick_actions: list[QuickActionView]
    statement: StatementView
    entries: list[ClerkEntry | AgentEntry]
    progress: ChatProgressView | None = None
    can_send: bool
    reason: str | None = None
