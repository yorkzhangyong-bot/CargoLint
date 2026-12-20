"""Cases of the Streamlit chat that its frozen snapshot never reaches (feature 040; spec FR-002, SC-002; the code review
of round 1, finding 3; the author's answer 3A of 2026-12-20).

tests/ui/test_chat_page.py drives one script through the pages' own controls and compares the chat with a snapshot
taken before the chat's rules moved. That script meets no failed line, no shipment in which no line needs the clerk, no
accepted line and no customs wording, so the snapshot does not hold how the page draws them. Here each state is built
with the page harness (`h.store_with`), a record in the form the page stores for a finished job (`ui/runner.py`) is put
into the conversation by hand, as that test writes the record no page control can make, and the Admin page is opened on
"Ask the agent" as that test opens it.

The assertions read the page's own elements (Markdown texts, captions, expanders) and name no module of the chat, so
this file runs unchanged on the page as it was before the move: it was run once on a copy of the tree at bde0bf9, the
commit before the move, and passes there as it passes here.

The review also named the "…" badge. The page cannot draw it: a line's flag badge is "Failed" for a failed line, else
the badge of its flag's kind (OK, Vague, Stop-word), else "OK", so the badge table's entry "pending" → "…" is never
chosen, before the move and after it. The last test pins that (the author's answer A of 2026-12-20): with every line
state of the harness drawn, no "…" badge shows, and a line that is not checked yet shows "OK"."""
from __future__ import annotations

import copy
import re
from typing import Any

import pytest

from tests.ui import harness as h

pytestmark = pytest.mark.integration

FEATURE = "040"
SECTION = "Ask the agent"
FAILURE = "TimeoutError: the model did not answer"                # the harness's failed line
FLASK = "不锈钢保温杯 500ml / Stainless steel vacuum flask, 500 ml"    # the harness's ready and accepted lines
LAMP = "LED台灯 USB供电 / LED desk lamp, USB powered"                # the harness's line in review
WORDING = "LED_*Schreibtisch*_[leuchte] `x`"                      # a customs wording with Markdown's characters
ESCAPED = "LED\\_\\*Schreibtisch\\*\\_\\[leuchte\\] \\`x\\`"
COUNTS = {"auto_accept": 1, "review": 1, "ask_shipper": 0, "cn8_to_confirm": 0, "taric_to_confirm": 0}


@pytest.fixture(scope="module")
def kb():
    return h.make_kb()


def record(**more: Any) -> dict:
    """A finished job's record as the page stores it (`ui/runner.py`); `more` sets what the case needs."""
    entry = {"role": "assistant", "content": "All lines checked.", "agent_text": "All lines checked.",
             "label": "2 lines checked · 5 tools · 9 s", "steps": ["✓ **check_description** — 2 lines → 0 vague · 0.2 s"],
             "line_nos": None, "counts": None, "is_check": True, "kind": "check", "error": False}
    entry.update(more)
    return entry


def typed(*line_nos: int) -> dict:
    """The clerk's entry of a typed check, as the page stores it."""
    return {"role": "user", "content": f"[{len(line_nos)} descriptions added as lines {line_nos[0]}–{line_nos[-1]}]",
            "raw": "typed"}


def chat(store: Any, kb: Any, conversation: list[dict]) -> Any:
    """The Admin page on "Ask the agent" with this conversation, opened as tests/ui/test_chat_page.py opens it."""
    at = h.app(store, kb, page="admin")
    at.session_state["chat"] = copy.deepcopy(conversation)
    at.run()
    at.segmented_control(key="admin_section").set_value(SECTION).run()
    assert not at.exception, [e.value for e in at.exception]
    return at


def markdowns(at: Any) -> list[str]:
    return [m.value for m in at.markdown]


def captions(at: Any) -> list[str]:
    return [c.value for c in at.caption]


# FR-002, SC-002
def test_a_failed_lines_card_says_why_its_check_failed(kb):
    store, nos = h.store_with("failed", "review", kb=kb)
    failed, review = nos["failed"], nos["review"]
    at = chat(store, kb, [typed(failed, review), record(line_nos=[failed, review], counts=COUNTS)])
    drawn, small = markdowns(at), captions(at)
    # the card: the line, its two badges, why the check failed, and the route's reason; no candidate's bar
    assert f"**Line {failed}** · Wooden chopsticks  :red-badge[Failed] :orange-badge[Review]" in drawn
    assert f"Check failed: {FAILURE}" in small
    assert "Human review — check failed — needs a human look" in small
    assert small.index(f"Check failed: {FAILURE}") < small.index("Human review — check failed — needs a human look")
    assert [bar.proto.text.split(" ")[0] for bar in at.get("progress")] == ["`9405.21`", "`8543.70`", "`9403.60`"]   # the other line's
    # the line among those that need the clerk, with the failure as what to do about it
    assert "**Lines that need you**" in drawn
    assert f"- **{failed}** Wooden chopsticks :red-badge[Failed] → {FAILURE}" in drawn
    # the other line's card carries no failure
    assert f"**Line {review}** · {LAMP}  :gray-badge[OK] :orange-badge[Review]" in drawn
    assert small.count(f"Check failed: {FAILURE}") == 1


