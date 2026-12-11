"""Pydantic models for every boundary: line store entities, tool I/O and model-output schemas.

Field names and constraints follow specs/001-packing-list-check/data-model.md and, for CN-8 and TARIC-10,
specs/004-cn8-taric-classification/data-model.md.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Annotated, Any, ClassVar, Literal

from pydantic import BaseModel, Field, StringConstraints, computed_field, field_validator, model_validator

from agent.config import AUTO_ACCEPT_FLOOR_MAX, DEFAULT_AUTO_ACCEPT_FLOOR, HS6_VOTE_K, WORDING_MAX_TOKENS

CODE_PATTERN = r"^\d{4}\.\d{2}$"
CODE_RE = re.compile(CODE_PATTERN)
CN8_PATTERN = r"^\d{8}$"           # feature 004: CN 2026 eight-digit line
TARIC10_PATTERN = r"^\d{10}$"      # feature 004: TARIC subdivision
ORIGIN_PATTERN = r"^[A-Z]{2}$"     # feature 004: TARIC geographical area of the goods' origin
Cn8Code = Annotated[str, StringConstraints(pattern=CN8_PATTERN)]
Taric10Code = Annotated[str, StringConstraints(pattern=TARIC10_PATTERN)]


def now() -> datetime:
    return datetime.now(timezone.utc)


# --------------------------------------------------------------------------- enums
class FlagKind(str, Enum):
    ok = "ok"
    vague = "vague"
    stop_word = "stop_word"


class RuleSource(str, Enum):
    firm_stop_words = "firm_stop_words"
    ics2_unacceptable = "ics2_unacceptable"
    ics2_stop_words = "ics2_stop_words"
    generic_product_nouns = "generic_product_nouns"   # feature 026: a line that is only a listed product noun
    judgement = "judgement"


class Route(str, Enum):
    auto_accept = "auto_accept"
    review = "review"
    ask_shipper = "ask_shipper"


class DecisionRoute(str, Enum):
    accepted = "accepted"
    review = "review"
    ask_shipper = "ask_shipper"


class ChosenHow(str, Enum):
    auto = "auto"
    top = "top"
    other_candidate = "other_candidate"
    typed = "typed"


class LineStatus(str, Enum):
    pending = "pending"
    checked = "checked"
    failed = "failed"


class CreatedBy(str, Enum):
    file = "file"
    paste = "paste"
    sample = "sample"
    shipper_reply = "shipper_reply"
    clerk = "clerk"                    # feature 005: the clerk's edit of the description


class Actor(str, Enum):
    routing_rule = "routing_rule"
    threshold_change = "threshold_change"
    clerk = "clerk"
    shipper_reply = "shipper_reply"
    system = "system"


class ChangeKind(str, Enum):
    route_computed = "route_computed"
    threshold_recomputed = "threshold_recomputed"
    clerk_decision = "clerk_decision"
    code_decided = "code_decided"
    reply_applied = "reply_applied"
    version_added = "version_added"
    line_failed = "line_failed"
    line_deleted = "line_deleted"                # feature 035 (data-model §4): the clerk deleted the line
    cn8_written = "cn8_written"                  # feature 004 (data-model §5)
    cn8_question = "cn8_question"
    cn8_pending = "cn8_pending"                  # the rule leaves the CN-8 to the clerk (T055 closed this audit gap)
    taric_written = "taric_written"
    taric_pending = "taric_pending"
    taric_question = "taric_question"
    taric_not_available = "taric_not_available"


class WrittenBy(str, Enum):
    rule = "rule"
    clerk = "clerk"


class TaricRule(str, Enum):
    auto_completed = "auto_completed"
    choose = "choose"
    trade_defence = "trade_defence"
    not_available = "not_available"
    not_loaded = "not_loaded"


class SourceKind(str, Enum):
    nomenclature = "nomenclature"
    bti = "bti"
    ics2_rule = "ics2_rule"
    firm_rule = "firm_rule"
    generic_rule = "generic_rule"   # feature 026: the generic product nouns list
    shipper_history = "shipper_history"


class RetrievalMode(str, Enum):
    hybrid = "hybrid"
    vector_only = "vector_only"


# --------------------------------------------------------------------------- value objects
class Money(BaseModel):
    amount: Decimal
    currency: str = "USD"


class ShipperRef(BaseModel):
    name: str = "New shipper"
    known: bool = False
    past_shipment_count: int = 0


class SourceFile(BaseModel):
    name: str
    size_bytes: int
    kind: str


class Usage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    cost_usd: float = 0.0
    cost_eur: float = 0.0
    calls: int = 0

    def add(self, other: "Usage") -> None:
        self.prompt_tokens += other.prompt_tokens
        self.completion_tokens += other.completion_tokens
        self.total_tokens += other.total_tokens
        self.cost_usd += other.cost_usd
        self.cost_eur += other.cost_eur
        self.calls += other.calls


class Precedent(BaseModel):
    reference: str
    member_state: str = ""
    code: str = ""
    description: str = ""
    reasoning: str = ""
    valid_from: date | None = None
    valid_to: date | None = None
    url: str | None = None
    language: str = ""


class Source(BaseModel):
    id: str
    kind: SourceKind
    title: str
    excerpt: str = ""


class CitationNote(BaseModel):
    """Feature 014a (data-model §5): a ruling a candidate's reasoning cites that does not support it: one retrieved for
    the line in that run whose stored HS-6 is not the candidate's code, or a reference not retrieved in that run. Written
    by code after the reasoning; never a routing input, never exported."""

    reference: str                                                    # as stored, or as written when the store lacks it
    kind: Literal["other_code", "not_retrieved"]
    ruling_hs6: str | None = Field(default=None, pattern=CODE_PATTERN)   # the stored HS-6, for "other_code"


class Candidate(BaseModel):
    code: str = Field(pattern=CODE_PATTERN)
    subheading_text: str = ""
    confidence: int = Field(ge=0, le=100, strict=True)
    rationale: str = ""
    history_only: bool = False
    source_ids: list[str] = Field(default_factory=list)
    precedent: Precedent | None = None
    cn8: str | None = Field(default=None, pattern=CN8_PATTERN)              # feature 004: only on the decided HS-6 candidate
    taric10: str | None = Field(default=None, pattern=TARIC10_PATTERN)      # feature 004: the highlighted subdivision
    citation_notes: list[CitationNote] = Field(default_factory=list)       # feature 014a: in the order the references occur

    @computed_field  # type: ignore[misc]
    @property
    def chapter(self) -> str:
        return self.code[:2]


class Flag(BaseModel):
    kind: FlagKind
    rule_source: RuleSource | None = None
    matched_term: str | None = None
    reason: str = ""
    ask_for: list[str] = Field(default_factory=list)
    pure_stop_word: bool = False
    source_doc: str | None = None


class Extracted(BaseModel):
    material: str = ""
    part_name: str = ""
    use: str = ""


class RetrievalTrace(BaseModel):
    original: str = ""
    queries: list[str] = Field(default_factory=list)
    chapter_filter: list[str] | None = None
    filter_reason: str = ""
    bm25_hits: int = 0
    vector_hits: int = 0
    fused: int = 0
    sent_to_model: int = 0
    history_chunks: int = 0
    precedent_chunks: int = 0                                  # chunks added because a BTI ruling pointed at their code
    precedent_codes: list[str] = Field(default_factory=list)   # codes proposed by matching rulings (≤ 3)
    mode: RetrievalMode = RetrievalMode.hybrid
    expansion: bool = False                                    # feature 009: CARGOLINT_QUERY_EXPANSION for this line
    customs_wording: str | None = None                         # feature 014a: the rewrite the rulings were also searched with


class CustomsWording(BaseModel):
    """Feature 014a (data-model §6): the line rewritten into customs wording in the store's main language, searched by
    the HS-6 step's ruling searches beside the raw text; shown in block 1, never exported."""

    text: str
    language: str                                              # the store's main language when the call was made
    glossary_terms: list[str] = Field(default_factory=list)    # the reviewed glossary terms applied, in glossary order


