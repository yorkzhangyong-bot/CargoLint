"""The list and the detail (feature 035, 035/FR-010, 035/FR-011, 035/FR-012, 035/FR-014; contracts/api.md §5, §6): every
value read from the line store through the existing view; the detail part is added in Phase 5 (T034)."""
from __future__ import annotations

import pytest

from tests.api.conftest import SESSION
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.integration


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


# --------------------------------------------------------------------------- the list (FR-010, FR-012; T030)
def test_the_list_reads_every_row_from_the_view_in_the_pages_order(client, session, planted):
    store, nos = planted(*h.CN_STATES)
    body = client.get("/session/lines", headers=session).json()
    statuses = {l.line_no: view.line_status(store, l) for l in store.lines}
    expected_order = [l.line_no for l in sorted(store.lines, key=lambda l: (view.sort_group(statuses[l.line_no]), l.line_no))]
    assert [r["line_no"] for r in body["lines"]] == expected_order and len(body["lines"]) == len(h.CN_STATES)
    for row in body["lines"]:
        line = store.get_line(row["line_no"])
        s = statuses[row["line_no"]]
        cells = view.row_cells(store, line, s)
        assert row == {"line_no": line.line_no, "version_no": line.current.version_no, "route": store.effective_route(line),
                       "badge": cells.badge, "colour": cells.colour, "status_text": s.text, "filed": cells.filed,
                       "need": cells.need, "code": cells.code, "code_note": cells.note, "confidence": cells.conf,
                       "kind": s.kind, "action": s.action, "selectable": s.selectable, "accepted": s.accepted,
                       "lock_reason": s.lock_reason, "question": s.question, "activity": None}
    s = view.summary(store, statuses)
    cards = view.count_cards(s)
    assert body["counts"] == {"ready_to_accept": cards[0][2], "needs_review": cards[1][2], "ask_shipper": cards[2][2]}
    assert body["to_accept"] == s.to_accept and body["accept_all_label"] == view.accept_all_label(s.to_accept)
    assert body["summary"] == {"lines": s.lines, "seconds": s.seconds, "ready": s.ready, "pick": s.pick, "ask": s.ask,
                               "failed": s.failed, "running": s.running, "to_accept": s.to_accept}
    assert body["status_line"] == view.status_line(s, file_name=None) and body["file_name"] is None
    assert body["counts"]["ask_shipper"] >= 8 and body["to_accept"] >= 1                       # the harness's red and Ready lines


def test_a_line_a_job_covers_reads_grey_with_its_running_step(client, session, planted, recorder):
    store, nos = planted("pending", "ready", "review")
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    rows = {r["line_no"]: r for r in client.get("/session/lines", headers=session).json()["lines"]}
    pending = rows[nos["pending"]]
    assert (pending["activity"], pending["colour"], pending["badge"], pending["status_text"]) == \
        ("running", "gray", "Checking…", "Running stop-word check…")
    assert rows[nos["ready"]]["activity"] == "running" and rows[nos["ready"]]["badge"] == "Ready"   # nothing left to run
    assert rows[4]["status_text"] == "Running stop-word check…"                                      # the typed line
    body = client.get("/session/lines", headers=session).json()
    assert body["status_line"].startswith("Checking 1 line… ") and body["summary"]["running"] == 2


def test_a_session_without_a_shipment_lists_nothing(client, session):
    body = client.get("/session/lines", headers=session).json()
    assert body["lines"] == [] and body["counts"] == {"ready_to_accept": 0, "needs_review": 0, "ask_shipper": 0}
    assert body["to_accept"] == 0 and body["status_line"] == "" and body["file_name"] is None
    assert body["summary"]["lines"] == 0 and body["accept_all_label"] == "Accept all 0 ready"
    assert client.get("/session/lines", headers={SESSION: "0" * 32}).status_code == 404


# --------------------------------------------------------------------------- the detail (FR-011, FR-012, FR-014; T034)
from agent import decisions  # noqa: E402
from agent.schemas import Decision, DecisionRoute  # noqa: E402
from agent.agent import line_taric_view  # noqa: E402
from agent.schemas import Extracted  # noqa: E402
from agent.taric_rules import EZT_ONLINE_URL, GROUPS, eu_taric_url  # noqa: E402

