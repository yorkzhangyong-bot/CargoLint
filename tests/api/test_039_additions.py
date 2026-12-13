"""The six read-only additions to the API (feature 039, FR-048, SC-012; contracts/api-additions.md; research R-04): the
line detail for the clerk's pick, against the view's functions and the rule and against the Streamlit page itself; the
decided codes; the CN-8's precedent at the TARIC-10 pick; the waiting texts of a queue entry; the origin codes; the
floor in the rules. Nothing is written, no model is called, no secret is answered, and each answer comes within a
second."""
from __future__ import annotations

import re
import time
from datetime import date

import pytest

from agent import decisions
from agent.agent import line_taric_view
from agent.config import get_settings
from agent.schemas import Precedent
from tests.api.conftest import PASSWORD, SESSION
from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.integration

FEATURE = "039"
JOB_RUNNING = "a job is running on this line"
ACCEPTED = "Accepted; pick another code to change it"
PLAIN_QUESTION = "Please state the exact product name, the material and the intended use."
LEVELS = {"cn8": "CN-8", "taric10": "TARIC-10"}
KEY = "sk-or-v1-feature039testkeyvalue0000000000000000"
DEMO_PASSWORD = 'pa$$"w\\ord39'
LIMIT_S = 1.0


@pytest.fixture
def recorder(monkeypatch):
    return h.JobRecorder().install(monkeypatch)


def get_detail(client, session, n, **params):
    response = client.get(f"/session/lines/{n}", headers=session, params={k: v for k, v in params.items() if v is not None})
    assert response.status_code == 200, response.text
    return response.json()


def snapshot(store):
    """Every live line's versions and the audit trail: a read leaves both as they were."""
    return [[v.model_dump() for v in line.versions] for line in store.lines], [r.model_dump() for r in store.shipment.audit]


def expected(store, kb, line, *, hs6=None, level=None, picked=None) -> dict:
    """The contract's mapping (contracts/api-additions.md §1) on the view's functions and agent.decisions."""
    status = view.line_status(store, line)
    pick = view.default_pick(store, line, status)
    code = hs6.strip() if hs6 is not None else pick.code
    plan = view.block4_plan(store, line, status, code, change_level=LEVELS.get(level))
    opened = view.preselect(store, line, status.kind, plan.form)[0] if plan.form else None
    chosen = picked.strip() if picked is not None else opened
    default_plan = view.block4_plan(store, line, status, pick.code)
    default_forms = view.change_forms(store, line) if default_plan.show_decided else []
    offered = decisions.offered_levels(status.colour, status.kind, default_plan.form, default_forms)
    tv = line_taric_view(store, kb, line.line_no)
    cells = view.row_cells(store, line, status, selected=code if hs6 is not None else None)
    vote = line.current.hs6_vote
    a = decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason, code=code,
                               decided_hs6=store.decided_code(line)[0], form=plan.form, picked=chosen,
                               decided_cn8=store.decided_cn8(line), decided_taric10=store.decided_taric10(line),
                               has_taric_view=tv is not None, level=level, offered_levels=offered)
    return {"code": cells.code, "confidence": cells.conf,
            "votes": ([{"chosen": same, "code": c, "countries": k} for same, c, k in view.vote_lines(vote, code)]
                      if vote is not None else []),
            "captions": view.rulings_captions(line, code or None),
            "plan": {"form": plan.form, "show_cn8_lines": plan.show_cn8_lines, "show_follow": plan.show_follow,
                     "show_decided": plan.show_decided, "show_tariff": plan.show_tariff, "caption": plan.caption},
            "cn8_lines": ([{"code": c, "label": label} for c, label in view.cn8_lines(store, line, code)]
                          if plan.show_cn8_lines else None),
            "opened": opened, "chosen": chosen,
            "actions": {"accept_action": a.accept_action, "accept_label": a.accept_label, "accept_reason": a.accept_reason,
                        "ask_action": a.ask_action, "ask_reason": a.ask_reason}}


