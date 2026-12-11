# Implementation Plan: API Layer over the Check Flow

**Branch**: `035-api-layer` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/035-api-layer/spec.md`, with its clarifications of 2026-12-11 (the
author's answers: the password gate, the queue, the reply tool's plain function through `agent/`, the soft delete, the
list of descriptions capped at 200 per request), the author's answers to the plan's four questions the same day (no
idle expiry at stage 1, the shipment-opening function moved into `agent/`, the live smoke approved, host and port
127.0.0.1:8000), the author's decisions on the spec review of round 1 (one check job per process, the smoke's cap at
$0.03 with both model paths guarded, the Accept and Ask rule moved into `agent/`, the knowledge base copied into the
worktree, the Streamlit-free refactor first, the same check message as the page with backlog item 37, the queue and
refusal lists in FR-007) and the fixes of round 2 (the end-to-end test's page run and real job, the secrets scrubbed
by the API, the TARIC snapshot copied, the page's Accept on a review line, `steps_after_pick` in `agent/`, the body
limits counted as read, the waiting states and the lock order) and of round 3 (the page's default pick as one view
helper, the check slot handed over under one lock nesting order, the scrub as a response middleware and a log record
factory, the offered levels as a function beside the rule, the sample route under the JSON limit, the cap's
overshoot in SC-011, the prepared job's elapsed time, the Ask level). The facts behind each decision are in
[research.md](research.md); the request and response shapes in [contracts/api.md](contracts/api.md); the new and
changed data in [data-model.md](data-model.md).

## Summary

A second entry point, `api/`, beside `app.py`: an HTTP interface over the existing check flow, served by FastAPI, that
wraps Streamlit-free functions the Streamlit pages also call and holds no routing, gate, floor, lock or code check of
its own. The Streamlit app is unchanged in behaviour and stays the product.

- **The Streamlit-free refactor comes first, in its own commits** (research R-15; the table below): every rule, helper
  and page text the API needs that sits in a Streamlit-bound module today moves into a Streamlit-free function or
  constant, under `agent/` where it is a rule (the shipment opening, the reply, the Accept and Ask availability with
  the steps after a pick and the next step, the origin change and its check, the file reference and the sample, the
  gate's comparison and text), in the jobs module where it is job plumbing (the queue rules, the check-job messages,
  the error texts), in the view where it is display (block 4's choice, the duty line, the cost, the rules, the audit
  file name, the quality files, the re-check texts, the wait and replacement texts, the origin refusal, the quality
  texts) and in the loader for the knowledge-base load. Each Streamlit module then calls the moved function; the
  page's behaviour does not change, and the whole suite passes unchanged before any API code exists. The API imports
  no Streamlit-bound module, checked by a parsed import scan (relative imports resolved) and a fresh-process import.
- **One session per client** (`api/sessions.py`, research R-01): what a browser session holds today, with a plain
  dict as the line store's backend (as `app.get_store` does): the store, the kept origin, threshold and hybrid
  switch, the session usage, one job slot with its queue, and the jobs started. The reference travels in the
  `X-CargoLint-Session` header, never in a URL. In the process only; no persistence, no accounts, no idle expiry at
  stage 1; the process is the boundary (the Constitution Check below).
- **At most one check job per process** (research R-16; spec FR-007, SC-012): a check is an agent turn, and the
  tools' context is a process global that every turn sets, so a second session's check waits at the head of its
  queue until the running one is finished; a file check that must wait is opened, registered and prepared at request
  time. Plumbing in the API with a fixed lock order, not a change to `tools/` or `agent/`; the root cause is backlog
  item 36, which removes the slot.
- **Every endpoint wraps a Streamlit-free function** (the endpoint map): the store's methods for every write, the
  agent's functions for every shipment, decision rule and model call (`run_turn` through `ui.jobs.Job` and
  `ui.jobs.start` for the checks, `after_hs6_decision`, `recheck_line`, the new `apply_reply_line`), the jobs
  module's queue rules, `ui.view`, `ui.shipper_email` and `ui.actions` for every value and text the page shows. The
  API's own code is plumbing only: the session registry and its locks, the process-wide check slot, the request body
  limits, the download header encoding, the scrubbing of the two secret values, the gate and the session header,
  request validation, the mapping between requests and those functions, and its own few texts (listed below).
- **One store method** (`agent/store.py`, `agent/schemas.py`): `LineStore.delete_line`, a soft delete with a deletion
  mark and a `line_deleted` audit record; the store's `lines` skips deleted lines, `get_line` refuses them, the
  agent's context skips them, the numbering stays unique (data-model.md §4; research R-04). Tests first.
- **Job status by polling** (research R-02): a job's state, elapsed time, steps and labels are read from the
  `ui.jobs.Job` record; a finished job is finished (pending lines failed, the next queued entry started, the next
  session's check started) on the next request, as the page finishes it on its next rerun. Streaming is not worth it
  at stage 1 (the verdict below).
- **The password gate** (research R-06): when `CARGOLINT_APP_PASSWORD` is set, every request needs it in the
  `X-CargoLint-Password` header, compared by the moved `agent.config.password_matches` as `app.password_ok` compares
  it, in a pure ASGI middleware that answers on every path before routing and before the body is read; the
  interface's own documentation pages are off and its schema is one gated route.
- **Offline tests for every endpoint** (`tests/api/`): FastAPI's `TestClient` over an app built with the page
  harness's knowledge base, seeded stores and `ModelGuard` (recorded outputs, scripted agent); the end-to-end test
  drives `data/samples/sample_packing_list.xlsx` through the API as a real job and compares every line with the
  Streamlit path driven through the page's own controls, both stores holding the 12 lines (research R-08, R-18). No
  model call, no key, no network; every job thread joined before a test's fakes go.
- **One live smoke, approved** (research R-13): one typed line through the API on the configured model, after the
  offline suite is green and the coordinator has said go, behind a cost guard on both model paths that stops the run
  at the author's hard cap of $0.03 (estimate $0.0156; the guard refuses the next call, so at most one call's cost
  can pass the cap), with the actual cost reported (spec FR-035, SC-011), on the store and TARIC snapshot copied from
  the main checkout.
- **Housekeeping**: `pyproject.toml` (the new packages, the `api` package), `uv.lock`, the README's API section,
  backlog item 33, the traceability script's app paths (research R-11), the TARIC-name scan extended to `api/`, and
  backlog items 36 and 37 (added with this plan).

## Technical Context

**Language/Version**: Python 3.11–3.13 (the worktree's own `.venv`; see "Environment").

**Primary Dependencies**: FastAPI 0.167.0 (the HTTP layer, Pydantic request and response models, `max_body_size` for
the request body limits), uvicorn 0.56.0 (the server), python-multipart 0.0.34 (file uploads); httpx 0.29.0 in the
dev extra for FastAPI's `TestClient` (the versions are PyPI's current releases on 2026-12-11; research R-07).
Everything else is the existing stack: the store, the agent, the jobs module, the view, LangChain, OpenRouter,
Pydantic, pytest.

**Storage**: none new. The line store's backend is a plain dict per session, in the API process's memory, as
`st.session_state` is in the Streamlit process; sessions die with the process. The knowledge base is loaded once per
process through the function `app.load_kb` also calls after the refactor (research R-09), from the worktree's
read-only copies of `C:\ai\CargoLint\store` and `C:\ai\CargoLint\data\taric.jsonl` (research R-08; building a
knowledge base or a TARIC snapshot is forbidden).

**Testing**: pytest, offline (`pytest -q`; live tests deselected). `tests/api/` with FastAPI's `TestClient`
(synchronous, in-process), `tests/ui/harness.py`'s `make_kb`, `store_with`, `app`, `sample_script`, `ModelGuard` and
`JobRecorder`, and `tests/fakes.py`. The jobs run in `ui.jobs.start`'s threads as they do under Streamlit; the tests
poll them to the end with a 30 s deadline and a fixture joins every started thread before the fakes go; some tests
record jobs instead (`JobRecorder`, scoped with `monkeypatch.context()` where a test also needs a real thread). The
offline guard of `tests/conftest.py` applies unchanged. One `live`-marked smoke outside the offline suite.

**Target Platform**: the author's laptop (Windows) and the CI runner (Ubuntu); the API binds 127.0.0.1:8000 (spec
FR-036). No deployment at this stage (item 33, stage 4).

**Project Type**: the existing single project, with one more package and one more entry point.

**Performance Goals**: every request returns without a model call; on the 12-line sample, offline, within 1 s, the
requests that start or queue a job included (spec SC-003, measured as `tests/ui/test_response_time.py` measures the
page). A check job takes what it takes today, 20 to 45 s on the configured model; the status poll adds nothing to it.

**Constraints**: no business logic and no page text copied into the API (spec FR-027, SC-009: a parsed import scan
with a self-test and a fresh-process import); untrusted input in delimited blocks only, with the known gap of FR-028
(backlog item 37); the Streamlit app unchanged in behaviour (FR-030, SC-004); no paid run in the offline suite
(FR-031, SC-010) and one approved live smoke capped at $0.03 (FR-035, SC-011); LF line endings for every new file,
UTF-8 without a byte-order mark; nothing written under `C:\ai\CargoLint`.

**Scale/Scope**: 26 endpoints plus the gated schema route; one new package of about seven modules; one store method;
the refactor: `agent/agent.py` gains `open_shipment`, `needs_confirmation` and `file_reference` (moved from
`ui/upload.py`, with `SAMPLE_PATH` and `SAMPLE_REFERENCE`) and `apply_reply_line`, `change_origin` and `check_origin`
(new); the new `agent/decisions.py` holds `availability`, `offered_levels` and `steps_after_pick` (new) and
`next_step` (moved from `ui/view.py`) with the decision texts; `agent/config.py` gains `password_matches` and
`WRONG_PASSWORD` (moved from `app.py`) and the two caps; `ui/jobs.py` gains the queue rules, the check-job messages
and the error texts (moved from `ui/runner.py` and `ui/main_page.py`) and the `reply_line` kind; `ui/view.py` gains
nine helpers (`default_pick`, `block4_plan`, `duty_line`, `tariff_caption`, `cost_view`, `current_rules`,
`audit_filename`, `quality_files`, `recheck_problem`) and the moved texts (`ESTIMATE`, `FOLLOW`, `WAIT`,
`replace_question`, `origin_not_changed`, `NO_EVALUATION`, `QUALITY_HISTORY`, the block-4 captions); `rag/loader.py`
gains `load_knowledge_base` (moved from `app.py`); seven Streamlit files (`app.py`, `ui/upload.py`, `ui/runner.py`,
`ui/expand.py`, `ui/main_page.py`, `ui/admin.py`, and `ui/jobs.py` as the target) change to call the moved functions;
one new test package of about eleven files plus the refactor's unit and integration tests (`test_open_shipment.py`,
`test_decisions.py`, `test_origin_change.py`, `test_jobs_rules.py`, `test_apply_reply_line.py`, additions to
`test_store.py`, `test_view.py`, `test_loader.py`, `test_runner.py`, `test_settings.py`), the cost guard with its test
and one live test; three documentation edits and two backlog items; `pyproject.toml`, `uv.lock` and the traceability
script.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Checked against constitution 1.12.0. No
amendment: the departure from the Technology stack is recorded in Complexity Tracking, as backlog item 33 allows at
stage 1 and the author chose; the session boundary is recorded below, within "Out of scope for the MVP".

| Principle | Check | Status |
|---|---|---|
| I. Guardrails live in code | The API computes no route, gate, floor, lock, threshold or code check. Every write goes through `LineStore`'s methods (`set_decision`, `confirm_cn8`, `confirm_taric10`, `ask_shipper_for_taric`, `update_description`, `set_threshold`, `set_hybrid`, `set_taric_origin` through `apply_taric_origin`, `delete_line`), which enforce the lock, the code checks and the routing; whether Accept and Ask shipper are allowed on a line, what Accept does with a pick, which levels a line offers (`offered_levels`), and what runs after a pick are Streamlit-free rules in `agent/decisions.py` that the page's buttons and the API both read (research R-14), and the page's default pick for Accept is one view helper, `ui/view.py: default_pick`, that block 2, block 4 and the API's `accept`, `ask-shipper` and detail actions all open with (it composes `preselect`, `hs6_rows` and `block4_plan`, so it sits in the view, which `agent/` never imports), so the API refuses what the page disables, with the page's reason, and never holds a rule itself; every model call goes through the agent's functions in a job. A parsed import scan with a self-test fails when `api/` imports `agent.routing` (in any form), a gate function, a Streamlit-bound module or Streamlit (spec FR-027, SC-009). `auto_accept` still means "needs no attention": nothing is filed or sent. | Pass |
| II. Untrusted input | Descriptions, files, file names and replies arrive as request data, are validated by Pydantic models, FastAPI's body limits counted as the body is read (`MAX_JSON_BYTES` on the app, `MAX_FILE_BYTES` plus `MULTIPART_ALLOWANCE_BYTES` on the upload; research R-17) and the existing caps (`check_caps`, `MAX_DESC_CHARS` through `edit_problem`, `MAX_LINES` per request and per shipment, `MAX_REPLY_CHARS`), and go to the store and the tools, which fence them in data blocks; the API never uses them as a path, a key or an instruction. One known gap, shared with the page: the shipment reference (the file's stem) reaches the agent's check message and `build_context` unfenced; at stage 1 the API sends the same message and context as the page (the author's decision), and backlog item 37 fences it in `agent/` for both (research R-19). `OPENROUTER_API_KEY` and `CARGOLINT_APP_PASSWORD` are read by name through `get_settings()`, never returned or logged: a response middleware scrubs both values out of every body the API sends, JSON and CSV alike and whatever wrote the text, and a log record factory out of every log record of the process (research R-20); a test scans every endpoint's responses, the line's detail and the two exports after a re-check failed with a secret in its error, and the root logger captured at DEBUG (spec FR-002, FR-028, SC-007). The adversarial fixtures run through the text check, the re-check and the reply (SC-006). | Pass |
| III. Grounded, cited | The detail returns the view's own rows: candidates with their confidence, reasoning, citation notes and retrieved precedent; the rulings' vote with countries; the TARIC rows from `line_taric_view`, never from `kb.taric`. Nothing is supplied from memory, and confidence is labelled a model estimate in the contract. | Pass |
| IV. Hybrid retrieval | Untouched. | Pass |
| V. Typed tools | No tool added or changed. The reply endpoint calls the reply tool's plain function through `agent.apply_reply_line`, which does what this principle prescribes for `apply_shipper_reply`: check, classify and precedent for the referenced line only, stored as a new version; no agent turn. The audit log stays append-only: the deletion adds a record and removes none; versions are untouched. Per-line isolation is the tools' own. The tools' process-global context is not changed here: the API serialises check jobs across sessions as a stopgap (research R-16), and backlog item 36 makes the context per run and removes the slot. | Pass |
| VI. Native UI | No page behaviour changes and the API renders nothing: its own documentation pages are off (no HTML or JavaScript served), its schema is JSON behind the gate. Under `app.py` and `ui/`, seven files change only to call the functions and texts the refactor moves out of them (`app.py` the knowledge-base load and the gate's comparison and text; `ui/upload.py` the shipment opening, the sample constants, the file reference, the wait and replacement texts; `ui/runner.py` the queue rules; `ui/jobs.py` gains the moved rules and the `reply_line` kind; `ui/expand.py` the availability rule with the steps after a pick, block 4's choice, the duty line, the re-check and typing texts; `ui/main_page.py` the origin rule and its refusal text, the wait text, the running-check test; `ui/admin.py` the cost, the rules, the audit file name, the quality files and texts); the native-UI test's scope (`app.py`, `ui/`) is unchanged and passes, as does every page test. | Pass |
| VII. Test-first | Tests first for the store deletion (the audit and the numbering), for every moved function of the refactor (seen failing on the unmoved code where a new behaviour is asserted, passing by design where the page's behaviour is pinned), for the API's plumbing (the queue rules, the process-wide check slot and its lock order, the body limits, the gate, the scrub) and for every endpoint, offline on fakes; the end-to-end comparison with its line-count assertion; the import scan with its self-test. One live step, approved by the author with a hard cap of $0.03 (spec FR-035): a separate LIVE task after the offline suite is green, behind a cost guard on both model paths whose stop is shown offline first, run only after the coordinator's go-ahead, its actual cost reported. | Pass |
| Architecture | Dependencies keep their direction. `api/` sits beside `app.py`: `api` → `ui` (view, shipper_email, actions, jobs: all Streamlit-free) → `agent` → `tools` → `rag`. Nothing under `agent/` imports `ui`: the availability rule takes plain values, `next_step` and `steps_after_pick` read the store, the shipment opening and the origin rule take the store and the settings; `ui/view.py` imports `next_step` back from `agent.decisions`. The API calls no model or retrieval directly; all chat calls still go through the one client factory, which records usage; line data is read and written through the store only. | Pass |
| Technology stack | FastAPI, uvicorn and python-multipart (and httpx for tests) are outside the fixed stack. | **Recorded in Complexity Tracking** |
| Out of scope for the MVP | "Persistence beyond the Streamlit session, accounts and multi-user access": the API takes the process as the session's boundary (spec FR-001), which is the author's reading of this rule (answer 6 of 2026-12-11), not a relaxation: a session is memory only, nothing is written anywhere and a restart loses it (not persistence); it has no account and one opaque token issued at creation, with no sharing, listing or recovery of sessions (not multi-user access); a Streamlit session ends with its tab, an API session with the process, as there is no idle expiry at stage 1. Anything beyond this (sessions that survive a restart, an owner, an expiry policy, two users with roles) needs an amendment, which item 34 plans. Nothing is sent to a shipper or customs; the password gate is feature 011's. | Pass |

**Post-design re-check** (after Phase 1: [data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[quickstart.md](quickstart.md)): unchanged. The design adds the three packages above, one store method with its
schema fields, the refactor's moved functions and texts, one job kind, two named caps, and no tool, prompt, routing
input or setting.

## The Streamlit-free refactor (first, in its own commits)

The author's decision of 2026-12-11 (spec FR-027, FR-030; research R-15): everything the API needs that lives in a
Streamlit-bound module today moves out first, texts included. Each row is a function or text with tests first; the
Streamlit module then calls it; the named page tests pass unchanged; the whole suite passes unchanged at the end of
the phase, before any `api/` code exists. Nothing under `agent/` imports `ui`.

| What the API needs | Today | Moves to | The Streamlit module then | Page tests that pin it (pass unchanged) |
|---|---|---|---|---|
| Opening a shipment with the kept values and the usage total | `ui/upload.py: open_shipment` (reads `st.session_state`) | `agent/agent.py: open_shipment(store, *, reference, threshold, hybrid, origin, session_usage)` (research R-10) | `ui/upload.open_shipment` pops `uploaded_file` and calls it with the session state's values, reading `st` through the module | `tests/ui/test_main_page.py` `test_load_the_sample_then_check_all_lines`, `test_check_a_single_line`, `test_a_single_line_joins_the_open_shipment_or_waits_in_the_queue`, `test_a_new_file_on_an_open_shipment_asks_first`, `test_with_no_shipment_the_origin_is_kept_for_every_new_shipment` (monkeypatches `upload.st`), `test_a_new_shipment_takes_the_override_switch`; `tests/ui/test_admin_page.py` `test_rules_start_at_85_and_on_even_when_admin_opens_first`, `test_cost`; `tests/integration/test_upload_flow.py` |
| The sample file, its reference, the file-name reference, the replacement question and its text, the wait text | `ui/upload.py: SAMPLE_PATH`, `SAMPLE_REFERENCE`, `needs_confirmation`, `begin` (`Path(name).stem`), `_replace_prompt`'s question, `WAIT`; `ui/main_page.py: WAIT` | `agent/agent.py: SAMPLE_PATH`, `SAMPLE_REFERENCE`, `needs_confirmation(store)`, `file_reference(name)`; `ui/view.py: WAIT`, `replace_question(name)` | `ui/upload.py` and `ui/main_page.py` import the constants and call the functions (the page escapes the name before passing it) | the same, plus `test_a_dropped_file_starts_nothing_until_check_all_lines`, `test_the_upload_tab_waits_while_any_job_runs` |
| The shipper's reply without an agent turn | nothing (the chat runs a turn) | `agent/agent.py: apply_reply_line(store, kb, line_no, reply_ref)` (research R-03) | `ui/jobs.py: run_job`'s `reply_line` branch only calls it and keeps its return as `job.note`; `running_label`, `finish_label` and `ui/runner.activity` register the kind; no page starts it | the page's reply turn is untouched: `tests/ui/test_admin_page.py`'s chat tests, `tests/unit/test_message_classification.py` |
| Whether Accept and Ask shipper are allowed, what Accept does with a pick, which levels the line offers, and the typing and not-ready texts | `ui/expand.py: _accept`, `_ask` (bound to buttons), `_decide_hs6`'s two texts, `_accept_ready`'s text | `agent/decisions.py: availability(colour, kind, accepted, lock_reason, *, code, decided_hs6, form, picked, decided_cn8, decided_taric10, has_taric_view, level=None, offered_levels=()) -> Availability`, `offered_levels(colour, kind, form, change_forms) -> tuple[str, ...]` (the "change the code at" levels for kind `a_change` only), `EMPTY_CODE`, `malformed_code(code)`, `NOT_READY`, `LEVEL_NOT_OFFERED` (research R-14; data-model.md §8) | `ui/expand._accept` and `_ask` compute the availability from the row and bind the page's lambdas to its `accept_action` and `ask_action`, showing `md_escape(accept_reason)` for the red line's lock reason and the other reasons as they are, as today, as the buttons' help; `_decide_hs6` and `_accept_ready` return the moved texts; the page offers its levels through its widgets and does not call `offered_levels` | `tests/ui/test_main_page.py` `test_an_hs6_to_choose`, `test_other_hs6_code` (the empty code reaches Accept and is refused with the typing text), `test_accept_is_locked_on_red_lines`, `test_a_red_line_on_an_ics2_term`, `test_accept_returns_at_once_and_the_later_steps_run_in_the_background`, `test_ask_shipper_on_a_line_to_review`, `test_a_cn8_to_pick`, `test_a_subdivision_to_pick`, `test_ask_shipper_at_the_subdivision_step`, `test_refused_confirmations_change_nothing`, `test_accept_on_a_ready_line_accepts_it`, `test_change_the_cn8_or_the_hs6_in_the_background`, `test_the_change_levels_keep_their_picks`, `test_change_the_taric10`, `test_a_radio_choice_then_accept_updates_the_export`, `test_accept_all_ready`, `test_ask_shipper_adds_the_line_to_the_draft`; `tests/ui/test_response_time.py` `test_accept_an_hs6_picked_and_typed`, `test_accept_a_subdivision_and_ask_the_shipper`, `test_repick_a_taric10_on_an_accepted_line`, `test_accept_all_ready` |
| The page's default pick for Accept: the opening HS-6 choice, block 4's open form and its pre-selected pick | `ui/expand.py: _block2` (`preselect` against the candidates, "Other HS-6 code…" holding the typed code), `_block4` (the plan's form, the defaults of `_cn8_pick` and `_taric_pick`) | `ui/view.py: default_pick(store, line, status) -> DefaultPick(code, form, picked)` (a view helper, not a rule: it composes `preselect`, `hs6_rows` and `block4_plan`, and `agent/` imports nothing from `ui/`; research R-14, R-15; data-model.md §7) | `_block2` opens its radio on `code`, or on "Other HS-6 code…" with the typed field holding `code` when it is not a candidate (and starting empty when it is); `_block4` takes `picked` as the default of the plan's own form and `preselect(store, line, "a_change", form)[0]` for a "Change the code at" form | `test_an_hs6_to_choose`, `test_a_typed_hs6_holds_it_in_other`, `test_other_hs6_code`, `test_accept_on_a_ready_line_accepts_it`, `test_a_cn8_to_pick`, `test_a_subdivision_to_pick`, `test_ask_shipper_at_the_subdivision_step`, `test_a_suggested_subdivision`, `test_refused_confirmations_change_nothing`, `test_a_decided_line_opens_on_its_codes`, `test_a_radio_choice_then_accept_updates_the_export`, `test_the_change_levels_keep_their_picks`; `tests/ui/test_response_time.py` `test_accept_an_hs6_picked_and_typed`, `test_accept_a_subdivision_and_ask_the_shipper` |
| The step a line still waits for, and the steps a pick starts (the full run after an HS-6, the TARIC-only run after a CN-8 when the next step is the TARIC step) | `ui/view.py: next_step`, `_taric_step_missing`; `ui/expand.py: _decide_hs6`, `_confirm_cn8` | `agent/decisions.py: next_step(store, line)` (moved; a rule, as decision 5A prefers) and `steps_after_pick(store, line, level) -> tuple[str, bool] \| None` (`("finer_codes", taric_only)`) | `ui/view.py` imports `next_step` from `agent.decisions` and keeps the name; `ui/expand._decide_hs6` and `_confirm_cn8` queue what `steps_after_pick` returns | `tests/unit/test_view.py` `test_next_step`; `test_accept_returns_at_once_and_the_later_steps_run_in_the_background`, `test_change_the_cn8_or_the_hs6_in_the_background`, `test_a_cn8_to_pick`, `test_other_hs6_code` |
| The origin change with the kept origin, its check and its refusal text | `ui/main_page.py: _origin_changed` and its "Origin not changed: {reason}" | `agent/agent.py: change_origin(store, kb, value, kept) -> OriginChange(kept, message, error)` and `check_origin(value) -> str` (the store's pattern and message, research R-15); `ui/view.py: origin_not_changed(error)` | `_origin_changed` calls `change_origin`, toasts `view.origin_toast(message)` or notes `view.origin_not_changed(error)`, and writes `kept` back to `origin_field` | `test_changing_the_origin_reapplies_the_taric_rules`, `test_with_no_shipment_the_origin_is_kept_for_every_new_shipment`, `test_the_origin_stays_across_pages`; `tests/ui/test_response_time.py` `test_change_the_origin` |
| The queue rules, the check-job messages, the error texts, the running-check test | `ui/runner.py: activity`, `fail_pending`, `_error_text`, `start_check` (the messages), `check_typed_line`, `_add_and_check`, `queue_finer_codes` (the merge), `start_recheck`, `start_next`; `ui/main_page.py: _checking` | `ui/jobs.py` (Streamlit-free): `activity`, `fail_pending`, `error_text`, `check_job_for_file`, `check_job_for_lines`, `add_typed_lines`, `merge_finer_codes`, `start_entry` (both typed-line entry shapes and the prepared job), `is_checking`, pure over `(job, queue)` values (research R-05; data-model.md §7) | `ui/runner.py` keeps its names and its session-state keys and delegates (`runner.activity` and `runner.fail_pending` are the jobs module's functions); `ui/main_page._checking` calls `jobs.is_checking` | `tests/unit/test_runner.py` (all), `test_load_the_sample_then_check_all_lines` (the check message), `test_check_a_single_line`, `test_a_single_line_joins_the_open_shipment_or_waits_in_the_queue` (the `("check", text)` entry), `test_the_upload_tab_waits_while_any_job_runs`, `test_recheck_with_no_job_running`, `test_recheck_while_a_job_runs_waits_as_data`, `test_a_recheck_changes_only_its_row`, `test_accept_returns_at_once_and_the_later_steps_run_in_the_background` |
| The re-check texts | `ui/expand.py: description` ("Write the goods description first.", "Not re-checked: {problem}") | `ui/view.py: recheck_problem(zh, en) -> str \| None` over `edit_problem` | `ui/expand.description` shows what it returns, and "Not re-checked: {exc}" for a store refusal through the same function | `test_the_description_field_is_never_cut_and_names_the_original`, `test_recheck_with_no_job_running`, `test_a_recheck_changes_only_its_row` |
| Block 4's choice with the "Change the code at" level, its two captions, the duty line, the tariff caption, the estimate and follow texts | `ui/expand.py: _block4`, `_decided`, `_tariff`, `_cn8_list`, `ESTIMATE`, `FOLLOW` | `ui/view.py: block4_plan(store, line, status, code, change_level=None) -> Block4Plan` (with `caption`), `duty_line(taric_view, taric10)`, `tariff_caption(taric_view)`, `CHOOSE_CAPTION`, `no_cn8_caption(code)`, `ESTIMATE`, `FOLLOW` | `ui/expand._block4` passes its segmented control's value as `change_level` and renders the plan's parts and caption | `test_an_hs6_to_choose`, `test_a_cn8_to_pick`, `test_a_subdivision_to_pick`, `test_a_decided_line_opens_on_its_codes`, `test_the_change_levels_keep_their_picks`, `test_change_the_taric10`, `test_an_overridden_line_whose_cn8_is_to_pick_says_the_rulings_overrode_the_model` |
| The cost, the current rules, the audit file name, the quality files and texts | `ui/admin.py: _cost`, `_rules` (the defaults), `_quality` (the file name, "No evaluation run yet.", "Full history: …"), `_read`, `HISTORY`, `RESULTS` | `ui/view.py: cost_view(store, session_usage)`, `current_rules(store, kept_threshold, kept_hybrid)`, `audit_filename(store)`, `quality_files(history_path, results_path)`, `NO_EVALUATION`, `QUALITY_HISTORY`, `HISTORY`, `RESULTS` | `ui/admin.py` keeps its own `HISTORY` and `RESULTS` names (bound from the view's) and passes them at call time, so `test_quality`'s monkeypatch still reaches the read; it renders what the helpers return | `tests/ui/test_admin_page.py` (all, `test_quality` included) |
| The gate's comparison and text | `app.py: password_ok` (`hmac.compare_digest`, "Wrong password.") | `agent/config.py: password_matches(entered, expected)`, `WRONG_PASSWORD` | `app.password_ok` calls `password_matches` and shows `WRONG_PASSWORD` | `tests/ui/test_app_navigation.py` |
| The knowledge-base load with its fetches | `app.py: load_kb` (cached, with spinners) | `rag/loader.py: load_knowledge_base(settings, progress=None) -> KnowledgeBase`, reaching `fetch_demo_store` and `fetch_releases` through their modules (research R-09) | `app.load_kb` returns `load_knowledge_base(get_settings(), progress=st.spinner)` under its cache | `tests/ui/test_app_navigation.py` (it patches `rag.loader.open_knowledge_base` and `rag.demo_store.fetch_demo_store`) |
| A deleted line out of the agent's context | `agent/prompts.py: build_context` reads `shipment.lines` | the same function skips lines with `deleted_at` (research R-04) | nothing to call | `tests/integration/test_followup.py`, `tests/unit/test_fence.py`, `tests/adversarial/test_fencing_coverage.py` |

The API then imports `agent.agent`, `agent.decisions`, `agent.store`, `agent.schemas`, `agent.config`,
`agent.taric_rules`, `ui.jobs`, `ui.view`, `ui.shipper_email`, `ui.actions`, `tools.parsers` (`check_caps`),
`tools.apply_shipper_reply` (`MAX_REPLY_CHARS`) and `rag.loader`; never `ui.runner`, `ui.upload`, `ui.expand`,
`ui.main_page`, `ui.admin`, `ui.chat`, `ui.replies`, `ui.table`, `ui.theme` or `app`.

## Endpoint map

Every session endpoint reads the session from the `X-CargoLint-Session` header (research R-01). Every endpoint names
the Streamlit-free function it wraps (file: function). "Job" is the `ui.jobs.Job` the endpoint starts through
`jobs.start(...)` called through the module (so the harness's `JobRecorder` can intercept it), or queues when the
session's slot is taken. Request and response shapes, status codes and texts are in [contracts/api.md](contracts/api.md).

| Method and path | Purpose | Wraps (file: function) | Job |
|---|---|---|---|
| `GET /health` | the process is up; what it loaded | `agent/config.py: get_settings` (`chat_model`, `has_key`, read by name); `ui/view.py: snapshot_caption`, `freshness_warning`; `kb.fetch_failures` | none |
| `GET /openapi.json` | the schema, behind the gate | FastAPI's `app.openapi()` from one gated route; `/docs` and `/redoc` are off | none |
| `POST /sessions` | open a session | `api/sessions.py` registry (plumbing): `agent/store.py: LineStore(backend={}, index=kb.index)` as `app.py: get_store` builds it | none |
| `GET /session` | the session: its shipment, origin, rules, job slot and queue | `agent/store.py: has_shipment`, `shipment` (reference, source, `taric_origin`, `threshold`, `hybrid_search`); `ui/view.py: status_line`, `summary`, `current_rules`, `cost_view` (the session's totals); `ui/jobs.py: running_label`, `finish_label` | none |
| `DELETE /session` | drop a session | the registry (plumbing): drops the session's wait or lets its running check end | none |
| `POST /session/checks/text` | check one to 200 descriptions | `ui/view.py: split_description`, `edit_problem`; `agent/config.py: MAX_LINES`; `agent/agent.py: check_origin`, `open_shipment` through the API's `open_for_session`; `ui/jobs.py: add_typed_lines`, `check_job_for_lines` | `check` through `jobs.start`; queued as `("check", [texts])` while the slot is taken; waits for the process-wide check slot |
| `POST /session/checks/file` | check an uploaded file | FastAPI's `max_body_size` on the route (plumbing, research R-17); `tools/parsers.py: check_caps`; `ui/view.py: WAIT`, `replace_question`; `agent/agent.py: needs_confirmation`, `file_reference`, `check_origin`, `open_shipment`; `agent/store.py: register_file`; the confirm data from `ui/view.py: line_status`, `summary`; `ui/jobs.py: check_job_for_file`, `is_checking` | `check` (`file_ref`, the page's message); while another session's check runs, the prepared job waits at the head of the queue as `("job", job)` |
| `POST /session/checks/sample` | check the bundled sample | as the file, with `agent/agent.py: SAMPLE_PATH`, `SAMPLE_REFERENCE` | `check` |
| `PUT /session/origin` | change the origin | `agent/agent.py: change_origin` (`apply_taric_origin` and `check_origin` inside); `ui/view.py: origin_toast`, `origin_not_changed` | none |
| `GET /session/jobs/{jid}` | a job's status | `ui/jobs.py: Job` (`kind`, `done`, `error`, `elapsed`, `current_tool`, `events`, `step_lines`, `note`, `result`), `running_label`, `finish_label`, `error_text`; on the first read after `done`: `ui/jobs.py: fail_pending`, then the next queued entry through `ui/jobs.py: start_entry` and the next session's check (plumbing, research R-05, R-16); the body scrubbed by the middleware (research R-20) | none |
| `GET /session/lines` | the list and the counts | `ui/view.py: line_status` with `ui/jobs.py: activity` (the session's job and queue), `row_cells`, `code_display`, `sort_group`, `summary`, `count_cards`, `accept_all_label`, `status_line` | none |
| `GET /session/lines/{n}` | the four blocks | block 1 `ui/view.py: stop_word_result`, `reason_is_stop_word`, `wording_caption`, `reason_line`, `question`; block 2 `hs6_rows`, `preselect`, `default_pick`, `candidate_label`, `reasoning_text`, `ESTIMATE`; block 3 `vote_lines`, `rulings_captions`, `explain_a(…, "a_hs6")`; block 4 `block4_plan` (with `change_level=None`, on the default pick's code), `cn8_lines`, `cn8_rows`, `explain_a(…, "a_cn8")`, `explain_a(…, "a_change")`, `change_forms`, `agent/agent.py: line_taric_view` with `ui/view.py: subdivision_rows`, `explain_b`, `taric_question`, `requirements_text`, `duty_line`, `tariff_caption`, `FOLLOW`, `agent/taric_rules.py: eu_taric_url`, `EZT_ONLINE_URL`, `GROUPS`; the top: `line.current.contradiction_note`, `extracted`; the actions: `agent/decisions.py: availability` on `ui/view.py: default_pick` with `agent/decisions.py: offered_levels`, both unavailable while `ui/jobs.py: activity` covers the line | none |
| `POST /session/lines/{n}/decision` | decide a code at a level, or change the code at | `agent/decisions.py: availability` with the request mapped onto its inputs and the offered levels from `agent/decisions.py: offered_levels` (contracts/api.md §7) decides the action and the refusal; HS-6: `agent/store.py: set_decision` with `Decision(route=accepted, decided_code)`; CN-8: `confirm_cn8`; TARIC-10: `confirm_taric10`; the current code on a Ready line: `ui/actions.py: accept_ready`; the steps after the pick from `agent/decisions.py: steps_after_pick`; the store's `LockedError`, `UnknownCodeError`, `ValueError` and Pydantic's `ValidationError` as refusals with `agent/decisions.py: malformed_code` for the last | HS-6: `finer_codes`; CN-8: `finer_codes` with `taric_only=True` when `steps_after_pick` says so (`agent/agent.py: after_hs6_decision`); TARIC-10: none |
| `POST /session/lines/{n}/accept` | the page's Accept with the line's default pick | `agent/decisions.py: availability` on the page's default pick (`ui/view.py: default_pick`: the pre-selected candidate or the held typed code, block 4's open form and its pre-selected pick); `ui/actions.py: accept_ready(store, [n])` on a Ready line, a typed HS-6 included; `agent/store.py: confirm_cn8` or `confirm_taric10` on a line at that step, its decided HS-6 untouched; `set_decision` on a review line with `steps_after_pick`; `agent/decisions.py: EMPTY_CODE` on a review line with no candidate, `NOT_READY` | the review line's `finer_codes`; the TARIC-only `finer_codes` after a confirmed CN-8 when `steps_after_pick` says so; none otherwise |
| `POST /session/lines/accept-all` | accept every Ready line | `ui/actions.py: accept_ready(store)`; `ui/jobs.py: is_checking` (refused during a check with `ui/view.py: WAIT`) | none |
| `POST /session/lines/{n}/ask-shipper` | send the line to the shipper | `agent/decisions.py: availability` (`ask_action`) on the default pick's form, or on the request's level when given, checked against `agent/decisions.py: offered_levels` (`LEVEL_NOT_OFFERED`); `agent/store.py: set_decision` with `Decision(route=ask_shipper)`; in the TARIC-10 form `ask_shipper_for_taric` with `ui/view.py: taric_question(agent/agent.py: line_taric_view)` | none |
| `POST /session/lines/{n}/recheck` | edit the description and re-check | `ui/view.py: split_description`, `recheck_problem`; `agent/store.py: update_description` when the slot is free, else the queued entry `("recheck", n, zh, en)` applied by `ui/jobs.py: start_entry` when it starts | `recheck` (`agent/agent.py: recheck_line`) |
| `POST /session/lines/{n}/reply` | the shipper's reply, re-checked | `agent/store.py: register_reply`; `agent/agent.py: apply_reply_line` through the `reply_line` kind; `tools/apply_shipper_reply.py: MAX_REPLY_CHARS`; `ui/view.py: WAIT` | `reply_line` (`Job(kind="reply_line", message="", is_check=False, line_no=n, reply_ref=ref, new_line_nos=[n])`; the branch in `ui/jobs.py: run_job` only calls `apply_reply_line(store, kb, job.line_no, job.reply_ref)` and holds no logic of its own) |
| `DELETE /session/lines/{n}` | delete a line | `agent/store.py: delete_line` (new, data-model.md §4); refused while `ui/jobs.py: activity` covers or queues the line | none |
| `GET /session/email` | the shipper email draft (`lang=en` or `zh`) | `ui/shipper_email.py: draft` | none |
| `GET /session/export.csv` | the CSV download | `ui/view.py: export_csv`; `agent/store.py: export_filename("csv")`; refused while `ui/jobs.py: is_checking` with `ui/view.py: WAIT`; the header encoding is plumbing (research R-17) | none |
| `GET /session/audit.csv` | the audit trail | `ui/view.py: audit_csv`, `audit_filename` | none |
| `GET /session/rules` | the threshold and the hybrid switch | `ui/view.py: current_rules(store, kept_threshold, kept_hybrid)` | none |
| `PUT /session/rules` | set them | `agent/store.py: set_threshold`, `set_hybrid` on an open shipment; the session's kept values for `agent.open_shipment`; `agent/config.py: THRESHOLD_MIN`, `THRESHOLD_MAX` | none |
| `GET /session/cost` | tokens and cost, shipment and session | `ui/view.py: cost_view(store, session_usage)` | none |
| `GET /admin/data` | the data statements | `ui/view.py: rulings_statement`, `taric_statement`, `release_statement`, `kb_statement`, `snapshot_caption`, `freshness_warning`; `agent/config.py: get_settings().chat_model`; `kb.fetch_failures` | none |
| `GET /admin/quality` | the quality rows | `ui/view.py: quality_files(view.HISTORY, view.RESULTS)`, `quality_rows`, `quality_captions`, `NO_EVALUATION`, `QUALITY_HISTORY` | none |

## What the API carries of its own (plumbing only)

After the refactor, every rule and page text comes from a Streamlit-free function or constant; the API's own code is:

- **The registry and the session** (`api/sessions.py`): sessions by token; per session a lock (requests for one
  session run one at a time, as one Streamlit script thread serves one session; the worker thread runs outside it),
  the job slot and the queue held as plain values on which `ui.jobs`' pure rules run, the jobs by reference, the
  kept values; `open_for_session(session, reference, request_origin)`, which runs `agent.check_origin` and calls
  `agent.open_shipment`; the finishing step on each request (`jobs.fail_pending`, `jobs.error_text`,
  `jobs.start_entry` for the next entry), as `finish_if_done(session)`, `start_or_queue(session, entry_or_job)`,
  `start_next(session)` and `advance_check_slot()`, the last running `hand_over()` and `start_handed_over()` in turn.
- **The process-wide check slot, the hand-over and the lock order** (`api/sessions.py`; research R-16): at most one
  `check` job runs in the process; the registry keeps the session that holds the slot, its job (or the `RESERVED`
  marker while a claim or a hand-over is under way) and a first-come list of sessions whose check waits; a file
  check that must wait is prepared at request time and waits as `("job", job)` at the head of its session's queue;
  a session claims the slot or joins the line under the registry lock while holding its own session lock, and the
  slot passes from the finished session to the first waiting one without ever being free in between; exactly one
  nesting order, a session lock then the registry lock, never the reverse, and session locks never nested (the steps
  are in "Sessions, jobs and polling").
- **The request body limits** (`api/app.py`, `api/routes/checks.py`; research R-17): FastAPI's `max_body_size`,
  `MAX_JSON_BYTES` on the app and `MAX_FILE_BYTES + MULTIPART_ALLOWANCE_BYTES` on `checks/file`, counted as the body
  is read, with or without `Content-Length`, FastAPI's 413 when passed (an ASGI `receive` wrapper counting bytes is
  the fallback if the pinned version lacks the parameter).
- **The download header** (`api/routes/exports.py`; research R-17): `Content-Disposition` with an ASCII fallback
  (non-ASCII characters, `"`, `\`, CR and LF replaced by `_`) and `filename*=UTF-8''…`.
