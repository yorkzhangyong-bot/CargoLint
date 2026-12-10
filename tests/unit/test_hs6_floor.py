"""Feature 026, constitution 1.12.0: the confidence floor. An HS-6 auto-accept that the ruling vote or the precedent
override decided also needs the decided candidate's confidence at or above the floor (default 95, 92 until step 3;
CARGOLINT_AUTO_ACCEPT_FLOOR): the top candidate's for the vote, the chosen candidate's for the override. Exactly the
floor passes; below it the line goes to review with the confidence and the floor as the reason. The floor never
auto-accepts a line, and when no eligible ruling votes the fallback needs the higher of the threshold and the floor
(step 1b, the author's decision of 2026-12-09). The gate and the route
(agent/routing.py), the setting (agent/config.py), the shipment's floor, the store's route, gate and audit note, and the
clerk's explanation.

Traceability: 026/FR-012, 026/FR-013, 026/FR-014, 026/SC-008."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

import agent.routing as R
from agent.config import DEFAULT_AUTO_ACCEPT_FLOOR, OVERRIDE_MIN, load_settings
from agent.schemas import Candidate, ChangeKind, Classification, Hs6Gate, LineStatus, Route, Shipment
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.unit

T, F, FLOOR = 85, 50, 95
TOP3 = ["3403.99", "2710.19", "3820.00"]


def vote(*nearest):
    return R.hs6_ruling_vote(list(nearest), TOP3)


AGREE = vote(("3403.99", "DE"), ("3403.99", "AT"), ("8419.89", "XI"), ("3403.99", "BE"), ("3403.19", "FR"))   # 3 of 5
MACHINES = vote(*[("8419.89", "XI")] * 5)                                                    # another code: disagrees
FOR_2ND = vote(*[("2710.19", "NL")] * OVERRIDE_MIN)                                         # all five at candidate 2
IN_CHAPTER_OTHER = vote(("3403.19", "FR"), ("3403.19", "LU"), ("3403.19", "NL"), ("3403.99", "DE"), ("3403.99", "AT"))
AGREE_REASON = "3 of 5 nearest EBTI rulings at 3403.99 (DE, AT, BE)"


class TestGate:
    def test_the_vote_passes_at_exactly_the_floor_and_not_below(self):
        assert R.hs6_gate(95, T, AGREE, floor=FLOOR) == (True, Hs6Gate.vote_agrees)
        assert R.hs6_gate(94, T, AGREE, floor=FLOOR) == (False, Hs6Gate.below_floor)

    def test_the_override_is_held_to_its_chosen_candidates_confidence(self):
        assert R.hs6_gate(95, T, FOR_2ND, OVERRIDE_MIN, floor=FLOOR, confidences=[95, 94, 20]) == (
            False, Hs6Gate.below_floor)
        assert R.hs6_gate(40, T, FOR_2ND, OVERRIDE_MIN, floor=FLOOR, confidences=[40, 95, 20]) == (
            True, Hs6Gate.vote_override)

    def test_an_override_whose_candidates_confidence_is_unknown_does_not_pass_the_floor(self):
        assert R.hs6_gate(95, T, FOR_2ND, OVERRIDE_MIN, floor=FLOOR) == (False, Hs6Gate.below_floor)
        assert R.hs6_gate(95, T, FOR_2ND, OVERRIDE_MIN, floor=FLOOR, confidences=[95]) == (False, Hs6Gate.below_floor)

    def test_the_fallback_without_a_vote_needs_the_higher_of_the_threshold_and_the_floor(self):
        assert R.hs6_gate(94, T, None, floor=FLOOR) == (False, Hs6Gate.no_rulings)      # 85 < 94 < 95
        assert R.hs6_gate(95, T, None, floor=FLOOR) == (True, Hs6Gate.no_rulings)       # exactly the floor passes
        assert R.hs6_gate(97, 98, None, floor=FLOOR) == (False, Hs6Gate.no_rulings)     # a threshold above the floor
        assert R.hs6_gate(98, 98, None, floor=FLOOR) == (True, Hs6Gate.no_rulings)
        assert R.hs6_gate(88, T, None) == (True, Hs6Gate.no_rulings)                    # no floor: the threshold alone

    def test_the_floor_never_passes_a_gate_that_failed(self):
        assert R.hs6_gate(99, T, MACHINES, floor=FLOOR) == (False, Hs6Gate.vote_disagrees)
        assert R.hs6_gate(99, T, FOR_2ND, None, floor=FLOOR, confidences=[99, 99, 99]) == (False, Hs6Gate.vote_disagrees)

    def test_the_veto_of_the_chapters_vote_comes_before_the_floor(self):
        assert R.hs6_gate(91, T, AGREE, None, IN_CHAPTER_OTHER, floor=FLOOR) == (False, Hs6Gate.scoped_veto)

    @pytest.mark.parametrize("floor", [None, 0])
    def test_without_a_floor_or_at_0_the_gate_is_as_before(self, floor):
        assert R.hs6_gate(55, T, AGREE, floor=floor) == (True, Hs6Gate.vote_agrees)
        assert R.hs6_gate(10, T, FOR_2ND, OVERRIDE_MIN, floor=floor, confidences=[10, 5, 1]) == (
            True, Hs6Gate.vote_override)


class TestRoute:
    def test_below_the_floor_the_line_goes_to_review_with_the_confidence_and_the_floor(self):
        assert R.route_line("ok", 94, "checked", False, T, F, hs6_vote=AGREE, hs6_floor=FLOOR) == (
            Route.review, f"{AGREE_REASON}, but the confidence 94 is below the auto-accept floor 95 — needs a human look")

    def test_at_the_floor_the_line_is_auto_accepted_with_the_votes_reason(self):
        assert R.route_line("ok", 95, "checked", False, T, F, hs6_vote=AGREE, hs6_floor=FLOOR) == (
            Route.auto_accept, AGREE_REASON)

    def test_an_override_below_the_floor_names_the_chosen_candidate(self):
        assert R.route_line("ok", 95, "checked", False, T, F, hs6_vote=FOR_2ND, hs6_override_min=OVERRIDE_MIN,
                            hs6_floor=FLOOR, hs6_confidences=[95, 60, 20]) == (
            Route.review, "rulings overrode the model: 5 of 5 agree on 2710.19, but candidate 2's confidence 60 is below "
                          "the auto-accept floor 95 — needs a human look")

    def test_an_override_at_the_floor_is_auto_accepted(self):
        assert R.route_line("ok", 40, "checked", False, T, F, hs6_vote=FOR_2ND, hs6_override_min=OVERRIDE_MIN,
                            hs6_floor=FLOOR, hs6_confidences=[40, 95, 20])[0] == Route.auto_accept

    def test_a_line_flagged_before_is_ready_to_accept_only_at_or_above_the_floor(self):
        route, reason = R.route_line("ok", 94, "checked", True, T, F, hs6_vote=AGREE, hs6_floor=FLOOR)
        assert route == Route.review and not reason.startswith("ready to accept")
        route, reason = R.route_line("ok", 95, "checked", True, T, F, hs6_vote=AGREE, hs6_floor=FLOOR)
        assert route == Route.review and reason.startswith("ready to accept — ")

    def test_the_fallback_below_the_floor_goes_to_review_and_names_the_floor(self):
        assert R.route_line("ok", 94, "checked", False, T, F, hs6_floor=FLOOR) == (
            Route.review, "below the auto-accept floor (94 < 95)")
        assert R.route_line("ok", 95, "checked", False, T, F, hs6_floor=FLOOR) == (
            Route.auto_accept, "confidence 95 at or above the auto-accept floor 95")
        assert R.route_line("ok", 97, "checked", False, 98, F, hs6_floor=FLOOR) == (
            Route.review, "below threshold (97 < 98)")                                    # the threshold is higher
        assert R.route_line("ok", 88, "checked", False, T, F) == (
            Route.auto_accept, "confidence 88 at or above the threshold 85")              # no floor: as before

    def test_a_fallback_line_flagged_before_is_ready_to_accept_only_at_the_floor(self):
        route, reason = R.route_line("ok", 95, "checked", True, T, F, hs6_floor=FLOOR)
        assert route == Route.review
        assert reason.startswith("ready to accept — confidence 95 at or above the auto-accept floor 95, but the line")
        assert R.route_line("ok", 94, "checked", True, T, F, hs6_floor=FLOOR) == (
            Route.review, "below the auto-accept floor (94 < 95)")

    def test_the_hs6_is_decided_by_rule_only_at_or_above_the_floor(self):
        assert R.hs6_auto_decided("ok", 94, "checked", False, T, F, hs6_vote=AGREE, hs6_floor=FLOOR) is False
        assert R.hs6_auto_decided("ok", 95, "checked", False, T, F, hs6_vote=AGREE, hs6_floor=FLOOR) is True

    def test_a_vague_line_still_asks_the_shipper(self):
        assert R.route_line("vague", 99, "checked", False, T, F, hs6_vote=AGREE, hs6_floor=FLOOR)[0] == Route.ask_shipper


class TestSetting:
    def test_the_default_floor_is_95(self):
        assert DEFAULT_AUTO_ACCEPT_FLOOR == 95
        assert load_settings({}).auto_accept_floor == 95
        assert load_settings({"CARGOLINT_AUTO_ACCEPT_FLOOR": " "}).auto_accept_floor == 95

    @pytest.mark.parametrize("value, floor", [("90", 90), (" 92 ", 92), ("0", 0), ("100", 100)])
    def test_an_integer_from_0_to_100_sets_the_floor(self, value, floor):
        assert load_settings({"CARGOLINT_AUTO_ACCEPT_FLOOR": value}).auto_accept_floor == floor

    @pytest.mark.parametrize("value", ["ninety", "101", "-1", "92.5", "9 2", "1e2"])
    def test_any_other_value_is_refused_with_the_range(self, value):
        with pytest.raises(ValueError, match="CARGOLINT_AUTO_ACCEPT_FLOOR must be an integer from 0 to 100"):
            load_settings({"CARGOLINT_AUTO_ACCEPT_FLOOR": value})


class TestShipment:
    def test_a_shipment_keeps_the_floor_it_was_created_with(self):
        assert Shipment(id="s").auto_accept_floor == 95
        assert h._store().shipment.auto_accept_floor == 95
        assert h._store(auto_accept_floor=90).shipment.auto_accept_floor == 90

    @pytest.mark.parametrize("value", [-1, 101])
    def test_a_floor_outside_0_to_100_is_refused(self, value):
        with pytest.raises(ValidationError):
            Shipment(id="s", auto_accept_floor=value)


@pytest.fixture(scope="module")
def kb():
    return h.make_kb()


TOYS = ["9503.00", "9405.21", "8543.70"]                       # codes of the harness's nomenclature
TOYS_AGREE = R.hs6_ruling_vote([("9503.00", "XI"), ("9503.00", "IE"), ("9503.00", "FR"), ("9405.21", "DE"),
                                ("9405.21", "FR")], TOYS)
TOYS_FOR_2ND = R.hs6_ruling_vote([("9405.21", "DE")] * OVERRIDE_MIN, TOYS)


def add_voted(store, kb, hs6_vote, confidences):
    """A checked, unflagged line whose candidates are TOYS at `confidences`, with the vote classify_one stored."""
    n = h._clear(store, kb, "Plastic toy figures")
    cands = [Candidate(code=code, subheading_text=store.index.subheading_text(code), confidence=conf,
                       rationale=f"matches {code}") for code, conf in zip(TOYS, confidences)]
    store.update_classification(n, Classification(line_no=n, candidates=cands, status=LineStatus.checked,
                                                  hs6_vote=hs6_vote))
    return n


class TestStore:
    def test_below_the_floor_the_store_routes_to_review_with_the_gate_and_the_note(self, kb):
        store = h._store()                                                        # the default floor, 95
        n = add_voted(store, kb, TOYS_AGREE, (94, 40, 20))
        line = store.get_line(n)
        assert (line.current.computed_route, line.current.hs6_gate) == (Route.review, Hs6Gate.below_floor)
        assert store.decided_code(line) == (None, None) and store.ready_to_accept(line) is False
        note = [r.note for r in store.shipment.audit if r.change == ChangeKind.route_computed and r.line_no == n][-1]
        assert note == ("3 of 5 nearest EBTI rulings at 9503.00 (XI, IE, FR), but the confidence 94 is below the "
                        "auto-accept floor 95 — needs a human look")

    def test_at_the_floor_the_store_auto_accepts_the_top_candidate(self, kb):
        store = h._store()
        n = add_voted(store, kb, TOYS_AGREE, (95, 40, 20))
        line = store.get_line(n)
        assert (line.current.computed_route, line.current.hs6_gate) == (Route.auto_accept, Hs6Gate.vote_agrees)
        assert store.decided_code(line)[0] == "9503.00"

    def test_the_shipments_own_floor_routes_its_lines(self, kb):
        store = h._store(auto_accept_floor=90)
        n = add_voted(store, kb, TOYS_AGREE, (91, 40, 20))
        assert store.get_line(n).current.computed_route == Route.auto_accept

    @pytest.mark.parametrize("second, route, gate, decided", [(94, Route.review, Hs6Gate.below_floor, None),
                                                               (95, Route.auto_accept, Hs6Gate.vote_override, "9405.21")])
    def test_an_override_is_held_to_its_chosen_candidates_confidence(self, kb, second, route, gate, decided):
        store = h._store(hs6_override_min=OVERRIDE_MIN)
        n = add_voted(store, kb, TOYS_FOR_2ND, (98, second, 20))
        line = store.get_line(n)
        assert (line.current.computed_route, line.current.hs6_gate) == (route, gate)
        assert store.decided_code(line)[0] == decided


class TestFallbackStore:
    def test_a_line_no_ruling_votes_on_needs_the_higher_of_the_threshold_and_the_floor(self, kb):
        store = h._store()                                                        # threshold 85, the default floor 95
        low, high = add_voted(store, kb, None, (94, 40, 20)), add_voted(store, kb, None, (95, 40, 20))
        assert [store.get_line(n).current.computed_route for n in (low, high)] == [Route.review, Route.auto_accept]
        assert store.get_line(low).current.hs6_gate == Hs6Gate.no_rulings and store.ready_to_accept(store.get_line(low)) is False
        store.set_threshold(98)                                                   # a threshold above the floor decides
        assert store.get_line(high).current.computed_route == Route.review
        store.set_threshold(60)                                                   # one below it changes nothing
        assert [store.get_line(n).current.computed_route for n in (low, high)] == [Route.review, Route.auto_accept]


class TestExplanation:
    def test_the_clerk_reads_the_rulings_the_confidence_and_the_floor(self, kb):
        store = h._store()
        n = add_voted(store, kb, TOYS_AGREE, (94, 40, 20))
        line = store.get_line(n)
        assert view.explain_a(store, line, "a_hs6")[1] == (
            "Rulings agree with the top candidate, 9503 00 (3 of 5 nearest rulings), but its confidence (94 %) is under "
            "the 95 % auto-accept floor, so you decide. TARIC runs after your pick.")
        assert view.line_status(store, line).text == "Pick: 3 candidates"

    def test_a_line_no_ruling_votes_on_reads_the_floor(self, kb):
        store = h._store()
        n = add_voted(store, kb, None, (94, 40, 20))
        assert view.explain_a(store, store.get_line(n), "a_hs6")[1] == (
            "Top candidate leads (94 %) but is under the 95 % auto-accept floor, so you decide. TARIC runs after your pick.")

    def test_an_override_below_the_floor_names_its_candidate(self, kb):
        store = h._store(hs6_override_min=OVERRIDE_MIN)
        n = add_voted(store, kb, TOYS_FOR_2ND, (95, 60, 20))
        assert view.explain_a(store, store.get_line(n), "a_hs6")[1] == (
            "Rulings support candidate 2, 9405 21 (5 of 5 nearest rulings), but its confidence (60 %) is under the 95 % "
            "auto-accept floor, so you decide. TARIC runs after your pick.")
