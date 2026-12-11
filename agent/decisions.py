"""The clerk's decisions as rules without a page (feature 035, research R-14, R-15; data-model §7, §8): whether Accept and
Ask shipper are available on a line and what Accept does with a pick, written exactly as the main page's buttons had
it; the levels a line offers a pick at; the step a line still waits for; and the steps a pick starts. On plain values
and the store only: nothing here imports Streamlit or the view, so the page's buttons and the API read one rule.
Constitution Principle I: the store's own refusals (the flagged-line lock, the code checks) stay the store's."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from agent.schemas import LineStatus as CheckStatus

EMPTY_CODE = "type the HS-6 code first, e.g. 8452.90"                # "Other HS-6 code…" with an empty field
NOT_READY = "the line is not ready to accept"                        # Accept on a decided line confirmed nothing
LEVEL_NOT_OFFERED = "the detail offers no {level} choice for this line"   # a level outside `offered_levels` (the API)
PICK_FIRST = "Pick a code first"
ACCEPTED = "Accepted; pick another code to change it"
ASK_FAILED = "The check failed: re-check the line first"
ASK_ALREADY = "This line asks the shipper already"


def malformed_code(code: str) -> str:
    """The page's refusal of a typed code that is not of the form 8452.90."""
    return f"{code!r} is not an HS-6 code; type it as 8452.90"


@dataclass(frozen=True)
class Availability:
    """What the two buttons of the open line do (data-model §8)."""

    accept_action: str | None      # "decide_hs6" | "confirm_cn8" | "confirm_taric10" | "accept_ready" | None
    accept_label: str              # "Accept" or "Accepted"
    accept_reason: str | None      # why Accept is unavailable
    ask_action: str | None         # "ask_shipper" | "ask_for_taric" | None
    ask_reason: str | None         # why Ask shipper is unavailable


def availability(colour: str, kind: str | None, accepted: bool, lock_reason: str | None, *, code: str | None,
                 decided_hs6: str | None, form: str | None, picked: str | None, decided_cn8: str | None,
                 decided_taric10: str | None, has_taric_view: bool, level: str | None = None,
                 offered_levels: tuple[str, ...] = ()) -> Availability:
    """The rule of the page's `_accept` and `_ask`, in their order: a red line is locked with its reason; a requested
    level the line does not offer is refused (the API's check; the page shows offered levels only); another HS-6 is
    decided first, an empty code included (the caller then refuses it with EMPTY_CODE); on the line's own HS-6 the open
    pick is confirmed, unless it is the decided code on a decided line; a decided line with no new pick is accepted as
    it is, or refused when it is Accepted already; otherwise a code is asked for first. Ask shipper is refused on a failed
    check and on a red line, asks for the subdivision in the TARIC-10 form with a view, else asks the plain question."""
    not_offered = level is not None and level not in offered_levels
    if colour == "red":
        accept: tuple[str | None, str, str | None] = (None, "Accept", lock_reason)
    elif not_offered:
        accept = (None, "Accept", LEVEL_NOT_OFFERED.format(level=level))
    elif code != decided_hs6:
        accept = ("decide_hs6", "Accept", None)
    elif form == "cn8" and picked and not (kind == "a_change" and picked == decided_cn8):
        accept = ("confirm_cn8", "Accept", None)
    elif form == "taric10" and picked and not (kind == "a_change" and picked == decided_taric10):
        accept = ("confirm_taric10", "Accept", None)
    elif kind == "a_change" and not accepted:
        accept = ("accept_ready", "Accept", None)
    elif kind == "a_change":
        accept = (None, "Accepted", ACCEPTED)
    else:
        accept = (None, "Accept", PICK_FIRST)
    if kind == "c_failed":
        ask: tuple[str | None, str | None] = (None, ASK_FAILED)
    elif colour == "red":
        ask = (None, ASK_ALREADY)
    elif not_offered:
        ask = (None, LEVEL_NOT_OFFERED.format(level=level))
    elif form == "taric10" and has_taric_view:
        ask = ("ask_for_taric", None)
    else:
        ask = ("ask_shipper", None)
    return Availability(*accept, *ask)


def offered_levels(colour: str, kind: str | None, form: str | None, change_forms: list[str]) -> tuple[str, ...]:
    """The levels a line offers a pick at (data-model §8): none on a red line; the HS-6 on every other line (block 2 is
    open); the CN-8 when block 4's form is the CN-8 pick or, on a decided line only, when "Change the code at" offers
    "CN-8"; the TARIC-10 likewise. `change_forms` is the view's `change_forms`, read for kind a_change alone: a kind-b
    line has a decided HS-6 with several CN-8 lines and shows no CN-8 form."""
    if colour == "red":
        return ()
    levels = ["hs6"]
    changing = kind == "a_change"
    if form == "cn8" or (changing and "CN-8" in change_forms):
        levels.append("cn8")
    if form == "taric10" or (changing and "TARIC-10" in change_forms):
        levels.append("taric10")
    return tuple(levels)


# --------------------------------------------------------------------------- the next step and the steps after a pick
def _taric_step_missing(store: Any, line: Any, hs6: str | None) -> bool:
    """A CN-8 chosen under the decided HS-6 with no TARIC outcome for the shipment's origin: the same stored fields
    the TARIC tool's own test reads."""
    c, t = line.current.cn8, line.current.taric
    if c is None or not c.cn8 or c.question or c.error or hs6 is None or c.hs6 != hs6:
        return False
    return t is None or t.origin != store.shipment.taric_origin


def next_step(store: Any, line: Any) -> str | None:
    """The step a line still waits for, or None (from ui/view.py; the view keeps the name)."""
    v = line.current
    if v.status == CheckStatus.pending:
        return "stop-word check" if v.flag is None else "HS-6 step"
    hs6 = store.decided_code(line)[0]
    c = v.cn8
    if hs6 and (c is None or c.hs6 != hs6):
        return "CN-8 step"
    if _taric_step_missing(store, line, hs6):
        return "TARIC step"
    return None


def steps_after_pick(store: Any, line: Any, level: str) -> tuple[str, bool] | None:
    """The background steps a pick starts (from the page's `_decide_hs6` and `_confirm_cn8`): the CN-8 and TARIC steps
    after an HS-6 decision; the TARIC step alone after a CN-8 confirmation when it is the line's next step; nothing
    after a TARIC-10. `("finer_codes", taric_only)`, the job's kind and switch."""
    if level == "hs6":
        return "finer_codes", False
    if level == "cn8" and next_step(store, line) == "TARIC step":
        return "finer_codes", True
    return None
