# Contract: the six read-only additions to the API

The additions spec FR-048 allows, on top of feature 035's contract (`specs/035-api-layer/contracts/api.md`, "the API
contract" below; §n names its sections). The feature's implementation adds them to that file; this file is their
design. Every rule of the API contract's §1 holds for them: JSON, the session header, the gate, the Host check, the
body limits, the scrub, `{"detail": "{reason}"}` for a refusal. None of them writes, starts a job or calls a model,
and none adds a route, gate, floor, lock, threshold or code check to `api/` (the API contract's §11).

## 1. The line detail for the clerk's pick

**`GET /session/lines/{n}`** gains three optional query parameters. With none of them the answer is today's (§6),
plus the fields of §2 and §3 below.

| Parameter | Value | Meaning |
|---|---|---|
| `hs6` | text, at most 16 characters; may be empty | the HS-6 the clerk has selected or typed in block 2, as the page passes it (`ui/expand.selected_code`): a candidate's value (`9405.21`), a typed code, or `""` for "Other HS-6 code…" with an empty field |
| `level` | `cn8` or `taric10` | the level of "Change the code at" the clerk has opened on a decided line |
| `picked` | text, at most 16 characters | the CN-8 or the TARIC-10 the clerk has picked in the open form |

The API strips the white space around `hs6` and `picked` before anything reads them, as the page strips a typed code
(`ui/expand.selected_code`) and as the decision endpoint strips its `code` (`api/routes/lines.py`, `decide`). So
`hs6= 8714.91 ` is answered as `hs6=8714.91`, and the detail for a pick and the decision that sends it read the same
code.

**The mapping onto the view and the rule**, the page's own (`ui/expand.render`), in this order:

```python
status = view.line_status(store, line, activity)
pick = view.default_pick(store, line, status)                      # today's default pick
code = hs6.strip() if hs6 is not None else pick.code               # block 2's chosen code
plan = view.block4_plan(store, line, status, code,
                        change_level={"cn8": "CN-8", "taric10": "TARIC-10"}.get(level))
form = plan.form
opened = view.preselect(store, line, status.kind, form)[0] if form else None   # what the form opens on
chosen = picked.strip() if picked is not None else opened          # the form's pick
```

`opened` equals `pick.picked` when the request names no pick: for the kinds `a_cn8` and `b` the default pick is this
`preselect`, and for a decided line the "Change the code at" forms open on the decided codes, as today's answer
already returns them (`preselected_cn8`, `preselected_taric10`).

**What follows the pick** (the fields are §6's, unchanged in shape):

- `status`: the row with `view.row_cells(store, line, status, selected=code)` when `hs6` is given, so the code and
  the confidence are the selected candidate's, as the page's open row shows them before anything is written.
- `block2`: unchanged. `preselected`, `held_code` and `other_preselected` say how the block opens; the selection is
  the client's.
- `block3`: `votes` = `view.vote_lines(vote, code)`, `captions` = `view.rulings_captions(line, code or None)`;
  `explanation` as today.
- `block4`: built from `plan` as today's answer is built from the default plan: `cn8_lines` =
  `view.cn8_lines(store, line, code)` with `follow` when the plan shows them; the form `cn8` with `cn8_rows` and
  `preselected_cn8` = `opened`, and `explain_a` only when the line's kind is `a_cn8` (else null: a decided line's
  "Change the code at" CN-8 form shows the change note instead, as the page does); the form `taric10` with `taric`,
  `preselected_taric10` = `opened` and `cn8_precedent` (§3); the decided line, `change_forms` and `change_note` when
  the plan shows them; `plan.caption` for an empty code or a code with no CN-8 line. `taric.ezt_code` names `chosen`
  when the request names a `picked` TARIC-10, else what it names today. `offered_levels` is computed on the default
  plan, as today.
- `actions`: `agent.decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason,
  code=code, decided_hs6=store.decided_code(line)[0], form=form, picked=chosen, decided_cn8=…, decided_taric10=…,
  has_taric_view=…, level=level, offered_levels=offered_levels)`: the rule the page's buttons read, on the request's
  pick. While a job covers the line both actions stay unavailable with "a job is running on this line", whatever the
  parameters.

**The answer's actions and the endpoints that perform them.** `actions` says what feature 035's decision endpoints
(the API contract's §7, unchanged) do when the client sends the same pick, so the button shows the action the API
then performs:

| The answer names | The client sends | The endpoint reads |
|---|---|---|
| `accept_action` `decide_hs6` | `POST …/decision` with `level` `hs6` and the selected or typed code | the code against the rule, form none |
| `accept_action` `confirm_cn8`, `confirm_taric10` | `POST …/decision` with that level and the picked code | the pick at that level |
| `accept_action` `accept_ready` | `POST …/accept` | the default pick |
| `ask_action`, while `accept_action` is `decide_hs6` (the chosen HS-6 is not the line's decided one) | `POST …/ask-shipper` with `level` `hs6` | form none: the plain question, as the page asks it for a code that is not the decided one (`ui/expand._block4` returns no form then), also on a line at the TARIC-10 pick |
| `ask_action`, with a level of "Change the code at" open | `POST …/ask-shipper` with that level | the form of that level |
| `ask_action` otherwise | `POST …/ask-shipper` with no level | the default pick's form |

Without the fourth row the endpoint would compute on the default pick: on a line at the TARIC-10 pick with another
HS-6 selected it would ask for the subdivision, although the answer for that pick named the plain question. The front
end reads "the chosen HS-6 is not the decided one" from `accept_action`; it compares no codes.

**Refusals**: `404` for an unknown or deleted line and an unknown session, as today. `422` (FastAPI's own body) for a
`level` that is neither `cn8` nor `taric10` and for a parameter over 16 characters as sent. The cap is a bound on
what the view's functions are handed (the longest real value, a TARIC-10, has ten digits); it keeps nothing out of a
log, since the server's access log writes a request's address whatever the answer. A `level` the line does not offer
is no refusal of the read: the rule answers both actions unavailable with "the detail offers no {level} choice for
this line" (`agent.decisions.LEVEL_NOT_OFFERED`). `hs6` and `picked` are not checked as codes: the view's functions
take what the page's widgets hold (a code with no CN-8 line gives the caption "No CN-8 line under {code}."), and the
store checks a code when a decision sends it (the API contract's §7).

**Nothing is written**: the request changes no line, no version and no audit record, and makes no model call.

## 2. The decided codes as values

The detail gains `decided`, beside `line_no` and `version_no`:

```json
"decided": {"hs6": "8714.91", "cn8": "87149110", "taric10": null}
```

`hs6` = `store.decided_code(line)[0]`, `cn8` = `store.decided_cn8(line)`, `taric10` = `store.decided_taric10(line)`,
each in the store's own form (the HS-6 as `####.##`, the CN-8 as eight digits, the TARIC-10 as ten) and `null` while
undecided. The object does not follow the request's pick: it says what is written. The row of §5 is unchanged.

## 3. The CN-8's precedent at the TARIC-10 pick

`block4` gains `cn8_precedent`: the precedent object of §6 (`reference`, `member_state`, `code`, `valid_from`,
`valid_to`, `description`, `url`) from `line.current.cn8.precedent` when the plan's form is `taric10` and the CN-8 has
one, else `null`. The page shows it above the subdivision table (`ui/expand._taric_pick`).

## 4. The waiting text of a queue entry

Each entry of `queue` in **`GET /session`** gains `texts`:

```json
"queue": [{"job_id": "j2", "kind": "check", "line_no": null, "texts": ["Wooden chopsticks"]},
          {"job_id": "j3", "kind": "recheck", "line_no": 3, "texts": ["", "Brake pads for bicycles, steel"]},
          {"job_id": "j4", "kind": "finer_codes", "line_no": 5, "texts": null}]
```

For a typed-line check, the descriptions as they wait (one or many); for a re-check, the edit's Chinese and English
parts in that order, an empty part as `""`; `null` for the steps after a decision and for a prepared file or sample
check. The texts are untrusted values, returned as JSON strings (§1 of the API contract). The API returns the two
parts of an edit as they are stored; which entries the screen lists, and that it joins an edit's non-empty parts
only, as the Streamlit page does (`ui/main_page._status`), is in contracts/ui.md §3.2.

## 5. The origin codes

**`GET /origins`** → `200 {"codes": ["AD", "AE", …, "ZW"]}`: `ui.view.ORIGIN_CODES` in its order, the 255 codes of the
Streamlit Origin box (ISO 3166-1 alpha-2 and TARIC's six). It needs no session, as `/admin/data` needs none, and sits
behind the gate and the Host check like every path. The list is what the picker offers, not a check:
`PUT /session/origin` and the checks keep accepting what `agent.check_origin` accepts.

## 6. The floor in the rules

The object that **`GET /session/rules`** returns gains `floor`:

```json
{"threshold": 85, "hybrid": true, "source": "session", "floor": 95}
```

`floor` = `store.shipment.auto_accept_floor` while a shipment is open, else
`agent.config.get_settings().auto_accept_floor`, the value `agent.open_shipment` gives the next shipment. It is
read-only: `PUT /session/rules` is unchanged, in its request (`threshold`, `hybrid`; a `floor` in the body is
ignored) and in its answer (the three fields it can set), and the `rules` object inside `GET /session` keeps its
three fields. The screen reads the rules again after a change.

## 7. Tests, first (spec FR-048, SC-012)

In `tests/api/test_039_additions.py`, offline, on the page harness's seeded stores, written and seen to fail before
the code:

| Addition | What the tests assert |
|---|---|
| 1 | on a review line with several candidates, `hs6` = the second candidate: `block3.votes[].chosen`, `block3.captions`, `block4.plan`, `block4.cn8_lines`, `status.code` and `status.confidence` equal the view's functions called with that code, and `actions` equals the rule called with it; `hs6=` (empty): the caption "Choose a candidate, or type the HS-6 code." and `accept_action` `decide_hs6`; a typed code with no CN-8 line: "No CN-8 line under {code}."; on a decided line, `level=cn8` and `level=taric10`: the plan's form, the rows, the pre-selection on the decided codes, the tariff box hidden at the TARIC-10 level; `picked` = the decided code: "Accepted; pick another code to change it" or `accept_ready`; `picked` = another code: `confirm_cn8` or `confirm_taric10`, and `taric.ezt_code` names it; `hs6` and `picked` with spaces around them: the answer of the stripped value; a `level` the line does not offer: both actions unavailable with the rule's text; an unknown `level` and an over-long parameter: 422; a covered line: both actions "a job is running on this line"; after every request the store's versions and audit records are as before and the model guard counted no call; a request with no parameter equals the answer built from `view.default_pick` |
| 1, the actions | on a line at the TARIC-10 pick (the harness's `taric_two`) with `hs6` = another code: `accept_action` is `decide_hs6` and `ask_action` is `ask_shipper`; `POST …/ask-shipper` with `level` `hs6` then writes the plain question, as the answer named, while the same request with no level asks for the subdivision; and for one pick of each action name (`decide_hs6`, `confirm_cn8`, `confirm_taric10`, `accept_ready`, `ask_shipper`, `ask_for_taric`) the request of §1's table performs the action the answer named |
| 1, against the page | the Streamlit page itself, in the harness's `AppTest` (`harness.app(store, kb)`), on the store the API's session holds (`planted`): the line opened (`open_{n}`) and the pick made through the page's own widgets (the radio `pick_{n}_{vn}_hs6`, the field `typed_{n}_{vn}`, a pick button `pick_{n}_{vn}_{kind}_{form}_{value}`, the control `change_level_{n}_{vn}`), then the API asked for the same pick. For a line of each kind, in the harness's states: `review` and `hs6_veto` with their second candidate (`hs6_veto` has a ruling vote, so its marks move), and `review` with a typed code that has no CN-8 line; `cn8_pending` with another CN-8 picked; `taric_two` with its other subdivision picked; `accepted_taric` with "Change the code at" CN-8, then TARIC-10. Compared: the page's vote lines (mark, code, countries) with `block3.votes`; its captions with `block3.captions` and the plan's caption; the codes of its CN-8 lines or of its pick rows with `block4`'s; the row that reads "◉ Picked" with the answer's pre-selection or `picked`; and the label, the disabled state and the help of "Accept" and of "Ask shipper" with `actions`. The test builds the expected values from what the page rendered, never from `ui/view.py` or `agent/decisions.py` |
| 2 | `decided` equals the three store methods on every state of the harness; it does not change with `hs6`, `level` or `picked` |
| 3 | `cn8_precedent` equals the CN-8's precedent on a line at the TARIC-10 pick and in the "Change the code at" TARIC-10 form; `null` in every other state |
| 4 | a queued typed-line check, a queued re-check and queued steps after a decision give the three `texts` shapes above |
| 5 | `/origins` equals `list(view.ORIGIN_CODES)`, with no session header; 401 without the password when the gate is set |
| 6 | `floor` is the shipment's with a shipment open and the setting's without one; a `PUT` with `floor` in its body leaves it; the answer of `PUT` and the `rules` of `GET /session` have no `floor` |
| all | no response of the additions holds either secret (the scan of feature 035's SC-007, repeated for them), and each returns within 1 s with no model call (feature 035's SC-003) |

**Why the comparison with the page.** The mapping of §1 writes again, in `api/views.py`, how the page's widgets
turn a pick into block 3, block 4 and the two buttons; it cannot move into `ui/view.py`, which this feature does not
change. A test that called the view's functions with the same mapping would repeat an error of the mapping, so the
third row reads the page, as feature 035's end-to-end test compares the API with the Streamlit path.

**Feature 035's tests**: its import scan (`tests/api/test_guardrails.py`) reads every file under `api/` and so covers
the additions as it is. Two objects that its tests pin whole gain a field, so four assertions gain that field and
nothing else, as the author decided on 2026-12-11 (spec, Clarifications): the rules object as `GET` returns it in
`tests/api/test_admin.py` (the assertions at lines 25, 28 and 49: `"floor": 95`) and the queue entry in
`tests/api/test_checks.py` (the assertion at line 95: `"texts": […]`). Each changes before the code that needs it.
Every other test of feature 035 passes unchanged.

## 8. Where each addition goes in the API contract

| Addition | Section of `specs/035-api-layer/contracts/api.md` |
|---|---|
| 1 the parameters, 2 `decided`, 3 `cn8_precedent` | §6, the detail |
| 4 `queue[].texts` | §2, sessions (`GET /session`) |
| 5 `GET /origins` | §3, beside `PUT /session/origin` |
| 6 `floor` | §10, the row of `GET /session/rules`; the row of `PUT /session/rules` then names its own answer, `200 {"threshold", "hybrid", "source"}`, in place of "the same shape", since the two answers now differ |

§5, the list, is unchanged: the row keeps its fields (§2 above).
