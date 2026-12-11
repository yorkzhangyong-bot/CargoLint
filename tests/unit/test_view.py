"""The view module (feature 005, contracts/view.md): the status mapping, texts, codes, counts, rows and captions. Pure:
no Streamlit, no model."""
from __future__ import annotations

import re

import pytest

from tests.ui import harness as h
from ui import view

pytestmark = pytest.mark.unit


@pytest.fixture(scope="module")
def kb():
    return h.make_kb()


@pytest.fixture(scope="module")
def states(kb):
    (cn, cn_nos), (us, us_nos) = h.all_states(kb)
    return {"cn": cn, "cn_nos": cn_nos, "us": us, "us_nos": us_nos}


def status(states, name, activity=None):
    store = states["us"] if name == "ready_taric" else states["cn"]
    nos = states["us_nos"] if name == "ready_taric" else states["cn_nos"]
    return view.line_status(store, store.get_line(nos[name]), activity)


# --------------------------------------------------------------------------- §1 the mapping (SC-004)
LOCK_TAIL = " — update the description and re-check"


@pytest.mark.parametrize("name, text, kind, lock, question", [
    ("failed", "Check failed", "c_failed", "Locked: the check failed — re-check the line", None),
    ("ics2_term", "Ask: what exactly is “spare parts”?", "c", "Locked: ICS2 unacceptable term 'spare parts'" + LOCK_TAIL,
     "“spare parts” is not accepted as a goods description. Please state the exact product name, the material and the "
     "intended use."),
    ("firm_stop_word", "Ask: what exactly is “gift”?", "c", "Locked: firm stop word 'gift'" + LOCK_TAIL,
     "“gift” is not accepted as a goods description. Please state the exact product name, the material and the intended "
     "use."),
    ("vague_close", "Ask: material, product name, use?", "c", "Locked: vague description" + LOCK_TAIL,
     "The description is too general for customs. Please state the exact product name, the material and the intended use."),
    ("vague_high", "Ask: material, product name, use?", "c", "Locked: vague description" + LOCK_TAIL,
     "The description is too general for customs. Please state the exact product name, the material and the intended use."),
    ("unreadable", "Ask: unreadable line", "c", "Locked: the description could not be read" + LOCK_TAIL,
     "We could not read this line of your document. Please state the exact product name, the material and the intended "
     "use."),
    ("cn8_question", "Ask: the toy cars incorporate a motor?", "c",
     "Locked: the CN-8 depends on whether the toy cars incorporate a motor" + LOCK_TAIL,
     "Please confirm whether the toy cars incorporate a motor."),
    ("sent", "Ask: what exactly are the goods?", "c", "Locked: sent to the shipper" + LOCK_TAIL,
     "Please state the exact product name, the material and the intended use."),
    ("taric_question", "Ask: which TARIC subdivision applies?", "c", "Locked: sent to the shipper" + LOCK_TAIL,
     h.TARIC_QUESTION),
])
def test_red_rows(states, name, text, kind, lock, question):
    s = status(states, name)
    assert (s.colour, s.text, s.action, s.kind) == ("red", text, "Update", kind)
    assert s.lock_reason == lock and s.question == question
    assert not s.selectable and not s.accepted


@pytest.mark.parametrize("name, text, kind", [
    ("cn8_error", None, "a_cn8"),                      # row 8: the CN-8 step failed
    ("review", "Pick: 3 candidates", "a_hs6"),
    ("ready_to_accept", "Confirm: 8452 90", "a_hs6"),
    ("no_candidate", "Pick: no candidate", "a_hs6"),
    ("cn8_missing", "Pick: CN-8, 19 lines", "a_cn8"),  # row 10
    ("cn8_pending", "Pick: CN-8, 19 lines", "a_cn8"),  # row 11
    ("taric_missing", "Confirm: 9503 00 95", "a_cn8"),  # row 12
    ("taric_two", "Pick: 10 or 90", "b"),
    ("taric_many", "Pick: 9 options, 3 AD", "b"),
    ("taric_one_td", "Confirm: 7318 15 68 00", "b"),
])
def test_yellow_rows(states, name, text, kind):
    s = status(states, name)
    if name == "cn8_error":
        n = len(states["cn"].index.cn8_lines("6109.10"))
        text = f"Pick: CN-8, {n} lines" if n != 1 else "Pick: CN-8, 1 line"
    assert (s.colour, s.text, s.action, s.kind) == ("yellow", text, "Choose", kind)
    assert s.lock_reason is None and s.question is None and not s.selectable


@pytest.mark.parametrize("name, text, selectable", [
    ("ready", "Ready", True), ("ready_not_loaded", "Ready", True), ("ready_taric", "Ready", True),
    ("accepted", "Accepted", False), ("accepted_taric", "Accepted", False),
])
def test_green_rows(states, name, text, selectable):
    s = status(states, name)
    assert (s.colour, s.text, s.action, s.kind) == ("green", text, "Change", "a_change")
    assert s.selectable is selectable and s.accepted is (text == "Accepted") and s.lock_reason is None


def test_grey_rows(states, kb):
    assert (status(states, "pending").colour, status(states, "pending").text) == ("grey", "Not checked yet")
    running = status(states, "pending", "running")
    assert (running.colour, running.text, running.action, running.kind) == ("grey", "Running stop-word check…", None, None)
    assert status(states, "cn8_missing", "running").text == "Running CN-8 step…"
    assert status(states, "cn8_missing", "queued").text == "Queued: CN-8 step"
    assert status(states, "taric_missing", "running").text == "Running TARIC step…"
    assert status(states, "ics2_term", "recheck_queued").text == "Queued: re-check"
    store = h._store()
    n = h._clear(store, kb, "Ceramic coffee mugs")           # checked but not classified: the HS-6 step is next
    assert view.line_status(store, store.get_line(n), "running").text == "Running HS-6 step…"


def test_a_running_job_on_a_line_with_nothing_left_shows_its_own_status(states):
    assert status(states, "ready", "running").text == "Ready"
    assert status(states, "ics2_term", "running").colour == "red"


def test_row_8_needs_the_failed_choice_under_the_decided_hs6(kb):
    store, nos = h.store_with("cn8_error", kb=kb)
    store.set_threshold(99)                                   # 94 % < 99: the HS-6 is no longer decided
    s = view.line_status(store, store.get_line(nos["cn8_error"]))
    assert (s.colour, s.text, s.kind) == ("yellow", "Pick: 1 candidate", "a_hs6")


def test_value_domains_and_no_generic_texts(states):
    names = list(states["cn_nos"]) + ["ready_taric"]
    for name in names:
        for activity in (None, "running", "queued", "recheck_queued"):
            s = status(states, name, activity)
            assert s.kind in ("a_hs6", "a_cn8", "a_change", "b", "c", "c_failed", None)
            assert s.action in ("Choose", "Update", "Change", None)
            assert s.colour in ("green", "yellow", "red", "grey")
            assert s.text not in ("Review", "Needs action") and "to confirm" not in s.text   # SC-003
            assert len(s.text) <= view.STATUS_MAX


def test_no_generic_texts_on_the_sample():
    store = h.sample_store()
    for line in store.lines:
        s = view.line_status(store, line)
        assert s.text not in ("Review", "Needs action") and "to confirm" not in s.text


def test_long_status_texts_are_cut_but_lock_reasons_are_not(kb):
    store = h._store()
    n = h._clear(store, kb, "Plastic toy cars", "塑料玩具车")
    h._classify(store, n, [("9503.00", 95)])
    attribute = "whether the goods are made of steel, aluminium, plastics or several of these materials"
    h._cn8(store, n, "9503.00", None, attribute=attribute, question=f"Ask the shipper for: {attribute}")
    s = view.line_status(store, store.get_line(n))
    assert len(s.text) == view.STATUS_MAX and s.text.endswith("…")
    assert s.lock_reason == f"Locked: the CN-8 depends on {attribute}" + LOCK_TAIL


# --------------------------------------------------------------------------- next_step
def test_next_step(states, kb):
    cn, nos = states["cn"], states["cn_nos"]
    assert view.next_step(cn, cn.get_line(nos["pending"])) == "stop-word check"
    assert view.next_step(cn, cn.get_line(nos["cn8_missing"])) == "CN-8 step"
    assert view.next_step(cn, cn.get_line(nos["taric_missing"])) == "TARIC step"
    assert view.next_step(cn, cn.get_line(nos["ready"])) is None
    store = h._store()
    n = h._clear(store, kb, "Ceramic coffee mugs")
    assert view.next_step(store, store.get_line(n)) == "HS-6 step"
    other, onos = h.store_with("taric_two", kb=kb)
    other.shipment.taric_origin = "US"                        # an outcome for another origin: the TARIC step is next
    assert view.next_step(other, other.get_line(onos["taric_two"])) == "TARIC step"


# --------------------------------------------------------------------------- §3 code display
@pytest.mark.parametrize("name, text, note", [                # feature 012: no underscores (the author's polish)
    ("pending", "—", None),
    ("cn8_missing", "9503 00", None),
    ("cn8_pending", "9503 00", None),                         # a CN-8 suggestion fills no digit
    ("taric_missing", "9503 00 95", None),
    ("taric_two", "7318 15 58", None),                        # a TARIC-10 to pick fills no digit
    ("accepted_taric", "7318 15 58 10", None),
    ("ready", "9617 00 00", "TARIC not available"),
    ("ready_not_loaded", "9617 00 00", "TARIC not loaded"),
])
def test_code_display(states, name, text, note):
    cn, nos = states["cn"], states["cn_nos"]
    d = view.code_display(cn, cn.get_line(nos[name]))
    assert (d.text, d.note) == (text, note)


# --------------------------------------------------------------------------- §8 escaping and splitting
def test_md_escape():
    assert view.md_escape("[click](https://x.test)") == r"\[click\]\(https\://x\.test\)"
    assert view.md_escape("*bold* _it_ `code`") == r"\*bold\* \_it\_ \`code\`"
    assert view.md_escape("不锈钢保温杯") == "不锈钢保温杯"