def assert_follows(body: dict, exp: dict) -> None:
    """The parts of the detail that follow the pick (contracts/api-additions.md §1, "What follows the pick")."""
    assert (body["status"]["code"], body["status"]["confidence"]) == (exp["code"], exp["confidence"])
    assert body["block3"]["votes"] == exp["votes"] and body["block3"]["captions"] == exp["captions"]
    assert body["block4"]["plan"] == exp["plan"] and body["block4"]["cn8_lines"] == exp["cn8_lines"]
    assert body["actions"] == exp["actions"]


# --------------------------------------------------------------------------- addition 1: the detail for the clerk's pick
def test_the_detail_for_a_second_candidate_follows_it_and_writes_nothing(client, session, planted, kb, guard):
    store, nos = planted("review", "hs6_veto")
    before = snapshot(store)
    for name in ("review", "hs6_veto"):
        n = nos[name]
        line = store.get_line(n)
        body = get_detail(client, session, n, hs6="8543.70")
        exp = expected(store, kb, line, hs6="8543.70")
        assert_follows(body, exp)
        assert body["status"]["code"] == "8543.70" and body["block4"]["plan"]["show_cn8_lines"]
        assert body["actions"]["accept_action"] == "decide_hs6"
    veto = get_detail(client, session, nos["hs6_veto"], hs6="8543.70")["block3"]["votes"]
    assert [v["code"] for v in veto if v["chosen"]] == ["8543.70"]                       # the marks moved with the pick
    assert [v["code"] for v in get_detail(client, session, nos["hs6_veto"])["block3"]["votes"] if v["chosen"]] == ["9405.21"]
    assert snapshot(store) == before and guard.calls == 0


def test_an_empty_or_typed_code_and_the_white_space_around_a_value(client, session, planted, kb, guard):
    store, nos = planted("review", "taric_two")
    n = nos["review"]
    line = store.get_line(n)
    before = snapshot(store)
    empty = get_detail(client, session, n, hs6="")
    assert_follows(empty, expected(store, kb, line, hs6=""))
    assert empty["block4"]["plan"]["caption"] == "Choose a candidate, or type the HS-6 code."
    assert empty["actions"]["accept_action"] == "decide_hs6" and empty["status"]["code"] == "—"
    typed = get_detail(client, session, n, hs6="7318.16")
    assert_follows(typed, expected(store, kb, line, hs6="7318.16"))
    assert typed["block4"]["plan"]["caption"] == "No CN-8 line under 7318.16." and typed["block4"]["cn8_lines"] == []
    assert get_detail(client, session, n, hs6=" 8543.70 ") == get_detail(client, session, n, hs6="8543.70")
    m = nos["taric_two"]
    other = get_detail(client, session, m, hs6="8714.91")                                   # another HS-6 at the TARIC-10 pick
    assert_follows(other, expected(store, kb, store.get_line(m), hs6="8714.91"))
    assert [c["code"] for c in other["block4"]["cn8_lines"]] == ["8714 91 10", "8714 91 30", "8714 91 90"]
    assert other["block4"]["plan"]["form"] is None and other["block4"]["taric"] is None
    assert snapshot(store) == before and guard.calls == 0


