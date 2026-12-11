# Research: API Layer over the Check Flow

Phase 0 of [plan.md](plan.md). Each entry records a decision, its rationale and the alternatives, with the facts read
from the code on 2026-12-11 (`main` at b34ab55), the author's answers of 2026-12-11, the author's decisions on the
spec review of round 1 and the fixes of round 2 (both 2026-12-11).

## R-01: one session per client, the browser session's twin, carried in a header

**Decision**: the API keeps a session registry in the process; a session holds one line store on a plain dict
backend, the kept origin, threshold and hybrid switch, the session usage, one job slot with its queue, and its jobs.
The reference, 32 hex characters from `secrets.token_hex(16)`, travels in the `X-CargoLint-Session` header; the
session routes are `/session/...`, with no reference in any path.

**Rationale**: that is exactly what `st.session_state` holds for one browser tab today (`app.get_store` builds
`LineStore(backend=st.session_state["store_backend"], index=kb.index)`; `ui/upload.open_shipment` reads `threshold`,
`hybrid`, `origin_field` and adds the old usage to `session_usage`; `ui/runner.py` keeps `job` and `job_queue`;
`ui/admin._cost` sums `session_usage` with the shipment's). Keeping the same shape makes every page rule carry over
unchanged: the replacement question, "this session" cost, one job at a time. The header, not the path, because the
reference is the only key to a session when the gate is unset, and a path lands in uvicorn's access log and in any
later proxy log (the review of round 1, finding 16), which is the same reason the password is a header (R-06). The
constitution's "persistence beyond the Streamlit session, accounts and multi-user access" stay out of scope: the
process is the boundary (memory only, nothing written, a restart loses everything; no account, one opaque token, no
sharing or listing of sessions), which the author confirmed on 2026-12-11 with no idle expiry at stage 1; the plan's
Constitution Check records why that is neither persistence nor multi-user access and that anything beyond it needs an
amendment (finding 18).

**Alternatives**: shipments keyed by the store's own `Shipment.id`, with no session: then the replacement rule and the
session cost have no home, and a replaced shipment would need a new reference on the client's side. One global
shipment per process: two browser tabs of the React UI would fight over it; today they do not. The reference in the
path: simpler to read, logged everywhere. Turning the access log off instead: the proxy of stage 4 would log it anyway.

## R-02: job status by polling; no streaming at stage 1

**Decision**: `GET /session/jobs/{jid}` read once a second; no server-sent events, no WebSocket.

**Rationale**: the page reads `Job.events`, `done`, `error`, `elapsed` and the store every second
(`ui/main_page._live`, `st.fragment(run_every=1)`), which is all the API needs to return. A check has about six steps
over 20 to 45 s, so a one-second poll sees every step start and end. Streaming would add a long-lived connection to
keep alive through the stage 4 proxy, a second test harness and a reconnection story, for the same information.
`Job.events` is append-only and the job stays readable, so an SSE endpoint can be added later over the same record.

**Alternatives**: SSE for progress only (the line list would still be polled); a WebSocket for both (the React UI's
state would then depend on the connection). Both deferred to stage 2 if its UI asks for push updates.

## R-03: the reply endpoint calls the reply tool's plain function through `agent/`

**Decision**: `agent/agent.py: apply_reply_line(store, kb, line_no, reply_ref) -> str`, beside `recheck_line`: it
builds the usage-recording client as `recheck_line` does (`get_client(usage_sink=store.add_usage,
settings=get_settings())`), calls `tools.apply_shipper_reply.apply_reply(store.get_reply(reply_ref), line_no, None,
store, kb, client)`, raises `KeyError(f"line {line_no} not found")` when the tool reports `needs_line`, and returns
"Applied to line {n}: version {k}", with "; contradiction: {note}" when the reply contradicts the file. The API stores
the text with `store.register_reply` and starts `Job(kind="reply_line", message="", is_check=False, line_no=n,
reply_ref=ref, new_line_nos=[n])` through `jobs.start(...)`. The `reply_line` branch of `ui/jobs.py: run_job` only
calls `agent.apply_reply_line(store, kb, job.line_no, job.reply_ref)` and stores its return in `job.note`; it holds
no logic of its own. `running_label` and `finish_label` give the kind "Re-checking line {n} from the shipper's reply…
· {s} s" and "Line {n} updated from the shipper's reply · {s} s", and `ui/runner.py: activity` covers the job's
`line_no` as it covers a `recheck`; the two labels and the `activity` entry are registrations only.

**Rationale**: the author's answer of 2026-12-11 (clarification 3): the plain function, with any wrapper or job kind
in `agent/`, not in the API package; the registration lines in `ui/jobs.py` and `ui/runner.py` are the job
machinery's, as `recheck` was registered there by feature 005, and the author ruled that the branch holds no logic of
its own (the review of round 1, finding 5). The function does what Principle V prescribes for `apply_shipper_reply`;
no agent step, deterministic, one model call fewer than the chat's turn. `is_check` stays false: the CN-8 and TARIC
steps do not run, as today; a reply version never auto-decides (`needs_click` in `LineStore._recompute`). The page's
reply turn is untouched. `label_prefix` is not set: the kind has its own labels (finding 33).

**Alternatives**: the chat's agent turn (`run_turn` with `reply_ref`, the tool only and the completeness guard):
dropped by the author. Running the function in a thread the API owns: the job machinery would be duplicated in
`api/`, against the author's rule.

## R-04: delete a line as a soft delete in the store, and out of the agent's context

**Decision**: `Line.deleted_at: datetime | None`, `ChangeKind.line_deleted`, and `LineStore.delete_line(line_no)`:
the line stays in `shipment.lines`, gets its mark and one audit record (actor clerk, previous = its display text,
note "deleted by clerk"); `LineStore.lines` returns the live lines; `get_line` raises `KeyError` for a deleted line;
the loops in the store that must skip deleted lines read `self.lines` (data-model.md §4); and
`agent/prompts.build_context`, which reads `shipment.lines` directly for the "lines needing action" block and the
selected line (agent/prompts.py:124, 131, 137), skips lines with `deleted_at` (the review of round 1, finding 9), with
a test that a deleted line is absent from its output.

**Rationale**: the audit log is append-only (Principle V) and versions are kept; a mark keeps everything and adds one
record. `add_lines` numbers a new line `len(shipment.lines) + 1`, so a line that stays in the list keeps every number
unique without changing the numbering rule. Every reader of `store.lines` (the view, the tools' `select_lines`, the
agent's `_finalize`, `apply_taric_origin`, the email, `accept_ready`, the CN-8 and TARIC steps) skips deleted lines
with no change of its own; `export_rows` and `to_json_bytes` switch from `shipment.lines` to `self.lines`, and
`counts`, `set_threshold`, `recompute_routes` and `finalize_check` too. Without the context change, every later check
turn would still send a deleted line's text and state to the model while the counts in the same context skip it. A
deletion is refused while a job covers the line or an entry for it waits in the queue, so no worker and no queued
entry ever holds a deleted line.

**Alternatives**: removing the line from `shipment.lines` with only the audit record left: the numbering rule would
have to change to max + 1, and the records of a vanished line would point at nothing. Deferring to stage 2: the author
listed the deletion in stage 1's scope.

## R-05: the queue rules move into `ui/jobs.py`, Streamlit-free; the API runs them on its own values

**Decision**: the queue rules leave `ui/runner.py` (which imports Streamlit and reads `st.session_state` in every
helper) for `ui/jobs.py`, which imports no Streamlit, as pure functions over `(job, queue)` values: `activity(job,
queue, line_no)` and `fail_pending(store, job)` (moved; `ui/runner.py` keeps the names, pointing at them),
`error_text(job)` (from `_error_text`), `check_job_for_file(store, file_ref)` and `check_job_for_lines(line_nos)`
(the page's messages, from `start_check`), `add_typed_lines(store, texts) -> list[int]` (from `_add_and_check`; the
`source_ref` "typed line {n}" takes the new line's number, `len(shipment.lines) + 1`, which is what the page's
`len(store.lines) + 1` gives today and stays the line number once `lines` skips deleted lines; the review of round 2,
finding 19), `merge_finer_codes(queue, line_no, taric_only) -> list` (the merge of `queue_finer_codes`),
`start_entry(entry, store, kb) -> Job | str` (one queued entry started as `start_next` starts it: the lines added,
the edit stored, the job built and started through `start`; a refused edit returns "Line {n}: re-check not started:
{reason}"; it accepts the page's `("check", text)` with one string, the API's `("check", [texts])`, and the API's
prepared `("job", job)`, finding 5), and `is_checking(job)` (a running check job, from `ui/main_page._checking`).
`start` sets `job.started` as it starts the thread, so a job prepared at request time and started later (the API's
`("job", job)`, R-16) counts its elapsed time and its finish label from its start; the page builds and starts a job
in one call, so its labels do not change (the review of round 3, nit 8).
`ui/runner.py` keeps its public names, its session-state keys (`job`, `job_queue`, `job_messages`) and its behaviour,
delegating to these functions, so `tests/unit/test_runner.py` and `test_a_single_line_joins_the_open_shipment_or_waits_in_the_queue`
(which asserts the `("check", "Ceramic dinner plates")` entry) pass unchanged. The API's session holds `job` and
`queue` as plain values and runs the same functions; the finishing step (`fail_pending`, `error_text`, `start_entry`
for the next entry) runs on the next request for the session, as `runner.finish` runs on the script thread at the
next rerun.

**Rationale**: the author's decision of 2026-12-11 (the review of round 1, finding 6, decision 5A): move every rule
the API needs into Streamlit-free functions that both the page and the API call; no copy in `api/`. The jobs module
is the natural home: it already holds `Job`, `start`, `run_job` and the labels, and the harness's `JobRecorder`
patches `ui.jobs.start` on the module, which the API honours by calling `jobs.start(...)` through the module (finding
29). The two pure functions were importable already; the rest were bound to the session state.

**Alternatives**: refusing with 409 while a job runs (simpler, but a confirmation while another line's steps run is
allowed today and the React UI would lose it; the author chose the queue, clarification 2); a background finisher
thread (one more thread to test, and the page does without); a new module under `agent/` for the queue (the queue
is job plumbing, not a rule; `ui/jobs.py` is Streamlit-free and keeps the harness's patch point).

## R-06: the password gate, the documentation pages, the schema

**Decision**: when `get_settings().app_password` is set, a pure ASGI middleware, the outermost user middleware
(`api/auth.py: PasswordGate`), reads `X-CargoLint-Password` from every request on every path and compares it with
the moved `agent.config.password_matches(entered, expected)` (`hmac.compare_digest`, as `app.password_ok` compares
it); a missing or wrong header is 401 with the moved `agent.config.WRONG_PASSWORD` ("Wrong password."), answered
before routing and before the body is read, so an unknown path, a wrong method, `/docs`, a malformed body and a
chunked body over the limit are 401 too (a FastAPI dependency ran after routing and after the body was parsed: the
review of round 1 of the code, finding 4; FastAPI's body-limit middleware sits outside the user middlewares with
the app's `MAX_JSON_BYTES`, 1 MiB, so a request declaring more is 413 before the gate on every path, `checks/file`
included, since that route's own limit applies only after routing: the review of round 2 of the code, finding 2,
documented rather than moved); when unset there is no gate. The app is created with `docs_url=None`, `redoc_url=None` and
`openapi_url=None`, so FastAPI serves no Swagger UI, no ReDoc and no schema of its own; the API's one route `GET
/openapi.json`, behind the gate like every route, returns `app.openapi()` (the review of round 1, finding 17), with
`X-CargoLint-Password` declared as an `APIKeyHeader` security scheme (`auto_error=False`, an app-level dependency
that enforces nothing) so the frontend's builder learns the header from the schema (round 2 of the code, finding 3).

**The host** (the author's decision on feature PR #30, 2026-12-11; the review of round 1 of the code, finding 15,
point 4): Starlette's `TrustedHostMiddleware` with `allowed_hosts=["127.0.0.1", "localhost"]`, added last so it is
the outermost user middleware; a request with any other `Host`, with or without a port, is refused with Starlette's
own 400 (`Invalid host header`, no secret in it) before the gate, the scrub and routing. The API binds 127.0.0.1
(FR-036), but with the gate unset a page in the clerk's browser could reach it through DNS rebinding and start paid
checks; the host check closes that. Only those two hosts: the TestClient's default `testserver` is not allowed, so
the test clients carry the base URL `http://127.0.0.1:8000` (spec FR-037).

**Rationale**: feature 011's gate protects the demo; the API would otherwise be an open door beside it. A header, not
a query string, keeps the password out of URLs and access logs. The settings keep the value out of reprs
(`field(default="", repr=False)`), and the API never echoes it. The comparison and the text move out of `app.py` so
that the API copies neither (the review of round 2, finding 9). FastAPI's documentation pages are HTML with
JavaScript and CSS from a CDN, added outside the planned routers: CLAUDE.md forbids HTML and JavaScript until stage
2's amendment, and FR-002 wants every request behind the gate; the schema stays, as JSON, for the frontend's builder.
Item 34 replaces the gate with logins and roles.

**Alternatives**: no gate at stage 1 (the API is bound to 127.0.0.1, but the author's deployment plans would then need
to remember it); HTTP basic auth (the same secret in a different envelope; the header is simpler for the React UI);
leaving `/docs` on behind the gate (it would still serve HTML and JavaScript from the API).

## R-07: the packages and their versions

**Decision**: `fastapi==0.167.0`, `uvicorn==0.56.0`, `python-multipart==0.0.34` in `dependencies`; `httpx==0.29.0` in
the `dev` extra; `"api"` in `[tool.setuptools] packages`; `uv lock` run and `uv.lock` committed.

**Rationale**: FastAPI's `TestClient` needs httpx and file uploads need python-multipart (FastAPI's documentation,
"Testing" and "Request Files", read through Context7 on 2026-12-11); uvicorn serves it; FastAPI's `max_body_size`
bounds request bodies (R-17). The versions are PyPI's current releases on 2026-12-11 (`pip index versions`). The
project pins its application packages exactly (`streamlit==1.65.0`, `langchain==1.4.5`), so these are pinned too. The
run-time packages go into the main list because CI installs `.[dev]` and the QA workflows run `uv run --frozen`: one
install, one lock. `fastapi[standard]` is not used: it pulls jinja2, the CLI and the cloud CLI, none needed. httpx
0.28.1, uvicorn 0.54.0, python-multipart 0.0.32 and starlette 1.8.0 are already in `uv.lock` as transitive
dependencies (the review of round 1, finding 34), so the exact pins upgrade them for every package that uses them:
T002's `uv lock` and the full suite confirm the upgrade.

**Alternatives**: an `api` extra with the dev extra depending on it (`cargolint[api]`): two installs to explain for a
few megabytes saved; FastAPI's own `TestClient` requirement would still land in dev.

## R-08: offline tests with the page harness; the store and snapshot copies for the real-loader steps

**Decision**: `tests/api/conftest.py` builds the app with `create_app(kb=harness.make_kb(...))`, a `TestClient`, and
`harness.ModelGuard` for the fakes; stores from `harness.store_with(...)` are planted in a session through the
registry; jobs run in `ui.jobs.start`'s threads and are polled through the API with a 30 s deadline; a `joined_jobs`
fixture records every `Job` started through `ui.jobs.start` and joins its thread before the guard and the offline
guard's monkeypatches are undone (the review of round 1, finding 31); `JobRecorder` records jobs where the thread is
not the point, scoped with `monkeypatch.context()` where a test needs a real thread afterwards (R-18). For the steps
that need the real loader (the API's smoke start, the live smoke), the knowledge base is a one-time copy of
`C:\ai\CargoLint\store` into the worktree's `store/` and of `C:\ai\CargoLint\data\taric.jsonl` into the worktree's
`data/taric.jsonl`, read only (`cp`, not a junction), and building either is forbidden (the author's decision 4A on
finding 4, extended to the snapshot on finding 11 of round 2).

**Rationale**: the harness already drives every line state and the sample through the store's methods with the
recorded outputs (`tests/fixtures/recorded/`, the harness's `RECORDED` additions) and a scripted agent; the API tests
reuse it instead of recording anything new. The fake factories are module globals of `agent.llm`, so a job thread
sees them, and a thread that outlives its test would see the real factories come back, hence the join. The conftest's
offline guard keeps a forgotten fake from reaching OpenRouter. `STORE_DIR` is `ROOT / "store"` (agent/config.py:21)
and the worktree has none; `open_knowledge_base` raises `IndexMismatchError` without it, and the remedy it suggests
(`python -m rag.loader --demo`) embeds through OpenRouter, a paid run the author has not approved. `TARIC_SNAPSHOT` is
`data/taric.jsonl` (agent/config.py:81), git-ignored and absent from the worktree; without it `open_taric_store`
returns `None` and the API, `/health` and the smoke would run "TARIC not loaded", so the smoke would never exercise
the TARIC step the page runs. A junction would let the loader's log directory write into the main checkout, which the
plan forbids.

**Alternatives**: a mocked store behind the API (would not test the wraps); running the API in a subprocess with
real HTTP (slower, and the fakes would not reach it); a junction to the main checkout's store (writes into it); the
smoke without TARIC (stated as such; the author chose the copy).

## R-09: the knowledge-base load moves into `rag/loader.py`

**Decision**: `rag/loader.py: load_knowledge_base(settings, progress=None) -> KnowledgeBase` holds what
`app.load_kb` does today: the log line when both the release repository and the demo store settings are set,
`rag.refresh.fetch_releases` when `releases_needed(settings)` and a release repository is set, else
`rag.demo_store.fetch_demo_store` when `demo_store_needed`, then `open_knowledge_base(settings)` with
`fetch_failures` kept on the knowledge base; the two fetchers are reached through their modules at call time
(`rag.demo_store.fetch_demo_store`, `rag.refresh.fetch_releases`), not bound at import, so the existing patch of
`rag.demo_store.fetch_demo_store` in tests/ui/test_app_navigation.py (line 229) keeps guarding (the review of round
2, finding 18); `progress` is an optional callable that takes a message and returns a context manager
(`contextlib.nullcontext` by default), which `app.load_kb` passes as `st.spinner`, so the page shows the same two
spinners ("Downloading the knowledge base releases…", "Downloading the demo knowledge base…") under its cached call.
The API's lifespan calls the same function with no progress callback; `create_app(kb=...)` skips it for tests. An
`IndexMismatchError`, `DemoStoreError` or `RefreshError` stops the start-up with the same messages the page shows;
without `OPENROUTER_API_KEY` the embeddings client the loader builds raises with the key's name (rag/embeddings.py),
so the API does not start without the key, as the page stops before loading the knowledge base (the review of round
1, finding 7).

**Rationale**: the author's decision 5A: no copy of a Streamlit module's rule in `api/`; `app.load_kb` is
`st.cache_resource` with spinners around that sequence. Moving the sequence keeps the hosted-demo behaviour (features
011 and 013) identical for both. `tests/ui/test_app_navigation.py`, which counts the knowledge base openings and
patches `rag.loader.open_knowledge_base`, passes unchanged.

**Alternatives**: importing `app.load_kb` (it would import Streamlit and call `st.spinner` outside a script run);
loading lazily at the first request (the first client would wait minutes); a copy in `api/app.py` (the first plan;
against the decision).

## R-10: the shipment-opening function moves into `agent/`

**Decision**: `agent/agent.py: open_shipment(store, *, reference="", threshold, hybrid, origin, session_usage=None)
-> Shipment`: when a shipment is open, its usage is added to `session_usage` (when one is given); then
`store.new_shipment(reference=reference, threshold=threshold, hybrid=hybrid, hs6_override_min=OVERRIDE_MIN if
get_settings().hs6_override else None, auto_accept_floor=get_settings().auto_accept_floor)`; then
`store.set_taric_origin(origin)`, an invalid origin ignored so the shipment keeps CN, as the page does today.
`ui/upload.py: open_shipment(store, reference="")` becomes the thin wrapper: it pops `uploaded_file` from the session
state as before and calls the moved function with `int(st.session_state.get("threshold", DEFAULT_THRESHOLD))`,
`bool(st.session_state.get("hybrid", True))`, `st.session_state.get("origin_field") or "CN"` and
`st.session_state.setdefault("session_usage", Usage())`, reading `st` through the module as before. With it move
`SAMPLE_PATH`, `SAMPLE_REFERENCE`, `needs_confirmation(store)` and the file-name reference (`file_reference(name) =
Path(name).stem`, from `begin`) into `agent/agent.py`, and the replacement question and the wait text into
`ui/view.py` (`replace_question(name)`, `WAIT`); `ui/upload.py` and `ui/main_page.py` import them. The API's
`open_for_session` (named so that it does not read like a copy; finding 28) runs `agent.check_origin` (R-15) and
calls the moved function with the session's values, so a refused origin opens nothing, and the origin a shipment
opens with becomes the session's kept origin (finding 8).

**Rationale**: the author's answer of 2026-12-11 to the plan's question 2: one Streamlit-free function both callers
use, no copy in `api/`, no behaviour change, tests first. `agent/` keeps the dependency direction (`ui` → `agent`).
The page's open-shipment path is covered by tests that must pass unchanged: tests/ui/test_main_page.py
`test_load_the_sample_then_check_all_lines`, `test_check_a_single_line`,
`test_a_single_line_joins_the_open_shipment_or_waits_in_the_queue`, `test_a_new_file_on_an_open_shipment_asks_first`
(the replaced shipment's usage joins `session_usage`), `test_with_no_shipment_the_origin_is_kept_for_every_new_shipment`
(the kept origin through the upload tab and the chat's `_ensure_shipment`; it monkeypatches `upload.st`, so the
wrapper keeps reading `st.session_state` through the module), `test_a_new_shipment_takes_the_override_switch`,
`test_a_dropped_file_starts_nothing_until_check_all_lines`, `test_the_upload_tab_waits_while_any_job_runs`;
tests/ui/test_admin_page.py `test_rules_start_at_85_and_on_even_when_admin_opens_first` and `test_cost`;
tests/integration/test_upload_flow.py for the sample's shipment. The new function's own tests are
tests/unit/test_open_shipment.py.

**Alternatives**: a copy in `api/sessions.py` (the first plan; rejected by the author); a parameterised function left
in `ui/upload.py` (it would sit in a module that imports Streamlit, and the API would import `ui/upload.py` for it).

## R-11: the traceability script's app paths

**Decision**: `APP_PATHS` gains `"api/"`; the docstring, the messages, the unit test, docs/qa-platform.md and the
README's sentence follow.

**Rationale**: a pull request that changes the API changes the app, so it should name its spec pull request like one
that changes `ui/`. The check is CargoLint's own (`scripts/check_traceability.py`); the QA platform's anti-cheat list
lives in the platform and is not touched.

**Alternatives**: leaving `api/` out: API changes would pass as spec-only or untraced.

## R-12: line endings and the lock file

**Decision**: every new file is UTF-8 without a byte-order mark, LF; `pyproject.toml`, `README.md`, `docs/backlog.md`,
`docs/qa-platform.md`, `scripts/check_traceability.py`, `app.py`, the files under `agent/`, `rag/loader.py`, the files
under `ui/` and the test files are LF in this worktree (`git ls-files --eol`, 2026-12-11) and stay LF. `uv.lock` is
regenerated by `uv lock` (the tool writes LF).

**Rationale**: CLAUDE.md's line-ending rule; the repository stores LF.

## R-13: the live smoke and its cost guard on both model paths

**Decision**: `tests/live/test_api_smoke.py`, marked `live` (deselected by `addopts`) and `@pytest.mark.timeout(600)`
(the project's default of 120 s would kill it while it polls; the review of round 1, finding 22), run by hand with
`.venv/Scripts/python -m pytest -m live tests/live/test_api_smoke.py -s` once the offline suite is green and the
coordinator has said go. It first runs the free key checks (the key's expiry and the model's endpoints under the key,
as earlier paid runs did; the key only in the authorization header, never printed), reads the key's usage from
OpenRouter's key endpoint, installs a `CostGuard` (`tests/cost_guard.py`) and, in a `finally`, prints the shipment's
cost (`GET /session/cost`) and the key's usage difference against the cap, whatever happened. The guard covers both
paths a check spends through (the review of round 1, finding 2): installed through `agent.llm.set_client_factory` it
wraps the real structured client and adds each call's cost from its usage and the price table (`usage_from_tokens`),
raising `CostCapReached` before its next call once the shared total reaches the cap; installed through
`agent.llm.set_chat_model_factory` it returns the real chat model with a LangChain callback handler attached
(`callbacks=[guard]` on the model the factory returns, so that `bind_tools` keeps it) whose `raise_error` is `True`
(LangChain's callback manager logs and swallows a callback's exception unless the handler sets that flag; the review
of round 2, finding 7), whose `on_llm_end` adds each call's cost from `usage_metadata`, and whose `on_llm_start`
raises `CostCapReached` once the shared total reaches the cap. A raise fails the line through the tools' per-line
isolation and stops the agent loop, so the job ends with nothing more spent. The guard refuses the next call, so the
final spend can pass the cap by at most one call's cost, about a tenth of a cent on a single-line check (its calls
cost about $0.002 each); the $0.03 cap leaves that margin over the $0.0156 estimate. The embedding calls
(`OpenRouterEmbeddings`, created once in `open_knowledge_base`) go through neither factory: they are named as the
uncovered remainder, one request per check for the line's queries, well under a tenth of a cent, and are counted in
the reported cost through the key's usage difference. `tests/unit/test_cost_guard.py` shows both paths stopping at the
cap with fakes: `FakeRawClient` reports a fixed 120 input and 30 output tokens per call, so the test sets a tiny cap
from the price table such that two calls pass and the third is refused through the structured path; a scripted chat
model with a `usage_metadata` of known size is refused on the next call through the chat path; the total is shared.

**The cap and the estimate**: the author's decision 2B on finding 2: a hard cap of $0.03, twice the measured cost of
a single-line check through `run_turn` on 2026-12-08: 21 s, 9 model calls, $0.0156 (the agent's own steps, one per
tool call plus the final answer, each carrying the system prompt and the context, are the larger share). The first
estimate of $0.003 to $0.01 counted the tools' structured calls only. T051's request to the coordinator carries the
command, this estimate and the cap. The smoke runs with the TARIC snapshot copied beside the store (R-08), so the
TARIC step runs as it does on the page.

**Rationale**: the author's approval of 2026-12-11 with a hard cap enforced by code; the first guard covered only
`get_client` and would have let the agent's `ChatOpenAI` calls run on after a trip, and a callback without
`raise_error` would not stop a call. The guard is test code: no product code reads a cap.

**Alternatives**: a cap in the product's client (a setting every caller would carry; not asked for); reading the
key's usage only, with no stop mid-run (the author asked for a stop by code); a guard on the tools' client only (the
first plan; it misses the agent loop).

## R-14: the Accept and Ask shipper rule moves into `agent/decisions.py`

**Decision**: `agent/decisions.py: availability(colour, kind, accepted, lock_reason, *, code, decided_hs6, form,
picked, decided_cn8, decided_taric10, has_taric_view, level=None, offered_levels=()) -> Availability`
(data-model.md §8), the one rule of `ui/expand._accept` and `_ask`, written exactly as the page has it: a red line's
Accept is locked with the row's lock reason; `code != decided_hs6` decides the HS-6, an empty typed code included,
which the page's `_decide_hs6` then refuses with "type the HS-6 code first, e.g. 8452.90" (the review of round 2,
finding 2: `test_other_hs6_code` clicks Accept with `""` and expects "Not confirmed: "); a CN-8 pick that is not the
decided CN-8 confirms it, a TARIC-10 pick that is not the decided TARIC-10 confirms it; a decided line with no new
pick accepts the line as it is when it is Ready and is refused with "Accepted; pick another code to change it" when
it is Accepted; otherwise "Pick a code first"; Ask shipper is refused on a failed check ("The check failed: re-check
the line first") and on a red line ("This line asks the shipper already"), and in the TARIC-10 form with a view it
asks for the subdivision. The requested `level`, when given, must be among `offered_levels`, else both actions are
refused with `LEVEL_NOT_OFFERED` ("the detail offers no {level} choice for this line"), a check only the API reaches,
since the page shows only offered levels (the review of round 2, finding 12); the levels come from
`offered_levels(colour, kind, form, change_forms) -> tuple[str, ...]` beside the rule: none on a red line, `hs6` on
every other line (block 2), `cn8` when block 4's form is `cn8` or, on a line of kind `a_change` only, when "Change
the code at" offers "CN-8", `taric10` likewise for the TARIC-10 form and "TARIC-10" (`view.change_forms` returns
forms for any line with a decided HS-6, a kind-`b` line included, where the page shows no CN-8 form, so the kind
gates it; the review of round 3, finding 4). The page offers its levels through its widgets and does not call the
function; the detail and the decision and ask-shipper endpoints do. The decision texts move with the rule:
`EMPTY_CODE`, `malformed_code(code)` ("'{code}'
is not an HS-6 code; type it as 8452.90"), `NOT_READY` ("the line is not ready to accept"). `ui/expand._accept` and
`_ask` compute the availability from the row and bind the page's lambdas to `accept_action` and `ask_action`, showing
its reasons as the buttons' help; the API's decision, accept and ask-shipper endpoints map the request onto the
rule's inputs (contracts/api.md §7: at the HS-6 the code is the request's with no form; at the CN-8 and the TARIC-10
the code is the decided HS-6, the form is the level and `picked` is the request's code; `accept` and `ask-shipper`
pass the page's default pick from `ui/view.py: default_pick(store, line, status)`, the pre-selected candidate or the
held typed code, block 4's open form with no "Change the code at" level and that form's pre-selected pick, so a
review line's Accept decides its pre-selected candidate, a Ready line with a typed HS-6 is accepted, a line at the
CN-8 or the TARIC-10 step has its pre-selected CN-8 or subdivision confirmed with its decided HS-6 untouched, and a
review line with no candidate is refused with the typing text, as the page's Accept does; the review of round 3,
finding 1, and R-15 for the helper's home) and refuse what it refuses, with its reason, before calling the store. `next_step(store, line)` moves from `ui/view.py` into
`agent/decisions.py` (the view keeps the name by import, so `tests/unit/test_view.py::test_next_step` and
`line_status` are untouched), and `steps_after_pick(store, line, level)` sits beside it (R-15; the review of round
2, finding 15).

**Rationale**: the author's decision 3A on finding 3. The store enforces only part of the page's lock:
`set_decision(accepted)` raises `LockedError` only when the flag is not ok, so it takes an HS-6 decision on the red
rows 6 and 7 of `view.line_status` (an open CN-8 question, a line sent to the shipper: harness states
`cn8_question`, `sent`, `taric_question`); `confirm_cn8` closes a CN-8 question by design; `set_decision(ask_shipper)`
takes a failed or red line; `confirm_cn8` would also take a CN-8 on a kind-`b` line, where the page offers no CN-8
form. The page disables those buttons; an API that let a client decide codes on lines the page locks would differ
from the product, and an API that held the rule itself would break FR-027. One function in `agent/`, on plain values
so that `agent/` imports nothing from `ui/`, keeps the rule in one place for both. The contract's earlier "display
only" sentence was wrong and is gone; "This is the current code" was never the page's refusal and is gone too: the
current code on a Ready line accepts the line, as the page's Accept does.

**Alternatives**: the API reading `view.line_status` and re-implementing the page's branches (a copy, against decision
5A); refusing nothing beyond the store (clients could decide codes the page locks); disabling Accept on an empty code
(a page change that fails `test_other_hs6_code`); `accept` on `view.preselect` alone (round 2's version: a typed HS-6
came back as the `OTHER` sentinel, an `a_cn8` or `b` line was re-decided at the top candidate, and no form was
passed, so the page's Accept was not reproduced; the review of round 3, finding 1); the offered levels derived in the
API from `change_forms` (offers a CN-8 on a kind-`b` line; the review of round 3, finding 4).

## R-15: the Streamlit-free refactor first; the origin rule, the view helpers and the moved texts

**Decision**: the plan's refactor table: every rule, helper and page text the API needs that lives in a
Streamlit-bound module moves first, in its own commits, into a Streamlit-free function or constant the page and the
API both call; the API imports `ui.jobs`, `ui.view`, `ui.shipper_email` and `ui.actions` only from `ui/`, never
`ui.runner`, `ui.upload`, `ui.expand`, `ui.main_page`, `ui.admin`, `ui.chat`, `ui.replies`, `ui.table`, `ui.theme` or
`app`. Besides R-03, R-05, R-06, R-09, R-10 and R-14: `agent/agent.py: change_origin(store, kb, value, kept) ->
OriginChange(kept, message, error)` (from `ui/main_page._origin_changed`: with a shipment, `apply_taric_origin` and
the shipment's origin becomes the kept value; without one, `check_origin` and the value becomes the kept value; an
error leaves the kept value and carries the reason) and `check_origin(value) -> str` (the store's pattern and message,
"the origin must be two letters, such as CN or US, not {value!r}", shared by `change_origin` and the API's
`open_for_session`, which needs it before any shipment exists); `agent/decisions.py: steps_after_pick(store, line,
level)` (from `_decide_hs6` and `_confirm_cn8`: `("finer_codes", False)` after an HS-6, `("finer_codes", True)` after
a CN-8 when `next_step` is the TARIC step, else `None`; a rule, so under `agent/` as decision 5A prefers, with
`next_step` moved beside it); `ui/view.py: block4_plan(store, line, status, code, change_level=None) -> Block4Plan`
(from `_block4`, `_decided` and `_tariff`: which form opens, whether the CN-8 lines, the follow caption, the decided
line or the tariff box show, and a `caption`: `CHOOSE_CAPTION` "Choose a candidate, or type the HS-6 code." for an
empty code and `no_cn8_caption(code)` "No CN-8 line under {code}." when the CN-8 lines are empty; `change_level` is
the page's segmented control value, `None` for the API, since the page skips the tariff box at the TARIC-10 level;
the review of round 2, finding 3), `default_pick(store, line, status) -> DefaultPick(code, form, picked)` (the
page's default pick for Accept, from `ui/expand._block2`'s opening choice and `_block4`'s plan: `code` is
`preselect(store, line, kind, "hs6")`'s value when it is one of `hs6_rows`' candidates, else the held typed code,
`""` when none, with kind `"a_change"` when `store.decided_code(line)[0]` is set and `"a_hs6"` otherwise; `form` is
`block4_plan(store, line, status, code, change_level=None).form`; `picked` is `preselect(store, line, status.kind,
form)[0]` for that form, `None` without one; it lives in `ui/view.py` and not in `agent/decisions.py` because it
composes three view helpers, `preselect`, `hs6_rows` and `block4_plan`, and `agent/` imports nothing from `ui/`, as
the author's ruling on round 3's finding 1 allows; `_block2` opens its radio on `code`, or on "Other HS-6 code…"
with the typed field holding `code` when it is not a candidate and starting empty when it is, and `_block4` takes
`picked` as the default of the plan's own form), `duty_line(taric_view, taric10)` ("Third-country duty {duty} · Requirements: {text}"), `tariff_caption(taric_view)` ("TARIC snapshot {date} · origin {XX}"), `ESTIMATE` and `FOLLOW` (from
`ui/expand.py`), `recheck_problem(zh, en)` ("Write the goods description first." when both parts are empty, "Not
re-checked: {problem}" for a problem, `None` when the edit can go; from `ui/expand.description`), `cost_view(store,
session_usage)`, `current_rules(store, kept_threshold, kept_hybrid)`, `audit_filename(store)`,
`quality_files(history_path, results_path)` with the defaults `HISTORY` and `RESULTS` (from `ui/admin.py`;
`ui/admin.py` keeps its own `HISTORY` and `RESULTS` names bound from the view's and passes them at call time, so
`test_quality`'s monkeypatch of `admin.HISTORY` and `admin.RESULTS` still reaches the read; the review of round 2,
finding 4), `NO_EVALUATION` and `QUALITY_HISTORY` (the two Admin texts), `WAIT` and `replace_question(name)` (from
`ui/upload.py` and `ui/main_page.py`), `origin_not_changed(error)` ("Origin not changed: {error}", from
`ui/main_page.py`). The static test parses imports with `ast`, resolves relative imports against the file's package
before matching (`from .app import create_app` in `api/__main__.py` is `api.app`, not `app`; the review of round 2,
finding 16), has a self-test on a planted file, and a fresh-process import asserts `"streamlit" not in sys.modules`.

**Rationale**: the author's decision 5A on finding 6: the first plan imported `ui.runner` and `ui.upload`, which
import Streamlit at module level, and re-implemented private page functions while claiming "nothing else is
mirrored"; round 2's finding 9 found the page texts the contract returns still in Streamlit modules. Display helpers
and texts go to `ui/view.py`, the Streamlit-free view the page already renders from; rules go to `agent/`. The page
tests that pin each rule are named in the plan's table and pass unchanged; the suite passes unchanged at the end of
the phase before any `api/` code uses the moved functions.

**Alternatives**: narrowing FR-027 to direct imports and importing Streamlit through `ui/runner.py` (the review's
first option; the author chose the move); copying the rules or the texts into `api/` (against the decision);
`steps_after_pick` in `ui/view.py` (a rule, so `agent/`; nothing in the page changes either way); `default_pick` in
`agent/decisions.py` (it would import the view: a view helper stays in the view).

## R-16: at most one check job per process; the waiting states, the hand-over and the lock order

**Decision**: the registry keeps one check slot for the process (`check_running`, the session that holds the slot;
`check_job`, its running job, or the `RESERVED` marker while the slot is claimed or handed over and the job not
recorded yet; `check_waiting`, the sessions in line, first come first): a `check` job starts only in the session
that holds the slot; otherwise its entry waits at the head of its session's queue in the queued state, labelled
"Queued: check, waiting for another session's check", and starts when the slot is handed to its session, in the
order the sessions asked. A typed-line check waits as `("check", [texts])`. A file or sample check that must wait is
opened (the replacement applied, the usage joined), registered and prepared at request time with
`jobs.check_job_for_file`, and waits as `("job", job)` at the head of the queue, so the request's effects on the
store happen at once and only the agent turn waits (the review of round 2, finding 6a); `jobs.start` sets the job's
`started` as it starts the thread, so a prepared job's elapsed time and finish label count from its start, not from
the request (the review of round 3, nit 8; the page builds and starts a job in one call, so nothing changes for it).
The session's slot counts as taken while an entry waits at its head (6c), so while a session's check waits nothing
else of that session starts: a re-check or the steps after a decision queue behind it in order, a reply or another
file check is refused (6b). `DELETE /session` removes a waiting session from `check_waiting`; a deleted session whose
check runs lets that job end on its own, and the slot is handed on by the next request through the registry's own
references to the session and the job (6d); its queued entries never start (the route empties the queue, and the
finishing step starts nothing for a deleted session: the review of round 1 of the code, finding 3).

**The lock order** (the review of round 3, finding 2): exactly one nesting order, a session lock and then the
registry lock, never the reverse; the registry lock may be taken alone; session locks are never nested; no path
takes the registry lock first, so no cycle exists. **Claiming**: a request, or a session's finishing step, that is
about to start a check entry at the head of its queue holds its own session lock and takes the registry lock: if
`check_running` is `None`, it sets `check_running` to its session and `check_job` to `RESERVED`, releases the
registry lock, starts the entry through `jobs.start_entry`, and records the job in `check_job` under the registry
lock again; if the start raises (a thread that cannot start, a store error), the entry is dropped, its job marked
`failed` with the error text and, in a `finally`, the reservation handed on as step 3 does, so no later check waits
for ever (the review of round 4, finding 6); otherwise it appends its session to `check_waiting` (if absent) and
leaves the entry at the head, queued; a session that holds the reservation handed to it (`check_running` is that
session and `check_job` is `RESERVED`) takes it, so its own request between step 3 and step 4 starts the check and
never joins the line behind itself (the review of round 1 of the code, finding 8). A session whose own check is done but not handed over yet (`check_running` is that session) joins the line
like any other, so the order stays first come. **Handing over**, on every request, before the request takes its own
session lock, in four steps: (1) registry lock alone: read `check_running` S and `check_job` J; stop unless J is a
job whose `done` is set; (2) S's lock: S's finishing step if not finished (clearing `job` makes it idempotent; a
deleted S starts none of its queued entries and only passes the slot on); (3)
registry lock alone: if `check_job` is still J, pop the first waiting session W and set `check_running` to W and
`check_job` to `RESERVED`, or, with no one waiting, clear both; if `check_job` is not J any more, another request
did this step: stop; (4) W's lock: if W's head entry is a check that has not started, start it through
`jobs.start_entry` and record its job in `check_job` under the registry lock (nested in W's lock, the allowed
order), a start that raises handled as in the claim; if W was deleted or has no check at its head, hand the reservation on under the registry lock as step 3
does (the next waiting session takes it, or the slot is cleared) and repeat this step for that session. The slot is
therefore never free while a session waits: a third session's check request that arrives between step 3 and step 4
finds `check_running` set and joins the line; two requests racing on the finishing step give one finish and one
hand-over, since only the one that still sees J does step 3. The tests: two sessions' checks started at once never
overlap and each lands in its own store (spec SC-012); the waiting file check; a third session's check request
between the hand-over and the start queues and does not start (the registry exposes the hand-over step and the start
step so that the test runs them one at a time); a session whose own next entry is another check joins the end of
the line; the two deletes; the race; a start failure (`jobs.start_entry` raising once, in a claim and in the
hand-over) releasing the slot so that the next waiting check starts (the prepared job's elapsed time is T006's, with
the real `jobs.start`; under `JobRecorder` nothing sets `started`, the review of round 4, finding 1).

**Rationale**: the author's decision 1A on finding 1. A `check` job is an agent turn: `run_turn` calls
`set_context(ctx)` (agent/agent.py:138), and the tool context is a process global (tools/common.py:57) that all seven
tool wrappers read through `get_context()`; when session B's check starts while session A's turn runs, A's remaining
tool calls act on B's store and file references. Re-checks, the steps after a decision and `apply_reply_line` pass the
store explicitly and are safe. The same latent race exists on a Streamlit server with two busy browser sessions;
backlog item 36 makes the context per run, tests first, before item 5's public demo, and removes this slot. Round
2's protocol cleared the slot in step 3 and started the waiting check in step 4, so a third session could claim the
empty slot in between and two agent turns would run; and it forbade the registry lock under a session lock, which
left a request no atomic way to claim the slot or join the line and no place to record the started job. Handing
the slot over keeps it held across the two steps, and one nesting order gives the claim a lock to run under.

**Alternatives**: making the context per run in `tools/` and `agent/` now (the root fix; the author put it in the
backlog as item 36); letting checks run concurrently (wrong lines checked, codes written into the other client's
shipment); refusing a file check with 409 while another session's check runs (a client would have to retry blindly;
the prepared job keeps the request's effects and waits); one global lock around every request (serialises every
read of every session behind a 40 s check); building the prepared job at its start instead of setting `started`
there (the queued job's reference and view exist from the request on, so the job object must too).

## R-17: the request body limits and the download header

**Decision**: FastAPI's `max_body_size` bounds the request bodies: `MAX_JSON_BYTES` on the app (`FastAPI(...,
max_body_size=MAX_JSON_BYTES)`) and `MAX_FILE_BYTES + MULTIPART_ALLOWANCE_BYTES` on the `checks/file` route
(`checks/sample` takes a small JSON body and stays under the app's limit; the review of round 3, nit 5); FastAPI
counts the bytes it reads, with or without `Content-Length`, stops reading past the
limit and answers 413 (FastAPI's documentation, "Request Body Limits", read through Context7 on 2026-12-11: the limit
applies to the whole body, files, form fields and multipart framing included; set on the app, a router or a path
operation; the more specific limit wins). T024 confirms the parameter in the pinned 0.167.0 (`inspect.signature` of
`FastAPI.__init__` and of `APIRouter.api_route`); if it is missing, an ASGI `receive` wrapper that counts the bytes is
the fallback. The two allowances are named constants in `agent/config.py` (`MULTIPART_ALLOWANCE_BYTES` 65,536,
`MAX_JSON_BYTES` 1,048,576). The downloads send `Content-Disposition: attachment; filename="{ascii}";
filename*=UTF-8''{percent-encoded}` (RFC 6266 and 5987, as Starlette's `FileResponse` does), the ASCII fallback
replacing every non-ASCII character, `"`, `\`, CR and LF with `_` (the review of round 2, finding 17); the body bytes
equal the page's download.

**Rationale**: the reviews of round 1 (findings 11 and 12) and round 2 (finding 8). The page's uploads are capped
before they reach the app by `[server] maxUploadSize = 20` in `.streamlit/config.toml`; a `Content-Length`
middleware would let a chunked request without the header through, and FastAPI parses a multipart body into a spooled
file before the route runs, so only a limit counted as the body is read bounds what is received. The shipment
reference is the uploaded file's stem, `export_filename` only replaces spaces and slashes, and Starlette encodes
header values as latin-1, so a Chinese file name, common for this user's shippers, would raise, and a quote, a
backslash or a line break from a programmatic client would break the header.

**Alternatives**: a `Content-Length` middleware (the first plan; passes chunked bodies); a reverse proxy's limit
(stage 4; the API must hold on its own at stage 1); an ASCII-only file name (the page's download keeps the name).

## R-18: the end-to-end baseline is the page itself, run with the scripted agent and compared on 12 lines

**Decision**: `tests/api/test_e2e_sample.py` builds the Streamlit baseline through the page's own controls inside a
`monkeypatch.context()` that scopes a `JobRecorder` to this part: `harness.app(store, kb)` run, "Load sample invoice"
(`sample`) and "Check all lines" (`check_all`) clicked, then the recorded job run with
`jobs.run_job(recorder.jobs[-1], store, kb)` directly inside `harness.ModelGuard(script=harness.sample_script("f1"))`
and marked done. Outside that context the API run uses the real `jobs.start` with `joined_jobs` under its own
`ModelGuard` with the same script and recorded outputs. The test asserts that both stores hold 12 lines, then
compares each line's route, badge, status text and the counts, and asserts both shipments carry the same `threshold`,
`hybrid_search`, `hs6_override_min`, `auto_accept_floor` and `taric_origin`; the calls comparison is dropped.

**Rationale**: the review of round 1, finding 10, and round 2's must-fix finding 1. `harness.sample_store` opens its
shipment with `new_shipment(reference, threshold=85)`, not through `upload.open_shipment`: no precedent override, the
floor and the origin not from the session; routes agree today only because the harness's two rulings give the
override nothing to do, and an environment setting would make the two shipments differ. `JobRecorder.run` wraps the
job in its own `ModelGuard()` with no script (tests/ui/harness.py:412-420), which replaces the outer scripted model,
so the agent would never call `parse_packing_list` and the page's store would end empty; `JobRecorder.install` left
in place would record the API's job too and mark it done without running; and without a line-count assertion two
empty stores would compare equal. Each scripted model has one cursor, so each run needs its own guard.

**Alternatives**: `sample_store` with the settings asserted equal (the review's second option; weaker than the page);
`JobRecorder.run` (no script; the file is never parsed).

## R-19: the file-name reference reaches the agent unfenced; the API sends the page's message

**Decision**: at stage 1 the API sends the same check message as the page ("Check the packing list for
{reference}.", built by `ui/jobs.check_job_for_file`) and the same context (`agent/prompts.build_context`, "CONTEXT for
shipment {reference}"); FR-028 names the gap; backlog item 37 fences the reference in `agent/` for both paths, with
its own evaluation, which is paid and needs the author's approval and an estimate, since it changes the prompt. T044
runs a hostile file name through `checks/file`.

**Rationale**: the author's decision 7B on finding 13: one path, one behaviour, and a prompt change goes through its
own evaluation rather than into this feature.

**Alternatives**: an API-only message without the reference (two behaviours for one check); fencing in `agent/` here
(a prompt change without its evaluation).

## R-20: the two secret values are scrubbed from every response body and every log record

**Decision**: `api/app.py: scrub(text) -> str` replaces the values of `OPENROUTER_API_KEY` and
`CARGOLINT_APP_PASSWORD`, read by name from `get_settings()` at call time and skipped when empty, with `[redacted]`.
It runs in two places only: a pure ASGI response middleware (`api/app.py: ScrubBody`) that buffers each response's
body (the API streams nothing; the largest body is a 200-line CSV), replaces each value in its raw UTF-8 form, in
its JSON-escaped form (`json.dumps(value)[1:-1]`, for a value holding `"`, `\` or a control character) and in its
CSV-quoted form (each `"` doubled, as the `csv` module writes a quoted field) and in its percent-encoded form
(`urllib.parse.quote(value, safe="")`, as `filename*=` carries a name) where those differ from the raw form, scrubs
the response headers the same way but `Content-Type` and `Content-Length`, which carry no client data (a password
such as `json` must not break them), with the percent-encoded `%5Bredacted%5D` inside `filename*` so the ext-value
stays valid under RFC 8187 (the download's file name carries the client's reference; round 2 of the code, finding
4), sets `Content-Length`
to the new length where the response declared one (a 204 keeps none, RFC 9110 §8.6) and sends the body on, JSON,
CSV and FastAPI's own error bodies alike; and a
log record factory, `api/app.py: install_log_scrub()` and `remove_log_scrub()`: installed once per process in the
app's lifespan start-up with `logging.setLogRecordFactory`, wrapping the factory found there and keeping it in a
module-level reference, idempotent (a factory that is already the scrub wrapper is never wrapped again), and removed
at the lifespan's shutdown, which restores the original factory (a `TestClient` used as a context manager runs both,
so every test that installs it removes it, and T020's `client` fixture asserts the original is back); the wrapper
formats each record's message first (`record.getMessage()`; a format that fails is rendered as the format string
with its arguments' repr, so a value inside an argument is still seen and the record flattened, where logging's
`handleError` would otherwise print the arguments to stderr: round 2 of the code, finding 1), scrubs the result in
the same forms and, when a value was found, scrubs the message and the string arguments in place with their number kept, and flattens the record to
the scrubbed text with `record.args = ()` only when a value remains inside a non-string argument (a clean record is
left as it is; uvicorn's access formatter unpacks five arguments of its own records, so a flattened access record
raised a format error and was lost: the review of round 1 of the code, finding 7), so an argument that is an
exception object, or any `%` placeholder, is rendered before the scrub and no format error can arise, and, for a
record with `exc_info`, sets `exc_text` to the
scrubbed traceback and clears `exc_info`, so no handler, the root's, uvicorn's or a test's, ever sees a value. No
route scrubs on its own. `ui/jobs.py`, the tools and the store are not changed by the scrub:
`jobs.start` keeps writing `str(exc)[:160]` into `job.error`, the tools keep writing `error_reason`, and the scrub
happens on the way out.

**Rationale**: the review of round 2, finding 10, and the author's choice: the API's plumbing, not a page change; and
the review of round 3, finding 3: exception texts reach the store too, as the per-line `error_reason`
(tools/check_description.py:69, tools/classify_hs6.py:308), the CN-8 `error`, the TARIC `suggestion_error` and
`fail_pending`'s "re-check failed: {job.error}", and come back through the detail's reason line and block 4, the
CSV's note column and the audit, so scrubbing only the texts the API builds would let a key through `GET
/session/lines/{n}` or `export.csv`. A response middleware covers every body whatever wrote the text. For the logs,
a filter on the root logger would not do what the finding asks: a logger's filters run only for the records that
logger creates, not for records propagated from child loggers (`agent`, `tools`, `httpx`, `openai`), and uvicorn's
loggers do not propagate at all; the record factory runs for every record of every logger, before any handler, which
is what "every log record" needs. SC-007 asks that no response and no log record contain either value, and the test
of T026 fails a re-check with a fake error that quotes the key and reads the detail, the exports and the root logger.
The review of round 4 settled three gaps: where the factory is installed and restored (finding 2: a factory installed
by `create_app` would be wrapped again by every test's app and restored by none), the formatting before the scrub
(finding 3: `getMessage()` renders `args` later, so an exception object passed as an argument would carry the key
past a scrub of string arguments, and converting every argument would break a `%d`), and the escaped forms (finding
7: a password holding `"`, `\` or a control character appears JSON-escaped in a JSON body and with its quotes doubled
in a CSV field; the OpenRouter key's characters are safe and the gate never echoes the password, so this is defence in
depth).

**Alternatives**: scrubbing in `ui/jobs.start` and in the tools (page and tool changes the author did not accept, and
still not every path); scrubbing the texts the API builds plus a filter on the `api` and `uvicorn` loggers (round 2's
version; misses the store's texts and the other loggers); a filter on the root logger (sees only the root's own
records); scrubbing nothing and relying on the provider (the test with a fake error that quotes the key would fail).