# FR-002, SC-002
def test_a_shipment_in_which_no_line_needs_the_clerk_shows_that_caption_alone(kb):
    store, nos = h.store_with("ready", "accepted", kb=kb)
    at = chat(store, kb, [typed(nos["ready"], nos["accepted"]), record(line_nos=[nos["ready"], nos["accepted"]], counts=COUNTS)])
    drawn, small = markdowns(at), captions(at)
    assert "No line needs you — all auto-accepted." in small
    assert "**Lines that need you**" not in drawn
    assert [m for m in drawn if m.startswith("- **")] == []        # no item of the list
    # on an older record the list is not drawn at all, so its caption is not either
    older = chat(store, kb, [record(line_nos=[nos["ready"]], counts=COUNTS), {"role": "assistant", "content": "later"}])
    assert "No line needs you — all auto-accepted." not in captions(older)


# FR-002, SC-002
def test_the_accepted_and_the_failed_badge(kb):
    store, nos = h.store_with("failed", "ready", "accepted", kb=kb)
    order = [nos["failed"], nos["ready"], nos["accepted"]]
    at = chat(store, kb, [typed(*order), record(line_nos=order, counts=COUNTS)])
    drawn, small = markdowns(at), captions(at)
    cards = [m for m in drawn if m.startswith("**Line ")]
    assert cards == [f"**Line {nos['failed']}** · Wooden chopsticks  :red-badge[Failed] :orange-badge[Review]",
                     f"**Line {nos['ready']}** · {FLASK}  :gray-badge[OK] :green-badge[Auto-accept]",
                     f"**Line {nos['accepted']}** · {FLASK}  :gray-badge[OK] :green-badge[Accepted]"]
    assert "Accepted — confidence 95 at or above the auto-accept floor 95" in small
    assert "Auto-accept — confidence 95 at or above the auto-accept floor 95" in small
    # an accepted line needs nothing more; the failed one does
    assert [m for m in drawn if m.startswith("- **")] == [f"- **{nos['failed']}** Wooden chopsticks :red-badge[Failed] → {FAILURE}"]


# FR-002, SC-002
def test_a_customs_wording_is_drawn_escaped_in_the_retrieval_steps(kb):
    from agent.schemas import Classification, CustomsWording, LineStatus, RetrievalTrace

    store, nos = h.store_with("review", kb=kb)
    n = nos["review"]
    v = store.get_line(n).current
    trace = RetrievalTrace(original=v.display_text, queries=[v.display_text, "second query *with* _marks_"],
                           customs_wording=WORDING)
    store.update_classification(n, Classification(
        line_no=n, candidates=v.candidates, status=LineStatus.checked, retrieval_trace=trace, ruling_scope=v.ruling_scope,
        customs_wording=CustomsWording(text=WORDING, language="de")))
    question = record(kind="question", is_check=False, label="Answered · 0 tools · 1 s", content="It is in review.",
                      agent_text="It is in review.", trace_from=n)
    at = chat(store, kb, [{"role": "user", "content": f"Why is line {n} in review?"}, question])
    steps = [e for e in at.expander if e.label == f"Retrieval steps · line {n}"]
    assert len(steps) == 1
    text = "\n".join(m.value for m in steps[0].markdown)
    # the queries as they were searched, then the wording with every Markdown character escaped, and never as written
    assert (f"- **Queries** (expansion off): {LAMP}, second query *with* _marks_"
            f" · rulings only, in German\\: {ESCAPED}\n") in text
    assert WORDING not in text
    assert text.startswith(f"- **Original**: {LAMP}\n")


# FR-002, SC-002
def test_no_line_state_shows_the_pending_badge_and_a_line_not_checked_yet_shows_ok(kb):
    """The badge table's entry "pending" → "…" is never chosen. Every line state the harness knows is drawn, each on
    its card and those that need the clerk in the list too, and the badges they carry are the table's other eight."""
    stores = h.all_states(kb)                      # the 25 states of one origin, and the one that needs another origin
    assert sum(len(nos) for _, nos in stores) == len(h.CN_STATES) + 1
    pages = [(nos, chat(store, kb, [record(line_nos=sorted(nos.values()), counts=COUNTS)])) for store, nos in stores]
    badges = set()
    for nos, at in pages:
        drawn = markdowns(at)
        assert len([m for m in drawn if m.startswith("**Line ")]) == len(nos)          # one card for each state
        for text in drawn + captions(at):
            assert "badge[…]" not in text, text
            badges.update(re.findall(r":(\w+)-badge\[([^\]]*)\]", text))
    assert badges == {("gray", "OK"), ("orange", "Vague"), ("red", "Stop-word"), ("red", "Failed"), ("orange", "Review"),
                      ("blue", "Ask shipper"), ("green", "Auto-accept"), ("green", "Accepted")}
    nos, at = pages[0]
    n = nos["pending"]                             # the line that is not checked yet
    assert f"**Line {n}** · Ceramic coffee mugs  :gray-badge[OK] :orange-badge[Review]" in markdowns(at)
    assert f"- **{n}** Ceramic coffee mugs :gray-badge[OK] → not checked yet" in markdowns(at)