def test_the_levels_of_change_the_code_at_on_a_decided_line(client, session, planted, kb, guard):
    store, nos = planted("accepted_taric")
    n = nos["accepted_taric"]
    line = store.get_line(n)
    before = snapshot(store)
    cn8 = get_detail(client, session, n, level="cn8")
    assert_follows(cn8, expected(store, kb, line, level="cn8"))
    b4 = cn8["block4"]
    assert b4["plan"]["form"] == "cn8" and b4["plan"]["show_decided"] and b4["plan"]["show_tariff"]
    assert [r["value"] for r in b4["cn8_rows"]] == [r.value for r in view.cn8_rows(store, line)]
    assert b4["preselected_cn8"] == store.decided_cn8(line) == "73181558" and b4["explain_a"] is None
    assert b4["taric"]["explain_b"] is None and b4["decided_line"] == view.explain_a(store, line, "a_change")[0]
    t10 = get_detail(client, session, n, level="taric10")
    assert_follows(t10, expected(store, kb, line, level="taric10"))
    b4 = t10["block4"]
    assert b4["plan"]["form"] == "taric10" and b4["plan"]["show_decided"] and not b4["plan"]["show_tariff"]
    tv = line_taric_view(store, kb, n)
    assert [r["value"] for r in b4["taric"]["rows"]] == [r.value for r in view.subdivision_rows(tv)]
    assert b4["taric"]["explain_b"] == list(view.explain_b(store, line, tv))
    assert b4["preselected_taric10"] == store.decided_taric10(line) == "7318155810"
    assert b4["taric"]["ezt_code"] == "7318155810 CN"
    assert snapshot(store) == before and guard.calls == 0


def test_a_picked_code_names_its_action_and_the_ezt_code(client, session, planted, kb, guard):
    store, nos = planted("accepted_taric", "cn8_pending", "taric_two")
    before = snapshot(store)
    n = nos["accepted_taric"]
    same = get_detail(client, session, n, level="taric10", picked="7318155810")
    assert same["actions"] == expected(store, kb, store.get_line(n), level="taric10", picked="7318155810")["actions"]
    assert (same["actions"]["accept_action"], same["actions"]["accept_label"], same["actions"]["accept_reason"]) == \
        (None, "Accepted", ACCEPTED)
    other = get_detail(client, session, n, level="taric10", picked="7318155890")
    assert other["actions"]["accept_action"] == "confirm_taric10" and other["block4"]["taric"]["ezt_code"] == "7318155890 CN"
    assert get_detail(client, session, n, level="taric10", picked=" 7318155890 ") == other
    m = nos["taric_two"]
    picked = get_detail(client, session, m, picked="7318155890")
    assert_follows(picked, expected(store, kb, store.get_line(m), picked="7318155890"))
    assert picked["actions"]["accept_action"] == "confirm_taric10" and picked["block4"]["taric"]["ezt_code"] == "7318155890 CN"
    assert picked["block4"]["preselected_taric10"] == get_detail(client, session, m)["block4"]["preselected_taric10"]
    k = nos["cn8_pending"]
    cn8 = get_detail(client, session, k, picked="95030010")
    assert_follows(cn8, expected(store, kb, store.get_line(k), picked="95030010"))
    assert cn8["actions"]["accept_action"] == "confirm_cn8" and cn8["block4"]["preselected_cn8"] == "95030095"
    assert snapshot(store) == before and guard.calls == 0


def test_the_decided_code_picked_again_accepts_a_ready_line(client, session, planted, kb, guard):
    store, nos = planted("ready_taric", origin="US")
    n = nos["ready_taric"]
    line = store.get_line(n)
    assert "CN-8" in view.change_forms(store, line)
    body = get_detail(client, session, n, level="cn8", picked=store.decided_cn8(line))
    assert body["actions"] == expected(store, kb, line, level="cn8", picked=store.decided_cn8(line))["actions"]
    assert body["actions"]["accept_action"] == "accept_ready" and guard.calls == 0


def test_a_level_the_line_does_not_offer_and_the_refused_parameters(client, session, planted, kb):
    store, nos = planted("review")
    n = nos["review"]
    before = snapshot(store)
    body = get_detail(client, session, n, level="cn8")
    reason = decisions.LEVEL_NOT_OFFERED.format(level="cn8")
    assert body["actions"] == {"accept_action": None, "accept_label": "Accept", "accept_reason": reason,
                               "ask_action": None, "ask_reason": reason}
    assert body["actions"] == expected(store, kb, store.get_line(n), level="cn8")["actions"]
    for params in ({"level": "hs6"}, {"level": "x"}, {"hs6": "1" * 17}, {"picked": "1" * 17}, {"hs6": " " * 17}):
        response = client.get(f"/session/lines/{n}", headers=session, params=params)
        assert response.status_code == 422, params
    assert client.get(f"/session/lines/{n}", headers=session, params={"hs6": "1" * 16}).status_code == 200
    assert client.get("/session/lines/99", headers=session, params={"hs6": "8543.70"}).status_code == 404
    assert snapshot(store) == before


