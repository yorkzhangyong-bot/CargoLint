"""agent.open_shipment and what moved with it (feature 035, 035/FR-030; research R-10; data-model §7): the one
Streamlit-free way a shipment opens, which ui/upload.open_shipment wraps with the session state's values, the sample's
constants, the file-name reference, the replacement test and the two moved texts. Page tests that pin the wrapper and
the texts and must pass unchanged: tests/ui/test_main_page.py `test_load_the_sample_then_check_all_lines`,
`test_check_a_single_line`, `test_a_single_line_joins_the_open_shipment_or_waits_in_the_queue`,
`test_a_new_file_on_an_open_shipment_asks_first`, `test_with_no_shipment_the_origin_is_kept_for_every_new_shipment`,
`test_a_new_shipment_takes_the_override_switch`, `test_a_dropped_file_starts_nothing_until_check_all_lines`,
`test_the_upload_tab_waits_while_any_job_runs`; tests/ui/test_admin_page.py
`test_rules_start_at_85_and_on_even_when_admin_opens_first`, `test_cost`; tests/integration/test_upload_flow.py."""
from __future__ import annotations

import pytest

from agent import agent
from agent.config import OVERRIDE_MIN, ROOT, get_settings
from agent.schemas import CreatedBy, ParsedLine, Usage
from agent.store import LineStore
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.unit


@pytest.fixture
def store():
    return LineStore(backend={}, index=h.small_index())


@pytest.fixture
def settings(monkeypatch):
    """The override switch and the floor from the environment, as the page reads them."""
    def use(override=None, floor=None):
        for name, value in (("CARGOLINT_HS6_OVERRIDE", override), ("CARGOLINT_AUTO_ACCEPT_FLOOR", floor)):
            if value is None:
                monkeypatch.delenv(name, raising=False)
            else:
                monkeypatch.setenv(name, value)
        get_settings.cache_clear()
    yield use
    get_settings.cache_clear()


def test_a_new_shipment_takes_the_values_and_the_settings(store, settings):
    settings(override="on", floor="90")
    s = agent.open_shipment(store, reference="PL_HF_0472", threshold=90, hybrid=False, origin="US")
    assert store.has_shipment() and store.shipment is s
    assert (s.reference, s.threshold, s.hybrid_search, s.hs6_override_min, s.auto_accept_floor, s.taric_origin) == \
        ("PL_HF_0472", 90, False, OVERRIDE_MIN, 90, "US")
    settings(override="off")
    t = agent.open_shipment(store, threshold=85, hybrid=True, origin="cn")
    assert (t.reference, t.hs6_override_min, t.auto_accept_floor, t.taric_origin) == ("", None, 95, "CN")
    assert t.id != s.id and store.shipment is t


@pytest.mark.parametrize("origin", ["USA", "", "U"])
def test_an_invalid_origin_is_ignored_and_the_shipment_keeps_cn(store, origin):
    assert agent.open_shipment(store, threshold=85, hybrid=True, origin=origin).taric_origin == "CN"


def test_the_old_shipments_usage_joins_the_session_total_when_one_is_given(store):
    agent.open_shipment(store, threshold=85, hybrid=True, origin="CN")
    store.add_usage(Usage(total_tokens=1000, cost_eur=0.5, calls=2))
    total = Usage()
    agent.open_shipment(store, threshold=85, hybrid=True, origin="CN", session_usage=total)
    assert (total.total_tokens, total.cost_eur, total.calls) == (1000, 0.5, 2)
    assert store.shipment.usage.total_tokens == 0                          # the new shipment starts at zero
    store.add_usage(Usage(total_tokens=10, calls=1))
    agent.open_shipment(store, threshold=85, hybrid=True, origin="CN")     # no total given: nothing is added anywhere
    assert (total.total_tokens, total.calls) == (1000, 2)


def test_the_file_reference_the_sample_and_the_replacement_test(store):
    assert agent.file_reference("PL_HF_0472.xlsx") == "PL_HF_0472"
    assert agent.file_reference("装箱单.pdf") == "装箱单" and agent.file_reference("inv") == "inv"
    assert agent.SAMPLE_PATH == ROOT / "data" / "samples" / "sample_packing_list.xlsx" and agent.SAMPLE_PATH.exists()
    assert agent.SAMPLE_REFERENCE == "HOL-2026-10-0472"
    assert agent.needs_confirmation(store) is False                        # no shipment
    agent.open_shipment(store, threshold=85, hybrid=True, origin="CN")
    assert agent.needs_confirmation(store) is False                        # a shipment without lines
    store.add_lines([ParsedLine(text_en="Ceramic coffee mugs")], CreatedBy.paste)
    assert agent.needs_confirmation(store) is True


def test_the_moved_texts():
    assert view.WAIT == "Wait for the running check"
    assert view.replace_question("x.xlsx") == ("A checked shipment is open. Replace it with x.xlsx? Results, counts and "
                                               "cost reset.")
