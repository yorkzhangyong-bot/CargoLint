"""agent.check_origin and agent.change_origin (feature 035, 035/FR-019, 035/FR-005; research R-15; data-model §7): the
origin rule the page's Origin box and the API both call. Page tests that pin it and must pass unchanged:
tests/ui/test_main_page.py `test_changing_the_origin_reapplies_the_taric_rules`,
`test_with_no_shipment_the_origin_is_kept_for_every_new_shipment`, `test_the_origin_stays_across_pages`;
tests/ui/test_response_time.py `test_change_the_origin`."""
from __future__ import annotations

import pytest

from agent import agent
from agent.store import LineStore
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.unit


@pytest.fixture(scope="module")
def kb():
    return h.make_kb("sample")


def _reapplied(store) -> int:
    """The lines apply_taric_origin re-applies the rules to: a CN-8 with no open question or failure and an outcome."""
    return sum(1 for line in store.lines
               if (c := line.current.cn8) is not None and c.cn8 and not c.question and not c.error
               and line.current.taric is not None)


def test_check_origin():
    assert agent.check_origin(" us ") == "US" and agent.check_origin("cn") == "CN"
    for bad in ("USA", "", "U", "1A"):
        with pytest.raises(ValueError, match=f"the origin must be two letters, such as CN or US, not {bad!r}"):
            agent.check_origin(bad)


def test_with_a_shipment_the_rules_are_reapplied_and_the_clerks_taric10_stays(kb):
    store = h.sample_store(kb)
    subdivisions = store.get_line(10).current.taric.subdivisions         # the sample's TARIC-10 pick
    assert len(subdivisions) > 1
    store.confirm_taric10(10, subdivisions[-1])
    expected = _reapplied(store)
    with h.ModelGuard() as guard:
        change = agent.change_origin(store, kb, "us", "CN")
    assert (change.kept, change.error) == ("US", None)
    assert change.message == f"Origin US: the TARIC rules re-applied to {expected} line{'s' if expected != 1 else ''}"
    assert store.shipment.taric_origin == "US" and store.get_line(10).current.taric.origin == "US"
    assert store.decided_taric10(store.get_line(10)) == subdivisions[-1]   # the clerk's TARIC-10 stays
    assert view.origin_toast(change.message) == \
        f"Origin US — TARIC rules re-applied to {expected} line{'s' if expected != 1 else ''}, no model call"
    assert guard.calls == 0


def test_a_refused_value_leaves_the_shipment_and_the_kept_value(kb):
    store, _ = h.store_with("ready", kb=kb)
    with h.ModelGuard() as guard:
        change = agent.change_origin(store, kb, "USA", "CN")
    assert (change.kept, change.message) == ("CN", None)
    assert change.error == "the origin must be two letters, such as CN or US, not 'USA'"
    assert store.shipment.taric_origin == "CN" and guard.calls == 0
    assert view.origin_not_changed(change.error) == \
        "Origin not changed: the origin must be two letters, such as CN or US, not 'USA'"


def test_without_a_shipment_a_valid_value_is_kept_and_an_invalid_one_is_not(kb):
    store = LineStore(backend={}, index=h.small_index())
    assert agent.change_origin(store, kb, "us", "CN") == agent.OriginChange("US", None, None)
    change = agent.change_origin(store, kb, "USA", "US")
    assert (change.kept, change.message) == ("US", None) and change.error.endswith("not 'USA'")
    assert not store.has_shipment()