def test_a_covered_line_keeps_both_actions_unavailable_whatever_the_pick(client, session, planted, recorder):
    store, nos = planted("review", "accepted_taric")
    recorder.keep_running()
    client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]})   # covers every line
    running = {"accept_action": None, "accept_label": "Accept", "accept_reason": JOB_RUNNING, "ask_action": None,
               "ask_reason": JOB_RUNNING}
    for n, params in ((nos["review"], {"hs6": "8543.70"}), (nos["review"], {"hs6": ""}),
                      (nos["accepted_taric"], {"level": "taric10", "picked": "7318155890"})):
        body = get_detail(client, session, n, **params)
        assert body["status"]["activity"] == "running" and body["actions"] == running, params


@pytest.mark.parametrize("name", [*h.CN_STATES, "ready_taric"])
def test_a_request_with_no_parameter_is_answered_for_the_default_pick(client, session, planted, kb, name):
    store, nos = planted(name, origin="US" if name == "ready_taric" else "CN")
    n = nos[name]
    line = store.get_line(n)
    body = get_detail(client, session, n)
    status = view.line_status(store, line)
    pick = view.default_pick(store, line, status)
    exp = expected(store, kb, line)
    assert_follows(body, exp)
    assert exp["opened"] == pick.picked and exp["plan"]["form"] == pick.form
    row = next(r for r in client.get("/session/lines", headers=session).json()["lines"] if r["line_no"] == n)
    assert body["status"] == row                                                           # the row as the list has it


# --------------------------------------------------------------------------- addition 1: the actions and the endpoints
def ask(client, session, n, level=None):
    return client.post(f"/session/lines/{n}/ask-shipper", headers=session, json={} if level is None else {"level": level})


def test_ask_shipper_with_another_hs6_at_the_taric10_pick_asks_the_plain_question(client, session, planted, recorder):
    store, nos = planted("taric_two")
    n = nos["taric_two"]
    body = get_detail(client, session, n, hs6="8714.91")
    assert (body["actions"]["accept_action"], body["actions"]["ask_action"]) == ("decide_hs6", "ask_shipper")
    plain = ask(client, session, n, "hs6")                                                  # what the client sends then
    line = store.get_line(n)
    assert plain.status_code == 200 and plain.json()["question"] == PLAIN_QUESTION and line.current.taric.question is None
    store2, nos2 = planted("taric_two")
    m = nos2["taric_two"]
    assert get_detail(client, session, m)["actions"]["ask_action"] == "ask_for_taric"
    taric = ask(client, session, m)                                                         # no level: the subdivision
    assert taric.status_code == 200 and taric.json()["question"] == h.TARIC_QUESTION
    assert store2.get_line(m).current.taric.question == h.TARIC_QUESTION


def test_each_action_the_detail_names_is_the_one_its_request_performs(client, session, planted, recorder):
    cases = [  # (state, the pick, the request the client sends for the named action)
        ("review", {"hs6": "8543.70"}, ("decision", "hs6", "8543.70")),
        ("cn8_pending", {"picked": "95030010"}, ("decision", "cn8", "95030010")),
        ("taric_two", {"picked": "7318155890"}, ("decision", "taric10", "7318155890")),
        ("ready", {}, ("accept", None, None)),
    ]
    for state, pick, (kind, level, code) in cases:
        store, nos = planted(state)
        n = nos[state]
        named = get_detail(client, session, n, **pick)["actions"]["accept_action"]
        if kind == "decision":
            response = client.post(f"/session/lines/{n}/decision", headers=session, json={"level": level, "code": code})
        else:
            response = client.post(f"/session/lines/{n}/accept", headers=session)
        assert response.status_code == 200, response.text
        assert response.json()["action"] == named, state
    asks = [("review", "ask_shipper", PLAIN_QUESTION), ("taric_two", "ask_for_taric", h.TARIC_QUESTION)]
    for state, action, question in asks:
        store, nos = planted(state)
        n = nos[state]
        assert get_detail(client, session, n)["actions"]["ask_action"] == action
        response = ask(client, session, n)
        assert response.status_code == 200 and response.json()["question"] == question, state