class Decision(BaseModel):
    route: DecisionRoute
    decided_code: str | None = Field(default=None, pattern=CODE_PATTERN)
    decided_cn8: str | None = Field(default=None, pattern=CN8_PATTERN)          # feature 004: set by the clerk's confirmation
    decided_taric10: str | None = Field(default=None, pattern=TARIC10_PATTERN)  # feature 004: set by the clerk's confirmation
    chosen_how: ChosenHow | None = None
    by: Literal["clerk"] = "clerk"
    at: datetime = Field(default_factory=now)

    @model_validator(mode="after")
    def _accepted_needs_code(self) -> "Decision":
        if self.route == DecisionRoute.accepted and not self.decided_code:
            raise ValueError("an accepted decision needs a decided_code")
        return self


class Cn8Gate(str, Enum):
    """Feature 006, constitution 1.4.0: the rule that decided whether a CN-8 was written."""

    single_line = "single_line"                 # the only CN-8 line under the HS-6
    vote_agrees = "vote_agrees"                 # the nearest rulings' majority, at or above the share
    vote_disagrees = "vote_disagrees"           # the majority is another CN-8
    vote_tie = "vote_tie"                       # no majority
    vote_share_low = "vote_share_low"           # the model's CN-8 leads, below the share
    precedent_conflict = "precedent_conflict"   # the cited ruling sits at another CN-8
    no_rulings = "no_rulings"                   # no eligible ruling: the model estimate against the threshold


