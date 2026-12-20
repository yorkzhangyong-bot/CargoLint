# Contract: the API

Every endpoint of feature 035, with its request, its response, its status codes and the Streamlit-free function it
wraps (the map is in [plan.md](../plan.md)). JSON unless said otherwise; texts are exact and come from `ui/view.py`,
`ui/shipper_email.py`, `ui/jobs.py`, `agent/decisions.py`, `agent/agent.py`, `agent/config.py` or the store, so that
the React UI of stage 2 shows what the Streamlit page shows; the API's own few texts are listed in the plan ("What the
API carries of its own"). `{…}` marks a value.

## 1. Conventions

- **Base**: `http://127.0.0.1:8000`. `/health`, `/openapi.json`, `POST /sessions` and `/admin/...` need no session;
  every path under `/session` needs the session header.
- **The session header**: `X-CargoLint-Session: {reference}`, the 32-hex reference `POST /sessions` returned. A
  missing or unknown reference is `404 {"detail": "session not found"}`. The reference never appears in a path, so no
  access log records it.
- **The gate**: when `CARGOLINT_APP_PASSWORD` is set, every request, `/health` and `/openapi.json` included, carries
  `X-CargoLint-Password: {password}`; a missing or wrong header is `401 {"detail": "Wrong password."}`
  (`agent.config.WRONG_PASSWORD`, the page's text, the same for both cases). The comparison is
  `agent.config.password_matches`. The gate is a pure ASGI middleware, the outermost, so it answers on every path
  before routing and before the body is read: an unknown path, a wrong method, `/docs`, a malformed body and a
  chunked body over the limit are 401 without the header, and 404, 405, 404, 422 and 413 with it. One limit sits
  outside the gate: a request whose declared `Content-Length` is over the app's `MAX_JSON_BYTES` (1 MiB) is
  FastAPI's 413 before the gate, on every path, `checks/file` included, since that route's own limit applies only
  after routing; a client without the password that uploads a file over 1 MiB gets 413, not 401. `X-CargoLint-Password`
  is declared in the schema as the API-key security scheme `password` on every operation, for documentation only:
  it enforces nothing, the middleware is the gate. When the variable is unset or empty, no header is needed.
  `/docs` and `/redoc` do not exist (404): the interface serves no HTML or JavaScript.
- **The host** (spec FR-037): a request whose `Host` is not `127.0.0.1` or `localhost`, with or without a port, is
  refused with Starlette's own `400` and its text body `Invalid host header` (`TrustedHostMiddleware`, the outermost
  user middleware) before the gate, the scrub and routing; the base above is the only host the API answers, so a
  page in the clerk's browser cannot reach it through DNS rebinding. The body holds no secret. As for the gate, a
  declared `Content-Length` over the app's 1 MiB limit is 413 first.
