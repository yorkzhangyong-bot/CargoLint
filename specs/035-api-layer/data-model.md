# Data model: API Layer over the Check Flow

Phase 1 of [plan.md](plan.md). The line store's entities (`Shipment`, `Line`, `LineVersion`, `Decision`,
`DecisionRecord`, `Cn8Choice`, `TaricOutcome`, `Usage`) are feature 001's and 004's, unchanged except §4. The request
and response shapes are in [contracts/api.md](contracts/api.md); this file names what they are built from, the
functions and texts the refactor moves (§7) and the availability rule (§8).

## 1. Session (`api/sessions.py`)

The API process's twin of one browser session. In memory only; gone with the process.

| Field | Type | Meaning |
|---|---|---|
| `session_id` | `str` | 32 hex characters from `secrets.token_hex(16)`; the only key; carried in `X-CargoLint-Session`; never derived from anything the client sends |
| `backend` | `dict` | the line store's backing mapping, as `st.session_state["store_backend"]` is |
| `store` | `LineStore` | `LineStore(backend=backend, index=kb.index)` |
| `origin` | `str` | the kept origin for the next shipment, two letters, `CN` at first; follows the shipment's origin after a successful change and the origin a shipment opens with (research R-15, R-10) |
| `threshold` | `int` | the kept threshold, `DEFAULT_THRESHOLD` (85) at first; 60 to 99 |
| `hybrid` | `bool` | the kept hybrid switch, on at first |
| `session_usage` | `Usage` | the replaced shipments' tokens and cost (`session_usage`) |
| `job` | `Job \| None` | the job slot (`ui.jobs.Job`): running, or done and not finished yet |
| `queue` | `list[tuple]` | the queued entries, in order (§5); `ui.jobs`' pure rules run on `(job, queue)` |
| `jobs` | `dict[str, Job]` | every job started or queued in the session, by reference; a `Placeholder` (a `Job` subclass, done and failed from the start) for a start that was refused or raised |
| `errors` | `dict[str, str]` | reference → the page's error sentence, once finished; a placeholder's reason, which is also its label |
| `lock` | `threading.Lock` | requests for the session run one at a time under it; the worker thread runs outside it; the registry lock may be taken while it is held (the one nesting order, §2), never the reverse; never nested with another session's |

**Rules**: `store.has_shipment()` is false until the first check. The slot is taken while `job` is not `None` (running,
or done and not finished) or while `queue` is non-empty (an entry waiting at its head, such as a check waiting for the
process-wide slot); on the page the queue is non-empty only while a job is held, so this agrees with
`runner.occupied()` in every state the page reaches. A session with a shipment that has lines refuses a file or sample
check without `confirm`. `DELETE /session` empties the session's queue under its lock, removes the session from the
registry and from `check_waiting`, and leaves a running thread to end on its own (its store is unreachable
afterwards; the registry's own references to the session and the job hand the slot on when it ends, §2, and the
finishing step starts nothing for a deleted session). No session expires while the process runs.

## 2. The registry and the process-wide check slot (`api/sessions.py`)

| Field | Type | Meaning |
|---|---|---|
| `sessions` | `dict[str, Session]` | by reference |
| `check_running` | `Session \| None` | the session that holds the check slot: its `check` job (an agent turn) runs, or the slot was claimed or handed to it and its check is about to start; at most one in the process (research R-16) |
| `check_job` | `Job \| RESERVED \| None` | the running job, kept so that the slot can be handed on after its session was deleted; `RESERVED` (a module sentinel) from a claim or a hand-over until the started job is recorded |
| `check_waiting` | `list[Session]` | the sessions whose head entry is a check that waits for the slot, first come first |
| `lock` | `threading.Lock` | guards the four fields; taken alone, or under a session lock (the one nesting order); never held while a session lock is taken |

