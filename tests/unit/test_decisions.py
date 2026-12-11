"""agent.decisions (feature 035, 035/FR-013 to 035/FR-015; research R-14; data-model §7, §8): the Accept and Ask shipper
rule of the page's buttons, the levels a line offers, the steps after a pick and `next_step`, on plain values and the
store, Streamlit-free, so that the page's buttons and the API read one rule. Page tests that pin the buttons and must
pass unchanged: tests/ui/test_main_page.py `test_an_hs6_to_choose`, `test_other_hs6_code`,
`test_accept_is_locked_on_red_lines`, `test_a_red_line_on_an_ics2_term`,
`test_accept_returns_at_once_and_the_later_steps_run_in_the_background`, `test_ask_shipper_on_a_line_to_review`,
`test_a_cn8_to_pick`, `test_a_subdivision_to_pick`, `test_ask_shipper_at_the_subdivision_step`,
`test_refused_confirmations_change_nothing`, `test_accept_on_a_ready_line_accepts_it`,
`test_change_the_cn8_or_the_hs6_in_the_background`, `test_the_change_levels_keep_their_picks`,
`test_change_the_taric10`, `test_a_radio_choice_then_accept_updates_the_export`, `test_accept_all_ready`,
`test_ask_shipper_adds_the_line_to_the_draft`; tests/ui/test_response_time.py `test_accept_an_hs6_picked_and_typed`,
`test_accept_a_subdivision_and_ask_the_shipper`, `test_repick_a_taric10_on_an_accepted_line`, `test_accept_all_ready`;
tests/unit/test_view.py `test_next_step`."""
from __future__ import annotations

import pytest

from agent import decisions
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.unit

RED = ("ics2_term", "firm_stop_word", "vague_close", "unreadable", "cn8_question", "sent", "taric_question", "failed")
ACCEPTED = "Accepted; pick another code to change it"


@pytest.fixture(scope="module")
def kb():
    return h.make_kb()


@pytest.fixture(scope="module")
def states(kb):
    (cn, cn_nos), (us, us_nos) = h.all_states(kb)
    return {"cn": cn, "cn_nos": cn_nos, "us": us, "us_nos": us_nos}


def row(states, name):
    store = states["us"] if name == "ready_taric" else states["cn"]
    nos = states["us_nos"] if name == "ready_taric" else states["cn_nos"]
    line = store.get_line(nos[name])
    return store, line, view.line_status(store, line)


def avail(status, store, line, code, form=None, picked=None, has_taric_view=False, **kw):
    """The rule on the row's values, as the page's buttons and the API pass them."""
    return decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason, code=code,
                                  decided_hs6=store.decided_code(line)[0], form=form, picked=picked,
                                  decided_cn8=store.decided_cn8(line), decided_taric10=store.decided_taric10(line),
                                  has_taric_view=has_taric_view, **kw)


def accept(a):
    return a.accept_action, a.accept_label, a.accept_reason


def ask(a):
    return a.ask_action, a.ask_reason


# --------------------------------------------------------------------------- the rule, row by row (data-model §8)
@pytest.mark.parametrize("name", RED)
def test_a_red_line_locks_accept_with_its_reason_and_refuses_ask(states, name):
    store, line, status = row(states, name)
    a = avail(status, store, line, code="8452.90")
    assert accept(a) == (None, "Accept", status.lock_reason) and status.lock_reason
    assert ask(a) == (None, "The check failed: re-check the line first" if name == "failed"
                      else "This line asks the shipper already")


def test_another_code_decides_the_hs6_an_empty_code_included(states):
    store, line, status = row(states, "review")
    for code in ("8543.70", "", "845290"):               # the caller then refuses "" and a malformed code with its text
        a = avail(status, store, line, code=code)
        assert accept(a) == ("decide_hs6", "Accept", None) and ask(a) == ("ask_shipper", None)
    store, line, status = row(states, "ready")           # on a decided line too: another code decides again
    assert avail(status, store, line, code="8543.70").accept_action == "decide_hs6"


def test_a_cn8_pick_confirms_unless_it_is_the_decided_one_on_a_change_line(states):
    store, line, status = row(states, "cn8_pending")
    a = avail(status, store, line, code=store.decided_code(line)[0], form="cn8", picked="95030095")
    assert accept(a) == ("confirm_cn8", "Accept", None) and ask(a) == ("ask_shipper", None)
    store, line, status = row(states, "accepted_taric")
    hs6 = store.decided_code(line)[0]
    assert avail(status, store, line, code=hs6, form="cn8", picked="73181552").accept_action == "confirm_cn8"
    a = avail(status, store, line, code=hs6, form="cn8", picked=store.decided_cn8(line))   # the decided CN-8: no change
    assert accept(a) == (None, "Accepted", ACCEPTED)


def test_a_taric10_pick_confirms_unless_it_is_the_decided_one_on_a_change_line(states):
    store, line, status = row(states, "taric_two")
    hs6 = store.decided_code(line)[0]
    a = avail(status, store, line, code=hs6, form="taric10", picked="7318155810", has_taric_view=True)
    assert accept(a) == ("confirm_taric10", "Accept", None) and ask(a) == ("ask_for_taric", None)
    assert ask(avail(status, store, line, code=hs6, form="taric10", picked="7318155810")) == ("ask_shipper", None)
    store, line, status = row(states, "accepted_taric")
    hs6 = store.decided_code(line)[0]
    assert avail(status, store, line, code=hs6, form="taric10", picked="7318155890",
                 has_taric_view=True).accept_action == "confirm_taric10"
    a = avail(status, store, line, code=hs6, form="taric10", picked="7318155810", has_taric_view=True)
    assert accept(a) == (None, "Accepted", ACCEPTED) and ask(a) == ("ask_for_taric", None)