# --------------------------------------------------------------------------- addition 2: the decided codes
@pytest.mark.parametrize("name", [*h.CN_STATES, "ready_taric"])
def test_decided_names_the_written_codes_and_ignores_the_pick(client, session, planted, name):
    store, nos = planted(name, origin="US" if name == "ready_taric" else "CN")
    n = nos[name]
    line = store.get_line(n)
    written = {"hs6": store.decided_code(line)[0], "cn8": store.decided_cn8(line), "taric10": store.decided_taric10(line)}
    assert get_detail(client, session, n)["decided"] == written
    for params in ({"hs6": "8543.70"}, {"hs6": ""}, {"level": "cn8"}, {"level": "taric10", "picked": "7318155890"}):
        assert get_detail(client, session, n, **params)["decided"] == written, params


def test_decided_holds_each_level_in_the_stores_own_form(client, session, planted):
    store, nos = planted("accepted_taric", "cn8_pending", "review")
    assert get_detail(client, session, nos["accepted_taric"])["decided"] == {"hs6": "7318.15", "cn8": "73181558",
                                                                              "taric10": "7318155810"}
    assert get_detail(client, session, nos["review"])["decided"] == {"hs6": None, "cn8": None, "taric10": None}


# --------------------------------------------------------------------------- addition 3: the CN-8's precedent
PRECEDENT = Precedent(reference="DE-73181558-07", member_state="DE", code="7318155800", description="hexagon bolts",
                      valid_from=date(2025, 3, 1), valid_to=None, url="https://ec.europa.eu/taxation_customs/dds2/ebti")


def with_cn8_precedent(store, n):
    v = store.get_line(n).current
    v.cn8 = v.cn8.model_copy(update={"precedent": PRECEDENT})


def test_the_cn8_precedent_shows_at_the_taric10_pick_and_nowhere_else(client, session, planted):
    store, nos = planted("taric_two", "accepted_taric")
    for name in ("taric_two", "accepted_taric"):
        with_cn8_precedent(store, nos[name])
    shown = {"reference": "DE-73181558-07", "member_state": "DE", "code": "7318155800", "valid_from": "2025-03-01",
             "valid_to": None, "description": "hexagon bolts", "url": "https://ec.europa.eu/taxation_customs/dds2/ebti"}
    assert get_detail(client, session, nos["taric_two"])["block4"]["cn8_precedent"] == shown
    assert get_detail(client, session, nos["accepted_taric"], level="taric10")["block4"]["cn8_precedent"] == shown
    assert get_detail(client, session, nos["accepted_taric"])["block4"]["cn8_precedent"] is None
    assert get_detail(client, session, nos["accepted_taric"], level="cn8")["block4"]["cn8_precedent"] is None
    assert get_detail(client, session, nos["taric_two"], hs6="8714.91")["block4"]["cn8_precedent"] is None


@pytest.mark.parametrize("name", [s for s in h.CN_STATES if s not in ("taric_two", "taric_many", "taric_one_td")])
def test_no_cn8_precedent_away_from_the_taric10_pick(client, session, planted, name):
    store, nos = planted(name)
    body = get_detail(client, session, nos[name])
    assert body["block4"]["plan"]["form"] != "taric10" and body["block4"]["cn8_precedent"] is None