**Rules**: a `check` job starts only in the session that holds the slot; otherwise its entry stays at the head of its
session's queue in the queued state ("Queued: check, waiting for another session's check"): `("check", [texts])` for
typed lines, `("job", job)` for a file or sample check prepared at request time (the shipment opened, the file
registered). **Claiming**: a request, or a session's finishing step, about to start a check entry at the head of its
queue holds its own session lock and takes the registry lock: with `check_running` `None`, it sets `check_running`
to its session and `check_job` to `RESERVED`, releases the registry lock, starts the entry (`jobs.start_entry`) and
records the job in `check_job` under the registry lock again (a start that raises drops the entry, marks its job
`failed` with the error text and hands the reservation on in a `finally`, as step 3 does, so no later check waits
for ever); a session that holds the reservation handed to it (`check_running` itself, `check_job` `RESERVED`) takes
it, so its own request between step 3 and step 4 starts the check and never joins the line behind itself; otherwise it appends its session to `check_waiting` (if absent) and leaves the entry queued; a session whose own check is done but not handed over yet joins the line
like any other. **Handing over**, on every request before it takes its own session lock, in four steps: (1) registry
lock alone: read `check_running` S and `check_job` J; stop unless J is a done job; (2) S's lock: S's finishing step
if not finished; (3) registry lock alone: if `check_job` is still J, pop the first waiting session W, set
`check_running` to W and `check_job` to `RESERVED`, or clear both when no one waits; if it is not J, stop; (4) W's
lock: if W's head entry is a check not started yet, start it and record its job under the registry lock (nested, the
allowed order; a start that raises is handled as in the claim); if W was deleted or has no check at its head, hand the reservation on under the registry lock as
step 3 does and repeat for the next session. The slot is never free while a session waits, so a check request from
a third session between step 3 and step 4 joins the line; clearing `job` makes the finishing idempotent and step 3's
identity check makes the hand-over idempotent, so two requests racing give one finish and one start. `DELETE
/session` empties the session's queue under its lock and removes the session from `check_waiting` under the
registry lock, nested in it (the allowed order); the finishing step of a deleted
session starts none of its queued entries and only passes the slot on. Re-checks, the steps after a
decision and the reply are not held by the slot.

## 3. Job reference and job view

A job is a `ui.jobs.Job` (feature 005): `kind` (`check`, `finer_codes`, `recheck`, and the new `reply_line`; the
page's `reply` and `question` kinds are never started by the API), `message`, `is_check`, `file_ref`, `reply_ref`,
`new_line_nos`, `line_no`, `taric_only`, `events` (`ProgressEvent`s), `started`, `done`, `result` (`TurnResult`),
`error`, `note`. The API adds, outside the record, a reference `j{counter}` per session and the state:

| State | When |
|---|---|
| `queued` | the entry waits in the queue, behind the session's running job or for the process-wide check slot; `job` not started |
| `running` | `jobs.start` ran and `done` is false |
| `done` | `done` is true and `error` is `None` |
| `failed` | `done` is true and `error` is set; or a queued edit the store refused when it would start (its reason as the error) |

The view (contracts/api.md §4) carries `elapsed_s` (`Job.elapsed` while running; `ended - started` once done:
`jobs.start` sets `started` as it starts the thread, so a prepared job's time excludes its wait, and `ended` as the
thread ends, so a finished job's time and label stay fixed on every later read; a placeholder's `ended` is its
`started`), `label` (`jobs.running_label` while running, `jobs.finish_label(job, store, elapsed=ended - started)`
once done, a placeholder's reason or "Not started", "Queued: {kind}" or "Queued: check, waiting for another
session's check" while queued), `current_tool` (`Job.current_tool`), `steps` (one per `end` or `error` event: `tool`, `summary`, `elapsed_s`,
`ok`, `run_by`), `step_lines` (`Job.step_lines()`), `note`, `text` (`result.text` of a turn), `error`, `line_nos`
(`new_line_nos`), `line_no`, and the page's error sentence once finished (`jobs.error_text`, `jobs.fail_pending`
applied); every response body passes through the API's scrub middleware (research R-20).