@pytest.mark.parametrize("text, parts", [
    ("不锈钢保温杯 / Stainless steel vacuum flask", ("不锈钢保温杯", "Stainless steel vacuum flask")),
    ("Brake pads for bicycles, steel", ("", "Brake pads for bicycles, steel")),
    ("刹车片", ("刹车片", "")),
])
def test_split_description(text, parts):
    assert view.split_description(text) == parts


# --------------------------------------------------------------------------- §4 summary, bar and captions (US1, T007)
def statuses_of(store):
    return {line.line_no: view.line_status(store, line) for line in store.lines}


def test_summary_counts(states):
    cn = states["cn"]
    s = view.summary(cn, statuses_of(cn))
    st = statuses_of(cn).values()
    assert s.lines == len(cn.lines)
    assert s.ready == sum(1 for x in st if x.colour == "green")
    assert s.pick == sum(1 for x in st if x.colour == "yellow")
    assert s.ask == sum(1 for x in st if x.colour == "red" and x.text != "Check failed")
    assert s.failed == sum(1 for x in st if x.text == "Check failed") == 1
    assert s.running == sum(1 for x in st if x.colour == "grey") == 1
    assert s.to_accept == sum(1 for x in st if x.colour == "green" and not x.accepted)


def test_count_cards():                                                   # feature 012, FR-008
    s = view.Summary(lines=12, seconds=0, ready=6, pick=2, ask=3, failed=1, running=0, to_accept=5)
    assert view.count_cards(s) == [("Ready to accept", "green", 5), ("Needs review", "orange", 2),
                                   ("Ask shipper", "red", 4)]                      # a failed check is red too


def test_status_line():                                   # feature 012, FR-007; the model is on the Admin page only
    S = view.Summary
    assert view.status_line(S(lines=24, seconds=40.6)) == "Checked 24 lines in 41 s"
    assert view.status_line(S(lines=1, seconds=3)) == "Checked 1 line in 3 s"
    assert view.status_line(S(lines=0, seconds=0)) == ""                              # nothing checked yet
    assert view.status_line(S(lines=12, seconds=0), checking=12, elapsed=7.4) == "Checking 12 lines… 7 s"
    assert view.status_line(S(lines=13, seconds=40), checking=1, elapsed=2) == "Checking 1 line… 2 s"
    assert view.status_line(S(lines=0, seconds=0), checking=0, elapsed=1, file_name="inv.xlsx") == \
        "Checking inv.xlsx… 1 s"                                                       # the file before its lines are read
    assert view.status_line(S(lines=12, seconds=41), file_name="sample_packing_list.xlsx") == \
        "Checked 12 lines of sample_packing_list.xlsx in 41 s"


def test_origin_codes():                                                  # feature 012, FR-003: ISO 3166-1 alpha-2
    codes = view.ORIGIN_CODES
    assert len(codes) == len(set(codes)) == 255 and list(codes) == sorted(codes)
    assert all(re.fullmatch(r"[A-Z]{2}", c) for c in codes) and {"CN", "US", "DE", "VN", "TW"} <= set(codes)
    assert {"XC", "XI", "XK", "XL", "XS", "XU"} <= set(codes)                  # TARIC's country codes outside ISO


def test_seconds_count_only_check_runs():
    from agent.schemas import CheckRun, CheckStep

    store = h._store()
    store.shipment.check_runs += [
        CheckRun(id="a", elapsed_s=12.4, steps=[CheckStep(tool="check_description"), CheckStep(tool="classify_hs6")]),
        CheckRun(id="b", elapsed_s=3.1, steps=[CheckStep(tool="check_description", run_by="app")]),
        CheckRun(id="c", elapsed_s=8.0, steps=[CheckStep(tool="lookup_precedent")]),      # a chat question: not a check
    ]
    assert view.summary(store, {}).seconds == pytest.approx(15.5)


def test_invoice_id(states):
    store = h._store()
    assert view.invoice_id(store) == "INV-TEST"
    store.shipment.reference = ""
    assert view.invoice_id(store) == store.shipment.id


def taric_kb(mismatches=105, loaded=True):
    from datetime import date
    from types import SimpleNamespace

    snapshot = SimpleNamespace(snapshot_date=date(2026, 10, 1), cn8_mismatches=mismatches)
    return SimpleNamespace(taric=SimpleNamespace(snapshot=snapshot) if loaded else None)


@pytest.mark.parametrize("count, text", [
    (105, "TARIC snapshot: 2026-10-01 · 105 CN-8 mismatches · Swedish Customs Tariff File Distribution"),
    (1, "TARIC snapshot: 2026-10-01 · 1 CN-8 mismatch · Swedish Customs Tariff File Distribution"),
    (0, "TARIC snapshot: 2026-10-01 · 0 CN-8 mismatches · Swedish Customs Tariff File Distribution"),
])
def test_taric_statement_keeps_the_mismatch_count(count, text):         # replaces tests/unit/test_sidebar_caption.py
    assert view.taric_statement(taric_kb(count)) == text


def test_captions_without_a_snapshot():
    assert view.taric_statement(taric_kb(loaded=False)) == "TARIC not loaded"
    assert view.snapshot_caption(taric_kb(loaded=False)) == "TARIC not loaded · EBTI rulings: date unknown"
    assert view.snapshot_caption(taric_kb()) == "TARIC snapshot 2026-10-01 · EBTI rulings: date unknown"


def test_kb_statement(kb):
    text = view.kb_statement(kb)
    assert text.startswith("HS 2022 / CN ") and "BTI rulings" in text and text.endswith("updated 2026-10-15")
    dated = view.kb_statement(h.make_kb(meta={"ebti_snapshot_date": "2026-11-01"}))      # feature 013: the extract date
    assert dated.endswith("updated 2026-11-01")


# --------------------------------------------------------------------------- feature 013: the dates and the warning (T026)
from datetime import date as _date  # noqa: E402
from types import SimpleNamespace as _NS  # noqa: E402

TODAY = _date(2026, 11, 13)
SOURCE = "full extract of 2026-11-01, chapters 39,42,61-64,73,84,85,94,95,96"


def dated_kb(taric="2026-11-02", rulings=("2026-11-01", "extract"), batch=None, bti=2, source=SOURCE, releases=None):
    """A small fake with the fields the captions read: the TARIC snapshot (a date), the rulings' date and how it was
    found, the ruling count, the source version and the release files."""
    snapshot = _NS(snapshot_date=_date.fromisoformat(taric), cn8_mismatches=105, batch_id=batch) if taric else None
    return _NS(taric=_NS(snapshot=snapshot) if snapshot else None, rulings_date=rulings, bti=[0] * bti,
               meta={"ebti_source_version": source} if source else {}, releases=releases or {"ebti": None, "taric": None})


def test_snapshot_caption_shows_both_dates():
    assert view.snapshot_caption(dated_kb()) == "TARIC snapshot 2026-11-02 · EBTI rulings 2026-11-01"
    assert view.snapshot_caption(dated_kb(taric=None)) == "TARIC not loaded · EBTI rulings 2026-11-01"
    assert view.snapshot_caption(dated_kb(rulings=("2026-10-16", "built"))) == "TARIC snapshot 2026-11-02 · EBTI rulings built 2026-10-16"
    assert view.snapshot_caption(dated_kb(rulings=(None, "unknown"))) == "TARIC snapshot 2026-11-02 · EBTI rulings: date unknown"


@pytest.mark.parametrize("taric, rulings, expected", [
    ("2026-11-02", ("2026-11-01", "extract"), None),
    ("2026-10-04", ("2026-09-29", "extract"), None),                                   # exactly 40 and 45 days: no warning
    ("2026-10-03", ("2026-11-01", "extract"), "TARIC snapshot is 41 days old (limit 40 days)."),
    ("2026-11-02", ("2026-09-28", "extract"), "EBTI rulings are 46 days old (limit 45 days)."),
    ("2026-11-02", ("2026-09-28", "built"), "EBTI rulings are 46 days old (limit 45 days)."),   # the build date stands in
    ("2026-10-03", ("2026-09-28", "extract"),
     "TARIC snapshot is 41 days old (limit 40 days). EBTI rulings are 46 days old (limit 45 days)."),
    (None, ("2026-09-28", "extract"), "EBTI rulings are 46 days old (limit 45 days)."),   # no TARIC part when not loaded
    (None, ("2026-11-01", "extract"), None),
    ("2026-11-02", (None, "unknown"), "EBTI rulings: age unknown (no date recorded)."),
    ("2026-11-02", ("2026-13-01", "extract"), "EBTI rulings: age unknown (recorded date 2026-13-01 cannot be used)."),
    ("2026-11-02", ("2027-01-01", "extract"), "EBTI rulings: age unknown (recorded date 2027-01-01 cannot be used)."),
])
def test_freshness_warning_at_and_past_the_limits(taric, rulings, expected):
    assert view.freshness_warning(dated_kb(taric=taric, rulings=rulings), TODAY) == expected


def test_freshness_warning_counts_from_today_by_default():
    fresh = dated_kb(taric=_date.today().isoformat(), rulings=(_date.today().isoformat(), "extract"))
    assert view.freshness_warning(fresh) is None
    from agent.config import EBTI_STALE_DAYS, TARIC_STALE_DAYS

    assert (TARIC_STALE_DAYS, EBTI_STALE_DAYS) == (40, 45)


def test_rulings_statement():
    assert view.rulings_statement(dated_kb(bti=5000)) == f"EBTI rulings: 5,000 · extract 2026-11-01 · {SOURCE}"
    assert view.rulings_statement(dated_kb(bti=5000, source=None)) == "EBTI rulings: 5,000 · extract 2026-11-01"
    assert view.rulings_statement(dated_kb(rulings=("2026-10-16", "built"))) == "EBTI rulings: 2 · built 2026-10-16"
    assert view.rulings_statement(dated_kb(rulings=(None, "unknown"))) == "EBTI rulings: 2 · date unknown"