class Hs6Gate(str, Enum):
    """Feature 006: the rule that decided whether an HS-6 is auto-accepted, as Cn8Gate for the CN-8."""

    vote_agrees = "vote_agrees"                 # the nearest rulings' majority is the model's top HS-6, at or above the share
    vote_disagrees = "vote_disagrees"           # the majority is another HS-6
    vote_tie = "vote_tie"                       # no majority
    vote_share_low = "vote_share_low"           # the model's top HS-6 leads, below the share
    no_rulings = "no_rulings"                   # no eligible ruling at or above the similarity floor: the model estimate
                                                # against the threshold
    vote_override = "vote_override"             # feature 008: the majority is the model's candidate 2 or 3 with at least the
                                                # shipment's hs6_override_min rulings; that candidate is decided
    scoped_veto = "scoped_veto"                 # feature 014a (rule (a), 2026-11-19): the gate passed, but the vote of the
                                                # candidates' chapters has voters and does not agree on the decided code
    below_floor = "below_floor"                 # feature 026 (constitution 1.12.0): the vote or the override passed, but
                                                # the decided candidate's confidence is below the shipment's floor


class Hs6Vote(BaseModel):
    """Feature 006: the vote of the nearest eligible EBTI rulings on a line's HS-6, each ruling counted once."""

    majority: str | None = Field(default=None, pattern=CODE_PATTERN)   # the HS-6 most of them sit at; None on a tie
    majority_share: float = Field(ge=0, le=1)                         # its rulings over the rulings that voted
    competing: list[tuple[str, list[str]]] = Field(default_factory=list)   # every HS-6 with a vote and the issuing
                                                                           # country of each ruling, most first
    model_is_majority: bool = False                                   # the model's top HS-6 is the majority
    agrees: bool = False                                              # ... and its share is at least the vote share
    candidate: int | None = None                                      # the majority is the model's candidate 2 or 3


class RulingScope(BaseModel):
    """Feature 014a (data-model §4): the chapters the second HS-6 vote searched (rule (a)), those of the model's
    validated candidates, and those of them that held no ruling in the store when the HS-6 step ran."""

    chapters: list[str] = Field(default_factory=list)      # two digits each, sorted, one to three
    not_indexed: list[str] = Field(default_factory=list)   # the chapters above with no ruling in the store


class VoteCode(BaseModel):
    """Feature 006: one CN-8 among the nearest eligible rulings and the issuing country of each ruling at it."""

    cn8: str = Field(pattern=CN8_PATTERN)
    countries: list[str] = Field(default_factory=list)          # nearest first, one per ruling


class Cn8Choice(BaseModel):
    """Feature 004 data-model §3: the CN-8 step's result for one line version."""

    hs6: str = Field(pattern=CODE_PATTERN)                      # the decided HS-6 it was chosen under
    options: list[tuple[Cn8Code, str]] = Field(default_factory=list)   # (cn8, label path) in code order
    cn8: str | None = Field(default=None, pattern=CN8_PATTERN)  # null when the deciding attribute is missing or the step failed
    confidence: int = Field(default=0, ge=0, le=100)            # the model estimate; no routing input (constitution 1.4.0)
    evidence: str = ""
    evidence_rule: str | None = None                            # feature 006: "exact" or "fuzzy", the check that accepted it
    rationale: str = ""
    deciding_attribute: str = ""
    question: str | None = None                                 # "Ask the shipper for: <attribute>"; a routing input
    precedent: Precedent | None = None
    written_by: WrittenBy | None = None                         # null while it is a suggestion
    error: str | None = None                                    # the step failed; the line routes to review
    majority_cn8: str | None = Field(default=None, pattern=CN8_PATTERN)   # feature 006: the nearest rulings' majority
    majority_share: float | None = Field(default=None, ge=0, le=1)       # its share of the rulings that voted
    competing: list[VoteCode] = Field(default_factory=list)     # every CN-8 among them, most rulings first
    gate_reason: Cn8Gate | None = None                          # the rule that decided whether it was written