def test_the_current_code_on_a_decided_line(states):
    store, line, status = row(states, "ready")
    assert accept(avail(status, store, line, code=store.decided_code(line)[0])) == ("accept_ready", "Accept", None)
    store, line, status = row(states, "accepted")
    a = avail(status, store, line, code=store.decided_code(line)[0])
    assert accept(a) == (None, "Accepted", ACCEPTED) and ask(a) == ("ask_shipper", None)


def test_no_pick_on_a_yellow_line_asks_for_a_code_first(states):
    store, line, status = row(states, "cn8_pending")
    a = avail(status, store, line, code=store.decided_code(line)[0], form="cn8", picked=None)
    assert accept(a) == (None, "Accept", "Pick a code first") and ask(a) == ("ask_shipper", None)
    store, line, status = row(states, "taric_two")
    a = avail(status, store, line, code=store.decided_code(line)[0], form="taric10", picked=None, has_taric_view=True)
    assert accept(a) == (None, "Accept", "Pick a code first") and ask(a) == ("ask_for_taric", None)


def test_a_level_outside_the_offered_ones_is_refused_on_both_actions(states):
    store, line, status = row(states, "review")
    a = avail(status, store, line, code="8543.70", level="cn8", offered_levels=("hs6",))
    assert accept(a) == (None, "Accept", "the detail offers no cn8 choice for this line")
    assert ask(a) == (None, "the detail offers no cn8 choice for this line")
    b = avail(status, store, line, code="8543.70", level="hs6", offered_levels=("hs6",))
    assert (b.accept_action, b.ask_action) == ("decide_hs6", "ask_shipper")          # a level within them changes nothing
    store, line, status = row(states, "ics2_term")                                      # a red line: its lock comes first
    c = avail(status, store, line, code="8714.91", level="cn8", offered_levels=())
    assert c.accept_reason == status.lock_reason and c.ask_reason == "This line asks the shipper already"


@pytest.mark.parametrize("colour, kind, form, change_forms, levels", [
    ("red", "c", None, [], ()),
    ("red", "c", "taric10", ["CN-8", "TARIC-10"], ()),
    ("red", "c_failed", None, [], ()),
    ("yellow", "a_hs6", None, [], ("hs6",)),
    ("yellow", "a_cn8", "cn8", [], ("hs6", "cn8")),
    ("yellow", "b", "taric10", ["CN-8"], ("hs6", "taric10")),          # a kind-b line shows no CN-8 form
    ("green", "a_change", None, ["CN-8", "TARIC-10"], ("hs6", "cn8", "taric10")),
    ("green", "a_change", None, ["CN-8"], ("hs6", "cn8")),
    ("green", "a_change", None, [], ("hs6",)),
    ("grey", None, None, [], ("hs6",)),
])
def test_offered_levels(colour, kind, form, change_forms, levels):
    assert decisions.offered_levels(colour, kind, form, change_forms) == levels


def test_the_texts():
    assert decisions.EMPTY_CODE == "type the HS-6 code first, e.g. 8452.90"
    assert decisions.malformed_code("845290") == "'845290' is not an HS-6 code; type it as 8452.90"
    assert decisions.NOT_READY == "the line is not ready to accept"
    assert decisions.LEVEL_NOT_OFFERED == "the detail offers no {level} choice for this line"


# --------------------------------------------------------------------------- next_step and the steps after a pick
def test_next_step_is_the_views_own(states, kb):
    assert view.next_step is decisions.next_step
    cn, nos = states["cn"], states["cn_nos"]
    assert decisions.next_step(cn, cn.get_line(nos["pending"])) == "stop-word check"
    assert decisions.next_step(cn, cn.get_line(nos["cn8_missing"])) == "CN-8 step"
    assert decisions.next_step(cn, cn.get_line(nos["taric_missing"])) == "TARIC step"
    assert decisions.next_step(cn, cn.get_line(nos["ready"])) is None
    store = h._store()
    n = h._clear(store, kb, "Ceramic coffee mugs")
    assert decisions.next_step(store, store.get_line(n)) == "HS-6 step"
    other, onos = h.store_with("taric_two", kb=kb)
    other.shipment.taric_origin = "US"                   # an outcome for another origin: the TARIC step is next
    assert decisions.next_step(other, other.get_line(onos["taric_two"])) == "TARIC step"


def test_steps_after_pick(states):
    cn, nos = states["cn"], states["cn_nos"]
    assert decisions.steps_after_pick(cn, cn.get_line(nos["review"]), "hs6") == ("finer_codes", False)
    assert decisions.steps_after_pick(cn, cn.get_line(nos["ready"]), "hs6") == ("finer_codes", False)
    assert decisions.steps_after_pick(cn, cn.get_line(nos["taric_missing"]), "cn8") == ("finer_codes", True)
    assert decisions.steps_after_pick(cn, cn.get_line(nos["accepted"]), "cn8") is None
    assert decisions.steps_after_pick(cn, cn.get_line(nos["accepted_taric"]), "taric10") is None