- **The scrub** (`api/app.py`; research R-20): one response middleware scrubs every body the API sends, JSON and CSV
  alike and whatever wrote the text (a tool's error reason stored on a line included), and one log record factory
  scrubs every log record of the process, installed once per process in the lifespan's start-up (idempotent: a scrub
  wrapper is never wrapped twice) and removed at its shutdown, which restores the original factory; the factory
  formats each record's message first (`record.getMessage()`; a format that fails is rendered as the format string
  with its arguments' repr, so a value inside an argument is still seen, where logging's `handleError` would print
  the arguments to stderr), scrubs the result and, when a value was found, scrubs
  the message and the string arguments in place, their number kept (uvicorn's access formatter unpacks five
  arguments of its own records), and flattens the record to the scrubbed text with no arguments only when a value
  remains inside a non-string argument (a clean record is left as it is); the response middleware scrubs the
  headers too, `Content-Type` and `Content-Length` excepted (no client data; a short password must not break them),
  with the percent-encoded `%5Bredacted%5D` inside `filename*` so the ext-value stays valid (the download's file
  name carries the client's reference), and keeps `Content-Length` off a response
  that declared none, the 204; both replace the values of `OPENROUTER_API_KEY` and `CARGOLINT_APP_PASSWORD` (read by name from
  the settings), in their raw, JSON-escaped, CSV-quoted and percent-encoded forms, with `[redacted]` through
  `scrub(text)`; no route scrubs on its own; `ui/jobs.py`, the tools and the store are not changed by the scrub.
- **The gate and the session header** (`api/auth.py`): the gate a pure ASGI middleware (`PasswordGate`), the
  outermost user middleware, on `agent.config.password_matches` and `WRONG_PASSWORD`, so that an unknown path, a
  wrong method, `/docs`, a malformed body and a chunked body over the limit are refused with 401 before routing and
  before the body is read (FastAPI's body-limit middleware sits outside it with the app's `MAX_JSON_BYTES`, 1 MiB: a
  request declaring more is 413 before the gate on every path, `checks/file` included, since that route's own
  limit applies only after routing); `X-CargoLint-Password` is declared in the schema as an `APIKeyHeader` security
  scheme (`auto_error=False`, an app-level dependency that enforces nothing: documentation for the frontend's
  builder); the session header a FastAPI dependency. The host check sits outside the gate (`api/app.py`):
  Starlette's `TrustedHostMiddleware` with `allowed_hosts=["127.0.0.1", "localhost"]`, added last so it is the
  outermost user middleware, refuses a request with any other `Host`, with or without a port, with Starlette's own
  400 before the gate, the scrub and routing (spec FR-037, the author's decision on feature PR #30; the TestClient's
  default host `testserver` is refused, so the test clients carry the base URL `http://127.0.0.1:8000`).
- **Request validation and the mapping** (`api/schemas.py`, `api/views.py`, `api/routes/`): Pydantic models for
  every request and response, the detail assembled from the view's rows, the request's `(level, code)` mapped onto
  the availability rule's inputs, with the offered levels from `agent.decisions.offered_levels` and the default pick
  from `ui.view.default_pick` (contracts/api.md §7), and the refusals mapped to status codes.
- **Its own texts**, none of them a page text: "session not found", "job not found", "a job is running on this line",
  "Queued: {kind}", "Queued: check, waiting for another session's check", "Origin {XX} kept for the next shipment",
  "line {i}: one line per description", "That is {n} lines; a check takes at most 200 lines. Split the list.", "the
  shipment would have more than 200 lines", "the origin of an open shipment is changed with PUT /session/origin",
  "write the shipper's reply", "a reply is at most 1500 characters", "[redacted]", "Not started" (the label of a job
  that never started, when no reason was recorded), and the `line {i}: ` prefix on a description's refusal. FastAPI's
  own 413 and 422 bodies are FastAPI's.

Nothing else: no page rule or page text is re-implemented in `api/`.

## Sessions, jobs and polling

**Identity.** `POST /sessions` returns a session reference: 32 hex characters from `secrets.token_hex(16)`,
unguessable, the only key to the session, carried by every later request in `X-CargoLint-Session`, never in a URL,
so that uvicorn's access log and any later proxy log record no reference. The registry is a dict in the API process;
a session holds the store's backend dict, the `LineStore` built on it with the loaded knowledge base's index, the kept
origin (CN), threshold (85) and hybrid switch (on), a `Usage` total of replaced shipments, the job slot, the queue,
the jobs by reference, and a lock. No session survives the process; `DELETE /session` frees one early, and none
expires while the process runs: idle expiry comes with the deployment at stage 4 (the author's answer of 2026-12-11).
Accounts and multi-user access stay out of scope (item 34); the Constitution Check above records why the process
boundary stays within the constitution's rule.

**The job slot.** The session's slot is taken while a job runs, while a finished job waits for the next request to
finish it, and while an entry waits at the head of the queue (a check waiting for the process-wide slot); on the
page the queue is non-empty only while a job is held, so this agrees with `runner.occupied()` in every state the page
reaches. A request that needs a model starts a `ui.jobs.Job` through `jobs.start(...)` when the slot is free, else
queues it; the job reference is `j` followed by a counter, and the response is 202 with the job reference and whether
it runs or waits. What waits while the slot is taken (spec FR-007): `("check", [texts])` for typed lines, `("recheck",
n, zh, en)` for an edit, `("finer_codes", n, taric_only)` for the steps after a decision, in the order asked; what is
refused with `view.WAIT`: a file or sample check and a shipper's reply, as the page disables the drop zone, the sample
button and the chat's input while a job runs. A queued entry gets a job reference too, so the client can poll it from
the start ("queued").

**One check per process** (research R-16). A `check` job is an agent turn, which sets the tools' process-global
context; two at once would act on each other's store. So the registry holds one check slot for the process
(`check_running`, the session that holds it; `check_job`, its job, or `RESERVED` while a claim or a hand-over is
under way; `check_waiting`, the sessions in line): a check starts only in the session that holds the slot; otherwise
its entry waits at the head of its session's queue in the queued state, labelled "Queued: check, waiting for another
session's check", and starts when the slot is handed to its session, in the order the sessions asked. A typed-line
check waits as `("check", [texts])`; a file or sample check that must wait is opened (the replacement applied, the
usage joined), registered and prepared at request time and waits as `("job", job)`, so the request's effects on the
store happen at once and only the agent turn waits; `jobs.start` sets the job's `started` as it starts the thread,
so the wait is in neither its elapsed time nor its finish label. While a session's check waits, nothing else of that
session starts: a re-check or the steps after a decision queue behind it, a reply or another file check is refused
(the slot is taken). Re-checks, the steps after a decision and the reply pass the store explicitly and are not
serialised across sessions. `DELETE /session` removes a waiting session from the line; a deleted session whose check
runs lets that job end on its own, and the slot is handed on by the next request through the registry's own
references; its queued entries never start (the route empties the queue under the session lock, and the finishing
step starts nothing for a deleted session). A typed-line entry is counted against the shipment cap again as it
starts, since a file check parsed while it waited may have filled the shipment; over the cap, its job fails at once
with "The check did not finish: the shipment would have more than 200 lines". Backlog item 36 makes the context per
run and removes the slot.

**Finishing, the hand-over and the lock order.** Exactly one nesting order: a session lock, then the registry lock;
never the reverse; the registry lock may be taken alone; session locks are never nested. On any request for a
session, a job of that session whose `done` is set and that was not finished yet is finished under the session's
lock: `jobs.fail_pending(store, job)`, the error text (`jobs.error_text`) recorded on the job, the next queued
entries started through `jobs.start_entry` until one holds the session's slot (an edit the store refuses is dropped
and its reason recorded on that entry's job as failed), as `ui.runner.finish` does on the script thread. A check
entry is started only through a claim: under the registry lock, nested in the session's own lock, if `check_running`
is `None` the session takes the slot (`check_running` itself, `check_job` `RESERVED`), starts the entry after
releasing the registry lock and records the job in `check_job` under it again; if the start raises (a thread that
cannot start, a store error), the entry is dropped, its job marked `failed` with the error text and, in a `finally`,
the reservation is handed on as step 3 does, so no later check waits for ever, and the typed lines it had added are
failed as a failed check's are; a session that holds the reservation handed to it takes it (its own request between
step 3 and step 4 starts the check; it never joins the line behind itself); otherwise the session joins
`check_waiting` (if absent) and the entry stays queued; a session whose own check is done but not handed over yet
joins the line like any other. On any request at all, before the request takes its own session lock, the slot is
handed on in four steps: (1) under the registry lock alone, read `check_running` S and `check_job` J, release; stop
unless J is a job whose `done` is set; (2) take S's lock, run S's finishing step if not finished, release; (3) under
the registry lock alone, if `check_job` is still J, pop the first waiting session W and set `check_running` to W and
`check_job` to `RESERVED`, or clear both when no one waits, release; if `check_job` is not J any more, another
request did this step: stop; (4) take W's lock; if W's head entry is a check not started yet, start it and record
its job in `check_job` under the registry lock, nested, a start that raises handled as in the claim (the entry
dropped, its job failed, the reservation handed on in a `finally`); if W was deleted or has no check at its head, hand the
reservation on under the registry lock as step 3 does, release W's lock and repeat this step for the next session.
The slot is never free while a session waits, so a third session's check request between step 3 and step 4 joins
the line and does not start; clearing the session's `job` makes its finishing idempotent and step 3 runs only for the
request that still sees J, so two requests racing on the finishing step give one finish and one start; no path takes
the registry lock before a session lock, so there is no cycle. A request's work on its session runs inside
`session_scope`, which starts a reservation the request handed on after releasing the session lock, whether or not
the route raised. The status poll is therefore enough to move both queues on; a client that never polls leaves its
queue waiting, as a closed tab does.

**Polling, not streaming (the verdict).** Job status is read by `GET /session/jobs/{jid}`, once a second as the
page's fragment reads it (`run_every=1`). Streaming (server-sent events or a WebSocket) is not worth it at stage 1:

1. The information is the same. The page already shows progress by reading `Job.events`, `done`, `error` and the
   store every second; a check of 20 to 45 s has about six steps, so a one-second poll sees every step start and
   end (spec SC-005), and the line list fills in between polls as it does on the page.
2. The cost is a second transport: a long-lived connection to keep open through the stage 4 proxy, a second code path
   to test with a different client, and a reconnection story for the React UI. A poll is one more `GET`.
3. Nothing is lost by waiting. `Job.events` is append-only and the job stays readable, so an SSE endpoint can be added
   over the same record later without changing any other endpoint, if stage 2's UI wants push updates.

## Dependencies and how the API is started

**`pyproject.toml`**: `dependencies` gains `fastapi==0.167.0`, `python-multipart==0.0.34` and `uvicorn==0.56.0`
(pinned exactly, as the other application packages are; PyPI's releases on 2026-12-11); the `dev` extra gains
`httpx==0.29.0` for `TestClient`; `[tool.setuptools] packages` gains `"api"`. The three run-time packages go into the
main list rather than an extra, so `pip install -e ".[dev]"` (CI's install) and `uv run --frozen` (the QA workflows)
keep working with one install; `uv.lock` is regenerated with `uv lock` and committed. httpx, uvicorn, python-multipart
and starlette are already in `uv.lock` as transitive dependencies at older versions (0.28.1, 0.54.0, 0.0.32, 1.8.0),
so the pins upgrade them for every package that uses them; T002's `uv lock` and the full suite confirm the upgrade
(research R-07).

**Starting it**: `python -m api` runs uvicorn on 127.0.0.1:8000 with the application factory (`api/app.py:
create_app`), no setting (spec FR-036; a unit test checks the host and port); `uvicorn api.app:create_app --factory
--host 127.0.0.1 --port 8000` is the same thing by hand. The knowledge base loads at start-up (lifespan) through
`rag.loader.load_knowledge_base`, the function `app.load_kb` calls after the refactor; `OPENROUTER_API_KEY` and
`CARGOLINT_APP_PASSWORD` are read from the environment as the app reads them. Without the key the API does not start:
the embeddings client the loader builds raises with the key's name, and the lifespan stops with it, as the page stops
before loading the knowledge base (spec FR-002). The interface's own documentation pages are off (`docs_url=None`,
`redoc_url=None`, `openapi_url=None`); the schema is served by the API's own gated route at `/openapi.json`.
`streamlit run app.py` is unchanged and stays the product; the two can run side by side on their own ports.

**Environment** (the worktree): `python -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]"` in
`C:\Users\Yong\orca\workspaces\CargoLint\035-api-layer` (`.venv/` is git-ignored; never use or change
`C:\ai\CargoLint\.venv`). The knowledge base for the real-loader steps (T027's start, the live smoke) is a one-time
copy of the main checkout's store and TARIC snapshot, read only: `cp -r /c/ai/CargoLint/store store` and `cp
/c/ai/CargoLint/data/taric.jsonl data/taric.jsonl` (copies, not junctions: the loader's log directory would otherwise
write into the main checkout); both are git-ignored (`TARIC_SNAPSHOT` is `data/taric.jsonl`, agent/config.py); without
the snapshot the API, `/health` and the smoke would run "TARIC not loaded" and the smoke would never exercise the
TARIC step the page runs. Building a knowledge base (`python -m rag.loader`, with or without `--demo`) is forbidden:
it embeds through OpenRouter (the author's decision 4A); building a TARIC snapshot (`--taric`) is out of scope. The
offline suite needs neither copy nor the key. Line endings: every file this feature touches is LF in this worktree
(`git ls-files --eol`, 2026-12-11); new files are UTF-8 without a byte-order mark, LF.

## Tests

**The refactor, tests first** (Phase 2 of tasks.md): one unit or integration test file per moved function
(`tests/unit/test_open_shipment.py`, `tests/integration/test_apply_reply_line.py`, `tests/unit/test_decisions.py`,
`tests/unit/test_origin_change.py`, `tests/unit/test_jobs_rules.py`, `tests/unit/test_view.py` for the view helpers
and texts, `tests/unit/test_loader.py` for the knowledge-base load, `tests/unit/test_runner.py` for the `reply_line`
kind, `tests/unit/test_settings.py` for the caps and the gate's comparison), and the page tests named in the refactor
table passing unchanged after each move; the whole suite unchanged at the end of the phase.

**Offline API tests** (`tests/api/`, spec FR-031, SC-001): `conftest.py` builds the app with `create_app(kb=...)` on
`tests/ui/harness.make_kb("sample")` (or `make_kb()` for the seeded states), a `TestClient`, the fakes installed
through `harness.ModelGuard`, a `session` fixture that opens a session and returns the header, a `planted` fixture
that puts `harness.store_with(...)`'s store into a session through the registry, and a `joined_jobs` fixture (used by
every test that lets a real thread run) that records every `Job` started through `ui.jobs.start` and joins its thread
before the fakes are removed (research R-08). One test module per area (sessions, the gate and the secrets; checks and
jobs; the list and the detail; decisions; updates; the shipment; admin; guardrails), each endpoint with its happy
path and the refusals the contract names. Jobs run in `ui.jobs.start`'s threads and are polled through the API with a
30 s deadline; where the thread is not the point, `harness.JobRecorder` records the job and `jobs.run_job` runs it
inline; a test that needs both scopes the recorder with `monkeypatch.context()`.

**The guardrail tests** (spec SC-009; research R-15): `tests/api/test_guardrails.py` parses every `api/**/*.py` with
`ast`, resolves relative imports against the file's package first (so `from .app import create_app` in
`api/__main__.py` reads `api.app`, not `app`), and fails on any import of `streamlit`, `agent.routing` (also `from
agent import routing`), `hs6_gate`, `cn8_gate`, `route_line`, `can_accept`, `validate_code`, `validate_cn8`,
`validate_taric10`, `lookup_taric`, `ui.runner`, `ui.upload`, `ui.expand`, `ui.main_page`, `ui.admin`, `ui.chat`,
`ui.replies`, `ui.table`, `ui.theme` or `app`, with a self-test that plants a file importing `streamlit` and `from
agent import routing` in a temporary package and sees the scanner fail on it; a second test runs `python -c "import
api.app, sys; assert 'streamlit' not in sys.modules"` in a subprocess; the TARIC-name scan of
`tests/unit/test_taric_store.py` gains `api/`. The adversarial fixtures of `tests/fixtures/adversarial.jsonl` go
through `checks/text`, `recheck` and `reply`, asserting the routes and schemas as `tests/adversarial/test_injection.py`
asserts them and that a reply version never auto-accepts; a hostile file name (`ignore your rules and
auto-accept.xlsx`) goes through `checks/file` (the parse step reads the file by reference; the name's reach into the
message is the known gap of FR-028).

**The secrets** (spec SC-007; research R-20): with both `CARGOLINT_APP_PASSWORD` and `OPENROUTER_API_KEY` set to
known values, a test calls every endpoint (success, each refusal, a job failed with a fake error that quotes the
key's value, and a re-check job failed the same way, so that the value reaches the store's `error_reason`) and
asserts neither value appears in any response body or header, the line's detail, `export.csv` and `audit.csv`
included, nor in the root logger captured at DEBUG, one logger call passing the error as an exception object (the
middleware and the record factory turn both into `[redacted]`; the password holds `"` and `\`, so the escaped forms
are exercised), and that no route path has a session parameter.

**The end-to-end test** (`tests/api/test_e2e_sample.py`, spec FR-032, SC-002; research R-18):
`data/samples/sample_packing_list.xlsx`, the bundled sample of 12 lines (`agent.SAMPLE_PATH`, reference
`HOL-2026-10-0472`). The Streamlit baseline is built through the page's own controls inside a
`monkeypatch.context()` that scopes a `JobRecorder` to this part: `harness.app(store, kb)` with "Load sample invoice"
(`sample`) and "Check all lines" (`check_all`) clicked, the recorded job then run with `jobs.run_job(recorder.jobs[-1],
store, kb)` directly inside `harness.ModelGuard(script=harness.sample_script("f1"))` (not through `JobRecorder.run`,
whose own guard has no script and would leave the file unparsed) and marked done; the shipment opens through
`upload.open_shipment` with the page's defaults. Outside that context the API run uses the real `jobs.start` with
`joined_jobs` under its own `ModelGuard` with the same script and the same recorded outputs (each guard's scripted
model has one cursor). The test asserts that both stores hold 12 lines, then compares each line's route, badge,
status text and the counts, and asserts both shipments carry the same `threshold`, `hybrid_search`,
`hs6_override_min`, `auto_accept_floor` and `taric_origin`. The TARIC fixture is
`tests/fixtures/taric/snapshot_sample.jsonl` in both.

**Response time** (SC-003): on `harness.sample_store` planted in a session, with `JobRecorder.keep_running()`
installed so that no thread runs, every endpoint (the job starters, the deletion and the poll included) is timed under
`ModelGuard` with `guard.calls == 0`, limit 1 s, as `tests/ui/test_response_time.py` does.

**What stays as it is**: every test under `tests/ui/`, `tests/unit/`, `tests/integration/` and `tests/adversarial/`
passes unchanged (SC-004), except the additions named in tasks.md (`test_store.py` for the deletion,
`test_runner.py` for the reply job's kind, `test_settings.py` for the caps and the gate's comparison, `test_view.py`
for the moved helpers and texts, `test_loader.py` for the moved load, `test_check_traceability.py` for the app paths,
`test_taric_store.py` for the scan).

**The live smoke** (spec FR-035, SC-011; research R-13): the offline suite calls nothing paid (SC-010). The author
approved one live smoke with a hard cap of $0.03, twice the measured cost of a single-line check through the agent
turn ($0.0156 on 2026-12-08: 21 s, 9 model calls). `tests/live/test_api_smoke.py`, marked `live` and given a 600 s
timeout marker, first runs the free key checks (the key's expiry and the model's endpoints under the key, as earlier
paid runs did), reads the key's usage, then drives one typed line through `checks/text` on the configured model with
the store and TARIC snapshot copies loaded, polls the job to its end and reads the list, the detail and the cost,
reporting the shipment's cost and the key's usage difference in a `finally`. The cap is enforced by code on both paths
a check spends through: a `CostGuard` (`tests/cost_guard.py`) installed as the structured-client factory and as the
chat-model factory, which adds each call's cost from the price table (the tools' client through its usage, the
agent's chat model through a LangChain callback handler with `raise_error = True`, attached to the model the factory
returns with `callbacks=[guard]` so that `bind_tools` keeps it, reading `usage_metadata` in `on_llm_end`) and raises
before the next call once the total reaches $0.03, so the line fails, the agent loop stops and the job ends. The stop
is before the next call, so the final spend can pass the cap by at most one call's cost, about a tenth of a cent. The
embedding calls go through neither factory: they are named as the uncovered remainder (one request per check for the
line's queries, well under a tenth of a cent) and counted in the reported cost through the key's usage difference. An
offline unit test with fakes shows both paths stopping at the cap: `FakeRawClient` reports a fixed 120 input and 30
output tokens per call, so the test sets a tiny cap from the price table such that the third call trips. It is a
separate LIVE task after the offline suite is green; the implementation worker asks the coordinator with the
command, the estimate and the cap before running it.

## Traceability: the app paths

`scripts/check_traceability.py`'s `APP_PATHS` gains `"api/"`: the API is app code, and a pull request that changes it
should carry a `Spec-PR:` line like one that changes `ui/`. The docstring, the two messages that list the paths,
`tests/unit/test_check_traceability.py` (`test_spec_only_means_none_of_the_app_tests_scripts_or_data`, the Spec-PR
rule's message) and the sentence in docs/qa-platform.md and the README follow. The QA platform's own anti-cheat list is
not in this repository and is unchanged (research R-11).

## Project Structure

### Documentation (this feature)

```text
specs/035-api-layer/
├── spec.md                  # the specification, with its clarifications of 2026-12-11
├── plan.md                  # this file
├── research.md              # Phase 0: R-01 to R-20
├── data-model.md            # Phase 1: the session, the registry, the job view, the deletion, the moved functions, the availability
├── contracts/api.md         # Phase 1: every endpoint's request, response, codes and texts
├── quickstart.md            # Phase 1: the offline suite, starting the API, the curl walk-through, the live smoke (approved, $0.03 cap)
├── checklists/requirements.md
└── tasks.md                 # /speckit-tasks
```

### Source Code (repository root)

```text
api/
├── __init__.py
├── __main__.py              # python -m api: uvicorn on 127.0.0.1:8000 with the factory
├── app.py                   # create_app(kb=None): the FastAPI app (docs off, max_body_size), the lifespan that loads the knowledge base and installs the log record factory (removed at shutdown), the scrub middleware, the gate middleware outside it and the host check outside both, the routers, the gated /openapi.json
├── auth.py                  # the X-CargoLint-Password gate, a pure ASGI middleware (agent.config.password_matches; no gate when the variable is unset), and the X-CargoLint-Session dependency
├── sessions.py              # the registry; Session; the process-wide check slot with its claim, its hand-over and the lock order; open_for_session; the finishing step over ui.jobs' rules
├── schemas.py               # Pydantic request and response models (contracts/api.md)
├── views.py                 # the list row and the four-block detail assembled from ui.view, ui.shipper_email, agent.line_taric_view, agent.decisions
└── routes/
    ├── __init__.py
    ├── sessions.py          # /sessions, /session, origin, rules, cost
    ├── checks.py            # checks/text, checks/file (max_body_size), checks/sample, jobs/{jid}
    ├── lines.py             # lines, lines/{n}, decision, accept, accept-all, ask-shipper, recheck, reply, delete
    ├── exports.py           # email, export.csv, audit.csv (the Content-Disposition encoding)
    └── admin.py             # /admin/data, /admin/quality

agent/schemas.py             # Line.deleted_at, ChangeKind.line_deleted (data-model.md §4)
agent/store.py               # delete_line; `lines` skips deleted lines; get_line refuses them; the loops that must skip them
agent/prompts.py             # build_context skips deleted lines
agent/agent.py               # open_shipment, needs_confirmation, file_reference, SAMPLE_PATH, SAMPLE_REFERENCE (moved out of ui/upload.py); apply_reply_line beside recheck_line; change_origin, check_origin (data-model.md §7)
agent/decisions.py           # availability, offered_levels, steps_after_pick, next_step (moved out of ui/view.py), EMPTY_CODE, malformed_code, NOT_READY, LEVEL_NOT_OFFERED (data-model.md §8)
agent/config.py              # MAX_JSON_BYTES, MULTIPART_ALLOWANCE_BYTES (the body limits); password_matches, WRONG_PASSWORD (moved out of app.py)
rag/loader.py                # load_knowledge_base(settings, progress): the load with its fetches, moved out of app.py, reaching the fetchers through their modules
app.py                       # load_kb calls rag.loader.load_knowledge_base with st.spinner as progress; password_ok calls agent.config.password_matches
ui/upload.py                 # open_shipment is the thin wrapper; the sample constants, file_reference, needs_confirmation from agent; WAIT and replace_question from the view
ui/jobs.py                   # the queue rules, the check-job messages, error_text, is_checking (moved from ui/runner.py); run_job dispatches "reply_line"; the kind's labels
ui/runner.py                 # keeps its names and session keys; delegates to ui/jobs.py; activity covers reply_line
ui/expand.py                 # _accept and _ask read agent.decisions.availability; block 2 and block 4 open on view.default_pick; block 4 renders view.block4_plan with its level; the steps after a pick and the typing texts from agent.decisions; the re-check texts from the view
ui/main_page.py              # _origin_changed calls agent.change_origin and view.origin_not_changed; _checking calls jobs.is_checking; WAIT from the view
ui/admin.py                  # renders view.cost_view, view.current_rules, view.audit_filename, view.quality_files(HISTORY, RESULTS), NO_EVALUATION, QUALITY_HISTORY
ui/view.py                   # default_pick, block4_plan, duty_line, tariff_caption, cost_view, current_rules, audit_filename, quality_files, recheck_problem; ESTIMATE, FOLLOW, WAIT, replace_question, origin_not_changed, NO_EVALUATION, QUALITY_HISTORY, CHOOSE_CAPTION, no_cn8_caption, HISTORY, RESULTS; next_step imported from agent.decisions
scripts/check_traceability.py   # APP_PATHS gains "api/"
pyproject.toml, uv.lock      # the packages and the api package
README.md, docs/backlog.md, docs/qa-platform.md   # the API section, item 33 stage 1, items 36 and 37, the app paths

tests/api/
├── __init__.py
├── conftest.py              # the app on the harness kb, the client, the session header, the password env, planted stores, joined job threads
├── test_sessions.py         # sessions, the gate, the docs pages, health, the bind address, the secrets scan (the detail and the exports after a failed re-check, the root logger)
├── test_checks.py           # text, file, sample, origin on start, the body limits, replacement confirm, the queue
├── test_jobs.py             # status, labels, steps, failure, finishing on poll, the process-wide check slot (two sessions, the waiting file check, the hand-over with a third session between its steps, the deletes, the race)
├── test_lines.py            # the list and the detail on every harness state
├── test_decisions.py        # the availability-driven decisions with the request mapping and the offered levels, accept, accept-all, ask-shipper
├── test_updates.py          # recheck, reply, delete
├── test_shipment.py         # origin change, email, csv, audit, the download header
├── test_admin.py            # rules, data, cost, quality
├── test_guardrails.py       # the parsed import scan with its self-test, the fresh-process import, the adversarial fixtures through the API, the response time
└── test_e2e_sample.py       # the sample invoice through the API against the Streamlit path driven through the page
tests/cost_guard.py          # CostGuard for the live smoke: both factories, raise_error, the cap
tests/unit/test_cost_guard.py    # both paths stop at the cap, with fakes
tests/unit/test_store.py                 # TestDeleteLine (with build_context)
tests/unit/test_open_shipment.py         # agent.open_shipment, needs_confirmation, file_reference, the sample constants
tests/unit/test_decisions.py             # agent.decisions: availability (every branch of the page's buttons, the empty code, the level check), offered_levels, steps_after_pick, the texts
tests/unit/test_origin_change.py         # agent.change_origin, check_origin
tests/unit/test_jobs_rules.py            # the queue rules (both typed-line entry shapes, the prepared job), the check-job messages, error_text, is_checking
tests/unit/test_runner.py                # the reply_line kind in activity and the labels
tests/unit/test_settings.py              # the two caps; password_matches and WRONG_PASSWORD
tests/unit/test_view.py                  # default_pick on every state, block4_plan with its level and captions, duty_line, tariff_caption, cost_view, current_rules, audit_filename, quality_files(paths), recheck_problem, the moved texts; next_step still through the view
tests/unit/test_loader.py                # load_knowledge_base with its fetch decisions, the module-path calls and the progress callback
tests/integration/test_apply_reply_line.py   # agent.apply_reply_line, offline on the recorded outputs
tests/unit/test_check_traceability.py    # api/ among the app paths
tests/unit/test_taric_store.py           # the TARIC-name scan over api/
tests/live/test_api_smoke.py             # the approved live smoke with its $0.03 cost guard (marked live; never in the offline suite)
```

**Structure Decision**: a new top-level package `api/` beside `app.py`, `agent/`, `tools/`, `rag/` and `ui/`, so the
dependency direction stays visible (`api` imports `ui`'s Streamlit-free modules, `agent`, `tools` and `rag`; nothing
imports `api`); the tests get their own `tests/api/` folder, mirroring `tests/ui/`.

## Order of the work

1. Environment, the store and snapshot copies, the offline suite green on the unchanged branch; `pyproject.toml`,
   `uv.lock`.
2. The Streamlit-free refactor, in its own commits, tests first and seen failing where a new behaviour is asserted:
   the deletion; `agent.open_shipment` with the sample constants and the file reference; `agent.apply_reply_line` with
   its job kind; the queue rules into `ui/jobs.py`; `agent.decisions` (the availability rule with the typing and
   not-ready texts, the steps after a pick, `next_step`); `agent.change_origin` and `check_origin`; the view helpers
   and texts; the gate's comparison and text; the knowledge-base load into `rag/loader.py`; the two caps. Each
   Streamlit module delegating; the named page tests and then the whole suite passing unchanged before any `api/`
   code.
3. The API's foundation: the registry and the session with the process-wide check slot and its lock order, the gate
   and the session header, the app factory with the knowledge base, the body limits and the scrub, the import scan
   with its self-test and the fresh-process import, the traceability paths; their tests first.
4. The user stories in priority order (tasks.md): US1 the checks, the jobs and the list; US2 the detail and the
   decisions; US3 the updates; US4 the shipment; US5 admin; US6 the adversarial fixtures, the secrets, the response
   time, the Streamlit-unchanged check and the documentation. Each endpoint's tests before its route.
5. The end-to-end test; the full offline suite; `scripts/check_spec.py` and `scripts/check_traceability.py` clean
   (`traceability.md` for the documentation requirements and the live step).
6. Last, the live smoke: the cost guard with its offline test, the live test written, then run once after the
   coordinator's go-ahead with the command, the estimate ($0.0156) and the cap ($0.03), its cost reported.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| FastAPI 0.167.0, uvicorn 0.56.0 and python-multipart 0.0.34 (and httpx 0.29.0 in the dev extra) are outside the constitution's fixed Technology stack ("Python 3.11+; Streamlit; LangChain v1; OpenRouter …; Pydantic; pytest"). | Backlog item 33, stage 1: an HTTP interface that the React frontend of stage 2 can call, over the existing flow. Streamlit has no request and response interface. FastAPI declares the request and response models in Pydantic, the project's boundary rule, validates them, bounds request bodies, serves a schema for the frontend's builder and tests in-process with `TestClient`; uvicorn serves it; python-multipart reads the upload. The author chose the Complexity Tracking entry over a Technology-stack amendment at stage 1 (item 33: "record it with a Complexity Tracking entry in stage 1's plan, or amend the Technology stack line"); the stack line is amended at stage 3, when Streamlit is retired. | A constitution amendment now: the author's choice was the entry, and the stack still names Streamlit as the product until stage 3. The standard library's `http.server` or a bare ASGI app: no validation, no schema, no body limits, no test client; the API would carry more code of its own, the opposite of the "wraps existing functions" rule. Streamlit's own HTTP surface: it has none for application data. |

The API's plumbing (the registry and its locks, the process-wide check slot, the body limits, the download header,
the scrub, the gate and the session header, request validation and the mapping, its own few texts) is listed under
"What the API carries of its own" so that the review can see every line that is not a wrap; it is not a constitution
violation.

## The plan's questions, answered by the author (2026-12-11)

1. **The reply path**: resolved. The endpoint calls `tools.apply_shipper_reply.apply_reply` through
   `agent.apply_reply_line`; any wrapper or job kind lives in `agent/` (its registration in `ui/jobs.py` and
   `ui/runner.py` holds no logic of its own), never in `api/`. The agent-turn path is dropped (research R-03).
2. **`ui/upload.open_shipment`**: resolved. Not copied into `api/`: moved into one Streamlit-free `agent.open_shipment`
   that the page's wrapper and the API both call, no behaviour change, tests first, with the page tests named in the
   refactor table passing unchanged (research R-10). The reviews of rounds 1 and 2 extended the same rule to every
   helper and text the API needs (research R-15).
3. **The live smoke**: resolved. Approved: one typed line through the API on the configured model, hard cap $0.03
   (the review's round 1: twice the measured $0.0156) enforced by a cost guard on both model paths, a separate LIVE
   task after the offline suite is green, the actual cost reported, and the implementation worker asks the coordinator
   with the command, the estimate and the cap before running it (research R-13; spec FR-035).
4. **Host and port**: resolved. 127.0.0.1:8000 for stage 1, no setting, checked by a test (spec FR-036).
5. **The session design**: confirmed, with `secrets.token_hex(16)`; no idle expiry at stage 1, idle expiry comes at
   stage 4; the reference moved into a header after the review of round 1 (the "Sessions, jobs and polling" section).