# 014a/FR-010
def test_feature_014a_the_rulings_statement_names_every_chapter():
    every = "full extract of 2026-11-18, all chapters"                          # a store built with all chapters
    kb = dated_kb(bti=180000, rulings=("2026-11-18", "extract"), source=every)
    assert view.rulings_statement(kb) == "EBTI rulings: 180,000 · extract 2026-11-18 · full extract of 2026-11-18, all chapters"


def test_taric_statement_names_the_batch_when_present():
    batch = "e14b8e06-f3f6-4ce1-ba9b-1423d07f6b83"
    assert view.taric_statement(dated_kb(batch=batch)) == (
        f"TARIC snapshot: 2026-11-02 · 105 CN-8 mismatches · Swedish Customs Tariff File Distribution · batch {batch}")
    assert view.taric_statement(dated_kb()) == "TARIC snapshot: 2026-11-02 · 105 CN-8 mismatches · Swedish Customs Tariff File Distribution"


def test_release_statement():
    ebti = {"release": "ebti-2026-11-01", "fetched_at": "2026-11-13T08:00:00+00:00"}
    taric = {"release": "taric-2026-11-02", "fetched_at": "2026-11-13T08:00:05+00:00"}
    assert view.release_statement(dated_kb(releases={"ebti": ebti, "taric": taric})) == (
        "Releases in use: ebti-2026-11-01 (fetched 2026-11-13), taric-2026-11-02 (fetched 2026-11-13)")
    assert view.release_statement(dated_kb(releases={"ebti": ebti, "taric": None})) == (
        "Releases in use: ebti-2026-11-01 (fetched 2026-11-13), taric local")
    assert view.release_statement(dated_kb()) is None


def test_button_labels():
    assert view.accept_all_label(6) == "Accept all 6 ready"


# --------------------------------------------------------------------------- §5 kind (a) rows (US2, T017)
def line_of(states, name):
    store = states["us"] if name == "ready_taric" else states["cn"]
    nos = states["us_nos"] if name == "ready_taric" else states["cn_nos"]
    return store, store.get_line(nos[name])


def one_line(kb, text, cands, **kw):
    store = h._store()
    n = h._clear(store, kb, text)
    h._classify(store, n, cands, **kw)
    return store, n


def test_hs6_rows(states, kb):
    store, line = line_of(states, "ics2_term")
    rows = view.hs6_rows(store, line)
    assert [r.value for r in rows] == ["8714.91", "8487.90", "8452.90"]                   # stored order
    assert [r.code for r in rows] == ["8714 91", "8487 90 00", "8452 90 00"]              # a single CN-8 line shows that line
    assert [r.confidence for r in rows] == [41, 39, 12]
    assert [r.history_only for r in rows] == [False, False, True]
    assert rows[0].description == ("Parts and accessories of vehicles of headings 8711 to 8713 › Frames and forks, and "
                                   "parts thereof, of bicycles")                     # the heading, then the subheading
    assert rows[0].description == " › ".join(store.index.label_path("8714.91"))
    assert rows[0].rationale == "matches the subheading 8714.91"
    assert rows[0].precedent.reference == "DE-871491-01" and rows[1].precedent is None
    store2, n = one_line(kb, "Stainless steel vacuum flask, 500 ml", [("9617.00", 80)], rationale="x" * 200)
    row = view.hs6_rows(store2, store2.get_line(n))[0]
    assert row.code == "9617 00 00" and len(row.rationale) > 150                         # the full text, for the help
    assert len(view.cut(row.rationale, 150)) == 150


def test_cn8_rows_show_the_whole_label_path(states):
    store, line = line_of(states, "cn8_pending")
    rows = view.cn8_rows(store, line)
    assert len(rows) == 19 and [r.value for r in rows] == sorted(r.value for r in rows)
    by = {r.value: r for r in rows}
    assert by["95030075"].code == "9503 00 75"
    assert by["95030075"].description == "Other toys and models, incorporating a motor › Of plastics"
    assert by["95030095"].description == "Other › Other › Of plastics"
    assert by["95030010"].description == "Tricycles, scooters, pedal cars and similar wheeled toys; dolls' carriages"
    assert by["95030095"].confidence == 70                                               # the chosen model estimate
    assert all(r.confidence is None and r.precedent is None for v, r in by.items() if v != "95030095")


def test_cn8_rows_confidence_and_precedent_only_on_a_chosen_estimate(states, kb):
    from agent.schemas import Cn8Choice, Precedent

    store, n = one_line(kb, "Plastic toy figures", [("9503.00", 95)])
    ruling = Precedent(reference="DE-TOY-0001", member_state="DE", code="9503009590")
    store.set_cn8_result(n, Cn8Choice(hs6="9503.00", options=store.index.cn8_lines("9503.00"), cn8="95030095",
                                      confidence=70, precedent=ruling))
    rows = {r.value: r for r in view.cn8_rows(store, store.get_line(n))}
    assert rows["95030095"].precedent.reference == "DE-TOY-0001"
    assert [v for v, r in rows.items() if r.precedent is not None or r.confidence is not None] == ["95030095"]
    store.confirm_cn8(n, "95030075")                                                     # the clerk's choice: no estimate
    assert all(r.confidence is None and r.precedent is None for r in view.cn8_rows(store, store.get_line(n)))
    s2, line2 = line_of(states, "ready")                                                 # a single CN-8 line: no estimate
    assert [(r.code, r.confidence) for r in view.cn8_rows(s2, line2)] == [("9617 00 00", None)]


@pytest.mark.parametrize("name, kind, form, expected", [
    ("review", "a_hs6", "hs6", ("9405.21", "")),
    ("ready_to_accept", "a_hs6", "hs6", ("8452.90", "")),
    ("no_candidate", "a_hs6", "hs6", (None, "")),                                       # "Other HS-6 code…" is never pre-picked
    ("cn8_pending", "a_cn8", "cn8", ("95030095", "")),
    ("taric_missing", "a_cn8", "cn8", ("95030095", "")),
    ("cn8_missing", "a_cn8", "cn8", ("95030010", "")),
    ("cn8_error", "a_cn8", "cn8", ("61091000", "")),
    ("ready", "a_change", "hs6", ("9617.00", "")),
    ("ready_taric", "a_change", "cn8", ("73181568", "")),
    ("accepted_taric", "a_change", "hs6", ("7318.15", "")),
    ("accepted_taric", "a_change", "cn8", ("73181558", "")),
    ("accepted_taric", "a_change", "taric10", ("7318155810", "")),
    ("taric_two", "b", "taric10", ("7318155810", "")),
])
def test_preselect(states, name, kind, form, expected):
    store, line = line_of(states, name)
    assert view.preselect(store, line, kind, form) == expected


def test_preselect_a_typed_hs6_holds_it_in_other(kb):
    from agent.schemas import Decision, DecisionRoute

    store, n = one_line(kb, "LED desk lamp, USB powered", [("9405.21", 58), ("8543.70", 20)])
    store.set_decision(n, Decision(route=DecisionRoute.accepted, decided_code="9617.00"))
    assert view.preselect(store, store.get_line(n), "a_change", "hs6") == (view.OTHER, "9617.00")
    store.set_decision(n, Decision(route=DecisionRoute.accepted, decided_code="8543.70"))   # a typed candidate is that one
    assert view.preselect(store, store.get_line(n), "a_change", "hs6") == ("8543.70", "")


def test_preselect_b_takes_the_suggestion(kb):
    from agent.schemas import TaricSuggestion

    store, nos = h.store_with("taric_two", kb=kb)
    n = nos["taric_two"]
    t = store.get_line(n).current.taric
    store.set_taric_result(n, t.model_copy(update={"suggestion": TaricSuggestion(code="7318155890", confidence=70)}))
    assert view.preselect(store, store.get_line(n), "b", "taric10") == ("7318155890", "")


@pytest.mark.parametrize("name, forms", [
    ("ready", []),                                             # 9617 00: one CN-8 line; TARIC not available
    ("accepted", []),
    ("ready_taric", ["CN-8"]),                                 # 7318 15: 12 CN-8 lines; one subdivision
    ("accepted_taric", ["CN-8", "TARIC-10"]),                  # 7318 15 58: two subdivisions
])
def test_change_forms(states, name, forms):
    store, line = line_of(states, name)
    assert view.change_forms(store, line) == forms


@pytest.mark.parametrize("name, kind, first, second", [
    ("review", "a_hs6", "matches the subheading 9405.21",
     "Top candidate leads (58 %) but is under the 95 % auto-accept floor, so you decide. TARIC runs after your pick."),
    ("ready_to_accept", "a_hs6", "matches the subheading 8452.90",
     "Top candidate leads (95 %), but this line was flagged before its update, so it needs your confirmation. TARIC runs "
     "after your pick."),
    ("no_candidate", "a_hs6", "", "No valid candidate was found. Type the HS-6 code, or ask the shipper what the goods are."),
    ("cn8_pending", "a_cn8", "The HS-6 is 9503 00; its subheading has 19 CN-8 lines.",
     "CN-8 to confirm: no ruling vote, and its model estimate (70 %) is under the 85 % threshold. TARIC runs after your "
     "pick."),
    ("cn8_error", "a_cn8", "The HS-6 is 6109 10; its subheading has 1 CN-8 line.",
     "The CN-8 step failed: invalid output after one retry. Pick the CN-8."),
    ("cn8_missing", "a_cn8", "The HS-6 is 9503 00; its subheading has 19 CN-8 lines.",
     "No CN-8 was chosen for this HS-6 yet; the CN-8 step did not run, for example after a threshold change. Pick the "
     "CN-8."),
    ("taric_missing", "a_cn8", "The HS-6 is 9503 00; its subheading has 19 CN-8 lines.",
     "The TARIC step did not finish for this CN-8. Confirm it to look up TARIC again."),
    ("ready", "a_change", "Decided: HS-6 9617 00, auto-accepted at 95 % · CN-8 9617 00 00, single CN-8 line · TARIC not "
     "available", "Pick another code to override it. The later steps run again after your pick."),
    ("accepted", "a_change", "Decided: HS-6 9617 00, auto-accepted at 95 %, accepted by you · CN-8 9617 00 00, confirmed "
     "by you · TARIC not available", "Pick another code to override it. The later steps run again after your pick."),
    ("ready_taric", "a_change", "Decided: HS-6 7318 15, auto-accepted at 95 % · CN-8 7318 15 68, written by rule at a model "
     "estimate of 95 % · "
     "TARIC-10 7318 15 68 00, auto-completed", "Pick another code to override it. The later steps run again after your pick."),
    ("accepted_taric", "a_change", "Decided: HS-6 7318 15, auto-accepted at 95 %, accepted by you · CN-8 7318 15 58, "
     "confirmed by you · TARIC-10 7318 15 58 10, confirmed by you",
     "Pick another code to override it. The later steps run again after your pick."),
    ("ready_not_loaded", "a_change", "Decided: HS-6 9617 00, auto-accepted at 95 % · CN-8 9617 00 00, single CN-8 line · "
     "TARIC not loaded", "Pick another code to override it. The later steps run again after your pick."),
])
def test_explain_a(states, name, kind, first, second):
    store, line = line_of(states, name)
    assert view.explain_a(store, line, kind) == (first, second)