JOB_RUNNING = "a job is running on this line"


def detail_of(client, session, n):
    response = client.get(f"/session/lines/{n}", headers=session)
    assert response.status_code == 200, response.text
    return response.json()


def iso(value):
    return value.isoformat() if value is not None else None


@pytest.mark.parametrize("name", [*h.CN_STATES, "ready_taric"])
def test_the_detail_reads_the_four_blocks_from_the_view(client, session, planted, kb, name):
    origin = "US" if name == "ready_taric" else "CN"
    store, nos = planted(name, origin=origin)
    n = nos[name]
    line = store.get_line(n)
    if name == "ready_to_accept":
        line.current.contradiction_note = "Reply moves the line from chapter 39 (3924.10) to chapter 84 (8452.90)"
    body = detail_of(client, session, n)
    status = view.line_status(store, line)
    v = line.current
    assert body["line_no"] == n and body["version_no"] == v.version_no
    assert body["status"]["status_text"] == status.text and body["status"]["route"] == store.effective_route(line)
    # top
    extracted = v.extracted
    assert body["top"] == {"contradiction_note": v.contradiction_note,
                           "extracted": ({"material": extracted.material, "part_name": extracted.part_name, "use": extracted.use}
                                         if extracted is not None and any((extracted.material, extracted.part_name, extracted.use))
                                         else None)}
    if name == "ready_to_accept":
        assert body["top"]["contradiction_note"].startswith("Reply moves the line") and body["top"]["extracted"] is None
    # block 1
    assert body["block1"] == {"original": line.versions[0].display_text, "stop_word_check": view.stop_word_result(line),
                              "reason_is_stop_word": view.reason_is_stop_word(line), "wording_caption": view.wording_caption(line),
                              "reason_line": view.reason_line(store, line) if status.colour == "red" else None,
                              "question": view.question(store, line, "en"), "description": v.display_text}
    # block 2
    rows = view.hs6_rows(store, line)
    pick = view.default_pick(store, line, status)
    kind2 = "a_change" if store.decided_code(line)[0] else "a_hs6"
    held = view.preselect(store, line, kind2, "hs6")[1]
    values = [r.value for r in rows]
    assert [c["code"] for c in body["block2"]["candidates"]] == [r.code for r in rows]
    for c, r in zip(body["block2"]["candidates"], rows):
        assert (c["value"], c["description"], c["confidence"], c["rationale"], c["history_only"]) == \
            (r.value, r.description, r.confidence, r.rationale, r.history_only)
        assert c["label"] == view.candidate_label(r)
        assert c["reasoning_text"] == (view.reasoning_text(r.rationale, r.notes, r.value) if r.rationale else None)
        assert c["citation_notes"] == [{"reference": x.reference, "kind": x.kind, "ruling_hs6": x.ruling_hs6} for x in r.notes]
        if r.precedent is None:
            assert c["precedent"] is None
        else:
            p = r.precedent
            assert c["precedent"] == {"reference": p.reference, "member_state": p.member_state, "code": p.code,
                                      "valid_from": iso(p.valid_from), "valid_to": iso(p.valid_to),
                                      "description": p.description, "url": p.url}
    assert body["block2"]["preselected"] == (pick.code if pick.code in values else None)
    assert body["block2"]["held_code"] == held and body["block2"]["other_preselected"] == (pick.code not in values)
    assert body["block2"]["estimate_caption"] == view.ESTIMATE
    # block 3
    vote = v.hs6_vote
    assert body["block3"]["votes"] == ([{"chosen": same, "code": code, "countries": countries}
                                        for same, code, countries in view.vote_lines(vote, pick.code)] if vote is not None else [])
    assert body["block3"]["captions"] == view.rulings_captions(line, pick.code or None)
    assert body["block3"]["explanation"] == (view.explain_a(store, line, "a_hs6")[1] if status.kind == "a_hs6" else None)
    # block 4
    plan = view.block4_plan(store, line, status, pick.code)
    b4 = body["block4"]
    assert b4["origin"] == store.shipment.taric_origin
    assert b4["plan"] == {"form": plan.form, "show_cn8_lines": plan.show_cn8_lines, "show_follow": plan.show_follow,
                          "show_decided": plan.show_decided, "show_tariff": plan.show_tariff, "caption": plan.caption}
    if plan.show_cn8_lines:
        assert b4["cn8_lines"] == [{"code": c, "label": label} for c, label in view.cn8_lines(store, line, pick.code)]
        assert b4["follow"] == (view.FOLLOW if plan.show_follow else None)
    else:
        assert b4["cn8_lines"] is None and b4["follow"] is None
    change_forms = view.change_forms(store, line) if plan.show_decided else []
    if plan.form == "cn8":
        assert b4["explain_a"] == list(view.explain_a(store, line, "a_cn8"))
        assert [r["value"] for r in b4["cn8_rows"]] == [r.value for r in view.cn8_rows(store, line)]
        assert b4["preselected_cn8"] == view.preselect(store, line, status.kind, "cn8")[0] == pick.picked
    elif plan.show_decided and "CN-8" in change_forms:
        assert [r["value"] for r in b4["cn8_rows"]] == [r.value for r in view.cn8_rows(store, line)]
        assert b4["preselected_cn8"] == store.decided_cn8(line)
    else:
        assert b4["cn8_rows"] is None and b4["explain_a"] is None
    tv = line_taric_view(store, kb, n)
    if plan.form == "taric10" or plan.show_tariff or (plan.show_decided and store.decided_cn8(line)):
        assert tv is not None and b4["taric"] is not None
        t = b4["taric"]
        rows_b = view.subdivision_rows(tv)
        assert t["rows"] == [{"code": r.code, "value": r.value, "description": r.description, "duty": r.duty,
                              "anti_dumping": r.anti_dumping, "has_trade_defence": r.has_trade_defence, "suggested": r.suggested}
                             for r in rows_b]
        assert t["snapshot_date"] == iso(tv.snapshot_date) and t["origin"] == tv.origin and t["caption"] == view.tariff_caption(tv)
        assert t["rule"] == (tv.rule.value if tv.rule is not None else None) and t["taric10"] == tv.taric10
        assert t["suggestion"] == ({"code": tv.suggestion.code, "confidence": tv.suggestion.confidence} if tv.suggestion else None)
        assert t["explain_b"] == (list(view.explain_b(store, line, tv)) if plan.form == "taric10" else None)
        assert t["ezt_url"] == EZT_ONLINE_URL and t["duty_line"] == view.duty_line(tv, store.decided_taric10(line))
        for sv in tv.subdivisions:
            assert set(t["measures"][sv.code]) == set(GROUPS)
            for group in GROUPS:
                assert t["measures"][sv.code][group] == [
                    {"sid": m.sid, "measure_type": m.measure_type, "measure_type_label": m.measure_type_label, "geo_area": m.geo_area,
                     "geo_area_name": m.geo_area_name, "additional_code": m.additional_code, "duty": m.duty,
                     "regulation_id": m.regulation_id, "regulation_ref": m.regulation_ref} for m in sv.groups[group]]
            assert t["requirements_text"][sv.code] == view.requirements_text(sv)
            if tv.snapshot_date is not None:
                assert t["eu_taric_url"][sv.code] == eu_taric_url(sv.code, tv.origin, tv.snapshot_date)
        assert t["suggested_caption"] == (view.SUGGESTED_CAPTION if any(r.suggested for r in rows_b) else None)
        if plan.form == "taric10":
            assert b4["preselected_taric10"] == view.preselect(store, line, status.kind, "taric10")[0] == pick.picked
    else:
        assert b4["taric"] is None
    if plan.show_decided:
        assert b4["decided_line"] == view.explain_a(store, line, "a_change")[0] and b4["change_forms"] == change_forms
        assert b4["change_note"] == view.CHANGE_NOTE
    else:
        assert (b4["decided_line"], b4["change_forms"], b4["change_note"]) == (None, [], None)
    assert b4["offered_levels"] == list(decisions.offered_levels(status.colour, status.kind, plan.form, change_forms))
    code_display = view.code_display(store, line)
    assert b4["note_8_digits"] == (code_display.note if store.decided_cn8(line) else None)
    # the actions
    expected = decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason, code=pick.code,
                                      decided_hs6=store.decided_code(line)[0], form=pick.form, picked=pick.picked,
                                      decided_cn8=store.decided_cn8(line), decided_taric10=store.decided_taric10(line),
                                      has_taric_view=tv is not None,
                                      offered_levels=decisions.offered_levels(status.colour, status.kind, plan.form, change_forms))
    assert body["actions"] == {"accept_action": expected.accept_action, "accept_label": expected.accept_label,
                               "accept_reason": expected.accept_reason, "ask_action": expected.ask_action,
                               "ask_reason": expected.ask_reason}