## 4. The deletion (`agent/schemas.py`, `agent/store.py`, `agent/prompts.py`)

The only change to the line store's model.

| Change | Definition |
|---|---|
| `ChangeKind.line_deleted` | `"line_deleted"`: the audit record of a deletion |
| `Line.deleted_at` | `datetime \| None = None`: set once, by the clerk's deletion; never cleared |
| `LineStore.lines` | the live lines: `[l for l in self.shipment.lines if l.deleted_at is None]` |
| `LineStore.get_line(n)` | raises `KeyError(f"line {n} not found")` for an unknown or a deleted line |
| `LineStore.delete_line(n) -> Line` | `get_line(n)`; sets `deleted_at = clock()`; records `DecisionRecord(at, line_no=n, version_no=current.version_no, change=line_deleted, previous=current.display_text, new=None, actor=clerk, note="deleted by clerk")`; returns the line |
| `agent.prompts.build_context` | the "lines needing action" block and the selected line skip lines with `deleted_at` (research R-04) |

**Readers that skip deleted lines because they read `store.lines`**: `ui.view` (`summary`, the list, `export_csv`),
`ui.shipper_email._items`, `ui.actions.accept_ready`, `tools.common.select_lines`, `agent.agent._finalize`,
`recheck_line`, `apply_taric_origin`, `run_turn`'s pending lines, `tools.classify_cn8.run_cn8_step`,
`tools.lookup_taric.run_taric_step`.

**Store loops switched from `self.shipment.lines` to `self.lines`**: `set_threshold` (both loops), `recompute_routes`,
`finalize_check`, `counts`, `export_rows`, `to_json_bytes`. **Kept on `shipment.lines`**: `add_lines`'s numbering
(`len(s.lines) + 1`, so a deleted line's number is never reused) and `get_line`'s lookup (which then checks the mark).

**Audit**: `ui.view.audit_csv` reads `shipment.audit`, so a deleted line's records and its deletion stay in the export.

**Not changed**: versions, routes, `_recompute`, the routing functions, the tools' schemas, the CSV columns (a deleted
line is simply absent from the rows).

**Tests first** (`tests/unit/test_store.py`, `TestDeleteLine`): the mark, the record's fields, `lines` and `get_line`,
`counts`, `export_rows`, `to_csv_bytes`, `to_json_bytes` and `set_threshold` skipping the line, `build_context`'s
output free of the line, a new line numbered after the deleted one, a second deletion refused as not found, the other
lines and records untouched.

## 5. Queue entries (the page's rules, now in `ui/jobs.py`)