def test_explain_a_a_ruling_against_the_cn8(kb):
    from agent.schemas import Cn8Choice, Precedent

    store, n = one_line(kb, "Plastic toy figures", [("9503.00", 95)])
    ruling = Precedent(reference="DE-TOY-0001", member_state="DE", code="9503007590")
    store.set_cn8_result(n, Cn8Choice(hs6="9503.00", options=store.index.cn8_lines("9503.00"), cn8="95030095",
                                      confidence=95, precedent=ruling))
    assert view.explain_a(store, store.get_line(n), "a_cn8")[1] == \
        "CN-8 to confirm: the cited ruling DE-TOY-0001 classifies under 9503 00 75, not this CN-8."


def _voted_toys(kb, cn8, gate, written_by=None, majority="95030075"):
    """A toy line whose five nearest rulings voted: three at 9503 00 75 (XI, IE, FR), two at 9503 00 95 (DE, FR)."""
    from agent.schemas import Cn8Choice, VoteCode

    store, n = one_line(kb, "Plastic toy figures", [("9503.00", 95)])
    store.set_cn8_result(n, Cn8Choice(hs6="9503.00", options=store.index.cn8_lines("9503.00"), cn8=cn8, confidence=95,
                                      written_by=written_by, gate_reason=gate, majority_cn8=majority, majority_share=0.6,
                                      competing=[VoteCode(cn8="95030075", countries=["XI", "IE", "FR"]),
                                                 VoteCode(cn8="95030095", countries=["DE", "FR"])]))
    return store, store.get_line(n)


@pytest.mark.parametrize("gate, majority, text", [
    ("vote_disagrees", "95030075", "Rulings disagree: model 9503 00 95, nearest rulings 9503 00 75 (XI, IE, FR), 9503 00 95 "
     "(DE, FR). TARIC runs after your pick."),
    ("vote_tie", None, "Rulings split: model 9503 00 95, nearest rulings 9503 00 75 (XI, IE, FR), 9503 00 95 (DE, FR). "
     "TARIC runs after your pick."),
    ("vote_share_low", "95030095", "Rulings too spread: model 9503 00 95 has 2 of 5 nearest rulings; 9503 00 75 (XI, IE, "
     "FR), 9503 00 95 (DE, FR). TARIC runs after your pick.")])
def test_feature_006_the_reason_names_the_nearest_rulings_and_their_countries(kb, gate, majority, text):
    from agent.schemas import Cn8Gate

    store, line = _voted_toys(kb, "95030095", Cn8Gate(gate), majority=majority)
    assert view.explain_a(store, line, "a_cn8")[1] == text


def test_feature_006_a_cn8_the_vote_wrote_says_how_many_rulings_agree(kb):
    from agent.schemas import Cn8Gate, WrittenBy

    store, line = _voted_toys(kb, "95030075", Cn8Gate.vote_agrees, WrittenBy.rule)
    assert view.explain_a(store, line, "a_change")[0].startswith(
        "Decided: HS-6 9503 00, auto-accepted at 95 % · CN-8 9503 00 75, written by rule, 3 of 5 nearest rulings agree")


@pytest.mark.parametrize("code, how", [("9405.21", "confirmed by you"), ("8543.70", "chosen by you"),
                                       ("9617.00", "typed by you")])
def test_explain_a_who_decided_the_hs6(kb, code, how):
    from agent.schemas import Decision, DecisionRoute

    store, n = one_line(kb, "LED desk lamp, USB powered", [("9405.21", 58), ("8543.70", 20)])
    store.set_decision(n, Decision(route=DecisionRoute.accepted, decided_code=code))
    assert view.explain_a(store, store.get_line(n), "a_change")[0].startswith(f"Decided: HS-6 {view.spaced(code)}, {how}")


# --------------------------------------------------------------------------- feature 008: the precedent override
LAMP = [("8543.70", 98), ("9405.21", 95), ("9403.60", 20)]       # the rulings sit at candidate 2, at the floor (026)
FOUR_AT_2 = [("9405.21", "IE"), ("9405.21", "DE"), ("9405.21", "DE"), ("9405.21", "FR"), ("8543.70", "NL")]


def _voted_lamp(kb, nearest, override_min=4, ever_flagged=False):
    """A desk lamp whose candidates are LAMP, with the vote of its `nearest` rulings, in a shipment with the override
    switch at `override_min`; `ever_flagged`: a firm stop word first, then the shipper's reply."""
    from agent.routing import hs6_ruling_vote
    from agent.schemas import Candidate, Classification, CreatedBy, Flag, FlagKind, LineStatus, LineVersion

    store = h._store(hs6_override_min=override_min)
    cands = [Candidate(code=c, subheading_text=store.index.subheading_text(c), confidence=conf, rationale=f"matches {c}")
             for c, conf in LAMP]
    vote = hs6_ruling_vote(nearest, [c for c, _ in LAMP])
    if ever_flagged:
        n = h._clear(store, kb, "Gift")
        store.add_version(n, LineVersion(created_by=CreatedBy.shipper_reply, text_en="LED desk lamp, USB powered",
                                         flag=Flag(kind=FlagKind.ok), status=LineStatus.checked, candidates=cands,
                                         hs6_vote=vote))
    else:
        n = h._clear(store, kb, "LED desk lamp, USB powered")
        store.update_classification(n, Classification(line_no=n, candidates=cands, status=LineStatus.checked,
                                                      hs6_vote=vote))
    return store, store.get_line(n)


OVERRIDDEN = ("Decided: HS-6 9405 21, candidate 2 chosen, rulings overrode the model: 4 of 5 agree on 9405 21 (IE, DE, "
              "DE, FR); the model's top candidate was 8543 70")


def test_feature_008_an_overridden_line_says_which_candidate_was_chosen(kb):
    store, line = _voted_lamp(kb, FOUR_AT_2)
    assert view.explain_a(store, line, "a_change")[0] == OVERRIDDEN
    assert view.code_display(store, line).text == "9405 21"
    store.confirm_cn8(line.line_no, "94052140")
    assert view.explain_a(store, line, "a_change")[0].split(" · ")[0] == OVERRIDDEN + ", accepted by you"


def test_feature_008_a_cn8_row_says_the_rulings_overrode_the_model(kb):
    from agent.schemas import Decision, DecisionRoute

    store, line = _voted_lamp(kb, FOUR_AT_2)
    h._cn8(store, line.line_no, "9405.21", "94052140", conf=70, written=False)    # the CN-8 left to confirm
    assert view.line_status(store, line).text == "Pick: CN-8, 3 lines"
    assert view.explain_a(store, line, "a_cn8")[0] == (
        "The HS-6 is 9405 21; rulings overrode the model: 4 of 5 agree on 9405 21; its subheading has 3 CN-8 lines.")
    store.set_decision(line.line_no, Decision(route=DecisionRoute.accepted, decided_code="9405.21"))   # the clerk's
    assert view.explain_a(store, line, "a_cn8")[0] == "The HS-6 is 9405 21; its subheading has 3 CN-8 lines."


def test_feature_008_a_line_flagged_before_offers_the_chosen_candidate(kb):
    store, line = _voted_lamp(kb, FOUR_AT_2, ever_flagged=True)
    assert view.line_status(store, line).text == "Confirm: 9405 21"
    assert view.explain_a(store, line, "a_hs6")[1] == (
        "Candidate 2, 9405 21, is chosen because the rulings overrode the model (4 of 5 agree on it: IE, DE, DE, FR), but "
        "this line was flagged before its update, so it needs your confirmation. TARIC runs after your pick.")
    assert view.preselect(store, line, "a_hs6", "hs6")[0] == "9405.21"


def test_feature_008_with_the_switch_off_the_texts_are_as_before(kb):
    store, line = _voted_lamp(kb, FOUR_AT_2, override_min=None)
    assert view.line_status(store, line).text == "Pick: 3 candidates"
    assert view.explain_a(store, line, "a_hs6")[1] == (
        "Rulings disagree: model 8543 70, nearest rulings 9405 21 (IE, DE, DE, FR), 8543 70 (NL). Precedents support "
        "candidate 2. TARIC runs after your pick.")
    assert view.preselect(store, line, "a_hs6", "hs6")[0] == "8543.70"
    assert view.code_display(store, line).text == "—"


OUTSIDE = "Rulings disagree: model 8543 70, nearest rulings 9617 00 (IE, DE, DE, FR), 8543 70 (NL). TARIC runs after your pick."
FOUR_OUTSIDE = [("9617.00", "IE"), ("9617.00", "DE"), ("9617.00", "DE"), ("9617.00", "FR"), ("8543.70", "NL")]