@pytest.mark.parametrize("name, levels", [("review", ["hs6"]), ("cn8_pending", ["hs6", "cn8"]), ("taric_two", ["hs6", "taric10"]),
                                          ("accepted_taric", ["hs6", "cn8", "taric10"]), ("ics2_term", []), ("sent", []),
                                          ("failed", [])])
def test_the_offered_levels_per_state(client, session, planted, name, levels):
    store, nos = planted(name)
    assert detail_of(client, session, nos[name])["block4"]["offered_levels"] == levels


def test_the_actions_per_state(client, session, planted, kb):
    store, nos = planted("review", "ready", "accepted", "failed", "ics2_term", "sent", "cn8_pending", "taric_two", "no_candidate")
    actions = {name: detail_of(client, session, nos[name])["actions"] for name in nos}
    assert actions["review"] == {"accept_action": "decide_hs6", "accept_label": "Accept", "accept_reason": None,
                                 "ask_action": "ask_shipper", "ask_reason": None}
    assert actions["no_candidate"]["accept_action"] == "decide_hs6"                      # the caller then refuses ""
    assert actions["ready"]["accept_action"] == "accept_ready"
    assert actions["accepted"] == {"accept_action": None, "accept_label": "Accepted",
                                   "accept_reason": "Accepted; pick another code to change it", "ask_action": "ask_shipper", "ask_reason": None}
    assert actions["failed"]["accept_reason"] == "Locked: the check failed — re-check the line"
    assert actions["failed"]["ask_reason"] == "The check failed: re-check the line first"
    assert actions["ics2_term"]["accept_reason"] == "Locked: ICS2 unacceptable term 'spare parts' — update the description and re-check"
    assert actions["ics2_term"]["ask_reason"] == actions["sent"]["ask_reason"] == "This line asks the shipper already"
    assert actions["sent"]["accept_reason"] == "Locked: sent to the shipper — update the description and re-check"
    assert actions["cn8_pending"]["accept_action"] == "confirm_cn8"
    assert (actions["taric_two"]["accept_action"], actions["taric_two"]["ask_action"]) == ("confirm_taric10", "ask_for_taric")
    n = nos["ready"]
    line = store.get_line(n)
    store.set_decision(n, Decision(route=DecisionRoute.accepted, decided_code="8518.30"))   # a typed HS-6
    h._cn8(store, n, "8518.30", "85183000", conf=100)
    h._taric(store, kb, n)
    body = detail_of(client, session, n)
    assert body["actions"]["accept_action"] == "accept_ready" and body["block2"]["other_preselected"]
    assert body["block2"]["preselected"] is None and body["block2"]["held_code"] == "8518.30"


def test_a_covered_line_reads_both_actions_unavailable(client, session, planted, recorder):
    store, nos = planted("review", "ready")
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})
    body = detail_of(client, session, nos["review"])
    assert body["status"]["activity"] == "running" and body["status"]["badge"] == "Review"   # nothing left to run: its own status
    assert body["actions"] == {"accept_action": None, "accept_label": "Accept", "accept_reason": JOB_RUNNING,
                               "ask_action": None, "ask_reason": JOB_RUNNING}
    assert body["block4"]["offered_levels"] == []                                             # no pick while a job covers it


def test_an_unknown_or_deleted_line_is_not_found(client, session, planted):
    store, nos = planted("review", "ready")
    assert client.get("/session/lines/9", headers=session).json() == {"detail": "line 9 not found"}
    store.delete_line(nos["review"])
    assert client.get(f"/session/lines/{nos['review']}", headers=session).status_code == 404
    assert client.get("/session/lines/1", headers={SESSION: "0" * 32}).status_code == 404