# --------------------------------------------------------------------------- addition 4: the waiting texts of a queue entry
def test_each_queue_entry_carries_its_waiting_texts(client, session, planted, recorder):
    store, nos = planted("review", "ics2_term", "cn8_pending")
    recorder.keep_running()
    first = client.post(f"/session/lines/{nos['review']}/decision", headers=session, json={"level": "hs6", "code": "8543.70"})
    assert first.json()["job_state"] == "running"                                           # a line job holds the slot
    edit = client.post(f"/session/lines/{nos['ics2_term']}/recheck", headers=session,
                       json={"description": "Brake pads for bicycles, steel"})
    typed = client.post("/session/checks/text", headers=session, json={"descriptions": ["Wooden chopsticks", "Gift"]})
    steps = client.post(f"/session/lines/{nos['cn8_pending']}/decision", headers=session, json={"level": "cn8", "code": "95030095"})
    assert (edit.json()["state"], typed.json()["state"], steps.json()["job_state"]) == ("queued", "queued", "queued")
    queue = client.get("/session", headers=session).json()["queue"]
    assert queue == [{"job_id": "j2", "kind": "recheck", "line_no": nos["ics2_term"], "texts": ["", "Brake pads for bicycles, steel"]},
                     {"job_id": "j3", "kind": "check", "line_no": None, "texts": ["Wooden chopsticks", "Gift"]},
                     {"job_id": "j4", "kind": "finer_codes", "line_no": nos["cn8_pending"], "texts": None}]


def test_a_file_check_that_waits_for_another_sessions_check_has_no_texts(client, session, recorder):
    recorder.keep_running()
    assert client.post("/session/checks/text", headers=session, json={"descriptions": ["Ceramic coffee mugs"]}).status_code == 202
    other = {SESSION: client.post("/sessions").json()["session_id"]}
    waiting = client.post("/session/checks/sample", headers=other, json={})
    assert waiting.status_code == 202 and waiting.json()["state"] == "queued"
    body = client.get("/session", headers=other).json()
    assert body["queue"] == [{"job_id": "j1", "kind": "check", "line_no": None, "texts": None}] and body["job"] is None


# --------------------------------------------------------------------------- addition 5: the origin codes
def test_the_origin_codes_need_no_session_and_sit_behind_the_gate(client, gate):
    response = client.get("/origins")
    assert response.status_code == 200 and response.json() == {"codes": list(view.ORIGIN_CODES)}
    assert response.json()["codes"][:2] == ["AD", "AE"] and "CN" in response.json()["codes"]
    gate("demo-pass")
    assert client.get("/origins").status_code == 401
    assert client.get("/origins", headers={PASSWORD: "wrong"}).json() == {"detail": "Wrong password."}
    assert client.get("/origins", headers={PASSWORD: "demo-pass"}).json() == {"codes": list(view.ORIGIN_CODES)}


# --------------------------------------------------------------------------- addition 6: the floor in the rules
def test_the_rules_carry_the_floor_read_only(client, session, planted, kb):
    assert client.get("/session/rules", headers=session).json() == {
        "threshold": 85, "hybrid": True, "source": "session", "floor": get_settings().auto_accept_floor}
    store = h._store(auto_accept_floor=91)
    with h.ModelGuard():
        h.build_state(store, kb, "review")
    planted(store=store)
    assert client.get("/session/rules", headers=session).json() == {"threshold": 85, "hybrid": True, "source": "shipment",
                                                                     "floor": 91}
    put = client.put("/session/rules", headers=session, json={"threshold": 90, "floor": 50})
    assert put.status_code == 200 and put.json() == {"threshold": 90, "hybrid": True, "source": "shipment"}
    assert client.get("/session/rules", headers=session).json()["floor"] == 91 and store.shipment.auto_accept_floor == 91
    assert client.get("/session", headers=session).json()["rules"] == {"threshold": 90, "hybrid": True, "source": "shipment"}