def test_feature_008_a_hint_names_a_code_outside_the_candidates(kb):
    store, line = _voted_lamp(kb, FOUR_OUTSIDE)
    assert view.explain_a(store, line, "a_hs6")[1] == (
        OUTSIDE + " Hint: 4 of 5 nearest rulings agree on 9617 00, which is not among the candidates.")
    assert store.effective_route(line) == "review" and view.preselect(store, line, "a_hs6", "hs6")[0] == "8543.70"


@pytest.mark.parametrize("nearest, override_min, text", [
    (FOUR_OUTSIDE, None, OUTSIDE),                                                        # the switch off
    ([("9617.00", "IE"), ("9617.00", "DE"), ("9617.00", "FR"), ("8543.70", "NL"), ("9405.21", "PL")], 4,
     "Rulings disagree: model 8543 70, nearest rulings 9617 00 (IE, DE, FR), 8543 70 (NL), 9405 21 (PL). TARIC runs "
     "after your pick."),                                                                 # 3 of 5 outside
    ([("9405.21", "IE"), ("9405.21", "DE"), ("9405.21", "FR"), ("8543.70", "NL"), ("9403.60", "PL")], 4,
     "Rulings disagree: model 8543 70, nearest rulings 9405 21 (IE, DE, FR), 8543 70 (NL), 9403 60 (PL). Precedents "
     "support candidate 2. TARIC runs after your pick.")])                               # 3 of 5 at candidate 2
def test_feature_008_no_hint(kb, nearest, override_min, text):
    store, line = _voted_lamp(kb, nearest, override_min=override_min)
    assert view.explain_a(store, line, "a_hs6")[1] == text


# --------------------------------------------------------------------------- §6 kind (b) rows (US2, T017)
def taric_view_of(store, kb, n):
    from agent.agent import line_taric_view

    return line_taric_view(store, kb, n)


def cells(rows):
    return [(r.code, r.description, r.duty, r.anti_dumping) for r in rows]


def test_subdivision_rows_for_cn_and_us(kb):
    store, nos = h.store_with("taric_two", "taric_one_td", kb=kb)
    rows = view.subdivision_rows(taric_view_of(store, kb, nos["taric_two"]))
    assert cells(rows) == [("7318 15 58 10", "Self-locking bolts and nuts", "3.7 %", "22–85 % AD"),
                           ("7318 15 58 90", "Other", "3.7 %", "85 % AD")]
    assert [r.value for r in rows] == ["7318155810", "7318155890"]
    assert all(r.has_trade_defence and not r.suggested for r in rows)
    one = view.subdivision_rows(taric_view_of(store, kb, nos["taric_one_td"]))
    assert [(r.anti_dumping, r.has_trade_defence) for r in one] == [("control", True)]
    us, us_nos = h.store_with("taric_two", origin="US", kb=kb)
    us_rows = view.subdivision_rows(taric_view_of(us, kb, us_nos["taric_two"]))
    assert cells(us_rows)[0] == ("7318 15 58 10", "Self-locking bolts and nuts", "3.7 % · pref. 0 %", "none")
    assert not any(r.has_trade_defence for r in us_rows)


def test_subdivision_rows_specific_duties_and_the_whole_cn8():
    from datetime import date
    from types import SimpleNamespace

    from agent.taric_rules import SubdivisionView, TaricView

    def m(kind, duty):
        return SimpleNamespace(measure_type=kind, duty=duty)

    subs = (SubdivisionView("8714911021", "Frames of steel", ("552",),
                            {"duties": (m("103", "4.7 %"),), "trade_defence": (m("552", "172.2 EUR / 1000 kg I"),),
                             "requirements": ()}),
            SubdivisionView("8714911000", "", (), {"duties": (), "trade_defence": (), "requirements": ()}),
            SubdivisionView("8714911035", "", ("552",),
                            {"duties": (), "trade_defence": (m("552", "48.50 %"), m("552", "48.5 %")), "requirements": ()}))
    tv = TaricView("CN", date(2026, 10, 1), None, SimpleNamespace(code="8714911000", confidence=60), None, None, subs)
    rows = view.subdivision_rows(tv)
    assert rows[0].anti_dumping == "AD: 172.2 EUR / 1000 kg I"
    assert (rows[1].description, rows[1].duty, rows[1].anti_dumping) == ("the whole CN-8", "—", "none")
    assert rows[2].description == "no description" and rows[2].anti_dumping == "48.5 % AD"   # one rate, zeros dropped
    assert [r.suggested for r in rows] == [False, True, False]


def test_explain_b(kb):
    store, nos = h.store_with("taric_two", "accepted_taric", "taric_many", kb=kb)
    line = store.get_line(nos["taric_two"])
    assert view.explain_b(store, line, taric_view_of(store, kb, line.line_no)) == (
        "CN-8 is 7318 15 58 (Slotted or cross-recessed heads › Other). 2 of 2 subdivisions carry anti-dumping or "
        "countervailing measures for CN.",
        "Your pick confirms both the CN-8 and the TARIC-10. CN-8 written by rule at 95 %.")
    accepted = store.get_line(nos["accepted_taric"])
    assert view.explain_b(store, accepted, taric_view_of(store, kb, accepted.line_no))[1] == \
        "Your pick confirms both the CN-8 and the TARIC-10. CN-8 confirmed by you."
    frames = store.get_line(nos["taric_many"])
    assert view.explain_b(store, frames, taric_view_of(store, kb, frames.line_no))[0].startswith("CN-8 is 8714 91 10 (Frames).")
    kb2 = h.make_kb("sample")                                                            # 8518 30: one CN-8 line
    s2, n2 = one_line(kb2, "Wireless Bluetooth earphones", [("8518.30", 95)])
    h._cn8(s2, n2, "8518.30", "85183000", conf=100)
    h._taric(s2, kb2, n2)
    line2 = s2.get_line(n2)
    assert view.explain_b(s2, line2, taric_view_of(s2, kb2, n2))[1] == \
        "Your pick confirms both the CN-8 and the TARIC-10. Single CN-8 line."


def test_taric_question(kb):
    store, nos = h.store_with("taric_two", kb=kb)
    assert view.taric_question(taric_view_of(store, kb, nos["taric_two"])) == h.TARIC_QUESTION


# --------------------------------------------------------------------------- §2.1, §2.3 kind (c): reasons and candidates (US3, T024)
RED = ("failed", "ics2_term", "firm_stop_word", "vague_close", "vague_apart", "vague_high", "unreadable", "cn8_question",
       "sent", "taric_question")


@pytest.mark.parametrize("name, reason", [
    ("ics2_term", "Reason: ICS2 unacceptable term 'spare parts'"),
    ("firm_stop_word", "Reason: firm stop word 'gift'"),
    ("vague_close", "Reason: candidates too close"),
    ("vague_apart", "Reason: vague description — generic term, no material, product name or use"),
    ("unreadable", "Reason: the description could not be read"),
    ("cn8_question", "Reason: the CN-8 depends on whether the toy cars incorporate a motor, which the description does "
                     "not state"),
    ("sent", "Reason: you sent this line to the shipper"),
    ("taric_question", "Reason: you sent this line to the shipper"),
    ("failed", "Reason: the check failed — TimeoutError: the model did not answer"),
])
def test_reason_lines(states, name, reason):
    store, line = line_of(states, name)
    assert view.reason_line(store, line) == reason


@pytest.mark.parametrize("second, close", [(31, True), (30, False)])                 # 41 − 31 = 10 is close, 11 is not
def test_too_close_to_call_at_the_boundary(kb, second, close):
    store, n = one_line(kb, "Mixed household articles", [("3924.90", 41), ("3924.10", second)])
    line = store.get_line(n)
    assert (view.reason_line(store, line) == "Reason: candidates too close") is close


def test_a_term_flag_gives_its_reason(kb):
    from agent.schemas import DescriptionCheck, Flag, FlagKind, LineStatus, RuleSource

    store = h._store()
    n = h._add(store, "Parts")
    store.update_check(n, DescriptionCheck(line_no=n, status=LineStatus.checked, flag=Flag(
        kind=FlagKind.vague, rule_source=RuleSource.ics2_unacceptable, matched_term="parts", reason="ICS2 term",
        ask_for=["material", "product_name", "use"])))
    h._classify(store, n, [("8714.91", 41), ("8487.90", 39)])
    line = store.get_line(n)
    assert view.reason_line(store, line) == "Reason: ICS2 unacceptable term 'parts'"     # close candidates, yet the term


@pytest.mark.parametrize("name", RED)
def test_red_rows_are_never_selectable_and_have_a_question_unless_failed(states, kb, name):
    store, line = line_of(states, name)
    s = view.line_status(store, line)
    assert s.colour == "red" and not s.selectable and s.lock_reason.startswith("Locked: ")
    assert (view.question(store, line, "en", kb) is None) is (name == "failed")
    assert s.question == view.question(store, line, "en")


# --------------------------------------------------------------------------- §8 the origin toast (US6, T040)
@pytest.mark.parametrize("message, toast", [
    ("Origin US: the TARIC rules re-applied to 3 lines", "Origin US — TARIC rules re-applied to 3 lines, no model call"),
    ("Origin US: the TARIC rules re-applied to 1 line", "Origin US — TARIC rules re-applied to 1 line, no model call"),
    ("Origin CN: the TARIC rules re-applied to 0 lines", "Origin CN — TARIC rules re-applied to 0 lines, no model call"),
    ("Something else happened", "Something else happened"),
])
def test_origin_toast(message, toast):
    assert view.origin_toast(message) == toast


# --------------------------------------------------------------------------- §8 Admin › Quality and the audit trail (US7, T043)
HISTORY = [
    {"iteration": 2, "change": "older run", "top1": 80, "n": 120},
    {"iteration": 3, "change": "evidence: every quoted word occurs in the line " + "x" * 200, "top1": 91, "n": 120},
    {"iteration": 4, "change": "T060 validation run", "top1": 93, "n": 120},
]
RESULTS = {"hybrid": {"mode": "hybrid", "clear_lines": 12, "top1": 10, "top3": 12}}


