"""agent.apply_reply_line (feature 035, 035/FR-017; research R-03; data-model §7): a shipper's reply applied to one
named line by the reply tool's plain function, with no agent turn, offline on the recorded outputs. The page's reply
turn is untouched: tests/ui/test_admin_page.py's chat tests and tests/unit/test_message_classification.py pin it."""
from __future__ import annotations

import pytest

from agent import agent, llm
from agent.schemas import CreatedBy, LineStatus, Route
from tests.ui import harness as h

pytestmark = pytest.mark.integration

REPLY = "steel bobbin cases for industrial sewing machines"   # recorded: steel / bobbin cases / industrial sewing machines,
PLASTIC = "塑料杯"                                              # judged OK, ranked 8452.90; the cups: 3924.10, chapter 39
NAMED = "line 1 is steel bobbin cases for industrial sewing machines"   # recorded too; its composed text is REPLY


@pytest.fixture(scope="module")
def kb():
    return h.make_kb()


@pytest.fixture
def fake():
    client = h.fake_client()
    llm.set_client_factory(lambda: client)
    llm.set_chat_model_factory(lambda: pytest.fail("no agent turn: the chat-model factory must not be called"))
    yield client
    llm.set_client_factory(None)
    llm.set_chat_model_factory(None)


@pytest.fixture
def seeded(kb):
    return h.store_with("sent", "review", "ready", kb=kb)


def others(store, n):
    return ([l.model_dump() for l in store.lines if l.line_no != n],
            [r.model_dump() for r in store.shipment.audit if r.line_no != n])


def test_the_reply_becomes_a_checked_version_of_that_line_only(kb, fake, seeded):
    store, nos = seeded
    n = nos["sent"]
    before = others(store, n)
    calls_before = store.shipment.usage.calls
    summary = agent.apply_reply_line(store, kb, n, store.register_reply(REPLY))
    line = store.get_line(n)
    v = line.current
    assert (v.version_no, v.created_by, v.reply_text) == (2, CreatedBy.shipper_reply, REPLY)
    assert (v.extracted.material, v.extracted.part_name, v.extracted.use) == ("steel", "bobbin cases", "industrial sewing machines")
    assert v.status == LineStatus.checked and v.flag.kind.value == "ok"
    assert v.candidates[0].code == "8452.90" and v.precedents_checked
    assert v.computed_route != Route.auto_accept and store.effective_route(line) == "review"   # never auto after a reply
    assert v.contradiction_note.startswith("Reply moves the line from chapter 39 (3924.10) to chapter 84 (8452.90)")
    assert summary == f"Applied to line {n}: version 2; contradiction: {v.contradiction_note}"
    assert others(store, n) == before
    assert store.shipment.usage.calls > calls_before                       # the usage-recording client
    assert {c["schema"] for c in fake.calls} == {"ExtractOut", "JudgementOut", "RankOut"}
    assert all(c["key"] == REPLY for c in fake.calls)                      # this line's texts only


def test_a_reply_in_the_same_chapter_carries_no_contradiction(kb, fake, seeded):
    store, nos = seeded
    n = nos["sent"]
    summary = agent.apply_reply_line(store, kb, n, store.register_reply(PLASTIC))
    v = store.get_line(n).current
    assert (v.text_zh, v.text_en, v.candidates[0].code) == (PLASTIC, "plastic cups for drinking", "3924.10")
    assert v.contradiction_note is None and summary == f"Applied to line {n}: version 2"


def test_an_unknown_line_is_not_found(kb, fake, seeded):
    store, _ = seeded
    with pytest.raises(KeyError, match="line 99 not found"):
        agent.apply_reply_line(store, kb, 99, store.register_reply(REPLY))


def test_a_failed_extraction_raises_and_stores_nothing(kb, fake, seeded):
    store, nos = seeded
    n = nos["sent"]
    fake.fail_on.add(REPLY)                                                # the ExtractOut call's key
    with pytest.raises(RuntimeError, match="simulated model failure"):
        agent.apply_reply_line(store, kb, n, store.register_reply(REPLY))
    assert store.get_line(n).current.version_no == 1


def test_a_failed_check_fails_that_line_only_once_the_version_is_stored(kb, fake, seeded):
    store, nos = seeded
    n = nos["sent"]
    before = others(store, n)
    fake.fail_on.add(REPLY)                                                # the JudgementOut call's key: the composed text
    summary = agent.apply_reply_line(store, kb, n, store.register_reply(NAMED))
    v = store.get_line(n).current
    assert (v.version_no, v.status) == (2, LineStatus.failed)
    assert v.error_reason.startswith("RuntimeError: simulated model failure")
    assert summary == f"Applied to line {n}: version 2" and others(store, n) == before