| Entry | Started as (`jobs.start_entry`) | Dropped when |
|---|---|---|
| `("check", text)` (the page: one string) and `("check", [texts])` (the API) | the lines added with `jobs.add_typed_lines` (`CreatedBy.paste`, `source_ref` "typed line {n}" with the new line's number), one `check` job for them (`new_line_nos`); holds the process-wide check slot while it runs | never (the API checked the texts when it queued them; their count is held against `MAX_LINES` with the lines present) |
| `("job", job)` (the API: a file or sample check prepared at request time, the shipment opened and the file registered, waiting for the process-wide slot) | `jobs.start(job, store, kb)`, which sets `started` as it starts the thread, so the wait is not counted | never |
| `("recheck", n, zh, en)` | `store.update_description(n, zh, en)`, then a `recheck` job | the store refuses the edit (`ValueError`, `KeyError`): the entry's job is `failed` with "Line {n}: re-check not started: {reason}" |
| `("finer_codes", n, taric_only)` | a `finer_codes` job | never; a second entry for the same line is merged by `jobs.merge_finer_codes`, a full run winning over a TARIC-only one |

A file or sample check and a reply are never queued behind the session's own job: they are refused with 409 (the
moved `view.WAIT`, "Wait for the running check") while the session's slot is taken, as the page disables the drop
zone, the sample button and the chat's input then; only the process-wide slot makes a file check wait, as `("job",
job)`.

## 6. Response entities (built from the view)

| Entity | Built from |
|---|---|
| Line row | `ui.view.line_status(store, line, activity)` (`colour`, `text`, `action`, `kind`, `selectable`, `lock_reason`, `question`, `accepted`), `ui.view.row_cells(store, line, status)` (`badge`, `colour`, `filed`, `need`, `code`, `note`, `conf`), `store.effective_route(line)`, `ui.jobs.activity(job, queue, line_no)`, `line.current.version_no` |
| List | the rows sorted by `(ui.view.sort_group(status), line_no)`, `ui.view.summary(store, statuses)`, `ui.view.count_cards`, `ui.view.accept_all_label`, `ui.view.status_line`, the file name (`shipment.source.name`) |
| Candidate row | `ui.view.hs6_rows` (`code`, `value`, `description`, `confidence`, `rationale`, `history_only`, `precedent`, `notes`), `ui.view.candidate_label`, `ui.view.reasoning_text` |
| CN-8 row | `ui.view.cn8_rows` (the same fields) |
| Block 4 plan | `ui.view.block4_plan(store, line, status, code, change_level=None)` (§7) on the default pick's `code`: `form` (`"cn8"`, `"taric10"` or `None`), `show_cn8_lines`, `show_follow`, `show_decided`, `show_tariff`, `caption` |
| Default pick | `ui.view.default_pick(store, line, status)` (§7, §8): `code`, `form`, `picked`; not returned as such, the block-4 plan, the offered levels and the actions are built from it |
| Subdivision row | `ui.view.subdivision_rows(agent.line_taric_view(...))` (`code`, `value`, `description`, `duty`, `anti_dumping`, `has_trade_defence`, `suggested`), the measures of each `SubdivisionView.groups` in `agent.taric_rules.GROUPS` order, `ui.view.duty_line`, `ui.view.tariff_caption`, `agent.taric_rules.eu_taric_url`, `EZT_ONLINE_URL` |
| Vote line | `ui.view.vote_lines(vote, code)` (`chosen`, `code`, `countries`) and `ui.view.rulings_captions` |
| Precedent | `agent.schemas.Precedent` (`reference`, `member_state`, `code`, `description`, `valid_from`, `valid_to`, `url`) |
| Availability | `agent.decisions.availability(...)` (§8) on the default pick and `agent.decisions.offered_levels(...)` (§8), both actions unavailable with the API's "a job is running on this line" while `ui.jobs.activity` covers the line |
| Email draft | `ui.shipper_email.EmailDraft` (`lang`, `subject`, `body`, `line_nos`, `text`) |
| Confirm data | `ui.view.summary` on the open shipment: `lines`, `to_accept` (Ready), `ready - to_accept` (Accepted), `pick + ask + failed` (needs action), and the CSV path; the question from `ui.view.replace_question(name)` |
| Cost | `ui.view.cost_view(store, session_usage)` (§7) |
| Rules | `ui.view.current_rules(store, kept_threshold, kept_hybrid)` (§7) |

## 7. The functions and texts the refactor moves (the plan's table; research R-15)

| Function or text | Definition |
|---|---|
| `agent.agent.open_shipment(store, *, reference="", threshold, hybrid, origin, session_usage=None) -> Shipment` | research R-10: when a shipment is open, its usage is added to `session_usage` (when given); `store.new_shipment(reference, threshold, hybrid, hs6_override_min=OVERRIDE_MIN if get_settings().hs6_override else None, auto_accept_floor=get_settings().auto_accept_floor)`; `store.set_taric_origin(origin)`, an invalid origin ignored (the shipment keeps CN); returns the shipment |
| `agent.agent.SAMPLE_PATH`, `SAMPLE_REFERENCE`, `needs_confirmation(store) -> bool`, `file_reference(name) -> str` | moved from `ui/upload.py`: the bundled sample's path and reference `HOL-2026-10-0472`; `store.has_shipment() and bool(store.lines)`; `Path(name).stem` |
| `agent.agent.apply_reply_line(store, kb, line_no, reply_ref) -> str` | research R-03: the usage-recording client (`get_client(usage_sink=store.add_usage, settings=get_settings())`); `tools.apply_shipper_reply.apply_reply(store.get_reply(reply_ref), line_no, None, store, kb, client)`; `KeyError` when the tool reports `needs_line`; returns "Applied to line {n}: version {k}", plus "; contradiction: {note}" when set |
| `agent.agent.check_origin(value) -> str` | research R-15: the value stripped and upper-cased must match `ORIGIN_PATTERN`, else `ValueError("the origin must be two letters, such as CN or US, not {value!r}")` (the store's message); used by `change_origin` without a shipment and by the API before any shipment exists |
| `agent.agent.change_origin(store, kb, value, kept) -> OriginChange` | research R-15: `OriginChange(kept: str, message: str \| None, error: str \| None)`; with a shipment, `apply_taric_origin(store, kb, value)` gives `message` and `kept = store.shipment.taric_origin`; without one, `check_origin(value)` gives `kept`; a `ValueError` leaves `kept` and sets `error` to its text |
| `agent.decisions.availability(...) -> Availability`, `EMPTY_CODE`, `malformed_code(code)`, `NOT_READY`, `LEVEL_NOT_OFFERED` | §8 |
| `agent.decisions.next_step(store, line) -> str \| None` | moved from `ui/view.py` with `_taric_step_missing`, unchanged ("stop-word check", "HS-6 step", "CN-8 step", "TARIC step" or `None`); `ui.view.next_step` is the same function by import |
| `agent.decisions.steps_after_pick(store, line, level) -> tuple[str, bool] \| None` | from `ui/expand._decide_hs6` and `_confirm_cn8`: `("finer_codes", False)` after an HS-6 decision; `("finer_codes", True)` after a CN-8 confirmation when `next_step(store, line) == "TARIC step"`; `None` otherwise |
| `agent.config.password_matches(entered, expected) -> bool`, `WRONG_PASSWORD` | moved from `app.password_ok`: `hmac.compare_digest(entered.encode(), expected.encode())`; "Wrong password." |
| `agent.config.MULTIPART_ALLOWANCE_BYTES`, `MAX_JSON_BYTES` | 65,536 and 1,048,576: the body limits of research R-17 |
| `ui.jobs.activity(job, queue, line_no)`, `fail_pending(store, job)` | moved from `ui/runner.py` unchanged; `ui/runner.py` keeps the names pointing at them; `activity` covers a running `reply_line` job's `line_no` as it covers `recheck` |
| `ui.jobs.error_text(job) -> str` | from `ui/runner._error_text`: "The check did not finish: {error}", "Line {n}: the re-check did not finish: {error}" (a `recheck` or `reply_line` job), "Line {n}: the CN-8 and TARIC steps did not finish: {error}" ("the TARIC step" for a TARIC-only job), "That did not finish: {error}" for a job with no line |
| `ui.jobs.check_job_for_file(store, file_ref) -> Job`, `check_job_for_lines(line_nos) -> Job` | from `ui/runner.start_check`: `Job(kind="check", message="Check the packing list for {reference}." (or "Check the packing list."), is_check=True, file_ref=file_ref)`; `Job(kind="check", message="Check line {n}" or "Check lines {a}–{b}", is_check=True, new_line_nos=line_nos)` |
| `ui.jobs.add_typed_lines(store, texts) -> list[int]` | from `ui/runner._add_and_check`: each text split with `view.split_description`, added with `store.add_lines([ParsedLine(text_zh, text_en, source_ref=f"typed line {n}")], CreatedBy.paste)`, `n` being the new line's number (`len(store.shipment.lines) + 1`, what the page's `len(store.lines) + 1` gives today); returns the line numbers |
| `ui.jobs.merge_finer_codes(queue, line_no, taric_only) -> list` | from `ui/runner.queue_finer_codes`: appends `("finer_codes", line_no, taric_only)` unless an entry for the line exists, which a full run replaces |
| `ui.jobs.start_entry(entry, store, kb) -> Job \| str` | from `ui/runner.start_next`: §5's rules for `("check", text)`, `("check", [texts])`, `("job", job)`, `("recheck", …)` and `("finer_codes", …)`; the job started through `start`; a refused edit returns the message |
| `ui.jobs.is_checking(job) -> bool` | from `ui/main_page._checking`: a job that is running and of kind `check` |
| `ui.jobs.run_job`: the `reply_line` branch | `if job.kind == "reply_line": job.note = apply_reply_line(store, kb, job.line_no, job.reply_ref); return`; nothing else (the author's ruling) |
| `ui.jobs.running_label`, `ui.jobs.finish_label` for `reply_line` | "Re-checking line {n} from the shipper's reply… · {s} s"; "Line {n} updated from the shipper's reply · {s} s" |
| `ui.view.block4_plan(store, line, status, code, change_level=None) -> Block4Plan` | from `ui/expand._block4`, `_decided`, `_tariff` and `_cn8_list`: `form` (`"cn8"` for kind `a_cn8` and for `a_change` with `change_level` "CN-8", `"taric10"` for kind `b` and for `a_change` with `change_level` "TARIC-10", else `None`), `show_cn8_lines` (the pre-selected code is not the decided one, or a red line without a written CN-8), `show_follow` (the same and not red), `show_decided` (kind `a_change`), `show_tariff` (a decided line unless `change_level` is "TARIC-10", or a red line with a written CN-8), `caption` (`CHOOSE_CAPTION` "Choose a candidate, or type the HS-6 code." when `code` is empty; `no_cn8_caption(code)` "No CN-8 line under {code}." when the CN-8 lines shown are empty; else `None`); the page passes its segmented control's value as `change_level`, the API `None` |
| `ui.view.default_pick(store, line, status) -> DefaultPick` | from `ui/expand._block2` (the opening choice) and `_block4` (the plan's form and its pick), the page's default pick for Accept: `code` = `preselect(store, line, kind, "hs6")`'s value when it is one of `hs6_rows`' candidate values, else the held typed code (`""` when none), with `kind` `"a_change"` when `store.decided_code(line)[0]` is set, else `"a_hs6"`; `form` = `block4_plan(store, line, status, code, change_level=None).form`; `picked` = `preselect(store, line, status.kind, form)[0]` for that form, `None` without one. A view helper, not a rule: it composes three view helpers, and `agent/` imports nothing from `ui/` (the author's ruling on round 3's finding 1). `_block2` opens its radio on `code`, or on "Other HS-6 code…" with the typed field holding `code` when it is not a candidate, and the typed field starts empty when `code` is a candidate; `_block4` takes `picked` as the default of the plan's own form and `preselect(store, line, "a_change", form)[0]` for a "Change the code at" form; the API passes it to `availability` for the detail's actions, `accept` and `ask-shipper` |
| `agent.decisions.offered_levels(colour, kind, form, change_forms) -> tuple[str, ...]` | new, beside `availability` (§8): the levels a line offers a pick at; the page offers them through its widgets and does not call it; the detail and the decision and ask-shipper endpoints do |
| `ui.jobs.start`: `started`, `ended` | `start` sets `job.started = time.perf_counter()` as it starts the thread, so a job prepared at request time (§5's `("job", job)`) counts its elapsed time and finish label from its start, and `job.ended` as the thread ends (in the `finally`, before `done`), so the API reads a finished job's time as `ended - started` (the review of round 1, finding 1); `jobs.finish_label(job, store, elapsed=None)` takes that final time from the API; the page builds and starts a job in one call, never reads `ended` and passes no `elapsed`, so nothing changes for it |
| `ui.view.duty_line(taric_view, taric10) -> str \| None` | from `_tariff`: "Third-country duty {duty} · Requirements: {requirements_text}" for the written subdivision, else `None` |
| `ui.view.tariff_caption(taric_view) -> str` | "TARIC snapshot {date} · origin {XX}" |
| `ui.view.ESTIMATE`, `ui.view.FOLLOW` | "Confidence is a model estimate, not a calibrated probability."; "CN-8 and TARIC-10 follow when you accept this code." (moved from `ui/expand.py`) |
| `ui.view.recheck_problem(zh, en) -> str \| None` | from `ui/expand.description`: "Write the goods description first." when both parts are empty (`edit_problem`'s first case), "Not re-checked: {problem}" for `edit_problem`'s other cases, `None` when the edit can go; the page and the API prefix a store refusal the same way ("Not re-checked: {exc}") |
| `ui.view.WAIT`, `replace_question(name)` | "Wait for the running check" (from `ui/upload.py` and `ui/main_page.py`); "A checked shipment is open. Replace it with {name}? Results, counts and cost reset." (from `ui/upload._replace_prompt`; the page passes the escaped name) |
| `ui.view.origin_not_changed(error) -> str` | "Origin not changed: {error}" (from `ui/main_page._origin_changed`) |
| `ui.view.cost_view(store, session_usage) -> CostView` | from `ui/admin._cost`: the shipment's `Usage` fields with `lines` and `seconds` from `summary(store, {})`, and the session total (`session_usage` plus the shipment's) |
| `ui.view.current_rules(store, kept_threshold=DEFAULT_THRESHOLD, kept_hybrid=True) -> tuple[int, bool, str]` | from `ui/admin._rules`: the open shipment's `threshold` and `hybrid_search` with source `"shipment"`, else the kept values with `"session"` |
| `ui.view.audit_filename(store) -> str` | from `ui/admin._quality`: "cargolint_audit_" + `store.export_filename("csv").removeprefix("cargolint_")` |
| `ui.view.quality_files(history_path, results_path) -> tuple[Any, Any]`, `HISTORY`, `RESULTS` | from `ui/admin._read`, `HISTORY`, `RESULTS`: the two JSON files at the given paths read, `None` where missing or unreadable; the view's constants are the defaults, `ui/admin.py` keeps its own names bound from them and passes them at call time (so `test_quality`'s monkeypatch still reaches the read), the API passes the view's |
| `ui.view.NO_EVALUATION`, `QUALITY_HISTORY` | "No evaluation run yet."; "Full history: tests/eval/cn8_eval_history.json and tests/eval/cn8_eval.md." (from `ui/admin._quality`) |
| `rag.loader.load_knowledge_base(settings, progress=None) -> KnowledgeBase` | research R-09: the fetch decisions and `open_knowledge_base`, with `fetch_failures` on the result; the fetchers reached through their modules at call time; `progress(message)` returns a context manager (`contextlib.nullcontext` by default; `st.spinner` on the page) |

`ui/upload.open_shipment(store, reference="")` becomes the thin wrapper (pops `uploaded_file`, then calls
`agent.open_shipment` with the session state's values, reading `st` through the module); `ui/runner.py` keeps its
public names and session keys and delegates; `ui/expand.py`, `ui/main_page.py`, `ui/admin.py` and `app.py` call the
moved functions and texts. No page starts a `reply_line` job: the chat's reply turn stays as it is.

## 8. Availability (`agent/decisions.py`; research R-14)

```python
@dataclass(frozen=True)
class Availability:
    accept_action: str | None      # "decide_hs6" | "confirm_cn8" | "confirm_taric10" | "accept_ready" | None
    accept_label: str              # "Accept" or "Accepted"
    accept_reason: str | None      # why Accept is unavailable
    ask_action: str | None         # "ask_shipper" | "ask_for_taric" | None
    ask_reason: str | None         # why Ask shipper is unavailable