def test_quality_rows():
    assert view.quality_rows(HISTORY, RESULTS) == [
        {"Run": "CN-8 eval, iteration 3", "CN-8 exact": "91/120 (76 %)", "HS-6 top-3": "—"},
        {"Run": "CN-8 eval, iteration 4", "CN-8 exact": "93/120 (78 %)", "HS-6 top-3": "—"},
        {"Run": "HS-6 labelled set, hybrid", "CN-8 exact": "—", "HS-6 top-3": "12/12"},
    ]
    assert view.quality_rows(None, None) == []
    assert [r["Run"] for r in view.quality_rows(None, RESULTS)] == ["HS-6 labelled set, hybrid"]


def test_quality_captions():
    captions = view.quality_captions(HISTORY)
    assert captions[1] == "Iteration 4: T060 validation run"
    assert captions[0].startswith("Iteration 3: evidence: every quoted word") and len(captions[0]) == 160
    assert view.quality_captions(None) == []


def test_audit_csv(states):
    import csv
    import io

    store = states["cn"]
    raw = view.audit_csv(store)
    assert raw.startswith("\ufeff".encode("utf-8"))
    rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))
    assert rows[0] == ["at", "line_no", "version_no", "change", "previous", "new", "actor", "note"]
    assert len(rows) == 1 + len(store.shipment.audit)
    first = store.shipment.audit[0]
    assert rows[1][1:4] == [str(first.line_no), str(first.version_no), first.change.value]


# --------------------------------------------------------------------------- feature 012: the list's rows (FR-009, FR-010)
def row_of(states, name, selected=None):
    store, line = line_of(states, name)
    return view.row_cells(store, line, view.line_status(store, line), selected)


@pytest.mark.parametrize("name, badge, colour, need, code, note, conf", [
    ("review", "Review", "orange", "LED台灯 USB供电 / LED desk lamp, USB powered", "9405.21", None, "58%"),
    ("no_candidate", "Review", "orange", "无线蓝牙耳机 / Wireless Bluetooth earphones", "—", None, "—"),
    ("ready", "Ready", "green", "不锈钢保温杯 500ml / Stainless steel vacuum flask, 500 ml", "9617 00 00",
     "TARIC not available", "95%"),
    ("accepted", "Accepted", "green", "不锈钢保温杯 500ml / Stainless steel vacuum flask, 500 ml", "9617 00 00",
     "TARIC not available", "95%"),
    ("accepted_taric", "Accepted", "green", "不锈钢六角螺栓 / Stainless steel hexagon bolts, threaded", "7318 15 58 10",
     None, "95%"),
    ("ics2_term", "Ask shipper", "red", "needs material, product name and use", "8714.91", None, "41%"),
    ("vague_close", "Ask shipper", "red", "needs material, product name and use", "3924.90", None, "41%"),
    ("failed", "Ask shipper", "red", "check failed", "—", None, "—"),
    ("unreadable", "Ask shipper", "red", "needs a readable description", "—", None, "—"),
    ("cn8_question", "Ask shipper", "red", "needs: whether the toy cars incorporate a motor", "9503.00", None, "95%"),
    ("sent", "Ask shipper", "red", "needs: what exactly the goods are", "3924.10", None, "60%"),
    ("taric_question", "Ask shipper", "red", "needs: which TARIC subdivision applies", "7318.15", None, "95%"),
    ("pending", "Checking…", "gray", "Ceramic coffee mugs", "—", None, "—"),
])
def test_row_row_of(states, name, badge, colour, need, code, note, conf):
    store, line = line_of(states, name)
    c = row_of(states, name)
    assert (c.badge, c.colour, c.need, c.code, c.note, c.conf) == (badge, colour, need, code, note, conf)
    assert c.filed == line.versions[0].display_text


def test_the_row_follows_the_open_lines_choice(states):                  # D5: before "Accept", with no store write
    assert (row_of(states, "review", "8543.70").code, row_of(states, "review", "8543.70").conf) == ("8543.70", "20%")
    assert (row_of(states, "review", "8518.30").code, row_of(states, "review", "8518.30").conf) == ("8518.30", "—")
    assert (row_of(states, "review", "").code, row_of(states, "review", "").conf) == ("—", "—")   # nothing typed yet
    assert row_of(states, "review", "9405.21") == row_of(states, "review")
    assert row_of(states, "ready", "9617.00") == row_of(states, "ready")      # its own HS-6: the 8 digits stay


def test_an_overridden_line_shows_the_chosen_candidate(kb):              # feature 008: candidate 2, at its confidence
    store, nos = h.store_with("hs6_override", kb=kb, hs6_override_min=4)
    line = store.get_line(nos["hs6_override"])
    c = view.row_cells(store, line, view.line_status(store, line))
    assert (c.badge, c.code, c.note, c.conf) == ("Ready", "9405 21 40", "TARIC not available", "95%")


@pytest.mark.parametrize("name, group", [("ics2_term", 0), ("failed", 0), ("review", 1), ("taric_two", 1), ("ready", 2),
                                         ("accepted", 3), ("pending", 4)])
def test_sort_group(states, name, group):                                # ask shipper, review, ready, accepted, checking
    assert view.sort_group(status(states, name)) == group


@pytest.mark.parametrize("name, result", [
    ("ics2_term", "ICS2 unacceptable term 'spare parts'"),
    ("firm_stop_word", "firm stop word 'gift'"),
    ("vague_close", "vague description"),
    ("review", "none found"),
    ("failed", "the check failed"),
    ("unreadable", "the line could not be read"),
    ("pending", "not run yet"),
])
def test_stop_word_result(states, name, result):                         # block 1's caption (FR-011)
    assert view.stop_word_result(line_of(states, name)[1]) == result


@pytest.mark.parametrize("name, repeats", [
    ("ics2_term", True), ("firm_stop_word", True), ("vague_apart", True), ("unreadable", True), ("failed", True),
    ("vague_close", False),                                                # close candidates are a reason of their own
    ("cn8_question", False), ("sent", False), ("taric_question", False), ("review", False),
])
def test_reason_is_stop_word(states, name, repeats):                     # block 1 states the result once (the author)
    assert view.reason_is_stop_word(line_of(states, name)[1]) is repeats


def test_candidate_label():                                               # block 2's radio (FR-011): one line each
    R = view.CandidateRow
    sewing = "Sewing machines, other than book-sewing machines of heading 8440; sewing machine needles"
    assert view.candidate_label(R("8452 90 00", "8452.90", f"{sewing} › Parts of sewing machines", 31)) == \
        "8452.90 Parts of sewing machines — 31%"
    assert view.candidate_label(R("9405 49", "9405.49", "Luminaires and lighting fittings › Other", 30)) == \
        "9405.49 Luminaires and lighting fittings › Other — 30%"            # "Other" alone says little
    led = ("Electric table, desk, bedside or floor-standing luminaires designed for use solely with light-emitting "
           "diode (LED) light sources")
    label = view.candidate_label(R("9405 21", "9405.21", f"Luminaires › {led}", 58))
    assert label == f"9405.21 {view.cut(led, 55)} — 58%" and len(label) <= 70
    assert view.candidate_label(R("9617 00", "9617.00", "Vacuum flasks", 92)) == "9617.00 Vacuum flasks — 92%"


def test_vote_lines_and_the_agreeing_share(kb):                          # block 3 (Q1: the vote by code)
    store, nos = h.store_with("hs6_override", kb=kb, hs6_override_min=4)
    vote = store.get_line(nos["hs6_override"]).current.hs6_vote
    assert view.vote_lines(vote, "9405.21") == [(True, "9405.21", "IE, DE, DE, FR"), (False, "8543.70", "NL")]
    assert view.agree_text(vote, "9405.21") == "4 of 5 agree with 9405.21"
    assert view.agree_text(vote, "8543.70") == "1 of 5 agree with 8543.70"
    assert view.agree_text(vote, "9403.60") == "0 of 5 agree with 9403.60"


def test_cn8_lines_under_a_chosen_code(states):                          # block 4 before "Accept"
    store, line = line_of(states, "review")
    lines = view.cn8_lines(store, line, "9405.21")
    assert [code for code, _ in lines] == [view.spaced(c) for c, _ in store.index.cn8_lines("9405.21")]
    assert len(lines) == 3 and all(label for _, label in lines)
    assert view.cn8_lines(store, line, "9999.99") == []


def test_requirements_text():                                            # block 4 (D16)
    from types import SimpleNamespace as NS

    sv = NS(groups={"requirements": (NS(measure_type="750", measure_type_label="Import control"),
                                     NS(measure_type="750", measure_type_label="Import control"),
                                     NS(measure_type="710", measure_type_label="Import control - CITES"))})
    assert view.requirements_text(sv) == "Import control, Import control - CITES"
    assert view.requirements_text(NS(groups={"requirements": ()})) == "none"


def test_clerk_changed_in_the_downloads(kb):     # FR-013: the clerk's overrides only, built in ui/ from the export rows
    import csv
    import io

    from agent.schemas import Decision, DecisionRoute
    from ui import actions

    store, nos = h.store_with("review", "ready", "accepted", "edited_never_flagged", "sent", kb=kb)

    def changed() -> dict[int, str]:
        rows = csv.DictReader(io.StringIO(view.export_csv(store).decode("utf-8-sig")))
        return {int(r["line_no"]): r["clerk_changed"] for r in rows}

    assert view.export_csv(store).startswith("\ufeff".encode("utf-8"))
    assert view.export_csv(store).decode("utf-8-sig").splitlines()[0].split(",") == [*store.CSV_COLUMNS, "clerk_changed"]
    assert changed() == {nos["review"]: "false", nos["ready"]: "false",
                         nos["accepted"]: "false",                     # its codes confirmed as they were
                         nos["edited_never_flagged"]: "true",          # the clerk edited the description
                         nos["sent"]: "false"}                         # asking the shipper overrides nothing
    actions.accept_ready(store, [nos["ready"]])                        # a Ready line accepted as it is
    assert changed()[nos["ready"]] == "false"
    store.set_decision(nos["review"], Decision(route=DecisionRoute.accepted, decided_code="9405.21"))   # the top one
    assert changed()[nos["review"]] == "false"
    store.set_decision(nos["review"], Decision(route=DecisionRoute.accepted, decided_code="8543.70"))   # another one
    assert changed()[nos["review"]] == "true"
    store.set_decision(nos["review"], Decision(route=DecisionRoute.accepted, decided_code="8518.30"))   # typed
    assert changed()[nos["review"]] == "true"
    ours = list(csv.reader(io.StringIO(view.export_csv(store).decode("utf-8-sig"))))
    theirs = list(csv.reader(io.StringIO(store.to_csv_bytes().decode("utf-8-sig"))))
    assert [r[:-1] for r in ours] == theirs                                  # the store's own columns, unchanged
    assert not hasattr(view, "export_json")                                  # no JSON download in the app