class TaricSuggestion(BaseModel):
    code: str = Field(pattern=TARIC10_PATTERN)
    confidence: int = Field(ge=0, le=100)


class TaricOutcome(BaseModel):
    """Feature 004 data-model §4: the TARIC step's result for one line version and origin. Measures are not stored."""

    origin: str = Field(pattern=ORIGIN_PATTERN)
    snapshot_date: date | None = None
    rule: TaricRule
    subdivisions: list[Taric10Code] = Field(default_factory=list)
    trade_defence: list[Taric10Code] = Field(default_factory=list)
    trade_defence_types: list[str] = Field(default_factory=list)   # the confirm types found (551-555, 570), for the audit note
    suggestion: TaricSuggestion | None = None                   # several subdivisions only; never written
    suggestion_error: str | None = None                         # the suggestion call failed; nothing else changes
    taric10: str | None = Field(default=None, pattern=TARIC10_PATTERN)
    written_by: WrittenBy | None = None
    question: str | None = None                                 # what the clerk asked the shipper instead of confirming


class LineVersion(BaseModel):
    version_no: int = 1
    created_at: datetime = Field(default_factory=now)
    created_by: CreatedBy = CreatedBy.file
    text_zh: str = ""
    text_en: str = ""
    truncated: bool = False
    unreadable: bool = False
    reply_text: str | None = None
    extracted: Extracted | None = None
    flag: Flag | None = None
    candidates: list[Candidate] = Field(default_factory=list)
    no_valid_candidate: bool = False
    precedents_checked: bool = False
    retrieval_trace: RetrievalTrace | None = None
    sources: list[Source] = Field(default_factory=list)
    status: LineStatus = LineStatus.pending
    error_reason: str | None = None
    computed_route: Route = Route.review
    route_reason: str = ""
    decision: Decision | None = None
    contradiction_note: str | None = None
    cn8: Cn8Choice | None = None              # feature 004: the CN-8 step's result
    taric: TaricOutcome | None = None         # feature 004: the TARIC step's result for the shipment's origin
    hs6_vote: Hs6Vote | None = None           # feature 006: the nearest rulings' vote on the HS-6; None when none voted
    hs6_scoped_vote: Hs6Vote | None = None    # feature 014a (rule (a)): the vote of the candidates' chapters, which can
                                              # only send the line to review; None when none voted
    hs6_gate: Hs6Gate | None = None           # feature 006: the rule that decided the HS-6 auto-accept, set with the route
    ruling_scope: RulingScope | None = None   # feature 014a: the chapters the second vote searched; None without a valid
                                              # candidate (no vote) or when the step failed
    customs_wording: CustomsWording | None = None   # feature 014a: None when the switch was off or the store has no
                                                    # main language

    @property
    def top_confidence(self) -> int | None:
        return self.candidates[0].confidence if self.candidates else None

    @property
    def top_code(self) -> str | None:
        return self.candidates[0].code if self.candidates else None

    @property
    def display_text(self) -> str:
        parts = [t for t in (self.text_zh, self.text_en) if t]
        return " / ".join(parts)


class Line(BaseModel):
    line_no: int = Field(ge=1)
    source_ref: str = ""
    qty: str | None = None
    weight_kg: float | None = None
    volume_cbm: float | None = None
    value: Money | None = None
    versions: list[LineVersion] = Field(default_factory=list)
    deleted_at: datetime | None = None   # feature 035: set once by the clerk's deletion, never cleared; the line
                                         # stays in the shipment and the audit, out of the store's lists

    @property
    def current(self) -> LineVersion:
        return self.versions[-1]

    @property
    def ever_flagged(self) -> bool:
        return any(v.flag is not None and v.flag.kind != FlagKind.ok for v in self.versions)


class CheckStep(BaseModel):
    tool: str
    summary: str = ""
    started_at: datetime = Field(default_factory=now)
    elapsed_s: float = 0.0
    ok: bool = True
    run_by: Literal["agent", "app"] = "agent"


class CheckRun(BaseModel):
    id: str
    started_at: datetime = Field(default_factory=now)
    elapsed_s: float = 0.0
    line_count: int = 0
    steps: list[CheckStep] = Field(default_factory=list)
    tool_calls: int = 0