- **Body limits** (research R-17): FastAPI's `max_body_size`, `MAX_JSON_BYTES` on the app and `MAX_FILE_BYTES +
  MULTIPART_ALLOWANCE_BYTES` on `checks/file` (`checks/sample` takes a small JSON body and stays under the app's
  limit), counted as the body is read, with or without `Content-Length`; a body over the limit is FastAPI's `413` as
  the limit is passed.
- **The scrub** (research R-20): one response middleware scrubs every body the API sends, JSON and CSV alike and
  whatever wrote the text (a job's error, a line's error reason, a CN-8 error, a TARIC suggestion error, a note
  column), and every response header but `Content-Type` and `Content-Length`, which carry no client data (the
  download's file name carries the client's reference; inside `filename*` the percent-encoded form becomes the
  percent-encoded `%5Bredacted%5D`, so the ext-value stays valid), and one log record factory scrubs every log
  record of the process, a record whose format fails included (it is flattened to the scrubbed format string with
  its arguments): the values of `OPENROUTER_API_KEY` and `CARGOLINT_APP_PASSWORD`, in their raw, JSON-escaped,
  CSV-quoted and percent-encoded forms, become `[redacted]`. A response that declared no length (the `204` of
  `DELETE /session`) is sent without `Content-Length`. No route scrubs on its own.
- **Errors**: `{"detail": "{reason}"}`. `404` an unknown session, line or job (`"session not found"`, `"line {n} not
  found"`, `"job not found"`); `400` an input the existing checks refuse (the parser's message, an empty description, a
  text over its cap, a refused origin with the store's reason); `409` a conflict with the session's state (a job covers
  the line, the replacement needs confirmation, a refused decision with the rule's or the store's reason, the slot is
  taken); `413` a body over the limit; `422` a request that does not match its model (FastAPI's own body, for a
  threshold out of range, an unknown level or language, a missing field). One rule for a refused origin: `400` with
  the store's reason (`agent.check_origin`'s text), prefixed as `view.origin_not_changed` prefixes it ("Origin not
  changed: ") on `PUT /session/origin`, as the page shows it there.
- **Jobs**: an endpoint that starts or queues a job answers `202` with `{"job_id": "j{n}", "state": "running" |
  "queued"}` and, where lines were added, `"line_nos": [...]`; the state is `failed` when the start raised at once
  (a thread that could not start, typed lines over the shipment cap as they start): the job is done from the start,
  its reason is its `error` and its label (§4), and the typed lines it had added are failed as a failed check's are,
  their numbers in `line_nos`. The job is read at §4.
- **The slot**: the session's slot is taken while a job runs, while a finished job waits for the next request to
  finish it, and while an entry waits at the head of the queue (a check, or a question of the chat, waiting for the
  process-wide slot) (feature 040).
- **Finishing**: on any request for a session, a job of that session that is done and not finished yet is finished
  first (§4), and a done check or question job of any session hands the process-wide slot on as §4 says (feature 040),
  so every read sees the store as the page would after its rerun. The finishing step adds the job's record to the
  session's conversation (feature 040, §12).
- **Untrusted values** (descriptions, file names, replies) are returned as JSON strings, never escaped for Markdown:
  the page's `md_escape` is a Streamlit concern; the frontend escapes for its own renderer. They are never a path, a
  key or an instruction; the one known gap (the shipment reference in the agent's check message and context) is spec
  FR-028's and backlog item 37's.

## 2. Sessions

| Endpoint | Request | Response | Wraps |
|---|---|---|---|
| `GET /health` | none | `200 {"status": "ok", "model": "{chat_model}", "has_key": true, "snapshot_caption": "TARIC snapshot {date} · EBTI rulings {date}", "freshness_warning": "{text}" or null, "fetch_failures": {"taric": "{reason}"} or {}, "sessions": {n}}` | `get_settings`, `view.snapshot_caption`, `view.freshness_warning`, `kb.fetch_failures` |
| `GET /openapi.json` | none | `200` the schema (`app.openapi()`; `X-CargoLint-Password` declared as the API-key security scheme `password` on every operation, documentation only, §1) | one gated route; FastAPI's own schema route is off |
| `POST /sessions` | none | `201 {"session_id": "{32 hex}"}` | the registry: `LineStore(backend={}, index=kb.index)` |
| `GET /session` | the header | `200 {"session_id", "shipment": null or {"reference", "file_name" (the source's name or null), "origin", "threshold", "hybrid", "line_count", "created_at"}, "origin": "{kept}", "rules": {"threshold", "hybrid", "source": "shipment" \| "session"}, "status_line": "{view.status_line}", "job": null or the job view of §4, "queue": [{"job_id", "kind", "line_no" or null, "texts" (feature 039)}], "cost": {"total_tokens", "cost_eur"}}` (`cost` is the session's totals, the `session` object of `GET /session/cost`: the replaced shipments and the open one) | `store.has_shipment`, `store.shipment`, `view.summary`, `view.status_line`, `view.current_rules`, `view.cost_view`, the slot and queue |
| `DELETE /session` | the header | `204` | the registry: the session leaves `check_waiting` if it waited; a running check ends on its own and the slot is handed on afterwards (§4) |

**A queue entry's `texts`** (feature 039, its contracts/api-additions.md §4): what the entry waits with, the entry's
own data. For a typed-line check, the descriptions as they wait (`["Wooden chopsticks"]`, one or many); for a re-check,
the edit's Chinese and English parts in that order, an empty part as `""` (`["", "Brake pads for bicycles, steel"]`);
`null` for the steps after a decision (`finer_codes`) and for a prepared file or sample check. The texts are untrusted
values, returned as JSON strings (§1).

## 3. Starting a check

**`POST /session/checks/text`**

- Request: `{"descriptions": ["{text}", ...], "origin": "{XX}" (optional)}`; 1 to `MAX_LINES` (200) items (the cap
  per check of backlog item 5; the clarification of 2026-12-11), one line each.
- Each description is split with `view.split_description`; `view.edit_problem(zh, en)` refuses it: `400 {"detail":
  "line {i}: Write the goods description first."}` for an empty one, `400 {"detail": "line {i}: the Chinese text is
  over 300 characters"}` (or "the English text …") for a long one; a description holding a line break is `400
  {"detail": "line {i}: one line per description"}`; `i` is the item's position from 1. More than 200 items: `400
  {"detail": "That is {n} lines; a check takes at most 200 lines. Split the list."}`. More than `MAX_LINES` (200) in the
  shipment after adding, the texts already waiting in the queue counted: `400 {"detail": "the shipment would have
  more than 200 lines"}`.
- With no shipment open, the shipment is opened as §3.1 says, with the request's origin or the kept one; a refused
  origin is `400` with `agent.check_origin`'s reason and opens nothing; the origin the shipment opens with becomes the
  session's kept origin. With a shipment open, an origin in the request that differs from the shipment's is `409
  {"detail": "the origin of an open shipment is changed with PUT /session/origin"}`.
- The lines are added with `jobs.add_typed_lines(store, texts)` (`CreatedBy.paste`, `source_ref` "typed line {n}" with
  the new line's number) and a `check` job starts from `jobs.check_job_for_lines(line_nos)` ("Check line {n}" or
  "Check lines {a}–{b}"), through `jobs.start(...)`. While the session's slot is taken, the request queues `("check",
  [texts])` and the lines are added when it starts; the response is then `"state": "queued"` with no `line_nos`. While
  another session's check runs (the process-wide slot, §4), the entry waits at the head of the queue the same way.
- Response: `202 {"job_id", "state", "line_nos": [...]}`.

**`POST /session/checks/file`**

- Request: multipart form: `file` (the upload: name and bytes), `origin` (optional), `confirm` (`true`/`false`,
  optional, default false). The route's `max_body_size` is `MAX_FILE_BYTES + MULTIPART_ALLOWANCE_BYTES` (§1).
- `tools.parsers.check_caps(data, name)` runs on the read bytes; a `ParseError` is `400 {"detail": "{its message}"}`
  and nothing is stored (kinds: xlsx, csv, pdf, jpg, jpeg, png; 20 MB).
- While the session's slot is taken (§1): `409 {"detail": "Wait for the running check"}` (`view.WAIT`; the page
  disables the drop zone and the sample button).
- When `agent.needs_confirmation(store)` and not `confirm`: `409 {"detail": "{view.replace_question(name)}", "confirm":
  {"lines": {n}, "accepted": {n}, "ready_to_accept": {n}, "needs_action": {n}, "csv": "/session/export.csv"}}` ("A
  checked shipment is open. Replace it with {name}? Results, counts and cost reset."; the counts from `view.summary`
  on the open shipment: `lines`, `ready - to_accept`, `to_accept`, `pick + ask + failed`). Nothing changes.
- Otherwise the shipment is opened as §3.1 with `agent.file_reference(name)` as reference, the file registered
  (`store.register_file(data, name)`), and a `check` job built from `jobs.check_job_for_file(store, file_ref)` ("Check
  the packing list for {reference}.", the page's message; the reference's reach into the agent's request is the known
  gap of spec FR-028): started through `jobs.start(...)` when the session claims the process-wide check slot, else
  queued at the head of the queue as the prepared `("job", job)` (§4), its elapsed time counted from its start and
  not from the request. The agent's parse step reads the file by reference.
- Response: `202 {"job_id", "state": "running" | "queued", "file_name": "{name}"}` (`queued` while another session's
  check runs; the shipment is open and the file registered either way).

**`POST /session/checks/sample`**

- Request: `{"origin": "{XX}" (optional), "confirm": true/false (optional)}`.
- As the file, with `agent.SAMPLE_PATH` (`data/samples/sample_packing_list.xlsx`) and `agent.SAMPLE_REFERENCE`
  (`HOL-2026-10-0472`). Its JSON body stays under the app's `MAX_JSON_BYTES` (§1).

**3.1 Opening a shipment** (`agent.open_shipment`, the function moved out of `ui/upload.py`; research R-10,
data-model.md §7), called by `api/sessions.py: open_for_session(session, reference, request_origin)`:

```python
origin = agent.check_origin(request_origin or session.origin)    # the store's message on refusal → 400, nothing opened
agent.open_shipment(session.store, reference=reference, threshold=session.threshold, hybrid=session.hybrid,
                    origin=origin, session_usage=session.session_usage)
session.origin = origin                                          # the kept origin follows the shipment, as the page's Origin box does
```

The function adds the old shipment's usage to `session_usage`, creates the shipment with the threshold, the hybrid
switch, the override switch and the floor from the settings, and sets the origin, as the page's wrapper has it do with
the session state's values.

**`PUT /session/origin`**

- Request: `{"origin": "{XX}"}`.
- `agent.change_origin(store, kb, value, session.origin)` (research R-15): with a shipment, `apply_taric_origin`
  inside; the response is `200 {"origin": "{kept}", "message": "{view.origin_toast(message)}"}`, "Origin US — TARIC
  rules re-applied to 3 lines, no model call" ("1 line"); without one, `check_origin` inside, the kept origin changes
  and the message reads "Origin {XX} kept for the next shipment". The kept origin follows in both cases. An error is
  `400 {"detail": "{view.origin_not_changed(error)}"}` ("Origin not changed: the origin must be two letters, such as
  CN or US, not 'USA'"), and neither the shipment's origin nor the kept value changes.
- A running job does not block it (the page allows the change at any time).

**`GET /origins`** (feature 039, its contracts/api-additions.md §5) → `200 {"codes": ["AD", "AE", …, "ZW"]}`:
`ui.view.ORIGIN_CODES` in its order, the 255 codes of the Streamlit Origin box (ISO 3166-1 alpha-2 and TARIC's six).
It needs no session, as `/admin/data` needs none, and sits behind the gate and the Host check like every path. The list
is what a picker offers, not a check: `PUT /session/origin` and the checks keep accepting what `agent.check_origin`
accepts.

## 4. Jobs

**`GET /session/jobs/{jid}`** → `200` the job view:

```json
{"job_id": "j3", "kind": "check", "state": "running", "elapsed_s": 23.4,
 "label": "Checking 12 lines · classify_hs6… · 23 s", "current_tool": "classify_hs6",
 "steps": [{"tool": "parse_packing_list", "summary": "sheet “装箱单”, header row 3, 12 lines, …", "elapsed_s": 0.3, "ok": true, "run_by": "agent"}],
 "step_lines": ["✓ **parse_packing_list** — sheet …, 12 lines … · 0.3 s"],
 "note": null, "text": null, "error": null, "line_nos": null, "line_no": null, "file_name": "sample_packing_list.xlsx"}
```

- `state`: `queued`, `running`, `done`, `failed` (data-model.md §3). `elapsed_s`: `Job.elapsed` while running; once
  done, the job's final time (`ended - started`, `ended` set as the thread ends), so a finished job's `elapsed_s` and
  label stay fixed on every later read. `label`: `jobs.running_label(job, store)` while running,
  `jobs.finish_label(job, store, elapsed=...)` with that final time once done, or, for a job that never started
  (§1), its reason, else "Not started" ("12 lines checked · 6 tools · 41 s", "Line 3 re-checked · 9 s",
  "Line 3: CN-8 and TARIC updated · 6 s", "Line 3 updated from the shipper's reply · 8 s"; while running, "Re-checking
  line 3 from the shipper's reply… · 4 s" for the reply job); for a queued job, "Queued: {kind}", or "Queued: check,
  waiting for another session's check" when the process-wide slot holds it, or "Queued: question, waiting for another
  session's turn" for a question of the chat that the process-wide slot holds (feature 040).
- `steps`: one entry per `end` or `error` event, in order; `step_lines`: `job.step_lines()`; `text`: the turn's
  answer (`result.text`) for a check; `note`: `job.note` (the summary of a re-check, of the steps after a decision or
  of the reply function). Every body is scrubbed by the middleware (§1).
- `error`: once finished, the page's sentence (`jobs.error_text`): "The check did not finish: {error}", "Line {n}:
  the re-check did not finish: {error}" (a re-check or a reply job, both with `line_no` set), "Line {n}: the CN-8 and
  TARIC steps did not finish: {error}" ("the TARIC step" for a TARIC-only job); for a queued edit the store refused,
  "Line {n}: re-check not started: {reason}".
- `404 {"detail": "job not found"}` for an unknown job reference.

**Finishing** (on the first request after `job.done`, under the session's lock): `jobs.fail_pending(store, job)`; the
error sentence recorded; the job's record added to the session's conversation, `conversation.record_of(job, store,
elapsed=...)` with the job's final time, none for the steps after a decision (feature 040, §12); the next queued entry
started through `jobs.start_entry(entry, store, kb)` in order until one holds the slot (data-model.md §5; a check entry
or a prepared question only once the session holds the process-wide slot, below):

```text
("finer_codes", n, taric_only)  → jobs.start(Job(kind="finer_codes", message="", is_check=False, line_no=n, taric_only=taric_only))
("check", text) | ("check", [texts]) → jobs.add_typed_lines(store, texts), then jobs.start(jobs.check_job_for_lines(line_nos)), once the session holds the process-wide check slot
("job", job)                     → jobs.start(job, store, kb), once the session holds the process-wide check slot (a prepared file or sample check, or a prepared question of the chat, feature 040; `started` set as the thread starts)
("recheck", n, zh, en)           → store.update_description(n, zh, en) → jobs.start(Job(kind="recheck", message="", is_check=False, line_no=n));
                                   a ValueError or KeyError drops the entry and marks its job failed with "Line {n}: re-check not started: {reason}"
```

**The process-wide check slot** (research R-16): a `check` or `question` job of any session (feature 040) starts only
in the session that holds the slot; a check that must wait stays at the head of its session's queue in the queued
state, and while it waits
the session's slot is taken (§1), so a re-check or the steps after a decision queue behind it and a reply or another
file check is refused. Exactly one lock nesting order: a session lock, then the registry lock; never the reverse. A
session about to start a check entry claims the slot or joins the line under the registry lock while holding its own
lock: with the slot free it takes it (`check_running` itself, `check_job` `RESERVED`), starts the entry and records
the job; otherwise it joins `check_waiting` and the entry stays queued. On any request, before it takes its own
session lock, the slot is handed on in four steps: the registry lock alone to read the holding session and its job;
that session's lock to finish the done job; the registry lock alone to hand the slot to the first waiting session
(`check_job` `RESERVED`; cleared when no one waits), only if the job is still the one seen; that session's lock to
start its head entry and record its job under the registry lock, nested, or, when it was deleted or has no check at
its head, to hand the reservation on. A start that fails, the claim's or the hand-over's, marks that job `failed`
with the error text and hands the reservation on in a `finally`, so no later check waits for ever. The slot is never
free while a session waits, so a third session's check
request between the hand-over and the start joins the line; a session that holds the reservation claims it itself
when its own request runs first. Deleting a waiting session removes it from the line; deleting the holding session
leaves its job to end, and the slot is handed on through the registry's own references; a deleted session's queued
entries never start (`DELETE /session` empties its queue, and the finishing step starts nothing for a deleted
session).

**Polling**: once a second is enough (plan, "Polling, not streaming"); the status changes at step boundaries.

## 5. The list

**`GET /session/lines`** → `200`:

```json
{"lines": [{"line_no": 4, "version_no": 1, "route": "ask_shipper", "badge": "Ask shipper", "colour": "red",
            "status_text": "Ask: what exactly is “Gift”?", "filed": "礼品 / Gift", "need": "needs material, product name and use",
            "code": "—", "code_note": null, "confidence": "—", "kind": "c", "action": "Update",
            "selectable": false, "accepted": false, "lock_reason": "Locked: firm stop word 'Gift' — update the description and re-check",
            "question": "“Gift” is not accepted as a goods description. Please state the exact product name, the material and the intended use.",
            "activity": null}],
 "counts": {"ready_to_accept": 2, "needs_review": 6, "ask_shipper": 4}, "to_accept": 2, "accept_all_label": "Accept all 2 ready",
 "summary": {"lines": 12, "seconds": 41.0, "ready": 2, "pick": 6, "ask": 4, "failed": 0, "running": 0, "to_accept": 2},
 "status_line": "Checked 12 lines of sample_packing_list.xlsx in 41 s", "file_name": "sample_packing_list.xlsx"}
```

- Rows in the page's order: `sorted(store.lines, key=lambda l: (view.sort_group(status), l.line_no))`; every line, no
  paging (the page shows 50 a page; the client pages).
- `route`: `store.effective_route(line)`; the row's other fields from `view.line_status(store, line,
  jobs.activity(job, queue, line_no))` and `view.row_cells(store, line, status)`; `counts` from `view.count_cards`
  (label → count: "Ready to accept", "Needs review", "Ask shipper"); `status_line` from `view.status_line(summary,
  file_name=...)`, or while a check runs `view.status_line(summary, checking=..., elapsed=..., file_name=...)`.
- With no shipment: `200 {"lines": [], "counts": {0, 0, 0}, "to_accept": 0, ..., "status_line": ""}`.

## 6. The detail

**`GET /session/lines/{n}`** → `200`:

```json
{"line_no": 2, "version_no": 1, "decided": {"hs6": null, "cn8": null, "taric10": null}, "status": {the row of §5},
 "top": {"contradiction_note": null, "extracted": null},
 "block1": {"original": "LED台灯 USB供电 / LED desk lamp, USB powered", "stop_word_check": "none found", "reason_is_stop_word": false,
            "wording_caption": null, "reason_line": null, "question": null, "description": "LED台灯 USB供电 / LED desk lamp, USB powered"},
 "block2": {"candidates": [{"code": "9405 21", "value": "9405.21", "description": "Luminaires … › Designed for use solely with LED light sources",
                             "label": "9405.21 Designed for use solely with LED light sources — 72%", "confidence": 72,
                             "rationale": "…", "reasoning_text": "… Cited ruling DEBTI… classifies under …, not 9405.21.",
                             "citation_notes": [{"reference": "…", "kind": "other_code", "ruling_hs6": "…"}], "history_only": false,
                             "precedent": {"reference": "…", "member_state": "DE", "code": "9405214000", "valid_from": "2025-01-01", "valid_to": "2028-01-01", "description": "…", "url": "…"} }],
            "preselected": "9405.21", "held_code": "", "other_preselected": false, "estimate_caption": "Confidence is a model estimate, not a calibrated probability."},
 "block3": {"votes": [{"chosen": true, "code": "9405.21", "countries": "IE, DE"}], "captions": ["2 of 5 agree with 9405.21"],
            "explanation": "Rulings too spread: model 9405 21 has 2 of 5 nearest rulings; … TARIC runs after your pick."},
 "block4": {"origin": "CN", "plan": {"form": null, "show_cn8_lines": true, "show_follow": true, "show_decided": false, "show_tariff": false, "caption": null},
            "cn8_lines": [{"code": "9405 21 40", "label": "Of plastics"}], "follow": "CN-8 and TARIC-10 follow when you accept this code.",
            "explain_a": null, "cn8_rows": null, "taric": null, "decided_line": null, "change_forms": [], "offered_levels": ["hs6"], "note_8_digits": null},
 "actions": {"accept_action": "decide_hs6", "accept_label": "Accept", "accept_reason": null, "ask_action": "ask_shipper", "ask_reason": null}}
```

- **status**: the row of §5 (with `activity`); `404` for an unknown or deleted line.
- **the clerk's pick** (feature 039, its contracts/api-additions.md §1): three optional query parameters, `hs6` (the
  HS-6 the clerk has selected or typed in block 2, at most 16 characters, may be empty), `level` (`cn8` or `taric10`,
  the open level of "Change the code at") and `picked` (the CN-8 or TARIC-10 picked in the open form, at most 16
  characters). `hs6` and `picked` are stripped of the white space around them, as §7's `decide` strips its `code`. With
  none of them, the answer is the default pick's below. With them, the page's own mapping (`ui/expand.render`) applies:
  `code` = the stripped `hs6`, else `pick.code`; `plan` = `view.block4_plan(store, line, status, code,
  change_level="CN-8" or "TARIC-10" for the level)`; the form opens on `view.preselect(store, line, status.kind,
  plan.form)[0]` (`preselected_cn8`, `preselected_taric10`), and its pick is the stripped `picked`, else that
  pre-selection. `status` is the row with `view.row_cells(..., selected=code)` when `hs6` is given; `block3`'s
  `votes` and `captions`, `block4` and `actions` follow `code`, the plan and the pick (`availability(..., code=code,
  form=plan.form, picked=pick, level=level, offered_levels=…)`); `block2` and `offered_levels` stay the default pick's;
  `taric.ezt_code` names the form's pick when the TARIC-10 form is open. `422` (FastAPI's own body) for another `level`
  and for a parameter over 16 characters as sent; a level the line does not offer is no refusal of the read: both
  actions are answered unavailable with `agent.decisions.LEVEL_NOT_OFFERED`. No code is checked here, nothing is
  written and no model is called.
- **decided** (feature 039, its contracts/api-additions.md §2): `{"hs6": store.decided_code(line)[0], "cn8":
  store.decided_cn8(line), "taric10": store.decided_taric10(line)}`, each in the store's own form and `null` while
  undecided; it says what is written and does not follow the pick. The row of §5 does not carry it.
- **top**: `line.current.contradiction_note`; `extracted` as `{"material", "part_name", "use"}` when any is set.
- **the default pick**, not returned as such: `pick` = `view.default_pick(store, line, status)` (data-model.md §7),
  the page's default pick for Accept: `code`, the pre-selected candidate or the held typed code; `form`, block 4's
  open form with no "Change the code at" level; `picked`, that form's pre-selection. Block 4 is planned on
  `pick.code` and the actions act on the three, as the page's blocks and buttons do.
- **block1**: `original` = `line.versions[0].display_text`; `stop_word_check` = `view.stop_word_result(line)`;
  `reason_is_stop_word` = `view.reason_is_stop_word(line)` (the page then shows the result once, as the reason);
  `wording_caption` = `view.wording_caption(line)`; `reason_line` = `view.reason_line(store, line)` for a red line,
  else null; `question` = `view.question(store, line, "en")`; `description` = `line.current.display_text`.
- **block2**: `view.hs6_rows(store, line)` with `label` = `view.candidate_label(row)` and `reasoning_text` =
  `view.reasoning_text(rationale, notes, value)`; `preselected`, `held_code` = `view.preselect(store, line, "a_change"
  if store.decided_code(line)[0] else "a_hs6", "hs6")`, where `preselected` is the candidate's value, or null when
  the pre-selection is "Other HS-6 code…" (`view.OTHER`, a typed code, held in `held_code`) or the line has no
  candidate (the page opens on "Other HS-6 code…" then too); `other_preselected` true in both null cases;
  `estimate_caption` = `view.ESTIMATE` (Principle III).
- **block3**: `votes` = `view.vote_lines(vote, preselected)` when the line has a vote; `captions` =
  `view.rulings_captions(line, preselected)`; `explanation` = `view.explain_a(store, line, "a_hs6")[1]` when the
  status kind is `a_hs6`, else null. The candidates' precedents are in block 2.
- **block4**: `plan` = `view.block4_plan(store, line, status, pick.code, change_level=None)` (data-model.md §7;
  its `caption` carries "Choose a candidate, or type the HS-6 code." or "No CN-8 line under {code}." where the page
  shows them), and what it switches on: `origin` = `store.shipment.taric_origin`; `cn8_lines` = `view.cn8_lines(store,
  line, code)` and `follow` = `view.FOLLOW` when the plan shows them; for `form` `"cn8"`: `explain_a` =
  `view.explain_a(store, line, "a_cn8")` (two strings) only when the status kind is `a_cn8`, else null (a decided
  line's form shows the change note instead, as the page does; feature 039), and `cn8_rows` = `view.cn8_rows(store,
  line)` with `preselected_cn8` = `view.preselect(store, line, kind, "cn8")[0]`; for `form` `"taric10"`: `taric`
  (below) with `preselected_taric10` = `view.preselect(store, line, kind, "taric10")[0]`; when the plan shows the
  decided line:
  `decided_line` = `view.explain_a(store, line, "a_change")[0]`, `change_forms` = `view.change_forms(store, line)`
  (`["CN-8", "TARIC-10"]` or fewer), `change_note` = `view.CHANGE_NOTE`, and, so that the client can offer the
  change forms without another call, `cn8_rows` when "CN-8" is offered and `taric` when the CN-8 is written, with
  the decided codes as their pre-selection; when the plan shows the tariff: `taric` for the decided codes with
  `duty_line` = `view.duty_line(taric_view, taric10)`. `offered_levels` = `agent.decisions.offered_levels(status.colour,
  status.kind, plan.form, change_forms)` (data-model.md §8), or `[]` while a job covers the line (both actions are
  refused then, below): none on a red line; `hs6` on every other line; `cn8` for
  the block-4 form `cn8` or, on a line of kind `a_change` only, "CN-8" in `change_forms`; `taric10` likewise for the
  form `taric10` and "TARIC-10" (so a kind-`b` line offers no `cn8` even when its HS-6 has several CN-8 lines).
  - `taric`: `{"snapshot_date", "origin", "rule", "suggestion": {"code", "confidence"} or null, "suggestion_error",
    "taric10", "explain_b": [two strings] or null, "rows": [{"code": "7318 15 58 10", "value": "7318155810",
    "description", "duty", "anti_dumping", "has_trade_defence", "suggested"}], "measures": {"{value}": {"duties":
    [...], "trade_defence": [...], "requirements": [...]}}, "requirements_text": {"{value}": "…"}, "eu_taric_url":
    {"{value}": "…"}, "ezt_url": "https://auskunft.ezt-online.de/ezto/Welcome.do", "ezt_code": "{value} {origin}",
    "duty_line": "Third-country duty {duty} · Requirements: {text}" or null, "caption": "TARIC snapshot {date} ·
    origin {XX}", "suggested_caption": "Suggested: a model estimate; it is never written without your confirmation."
    or null}`, from `agent.line_taric_view(store, kb, n)` and `view.subdivision_rows`, `view.explain_b`,
    `view.requirements_text`, `view.duty_line`, `view.tariff_caption`, `agent.taric_rules.eu_taric_url(code, origin,
    snapshot_date)`, each measure as `{"sid", "measure_type", "measure_type_label", "geo_area", "geo_area_name",
    "additional_code", "duty", "regulation_id", "regulation_ref"}` in the returned order (feature 004 FR-013: nothing
    added, dropped or altered);
  - `note_8_digits`: "TARIC not available" or "TARIC not loaded" when the line stops at 8 digits
    (`view.NOT_8_DIGITS`).
  - `cn8_precedent` (feature 039, its contracts/api-additions.md §3): the precedent object of block 2's candidates
    (`reference`, `member_state`, `code`, `valid_from`, `valid_to`, `description`, `url`) from
    `line.current.cn8.precedent` when the plan's form is `taric10` and the CN-8 has one, else `null`; the page shows it
    above the subdivision table (`ui/expand._taric_pick`).
- **actions**: `agent.decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason,
  code=pick.code, decided_hs6=store.decided_code(line)[0], form=pick.form, picked=pick.picked,
  decided_cn8=store.decided_cn8(line), decided_taric10=store.decided_taric10(line), has_taric_view=taric is not None,
  offered_levels=offered_levels)` (data-model.md §8): `accept_action`, `accept_label`, `accept_reason`, `ask_action`, `ask_reason`. The same rule
  the page's buttons read; the decision endpoints of §7 apply it to the request's own pick. While a job covers the
  line (`status.activity` set), both actions are reported unavailable with "a job is running on this line", as the
  endpoints refuse them.

## 7. Deciding

Every endpoint of this section first refuses a covered line (`409 {"detail": "a job is running on this line"}` while
`jobs.activity` covers or queues it), then computes `agent.decisions.availability(...)` for the row with the request
mapped onto the rule's inputs (data-model.md §8), refuses with `409 {"detail": "{accept_reason or ask_reason}"}` when
the rule disables the action, and only then calls the store; a store refusal (`LockedError`, `UnknownCodeError`,
`ValueError`, a Pydantic `ValidationError`) is `409 {"detail": "{its text}"}` and changes nothing.

**The mapping** from a request onto the rule, exactly what the page's buttons pass:

| Request | `code` | `form` | `picked` | `level`, `offered_levels` |
|---|---|---|---|---|
| `decision` with level `hs6` and a code | the request's code, stripped as the page's `selected_code` strips a typed one (`""` allowed, as the page's empty typed field) | `None` | `None` | `"hs6"`, the line's offered levels |
| `decision` with level `cn8` and a code | `store.decided_code(line)[0]` | `"cn8"` | the request's code | `"cn8"`, the line's offered levels |
| `decision` with level `taric10` and a code | `store.decided_code(line)[0]` | `"taric10"` | the request's code | `"taric10"`, the line's offered levels |
| `accept` (no pick) | the page's default pick, `view.default_pick(store, line, status)`: `code`, the pre-selected candidate (the top or the override's on a review line, the decided HS-6 when it is a candidate) or else the held typed code (a decided HS-6 the clerk typed; `""` when there is none) | the pick's `form`: block 4's open form with no "Change the code at" level (`"cn8"` for kind `a_cn8`, `"taric10"` for kind `b`, else `None`) | the pick's `picked`: that form's pre-selected CN-8 or subdivision | `None` |
| `ask-shipper` | the default pick's `code` | the request's level when given (`"taric10"` or `"cn8"`; `None` for `hs6`), else the default pick's `form` | the default pick's `picked` without a level, else `None` | the request's level, the line's offered levels |

The offered levels are `agent.decisions.offered_levels(...)` as §6 builds them; a level outside them is `409
{"detail": "the detail offers no {level} choice for this line"}` (the rule's `LEVEL_NOT_OFFERED`), for a decision and
for a request to ask the shipper alike.

**`POST /session/lines/{n}/decision`**

- Request: `{"level": "hs6" | "cn8" | "taric10", "code": "{code}"}`; an HS-6 as `####.##`, a CN-8 as eight digits, a
  TARIC-10 as ten digits (the store's own patterns).
- The rule's `accept_action` for the mapped pick: `decide_hs6` (`store.set_decision(n, Decision(route=accepted,
  decided_code=code))`, then the steps of `agent.decisions.steps_after_pick(store, line, "hs6")` queued: a
  `finer_codes` job, merged with a queued entry for the same line; an empty code is `409 {"detail": "type the HS-6
  code first, e.g. 8452.90"}` (`agent.decisions.EMPTY_CODE`) and a malformed one `409 {"detail": "'{code}' is not an
  HS-6 code; type it as 8452.90"}` (`agent.decisions.malformed_code`), the page's texts), `confirm_cn8`
  (`store.confirm_cn8(n, code)`, then the TARIC-only job when `steps_after_pick(..., "cn8")` says so),
  `confirm_taric10` (`store.confirm_taric10(n, code)`; no job), `accept_ready` when the code is the current one on a
  Ready line (`ui.actions.accept_ready(store, [n])`, as the page's Accept does; "the line is not ready to accept",
  `agent.decisions.NOT_READY`, when it confirmed nothing), or the refusal: a red line's `lock_reason` ("Locked: ICS2
  unacceptable term 'spare parts' — update the description and re-check"; also for a line with an open CN-8 question
  or a line sent to the shipper, which the store alone would take), "Accepted; pick another code to change it" on an
  Accepted line with its current code, "Pick a code first", or the level refusal above.
- Response: `200 {"line_no", "level", "code", "action": "{accept_action}", "chosen_how": "{decision.chosen_how}" or
  null, "job_id": "j{n}" or null, "job_state": "running" | "queued" | null, "status": {the row of §5}}`.

**`POST /session/lines/{n}/accept`** → the page's Accept with the line's default pick (the mapping above): on a Ready
line, a typed HS-6 included, `accept_ready` → `ui.actions.accept_ready(store, [n])`, `200 {"confirmed": 1, "action":
"accept_ready", "status": {the row}}`, or `409 {"detail": "the line is not ready to accept"}` when it confirmed
nothing; on a line at the CN-8 step (kind `a_cn8`) `confirm_cn8` with the pre-selected CN-8 (the suggestion, or the
first line) → `store.confirm_cn8` and the TARIC-only job when `steps_after_pick` says so, the decided HS-6 untouched
(a line decided at candidate 2 stays at candidate 2), `200 {"confirmed": 0, "action": "confirm_cn8", "job_id",
"job_state", "status"}`; on a line at the TARIC-10 step (kind `b`) `confirm_taric10` with the pre-selected
subdivision → `store.confirm_taric10`, `200 {"confirmed": 0, "action": "confirm_taric10", "status"}`; on a review
line `decide_hs6` with the pre-selected candidate → `store.set_decision` and the `finer_codes` job, `200
{"confirmed": 0, "action": "decide_hs6", "job_id", "job_state", "status": {the row}}`, as the page's Accept decides
it; on a review line with no candidate `409 {"detail": "type the HS-6 code first, e.g. 8452.90"}`, as the page
refuses its empty typed field; `409` with the rule's reason on a red or Accepted line; `409` while a job covers the
line.

**`POST /session/lines/accept-all`** → `ui.actions.accept_ready(store)`; `200 {"confirmed": {k}}`; `409 {"detail":
"Wait for the running check"}` (`view.WAIT`) while `jobs.is_checking(job)` (the page hides the button then).

**`POST /session/lines/{n}/ask-shipper`**

- Request: `{"level": "hs6" | "cn8" | "taric10"}` optional: the form the Ask is taken from, as the page's "Change the
  code at" control would open it; without it, the line's default pick's form.
- A level the line does not offer is `409 {"detail": "the detail offers no {level} choice for this line"}` (the
  rule's `LEVEL_NOT_OFFERED`, from `agent.decisions.offered_levels`). The rule's `ask_action`: `ask_for_taric` (the
  form `taric10` with a TARIC view: `store.ask_shipper_for_taric(n, view.taric_question(agent.line_taric_view(store,
  kb, n)))`; a `ValueError` is `409` with its text) or `ask_shipper` (`store.set_decision(n,
  Decision(route=ask_shipper))`); the refusals "The check failed: re-check the line first" (kind `c_failed`) and "This
  line asks the shipper already" (any other red line); `409` while a job covers the line.
- Response: `200 {"line_no", "route": "ask_shipper", "question": "{view.question(store, line, 'en')}", "status": {the
  row}}`.

## 8. Updating

**`POST /session/lines/{n}/recheck`**

- Request: `{"description": "{text}"}`; split with `view.split_description`, checked with `view.recheck_problem(zh,
  en)`: `400 {"detail": "Write the goods description first."}` or `400 {"detail": "Not re-checked: {problem}"}`, the
  page's texts.
- `409` while a job covers or queues the line.
- Slot free: `store.update_description(n, zh, en)` (a `ValueError` or `KeyError` is `400 {"detail": "Not re-checked:
  {reason}"}`, as the page prefixes a store refusal), then a `recheck` job; slot taken: `("recheck", n, zh, en)`
  queued, the edit stored when it starts.
- Response: `202 {"job_id", "state", "line_no": n}`.

**`POST /session/lines/{n}/reply`**

- Request: `{"text": "{the shipper's reply}"}`; empty after stripping: `400 {"detail": "write the shipper's reply"}`;
  over `MAX_REPLY_CHARS` (1,500): `400 {"detail": "a reply is at most 1500 characters"}`.
- `404` for an unknown line; `409 {"detail": "Wait for the running check"}` (`view.WAIT`) while the slot is taken (a
  reply is never queued, as the chat's input is disabled then); `409` while a job covers the line.
- `ref = store.register_reply(text)`, then `jobs.start(Job(kind="reply_line", message="", is_check=False, line_no=n,
  reply_ref=ref, new_line_nos=[n]), store, kb)`: the `reply_line` branch of `ui.jobs.run_job` only calls
  `agent.apply_reply_line(store, kb, n, ref)` and keeps its return as the job's note; it holds no logic of its own.
  The function calls the reply tool's plain function `tools.apply_shipper_reply.apply_reply` with the usage-recording
  client; no agent turn (clarification 3; research R-03).
- Response: `202 {"job_id", "state": "running", "line_no": n}`. The job's `note` is the function's summary ("Applied
  to line 3: version 2; contradiction: …"); the line's new version, its extracted fields and its contradiction note
  are read in the detail.

**`DELETE /session/lines/{n}`**

- `409 {"detail": "a job is running on this line"}` while `jobs.activity` covers the line (a running check covers
  every line; a queued entry for the line counts too); `404` for an unknown or already deleted line.
- `store.delete_line(n)` (data-model.md §4).
- Response: `200 {"line_no": n, "deleted_at": "{iso}"}`.

## 9. The shipment

| Endpoint | Request | Response | Notes |
|---|---|---|---|
| `GET /session/email?lang=en\|zh` | `lang`, default `en` | `200 {"lang", "subject", "body", "text", "line_nos": [...]}` from `shipper_email.draft(store, kb, lang)` | `422` for another `lang`; `404` with no shipment; an empty draft (no red line with a question) is returned as the template renders it |
| `GET /session/export.csv` | none | `200`, `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="{ascii}"; filename*=UTF-8''{encoded}` from `store.export_filename("csv")` (research R-17), the bytes of `view.export_csv(store)` | `409 {"detail": "Wait for the running check"}` (`view.WAIT`) while `jobs.is_checking`; `404` with no shipment |
| `GET /session/audit.csv` | none | `200`, `text/csv`, the same header form from `view.audit_filename(store)`, the bytes of `view.audit_csv(store)` | `404` with no shipment |

The file name header: `{ascii}` is the name with every non-ASCII character, every `"`, every `\` and every control
character (CR and LF included) replaced by `_`; `{encoded}` is the UTF-8 name percent-encoded (RFC 6266 and 5987), so
`cargolint_装箱单_20261211-0930.csv` downloads under its own name and nothing a client sends can break the header. The
body bytes equal the page's download.

## 10. Admin

| Endpoint | Request | Response | Wraps |
|---|---|---|---|
| `GET /session/rules` | the header | `200 {"threshold": 85, "hybrid": true, "source": "shipment" \| "session", "floor": 95}` (`floor`: feature 039, its contracts/api-additions.md §6; read-only) | `view.current_rules(store, session.threshold, session.hybrid)`; `floor` = `store.shipment.auto_accept_floor` while a shipment is open, else `get_settings().auto_accept_floor` |
| `PUT /session/rules` | `{"threshold": 60..99 (optional), "hybrid": true/false (optional)}` (a `floor` in the body is ignored) | `200 {"threshold", "hybrid", "source"}` | `store.set_threshold`, `store.set_hybrid` on an open shipment; the session's kept values always; `422` out of range (the model's bounds are `THRESHOLD_MIN`, `THRESHOLD_MAX`) |
| `GET /session/cost` | the header | `200 {"shipment": null or {"prompt_tokens", "completion_tokens", "total_tokens", "cost_usd", "cost_eur", "calls", "lines", "seconds"}, "session": {"total_tokens", "cost_usd", "cost_eur", "calls"}}` | `view.cost_view(store, session.session_usage)` |
| `GET /admin/data` | none | `200 {"rulings", "taric", "releases" (or null), "model": "{chat_model} via OpenRouter", "knowledge_base", "snapshot_caption", "freshness_warning" (or null), "fetch_failures": {...}}` | `view.rulings_statement`, `taric_statement`, `release_statement`, `kb_statement`, `snapshot_caption`, `freshness_warning`, `get_settings().chat_model`, `kb.fetch_failures` |
| `GET /admin/quality` | none | `200 {"rows": [{"Run", "CN-8 exact", "HS-6 top-3"}], "captions": [...], "empty": "No evaluation run yet." or null, "history": "Full history: tests/eval/cn8_eval_history.json and tests/eval/cn8_eval.md."}` | `view.quality_files(view.HISTORY, view.RESULTS)`, `view.quality_rows`, `view.quality_captions`, `view.NO_EVALUATION`, `view.QUALITY_HISTORY` |

## 11. What the API never does

- No route, gate, floor, lock, threshold or code check of its own, and no copy of a page rule or page text: the
    Accept and Ask rule is `agent.decisions.availability`, the offered levels are `agent.decisions.offered_levels`, the
  page's default pick is `ui.view.default_pick`, the steps after a pick are `agent.decisions.steps_after_pick`, the queue rules are `ui.jobs`', the origin rule is `agent.change_origin`, the
  texts are the view's, the decisions module's and the config's; no model or retrieval call outside a job; no import
  of Streamlit, of `agent.routing`, of a gate function, of the TARIC tool's name or of a Streamlit-bound module (the
  parsed import scan and the fresh-process import).
- Nothing sent to a shipper or customs; nothing persisted; no account.
- No secret in a response or a log line: the password and the key are read by name from the settings and their
  values scrubbed from everything the API writes; the session reference never in a path.

## 12. The chat (feature 040)

Added by feature 040; its contracts/api-chat.md holds the full shapes. The session's conversation and three routes,
under the conventions of §1, each with the session header. The chat's rules and texts are `agent/chat.py`'s and
`ui/conversation.py`'s, which the Streamlit page calls too: how a message is sorted, the history and the selected line
of a question, the cap of a question, the entries, the parts an entry shows, and every text. The API's one text of its
own here is "Queued: question, waiting for another session's turn" (§4).

| Endpoint | Request | Response | Wraps |
|---|---|---|---|
| `GET /session/chat` | the header | `200 {"compact", "welcome": {"segments"}, "quick_actions": [{"id", "label", "hint", "button"}], "statement": {"title", "segments"}, "entries": [...], "progress": null or {"job_id", "state", "label", "steps", "classified"}, "can_send", "reason": "Wait for the running check" or null}` | `conversation.compact_welcome`, `WELCOME`, `WELCOME_ASK`, `QUICK_ACTIONS`, `STATEMENT_TITLE`, `STATEMENT`, `latest_assistant`, `parts_of`, `progress_of`; `view.WAIT`; `Registry.job_label` for a question that waits |
| `POST /session/chat/message` | `{"text": "{message}"}` | a question: `202 {"kind": "question", "job_id", "state"}`; goods descriptions or a shipper's reply: `200 {"kind": "lines" \| "reply", "job_id": null, "state": null}` | `conversation.take_message(session.conversation, text, store)`, over `agent.chat.classify_message`, `agent.chat.selected_line_of` and `agent.config.MAX_QUESTION_CHARS`; a question's job through `Registry.start_or_queue(session, ("job", job))` |
| `POST /session/chat/terms` | the header | `200 {"kind": "terms"}` | `conversation.terms_entries(kb)` |

- **`GET /session/chat`**: `compact` is true once the shipment has lines; `welcome` is then the one plain segment "Ask
  about any line.", else the page's full sentence as segments (`{"style": "", "strong" or "em", "text"}`). `entries` is
  the conversation in order, oldest first, each through `conversation.parts_of(entry, store, kb, latest)`, read from
  the store as the request is answered. A clerk's entry: `{"role": "user", "text", "file" or null, "pasted" or null}`.
  An agent's entry: `{"role": "assistant", "kind", "latest", "label", "steps", "text", "notes", "error", "counts",
  "needs_you", "terms", "cards", "sources", "retrieval"}`, with `null` for every part it does not show; the latest
  record is the last assistant entry of any kind. `progress`: the session's running job as the chat shows it
  (`conversation.progress_of`, with `"classified": {"done", "of", "text"}` for a check), or a question that waits at
  the head of the queue for another session's turn (`"state": "queued"`), else `null`. `can_send` is `not
  session.slot_taken()`.
- **`POST /session/chat/message`**: a text that is empty or only white space fails the request model (`422`, nothing
  stored). `409 {"detail": "Wait for the running check"}` (`view.WAIT`) while the session's slot is taken: nothing is
  stored or sorted. Otherwise the message is sorted in code. A question over 1,500 characters (`MAX_QUESTION_CHARS`) is
  `400 {"detail": "a question is at most 1500 characters"}` (`conversation.QUESTION_TOO_LONG`), and nothing is stored.
  A question adds the clerk's entry and starts or queues its job. Goods descriptions and a shipper's reply start no job
  and call no model: the conversation gains the clerk's entry "[Goods descriptions pasted]" or "[Shipper reply
  pasted]", with the message's first 300 characters as its pasted text, and the pointer to Check shipment
  (`conversation.POINTERS`).
- **`POST /session/chat/terms`**: `409 {"detail": "Wait for the running check"}` while the session's slot is taken;
  otherwise the conversation gains "Which terms does customs reject?" and the terms answer, with no model call.
- **A question's job** (§4): `kind` `"question"`. Its history is the conversation's last six entries, the question's
  own entry included; its selected line is the one line number the question names, when the shipment holds that line.
  It holds the process-wide slot as a check does (§4): while another session's check or question runs, it waits at the
  head of its session's queue with `state` `"queued"` and the label "Queued: question, waiting for another session's
  turn", and `GET /session` lists it in `queue` with `"kind": "question"` and `"texts": null`. `text` is the agent's
  answer; `error` is "That did not finish: {error}" (`jobs.error_text`), also when its start fails, and a question
  whose start fails gets no record in the conversation. The question covers no line.
- **The conversation's entries that the other endpoints add**: `POST /session/checks/text`, when the typed check
  starts (at once or from the queue), the clerk's entry "[{n} description(s) added as line(s) {a}–{b}]" with the
  descriptions, one per line, as its pasted text. `POST /session/checks/file` and `POST /session/checks/sample`, when
  the request opens the shipment: the conversation is emptied, then holds the clerk's entry "Check the packing list for
  {reference}." with the file's name; a refused request (`400`, `409`) adds nothing. `POST /session/lines/{n}/reply`,
  the clerk's entry "[Shipper reply pasted for line {n}]" with the reply's text. The finishing step of a done job
  (§4), on any request of the session, the job's record; none for the steps after a decision.