def test_clerk_changed_at_the_cn8_and_the_taric10(kb):  # FR-013: another code than the model offered; none offered: no
    import csv
    import io

    from agent.schemas import TaricSuggestion

    store, nos = h.store_with("cn8_pending", "cn8_error", "taric_two", kb=kb)

    def changed(n: int) -> str:
        rows = csv.DictReader(io.StringIO(view.export_csv(store).decode("utf-8-sig")))
        return next(r["clerk_changed"] for r in rows if r["line_no"] == str(n))

    n = nos["cn8_pending"]                                           # the model offered 9503 00 95
    other = next(c for c, _ in store.index.cn8_lines("9503.00") if c != "95030095")
    store.confirm_cn8(n, "95030095")
    assert changed(n) == "false"                                     # the offered CN-8, confirmed
    store.confirm_cn8(n, other)
    assert changed(n) == "true"                                      # another CN-8
    store.confirm_cn8(n, "95030095")
    assert changed(n) == "false"                                     # back to the offered one
    m = nos["cn8_error"]                                             # the CN-8 step failed: nothing offered
    store.confirm_cn8(m, "61091000")
    assert changed(m) == "false"
    t = nos["taric_two"]
    outcome = store.get_line(t).current.taric
    store.confirm_taric10(t, "7318155890")
    assert changed(t) == "false"                                     # no TARIC-10 was suggested
    store.set_taric_result(t, outcome.model_copy(update={"suggestion": TaricSuggestion(code="7318155890", confidence=70)}))
    store.confirm_taric10(t, "7318155890")
    assert changed(t) == "false"                                     # the suggested one
    store.confirm_taric10(t, "7318155810")
    assert changed(t) == "true"                                      # another subdivision


# --------------------------------------------------------------------------- feature 014a: block 3's captions (rule (a))
# 014a/FR-018, 014a/SC-005: every caption state of contracts/ui.md §3
from agent.schemas import Candidate, Hs6Gate, Hs6Vote, Line, LineVersion, RulingScope  # noqa: E402

FLOOR_TEXT = "No ruling was within the similarity floor."
COOLANT_VOTE = Hs6Vote(majority="3403.99", majority_share=0.6, model_is_majority=True, agrees=True,
                       competing=[("3403.99", ["DE", "AT", "BE"]), ("3403.19", ["FR", "LU"])])
IN_CHAPTER_OTHER = Hs6Vote(majority="3403.19", majority_share=0.6, model_is_majority=False, agrees=False,
                           competing=[("3403.19", ["FR", "LU", "NL"]), ("3403.99", ["DE", "AT"])])
IN_CHAPTER_SPLIT = Hs6Vote(majority=None, majority_share=0.4, model_is_majority=False, agrees=False,
                           competing=[("3403.99", ["DE", "AT"]), ("3403.19", ["FR", "LU"]), ("2710.19", ["NL"])])
VETO = "Sent to review by the rulings of the candidates' chapters 34 and 38: 3 of 5 at 3403.19."
VETO_SPLIT = ("Sent to review by the rulings of the candidates' chapters 34 and 38: split, 2 at 3403.99, 2 at 3403.19 "
              "and 1 at 2710.19.")


def scoped_line(chapters=None, not_indexed=(), vote=None, scoped=None, gate=None, codes=("3403.99",)) -> Line:
    scope = RulingScope(chapters=list(chapters), not_indexed=list(not_indexed)) if chapters is not None else None
    candidates = [Candidate(code=code, confidence=90) for code in codes]
    return Line(line_no=1, versions=[LineVersion(text_en="coolant", candidates=candidates, hs6_vote=vote,
                                                 hs6_scoped_vote=scoped, ruling_scope=scope, hs6_gate=gate)])


@pytest.mark.parametrize("line, chosen, captions", [
    (scoped_line(["34", "38"]), "3403.99", ["No relevant rulings found."]),                    # the gate's vote: no voter
    (scoped_line(["34", "38"], ["38"]), "3403.99", ["No relevant rulings found.", "No rulings indexed for chapter 38."]),
    (scoped_line(["27", "34", "38"], ["27", "34", "38"]), None,
     ["No relevant rulings found.", "No rulings indexed for chapters 27, 34 and 38."]),
    (scoped_line(["34", "38"], [], COOLANT_VOTE), "3403.99", ["3 of 5 agree with 3403.99"]),   # as before 014a
    (scoped_line(["34", "38"], ["38"], COOLANT_VOTE), "3820.00",
     ["0 of 5 agree with 3820.00", "No rulings indexed for chapter 38."]),
    (scoped_line(["34", "38"], [], COOLANT_VOTE), "8419.89", ["0 of 5 agree with 8419.89"]),   # a typed code
    (scoped_line(["34", "38"], [], COOLANT_VOTE), "", []),                                     # no code chosen yet
    (scoped_line(["34", "38"], [], COOLANT_VOTE, IN_CHAPTER_OTHER, Hs6Gate.scoped_veto), "3403.99",
     ["3 of 5 agree with 3403.99", VETO]),                                                       # the veto, with its code
    (scoped_line(["34", "38"], [], COOLANT_VOTE, IN_CHAPTER_SPLIT, Hs6Gate.scoped_veto), "3403.99",
     ["3 of 5 agree with 3403.99", VETO_SPLIT]),
    (scoped_line(["34", "38"], [], COOLANT_VOTE, IN_CHAPTER_OTHER, Hs6Gate.vote_agrees), "3403.99",
     ["3 of 5 agree with 3403.99"]),                                                             # no veto: no caption for it
    (scoped_line(["34", "38"], ["38"], COOLANT_VOTE, IN_CHAPTER_OTHER, Hs6Gate.scoped_veto), "3403.99",
     ["3 of 5 agree with 3403.99", "Sent to review by the rulings of the candidates' chapter 34: 3 of 5 at 3403.19.",
      "No rulings indexed for chapter 38."]),                                                    # the chapters that voted
    (scoped_line(), "3403.99", ["No relevant rulings found."]),                                  # stored before the scope
    (scoped_line(codes=()), "3403.99", []),                                                      # no candidate, no vote
])
def test_feature_014a_block3_captions_under_rule_a(line, chosen, captions):
    assert view.rulings_captions(line, chosen) == captions
    assert FLOOR_TEXT not in view.rulings_captions(line, chosen)


def test_feature_014a_the_veto_caption_names_one_chapter_in_the_singular():
    line = scoped_line(["61"], [], COOLANT_VOTE, IN_CHAPTER_OTHER, Hs6Gate.scoped_veto)
    assert view.rulings_captions(line, "3403.99")[-1] == ("Sent to review by the rulings of the candidates' chapter 61: "
                                                          "3 of 5 at 3403.19.")


def test_feature_014a_a_vote_stored_before_the_scope_keeps_its_agreement_caption():
    assert view.rulings_captions(scoped_line(vote=COOLANT_VOTE), "3403.99") == ["3 of 5 agree with 3403.99"]


def test_feature_014a_a_vetoed_line_explains_the_chapters_vote(kb):
    store, nos = h.store_with("hs6_veto", kb=kb)
    line = store.get_line(nos["hs6_veto"])
    assert line.current.computed_route.value == "review" and line.current.hs6_gate == Hs6Gate.scoped_veto
    assert view.explain_a(store, line, "a_hs6")[1] == ("Rulings of the candidates' chapters disagree: model 9405 21, their "
                                                       "nearest rulings 9403 60 (DE, FR, NL), 9405 21 (IE, DE). TARIC runs "
                                                       "after your pick.")


# --------------------------------------------------------------------------- feature 014a: block 2's citation notes
# 014a/FR-022, 014a/SC-005
def test_feature_014a_citation_notes_follow_the_reasoning():
    from agent.schemas import CitationNote

    other = CitationNote(reference="DEBTI1234/22", kind="other_code", ruling_hs6="8419.89")
    gone = CitationNote(reference="DEBTI1234/22", kind="not_retrieved", ruling_hs6=None)
    assert view.citation_text(other, "3403.99") == "Cited ruling DEBTI1234/22 classifies under 8419.89, not 3403.99."
    assert view.citation_text(gone, "3403.99") == ("Cited ruling DEBTI1234/22 was not retrieved for this line; it is not "
                                                   "a source.")
    why = "Coolants for metal working are lubricating preparations."
    assert view.reasoning_text(why, [other, gone], "3403.99") == (
        f"{why} Cited ruling DEBTI1234/22 classifies under 8419.89, not 3403.99. Cited ruling DEBTI1234/22 was not "
        "retrieved for this line; it is not a source.")                                    # in stored order
    assert view.reasoning_text(why, [], "3403.99") == why                                 # no note: as today