class DecisionRecord(BaseModel):
    at: datetime = Field(default_factory=now)
    line_no: int
    version_no: int
    change: ChangeKind
    previous: str | None = None
    new: str | None = None
    actor: Actor
    note: str | None = None


class Shipment(BaseModel):
    id: str
    reference: str = ""
    shipper: ShipperRef = Field(default_factory=ShipperRef)
    filing_type: Literal["ics2_house_ens"] = "ics2_house_ens"
    threshold: int = Field(default=85, ge=60, le=99)
    ask_floor: int = Field(default=50, ge=0, le=100)
    hybrid_search: bool = True
    hs6_override_min: int | None = Field(default=None, ge=1)   # feature 008: None, the switch is off. Otherwise the agreeing
                                                               # rulings the override needs, 1 to HS6_VOTE_K
    auto_accept_floor: int = Field(default=DEFAULT_AUTO_ACCEPT_FLOOR, ge=0, le=AUTO_ACCEPT_FLOOR_MAX)   # feature 026:
                                                               # the confidence floor of the vote's and the override's
                                                               # auto-accepts
    taric_origin: str = Field(default="CN", pattern=ORIGIN_PATTERN)   # feature 004: the goods' origin for TARIC (not `origin`)
    source: SourceFile | None = None
    origin: str | None = None
    destination: str | None = None
    mode: str | None = None
    created_at: datetime = Field(default_factory=now)
    usage: Usage = Field(default_factory=Usage)
    lines: list[Line] = Field(default_factory=list)
    audit: list[DecisionRecord] = Field(default_factory=list)
    check_runs: list[CheckRun] = Field(default_factory=list)

    @field_validator("taric_origin", mode="before")
    @classmethod
    def _upper_origin(cls, v: Any) -> Any:
        return v.strip().upper() if isinstance(v, str) else v

    @field_validator("hs6_override_min")
    @classmethod
    def _at_most_the_voters(cls, v: int | None) -> int | None:
        if v is not None and v > HS6_VOTE_K:
            raise ValueError(f"hs6_override_min must be at most HS6_VOTE_K ({HS6_VOTE_K}), got {v}")
        return v


# --------------------------------------------------------------------------- knowledge base records
class NomenclatureChunk(BaseModel):
    id: str
    text: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    ranks: dict[str, int] = Field(default_factory=dict)

    @property
    def code(self) -> str:
        return self.metadata.get("subheading", self.id.split(":", 1)[-1])


class RuleEntry(BaseModel):
    term: str
    lang: str = "en"
    acceptable_example: str | None = None
    category: str | None = None
    implementation_date: str | None = None


class RuleList(BaseModel):
    list: str
    source_doc: str = ""
    source_date: str = ""
    note: str | None = None
    entries: list[RuleEntry] = Field(default_factory=list)


class Alias(BaseModel):
    alias: str
    lang: str
    term: str


class PastShipment(BaseModel):
    reference: str
    date: str
    codes: list[str] = Field(default_factory=list)


class ShipperProfile(BaseModel):
    name: str
    aliases: list[str] = Field(default_factory=list)
    past_shipments: list[PastShipment] = Field(default_factory=list)

    @property
    def history_codes(self) -> list[str]:
        seen: list[str] = []
        for s in self.past_shipments:
            for c in s.codes:
                if c not in seen:
                    seen.append(c)
        return seen


# --------------------------------------------------------------------------- tool I/O
class ParsedLine(BaseModel):
    line_no: int = 0
    text_zh: str = ""
    text_en: str = ""
    qty: str | None = None
    weight_kg: float | None = None
    volume_cbm: float | None = None
    value: Money | None = None
    source_ref: str = ""
    truncated: bool = False
    unreadable: bool = False


class ParsePackingListOutput(BaseModel):
    lines: list[ParsedLine] = Field(default_factory=list)
    sheet: str | None = None
    header_row: int | None = None
    skipped_rows: int = 0
    shipper_name_detected: str | None = None
    meta: dict[str, str | None] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)


class DescriptionCheck(BaseModel):
    line_no: int
    flag: Flag | None = None
    status: LineStatus = LineStatus.checked
    error_reason: str | None = None