# --------------------------------------------------------------------------- all: no secret, within a second
def _assert_clean(text: str) -> None:
    for value in (KEY, DEMO_PASSWORD, DEMO_PASSWORD.replace('"', '\\"').replace("\\", "\\\\"), DEMO_PASSWORD.replace('"', '""')):
        assert value not in text, text[:300]


def addition_requests(client, headers, nos):
    return [
        ("detail", lambda: client.get(f"/session/lines/{nos['review']}", headers=headers)),
        ("detail hs6", lambda: client.get(f"/session/lines/{nos['review']}", headers=headers, params={"hs6": "8543.70"})),
        ("detail level", lambda: client.get(f"/session/lines/{nos['accepted_taric']}", headers=headers,
                                            params={"level": "taric10", "picked": "7318155890"})),
        ("detail picked", lambda: client.get(f"/session/lines/{nos['taric_two']}", headers=headers, params={"picked": "7318155890"})),
        ("session", lambda: client.get("/session", headers=headers)),
        ("origins", lambda: client.get("/origins", headers=headers)),
        ("rules", lambda: client.get("/session/rules", headers=headers)),
    ]


def test_no_answer_of_the_additions_holds_a_secret(client, session, planted, gate, monkeypatch):
    store, nos = planted("review", "accepted_taric", "taric_two")
    monkeypatch.setenv("OPENROUTER_API_KEY", KEY)
    gate(DEMO_PASSWORD)
    headers = {**session, PASSWORD: DEMO_PASSWORD}
    with h.ModelGuard():
        for name, call in addition_requests(client, headers, nos):
            response = call()
            assert response.status_code == 200, (name, response.text[:200])
            _assert_clean(response.text)
            _assert_clean(str(response.headers))


def test_each_addition_answers_within_a_second_with_no_model_call(client, session, planted):
    store, nos = planted("review", "accepted_taric", "taric_two")
    with h.ModelGuard() as guard:
        for name, call in addition_requests(client, session, nos):
            start = time.perf_counter()
            response = call()
            elapsed = time.perf_counter() - start
            assert response.status_code == 200 and elapsed < LIMIT_S, f"{name}: {response.status_code}, {elapsed:.2f} s"
    assert guard.calls == 0


# --------------------------------------------------------------------------- addition 1 against the Streamlit page (§7)
def plain(text: str) -> str:
    return re.sub(r"\\(.)", r"\1", text or "")


VOTE = re.compile(r"^:(?:green\[✓\]|red\[✗\]) (\S+) · (.*)$")
CN8_LINE = re.compile(r"^`(\d{4} \d{2} \d{2})` ")
RULINGS = re.compile(r"^(\d+ of \d+ agree with |No relevant rulings found\.$|Sent to review by the rulings|No rulings indexed for chapter)")


def open_line(at):
    """The open line's expander (ui/table.py): every block of the line is inside it."""
    found = [e for e in at.expander if e.label.startswith("Line ")]
    assert len(found) == 1, [e.label for e in at.expander]
    return found[0]


def page_view(at, n, vn) -> dict:
    """What the page rendered for the open line: its vote lines, captions, CN-8 lines, the open form with its pick rows
    (read from the pick buttons' keys, `pick_{n}_{vn}_{kind}_{form}_{value}`), and the two buttons."""
    box = open_line(at)
    markdown = [m.value for m in box.markdown]
    captions = [plain(c.value) for c in box.caption]
    votes = []
    for text in markdown:
        m = VOTE.match(text)
        if m:
            votes.append({"chosen": text.startswith(":green"), "code": m.group(1), "countries": plain(m.group(2))})
    key = re.compile(rf"^pick_{n}_{vn}_(?:a_cn8|b|a_change)_(cn8|taric10)_(.+)$")
    found = [(m.group(1), m.group(2), b.label) for b in box.button if b.key and (m := key.match(b.key))]
    forms = sorted({form for form, _, _ in found})
    assert len(forms) <= 1, forms
    accept, ask_ = at.button(key=f"accept_{n}_{vn}"), at.button(key=f"ask_{n}_{vn}")
    return {"votes": votes, "captions": captions, "rulings": [c for c in captions if RULINGS.match(c)],
            "cn8_lines": [m.group(1) for m in map(CN8_LINE.match, markdown) if m],
            "form": forms[0] if forms else None, "rows": [value for _, value, _ in found],
            "picked": [value for _, value, label in found if label == "◉ Picked"], "codes": [c.value for c in box.code],
            "accept": (accept.label, accept.disabled, accept.help or None), "ask": (ask_.disabled, ask_.help or None)}