```

`availability(colour, kind, accepted, lock_reason, *, code, decided_hs6, form, picked, decided_cn8, decided_taric10,
has_taric_view, level=None, offered_levels=())`, on the row's values (`view.LineStatus`'s `colour`, `kind`,
`accepted`, `lock_reason`; block 2's chosen `code`, `""` for "Other HS-6 code…" with an empty field;
`store.decided_code(line)[0]`; the open form and its pick; `store.decided_cn8`, `store.decided_taric10`; whether a
TARIC view exists; the requested level and the levels the detail offers), the rule of `ui/expand._accept` and `_ask`
in their order, written exactly as the page has it:

| Case | Accept | Ask shipper |
|---|---|---|
| `colour == "red"` | unavailable, `accept_reason = lock_reason` | unavailable, "The check failed: re-check the line first" for kind `c_failed`, else "This line asks the shipper already" |
| `level` given and not in `offered_levels` | unavailable, `LEVEL_NOT_OFFERED` ("the detail offers no {level} choice for this line"; only the API reaches it, the page shows offered levels only) | unavailable, `LEVEL_NOT_OFFERED` (an `ask-shipper` request naming a level the line does not offer) |
| `code != decided_hs6` (an empty code included, as on the page) | `decide_hs6` (an empty code is then refused by the caller with `EMPTY_CODE`, "type the HS-6 code first, e.g. 8452.90"; a malformed one with `malformed_code(code)`) | `ask_for_taric` when `form == "taric10"` and `has_taric_view`, else `ask_shipper` |
| `form == "cn8"`, `picked` set, and not (`kind == "a_change"` and `picked == decided_cn8`) | `confirm_cn8` | as above |
| `form == "taric10"`, `picked` set, and not (`kind == "a_change"` and `picked == decided_taric10`) | `confirm_taric10` | as above |
| `kind == "a_change"` and not `accepted` | `accept_ready` (the caller answers `NOT_READY`, "the line is not ready to accept", when nothing was confirmed) | as above |
| `kind == "a_change"` and `accepted` | unavailable, label "Accepted", "Accepted; pick another code to change it" | as above |
| otherwise | unavailable, "Pick a code first" | as above |

`offered_levels(colour, kind, form, change_forms) -> tuple[str, ...]`, beside the rule, on the row's `colour` and
`kind`, the default pick's `form` and `view.change_forms(store, line)`: `()` on a red line; else `hs6` (block 2 is
open on every other line), `cn8` when `form == "cn8"` or when `kind == "a_change"` and `change_forms` holds "CN-8",
`taric10` when `form == "taric10"` or when `kind == "a_change"` and `change_forms` holds "TARIC-10". Only kind
`a_change` reads `change_forms`: `view.change_forms` returns forms for any line with a decided HS-6, a kind-`b` line
included, where the page shows no CN-8 form. The page offers its levels through its widgets; the function states the
same rule for a client, and the API's decision and ask-shipper endpoints check the request's level against it.

`DefaultPick(code, form, picked)` from `ui.view.default_pick(store, line, status)` (§7) is what the page's Accept and
Ask act on when the clerk has picked nothing: `code` is the pre-selected candidate or the held typed code (`""` when
there is none), `form` is block 4's open form with no "Change the code at" level, `picked` is that form's
pre-selected CN-8 or subdivision. The API passes it to the rule for the detail's actions, for `accept` and for
`ask-shipper` without a level, so a Ready line with a typed HS-6 gives `accept_ready`, a review line with no candidate
gives `decide_hs6` (and the caller's `EMPTY_CODE`), a kind-`a_cn8` line gives `confirm_cn8` with the suggested CN-8
and its decided HS-6 untouched, a kind-`b` line gives `confirm_taric10` with the suggested subdivision.

The store's own refusals (`LockedError`, `UnknownCodeError`, `ValueError`, a Pydantic `ValidationError` for a
malformed code) stay the store's; the rule decides only what the page's buttons decide. A line a job covers is
refused by the API before the rule, with "a job is running on this line", and the detail reports both actions
unavailable with that text.