class Classification(BaseModel):
    line_no: int
    candidates: list[Candidate] = Field(default_factory=list)
    no_valid_candidate: bool = False
    retrieval_trace: RetrievalTrace | None = None
    sources: list[Source] = Field(default_factory=list)
    status: LineStatus = LineStatus.checked
    error_reason: str | None = None
    hs6_vote: Hs6Vote | None = None           # feature 006: the nearest rulings' vote on the top HS-6, over every chapter
    hs6_scoped_vote: Hs6Vote | None = None    # feature 014a (rule (a)): the vote of the candidates' chapters (a veto)
    ruling_scope: RulingScope | None = None   # feature 014a: the chapters the second vote searched, and those not indexed
    customs_wording: CustomsWording | None = None   # feature 014a: the rewrite the rulings were also searched with


class LookupPrecedentOutput(BaseModel):
    by_code: dict[str, list[Precedent]] = Field(default_factory=dict)
    none_found: list[str] = Field(default_factory=list)


class ApplyReplyOutput(BaseModel):
    needs_line: bool = False
    target_line_no: int | None = None
    applied_to_selected: bool = False
    new_version_no: int | None = None
    extracted: Extracted | None = None
    contradiction_note: str | None = None


class Cn8Line(BaseModel):
    """One line given to the CN-8 step (feature 004, contracts/tools.md §1.6)."""

    line_no: int
    text_zh: str = ""
    text_en: str = ""
    extracted: Extracted | None = None
    hs6: str = Field(pattern=CODE_PATTERN)


class Cn8Input(BaseModel):
    lines: list[Cn8Line] = Field(default_factory=list)
    as_of: date
    threshold: int = Field(ge=60, le=99)


class Cn8Result(BaseModel):
    line_no: int
    choice: Cn8Choice
    status: Literal["checked", "failed"] = "checked"
    error_reason: str | None = None


class TaricLine(BaseModel):
    """One line given to the TARIC step (feature 004, contracts/tools.md §1.7)."""

    line_no: int
    text_zh: str = ""
    text_en: str = ""
    cn8: str = Field(pattern=CN8_PATTERN)
    cn8_written: bool = False


class TaricInput(BaseModel):
    lines: list[TaricLine] = Field(default_factory=list)
    origin: str = Field(pattern=ORIGIN_PATTERN)


class TaricResult(BaseModel):
    """Never a failure: the TARIC step absorbs suggestion-call failures (contracts/tools.md §1.7, step 3)."""

    line_no: int
    outcome: TaricOutcome


# --------------------------------------------------------------------------- model-output schemas
class JudgementOut(BaseModel):
    vague: bool
    missing: list[Literal["material", "product_name", "use"]] = Field(default_factory=list)
    reason: str = ""


class ExpandOut(BaseModel):
    queries: list[str] = Field(min_length=1, max_length=5)
    hyde: str | None = None


class WordingOut(BaseModel):
    """Feature 014a: the customs-wording rewrite, one sentence of 1 to WORDING_MAX_CHARS (300) characters after
    stripping."""

    # The docstring above is the response schema's description the model reads, kept as the evaluated switch-on
    # after-runs sent it (review round 2, N3). The 300 characters are checked after the recorded call
    # (rag/translate.customs_wording), not in this schema, so the SDK's own parse never refuses an over-long answer
    # uncounted (review round 1, finding 2); the call's output is capped at `max_output_tokens`.
    max_output_tokens: ClassVar[int] = WORDING_MAX_TOKENS     # read by OpenRouterRawClient: the only capped call
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class RankCandidate(BaseModel):
    code: str = Field(pattern=CODE_PATTERN)
    confidence: int = Field(ge=0, le=100, strict=True)
    rationale: str = Field(min_length=1)
    history_only: bool = False


class RankOut(BaseModel):
    candidates: list[RankCandidate] = Field(default_factory=list, max_length=3)


class ExtractOut(BaseModel):
    material: str = ""
    part_name: str = ""
    use: str = ""


class Cn8Out(BaseModel):
    """The CN-8 judgement (feature 004, research R-03). Checked in code before use; never trusted as is."""

    cn8: str | None = Field(default=None, pattern=CN8_PATTERN)
    confidence: int = Field(ge=0, le=100, strict=True)
    deciding_attribute: str = ""
    attribute_visible: bool
    evidence: str = ""
    rationale: str = ""
    precedent: str | None = None


class SubdivisionOut(BaseModel):
    """The suggestion among several TARIC subdivisions (feature 004, research R-06). Never written."""

    code: str | None = Field(default=None, pattern=TARIC10_PATTERN)
    confidence: int = Field(ge=0, le=100, strict=True)
    attribute_visible: bool
    rationale: str = ""