PAGE_CASES = [  # (state, what the clerk does on the page, the same pick as the detail's query)
    ("review", ("radio", "8543.70"), {"hs6": "8543.70"}),
    ("hs6_veto", ("radio", "8543.70"), {"hs6": "8543.70"}),
    ("review", ("typed", "7318.16"), {"hs6": "7318.16"}),
    ("cn8_pending", ("pick", "a_cn8_cn8", "95030010"), {"picked": "95030010"}),
    ("taric_two", ("pick", "b_taric10", "7318155890"), {"picked": "7318155890"}),
    ("accepted_taric", ("level", "CN-8"), {"level": "cn8"}),
    ("accepted_taric", ("level", "TARIC-10"), {"level": "taric10"}),
]


@pytest.mark.parametrize("state, action, query", PAGE_CASES, ids=[f"{c[0]}-{c[1][0]}-{c[1][-1]}" for c in PAGE_CASES])
def test_the_detail_for_a_pick_equals_what_the_page_shows(client, session, planted, kb, recorder, state, action, query):
    store, nos = planted(state)
    n = nos[state]
    vn = store.get_line(n).current.version_no
    before = snapshot(store)
    with h.ModelGuard() as guard:
        at = h.app(store, kb).run()
        at.button(key=f"open_{n}").click().run()
        if action[0] == "radio":
            at.radio(key=f"pick_{n}_{vn}_hs6").set_value(action[1]).run()
        elif action[0] == "typed":
            at.radio(key=f"pick_{n}_{vn}_hs6").set_value(view.OTHER).run()
            at.text_input(key=f"typed_{n}_{vn}").set_value(action[1]).run()
        elif action[0] == "pick":
            at.button(key=f"pick_{n}_{vn}_{action[1]}_{action[2]}").click().run()
        else:
            at.segmented_control(key=f"change_level_{n}_{vn}").set_value(action[1]).run()
        assert not at.exception
        body = get_detail(client, session, n, **query)
    page = page_view(at, n, vn)
    form = page["form"]
    assert body["block4"]["plan"]["form"] == form
    assert page["votes"] == body["block3"]["votes"]
    assert page["rulings"] == body["block3"]["captions"]
    if body["block4"]["plan"]["caption"]:
        assert body["block4"]["plan"]["caption"] in page["captions"]
    if body["block4"]["cn8_lines"] is not None:
        assert page["cn8_lines"] == [c["code"] for c in body["block4"]["cn8_lines"]]
    else:
        assert page["cn8_lines"] == []
    b4 = body["block4"]
    if form == "cn8":
        assert page["rows"] == [r["value"] for r in b4["cn8_rows"]]
        assert page["picked"] == [query.get("picked", b4["preselected_cn8"])]
    elif form == "taric10":
        assert page["rows"] == [r["value"] for r in b4["taric"]["rows"]]
        assert page["picked"] == [query.get("picked", b4["preselected_taric10"])]
        assert b4["taric"]["ezt_code"] in page["codes"]                                   # the subdivision the page shows
    else:
        assert page["rows"] == []
    a = body["actions"]
    assert page["accept"] == (a["accept_label"], a["accept_action"] is None, a["accept_reason"])
    assert page["ask"] == (a["ask_action"] is None, a["ask_reason"])
    assert snapshot(store) == before and guard.calls == 0 and not recorder.jobs