# --------------------------------------------------------------------------- feature 014a: the customs wording shown
# 014a/FR-025
def test_feature_014a_the_customs_wording_texts():
    from agent.schemas import CustomsWording

    rewrite = "Kühlschmierstoff für die Metallbearbeitung, ohne Mineralöl"
    line = Line(line_no=1, versions=[LineVersion(text_zh="金属加工用的冷却液，不含矿物油",
                                                 customs_wording=CustomsWording(text=rewrite, language="de"))])
    assert view.wording_caption(line) == f"Rulings also searched in customs wording (German): {rewrite}"
    assert view.wording_queries_text(line.current) == f" · rulings only, in German: {rewrite}"
    plain = Line(line_no=2, versions=[LineVersion(text_en="LED desk lamp")])            # the switch was off
    assert view.wording_caption(plain) is None and view.wording_queries_text(plain.current) == ""


# --------------------------------------------------------------------------- feature 035: the moved display helpers and texts
# (035/FR-011, 035/FR-013, 035/FR-014, 035/FR-016, 035/FR-023, 035/FR-025, 035/FR-026; data-model §7). Page tests that
# pin them and must pass unchanged: tests/ui/test_main_page.py `test_an_hs6_to_choose`, `test_a_typed_hs6_holds_it_in_other`,
# `test_other_hs6_code`, `test_accept_on_a_ready_line_accepts_it`, `test_a_radio_choice_then_accept_updates_the_export`,
# `test_ask_shipper_at_the_subdivision_step`, `test_a_cn8_to_pick`, `test_a_subdivision_to_pick`,
# `test_a_suggested_subdivision`, `test_refused_confirmations_change_nothing`, `test_a_decided_line_opens_on_its_codes`,
# `test_the_change_levels_keep_their_picks`, `test_change_the_taric10`,
# `test_an_overridden_line_whose_cn8_is_to_pick_says_the_rulings_overrode_the_model`,
# `test_the_description_field_is_never_cut_and_names_the_original`; every test of tests/ui/test_admin_page.py
# (`test_quality` included); tests/ui/test_response_time.py `test_accept_an_hs6_picked_and_typed`,
# `test_accept_a_subdivision_and_ask_the_shipper`.
import json  # noqa: E402

from agent.config import ROOT  # noqa: E402
from agent.schemas import Decision, DecisionRoute, TaricSuggestion, Usage  # noqa: E402
from agent.store import LineStore  # noqa: E402


def plan_of(states, name, code=None, change_level=None):
    store, line = line_of(states, name)
    s = view.line_status(store, line)
    code = view.default_pick(store, line, s).code if code is None else code
    return view.block4_plan(store, line, s, code, change_level=change_level)


def parts(p):
    return p.form, p.show_cn8_lines, p.show_follow, p.show_decided, p.show_tariff, p.caption


@pytest.mark.parametrize("name, code, level, expected", [
    ("review", None, None, (None, True, True, False, False, None)),            # a_hs6: the CN-8 lines, the follow caption
    ("review", "", None, (None, False, False, False, False, "Choose a candidate, or type the HS-6 code.")),
    ("review", "9999.99", None, (None, True, True, False, False, "No CN-8 line under 9999.99.")),
    ("cn8_pending", None, None, ("cn8", False, False, False, False, None)),
    ("taric_two", None, None, ("taric10", False, False, False, False, None)),
    ("ready", None, None, (None, False, False, True, True, None)),             # a_change: the decided line, the tariff
    ("accepted_taric", None, "CN-8", ("cn8", False, False, True, True, None)),
    ("accepted_taric", None, "TARIC-10", ("taric10", False, False, True, False, None)),
    ("ics2_term", None, None, (None, True, False, False, False, None)),        # red, no written CN-8: lines, no follow
])
def test_block4_plan(states, name, code, level, expected):
    assert parts(plan_of(states, name, code, level)) == expected


def test_block4_plan_on_a_red_line_with_a_written_cn8_shows_the_tariff_box(states):
    store, line = line_of(states, "ready")
    red = view.LineStatus("red", "Ask: x", "Update", "c", lock_reason="Locked: x")
    assert parts(view.block4_plan(store, line, red, store.decided_code(line)[0])) == (None, False, False, False, True, None)
    assert view.default_pick(store, line, red) == view.DefaultPick("9617.00", None, None)
    assert view.CHOOSE_CAPTION == "Choose a candidate, or type the HS-6 code."
    assert view.no_cn8_caption("8518.30") == "No CN-8 line under 8518.30."


@pytest.mark.parametrize("name, code, form, picked", [
    ("review", "9405.21", None, None),
    ("cn8_pending", "9503.00", "cn8", "95030095"),
    ("taric_two", "7318.15", "taric10", "7318155810"),
    ("ready", "9617.00", None, None),
    ("accepted", "9617.00", None, None),
    ("accepted_taric", "7318.15", None, None),
    ("ready_taric", "7318.15", None, None),
])
def test_default_pick(states, name, code, form, picked):
    store, line = line_of(states, name)
    assert view.default_pick(store, line, view.line_status(store, line)) == view.DefaultPick(code, form, picked)


def test_default_pick_the_override_a_typed_code_no_candidate_and_a_suggestion(kb):
    store, nos = h.store_with("hs6_override", kb=kb, hs6_override_min=4)
    line = store.get_line(nos["hs6_override"])
    assert view.default_pick(store, line, view.line_status(store, line)).code == "9405.21"     # the override's candidate
    store, nos = h.store_with("ready", "review", "taric_two", kb=kb)
    n = nos["ready"]
    store.set_decision(n, Decision(route=DecisionRoute.accepted, decided_code="8518.30"))   # not a candidate: typed
    h._cn8(store, n, "8518.30", "85183000", conf=100)
    h._taric(store, kb, n)
    line = store.get_line(n)
    assert view.default_pick(store, line, view.line_status(store, line)) == view.DefaultPick("8518.30", None, None)
    m = nos["review"]
    store.get_line(m).current.candidates = []
    line = store.get_line(m)
    assert view.default_pick(store, line, view.line_status(store, line)) == view.DefaultPick("", None, None)
    t = nos["taric_two"]
    outcome = store.get_line(t).current.taric
    store.set_taric_result(t, outcome.model_copy(update={"suggestion": TaricSuggestion(code="7318155890", confidence=70)}))
    line = store.get_line(t)
    assert view.default_pick(store, line, view.line_status(store, line)) == view.DefaultPick("7318.15", "taric10", "7318155890")


def test_duty_line_tariff_caption_and_the_block_texts(kb):
    from agent.agent import line_taric_view

    store, nos = h.store_with("accepted_taric", kb=kb)
    tv = line_taric_view(store, kb, nos["accepted_taric"])
    sv = next(s for s in tv.subdivisions if s.code == "7318155810")
    duty = next(r.duty for r in view.subdivision_rows(tv) if r.value == "7318155810")
    assert view.duty_line(tv, "7318155810") == f"Third-country duty {duty} · Requirements: {view.requirements_text(sv)}"
    assert view.duty_line(tv, None) is None and view.duty_line(tv, "7318159999") is None
    assert view.duty_line(None, "7318155810") is None
    assert view.tariff_caption(tv) == "TARIC snapshot 2026-10-01 · origin CN"
    assert view.ESTIMATE == "Confidence is a model estimate, not a calibrated probability."
    assert view.FOLLOW == "CN-8 and TARIC-10 follow when you accept this code."


@pytest.mark.parametrize("zh, en, text", [
    ("", "", "Write the goods description first."),
    ("  ", "", "Write the goods description first."),
    ("", "B" * 301, "Not re-checked: the English text is over 300 characters"),
    ("刹" * 301, "Brake pads", "Not re-checked: the Chinese text is over 300 characters"),
    ("", "Brake pads for bicycles, steel", None),
])
def test_recheck_problem(zh, en, text):
    assert view.recheck_problem(zh, en) == text


def test_cost_view(kb):
    store, _ = h.store_with("ready", kb=kb)
    store.add_usage(Usage(total_tokens=1500, cost_eur=0.42, calls=3))
    c = view.cost_view(store, Usage(total_tokens=1000, cost_eur=0.5, calls=2))
    assert (c.usage.total_tokens, c.usage.cost_eur, c.lines, c.seconds) == (1500, 0.42, 1, 0.0)
    assert (c.session.total_tokens, c.session.calls) == (2500, 5) and c.session.cost_eur == pytest.approx(0.92)
    assert store.shipment.usage.total_tokens == 1500                       # the shipment's own usage is not changed
    empty = view.cost_view(LineStore(backend={}, index=h.small_index()), None)
    assert (empty.usage.total_tokens, empty.lines, empty.seconds, empty.session.total_tokens) == (0, 0, 0.0, 0)


def test_current_rules(kb):
    store, _ = h.store_with("ready", kb=kb)
    assert view.current_rules(store, 70, False) == (85, True, "shipment")
    store.set_threshold(90)
    store.set_hybrid(False)
    assert view.current_rules(store) == (90, False, "shipment")
    empty = LineStore(backend={}, index=h.small_index())
    assert view.current_rules(empty) == (85, True, "session")
    assert view.current_rules(empty, 70, False) == (70, False, "session")


def test_audit_filename(kb):
    store, _ = h.store_with("ready", kb=kb)
    name = view.audit_filename(store)
    assert name.startswith("cargolint_audit_INV-TEST_") and name.endswith(".csv")
    assert "cargolint_audit_" + store.export_filename("csv").removeprefix("cargolint_") == name


def test_quality_files_and_the_admin_texts(tmp_path):
    history = [{"iteration": 3, "change": "x", "top1": 91, "n": 120}]
    (tmp_path / "history.json").write_text(json.dumps(history), encoding="utf-8")
    (tmp_path / "results.json").write_text("not json", encoding="utf-8")
    assert view.quality_files(tmp_path / "history.json", tmp_path / "results.json") == (history, None)
    assert view.quality_files(tmp_path / "missing.json", tmp_path / "history.json") == (None, history)
    assert view.HISTORY == ROOT / "tests" / "eval" / "cn8_eval_history.json"
    assert view.RESULTS == ROOT / "tests" / "eval" / "results.json"
    assert view.NO_EVALUATION == "No evaluation run yet."
    assert view.QUALITY_HISTORY == "Full history: tests/eval/cn8_eval_history.json and tests/eval/cn8_eval.md."
