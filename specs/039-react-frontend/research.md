# Research: React Frontend over the API

Phase 0 of [plan.md](plan.md). Each entry gives the decision, why, and what else was weighed. The facts were checked
on 2026-12-11 in the worktree (`main` at c4cc120) and against the public registries and documentation that day:
`npm view` for every version, the Vite 8 and shadcn/ui documentation through Context7, and one probe in a temporary
folder outside the repository (`npx shadcn@4.24.1 init --template vite --base base --preset nova`, then `add` for the
components this feature needs), read and deleted afterwards. Nothing was built in the repository, and no model was
called.

## R-01 How the browser reaches the API (the author's first plan decision)

**Decision**: the browser talks to one address only, the web server that serves the React app, and that server
forwards every request under `/api` to the API on 127.0.0.1:8000 with the prefix removed. In development the server
is Vite's dev server (127.0.0.1:5173); for the built app it is `vite preview` (127.0.0.1:4173), whose proxy is the
dev server's by default. The API's transport does not change: no static files, no CORS, the gate on every path.

- **Configuration** (`web/vite.config.ts`): `server.host` and `preview.host` `"127.0.0.1"`, the two ports with
  `strictPort`, and `server.proxy["/api"] = { target: process.env.CARGOLINT_API_URL ?? "http://127.0.0.1:8000",
  rewrite: (path) => path.replace(/^\/api/, "") }`. `changeOrigin` keeps its default, false.
- **The Host check** (feature 035's FR-037: only `127.0.0.1` and `localhost`, with or without a port). With
  `changeOrigin` false the proxy forwards the browser's own `Host` (`127.0.0.1:5173`), which the API accepts. A page
  that reaches the web server under another name (DNS rebinding) is refused twice: by Vite, whose `allowedHosts`
  default answers only `localhost`, `*.localhost` and IP addresses, and by the API, which still sees the foreign
  `Host`. `changeOrigin: true` would hide the browser's `Host` from the API and leave Vite's check alone.
- **The session header**. The client's one request function adds `X-CargoLint-Session` to every request to
  `/api/session` and below it; the reference never enters an address. Downloads therefore go through the same
  function (a `fetch`, then a blob and a temporary link), not through a plain link.
- **The password gate**. The gate answers 401 on every path of the API, `/health` included. The React shell itself
  holds no data and no secret, so the web server serves it ungated; its first call, `GET /api/health`, tells it
  whether a password is needed. It then shows the password field, sends `X-CargoLint-Password` on every request and
  shows the API's "Wrong password." for a refused one (R-03).
- **CORS**. None, and none is added: the browser sees one origin. The API keeps sending no CORS header, so a page of
  another origin cannot read its answers, and a request with the custom headers fails its preflight.
- **Paths**. The API's routes live at the root (`/session`, `/admin/data`); the Admin screen's own address is
  `/admin`. The `/api` prefix keeps the two apart, and the web server answers every other path with the app
  (Vite's SPA fallback), so `/admin` can be opened directly.
- **When the API is down.** The browser never talks to the API itself, so a stopped API is not a failed request for
  it: the web server's proxy answers in the API's place with an error of its own (in Vite's proxy middleware a 500
  with an empty body; the review of round 1 could not confirm the status for Vite 8 from its documentation). The same
  happens while the API still loads the knowledge base, before it opens its port. The client therefore counts two
  things as "no answer": a request that fails, and an answer of status 500 or above whose body is not the API's JSON
  `{"detail": …}` (data-model.md §5). The rule names no status of the proxy, and a browser test stops and starts a
  real API behind a second preview server to see the notice come and go (R-08).
- **When one request fails and the API is there.** "No answer" alone does not say that the API is down. The API
  registers no exception handler (`api/app.py`), so an unexpected error inside a route reaches Starlette's
  `ServerErrorMiddleware`, which answers `500` with the plain-text body "Internal Server Error" and raises the error
  again, so that uvicorn logs the traceback (read in Starlette 1.8.0): a 5xx without the API's JSON, like the proxy's
  own. An upload that the API stops reading can also break off before its 413 reaches the page (R-14). The review of
  round 2 found that the rule above then showed "The API cannot be reached" while the API ran, and nothing at the
  control that sent the request, against spec FR-005 and FR-037. So `/api/health` decides: after a request other than
  `/api/health` got no answer, the client reads `/api/health` once, at once. No answer there either: the API cannot be
  reached, and the page reads `/api/health` every 2 s. An answer (200 or 401): the API is there, the failure is that
  request's, and a sentence of the front end says so at its control or, for a read, which no control sent, in one box
  under the header that goes with the read's next answer (contracts/ui.md §2). The read only decides where a failure
  is shown; no rule of the product depends on it. After a write that failed, the client reads the affected line or
  session again, as after an answered write: the API may have stored the write before it failed, and the screen must
  show what it actually stored (the author's decisions of 2026-12-11; spec, Clarifications).

**Rationale**: it changes nothing in `api/` beyond the six read-only additions the author allowed; the gate keeps
covering every API path; and it is the shape of stage 4, where a web server (Caddy, backlog item 14) serves the files
and forwards `/api` to the API as a second service.

**Alternatives considered**:

- *FastAPI serves the built `web/dist` on the same origin (one process, port 8000).* Rejected for stage 2. (1) It is
  a change to the API that no answer allows: feature 035's contract says the interface serves no HTML or JavaScript,
  and its documentation pages are off for that reason. (2) The gate is the outermost middleware: a browser's first
  request for `/` carries no password header, so the shell would need an exemption from a security control. (3) The
  API's `/admin/data` and `/admin/quality` share the prefix of the Admin screen's address, so the API would have to
  move under a prefix or the app use hash addresses. (4) Stage 4 deploys two services, not one.
- *The browser calls port 8000 directly, with CORS switched on in the API.* Rejected: it needs `CORSMiddleware` and a
  preflight exemption in the gate (a preflight carries no password), two changes to security controls.
- *A small Node server of our own in `web/`.* Rejected: more code than the proxy Vite already has.
- *`vite preview` as the lasting server.* Vite documents it as a local preview; it is the stage 2 server because
  stage 2 is local. Stage 4 replaces it.

## R-02 How Streamlit and React run side by side (the author's second plan decision)

**Decision**: three programs on one machine, each started by its own command, all on 127.0.0.1.

| Program | Command (from the repository root) | Address |
|---|---|---|
| Streamlit, the product, unchanged | `streamlit run app.py` | `http://localhost:8501` |
| The API of feature 035 | `python -m api` | `http://127.0.0.1:8000` |
| The React UI, development | `npm --prefix web run dev` | `http://127.0.0.1:5173` |
| The React UI, built | `npm --prefix web run build`, then `npm --prefix web run preview` | `http://127.0.0.1:4173` |

Streamlit and the API each load the knowledge base themselves, from the same `store/` and TARIC snapshot, and each
keeps its own sessions in its own memory: a shipment checked in one screen does not appear in the other (spec SC-009).
Both read `OPENROUTER_API_KEY` and `CARGOLINT_APP_PASSWORD` from the environment, so one password gates both. The
React UI needs the API; it does not need Streamlit, and Streamlit needs neither.

**Rationale**: nothing in `app.py` or `ui/` changes (spec FR-040), each program can be stopped without the others, and
a failed start is seen in its own terminal.

**Alternatives considered**: one launcher script for all three (not asked for, and it hides which program failed);
a link from the Streamlit page to the React UI (a change to `ui/`); the React app embedded in Streamlit as a component
(constitution 1.13.0: the React UI is never a Streamlit component).

## R-03 The session reference and the password in the browser

**Decision**: the session reference is kept in the tab's `sessionStorage` (key `cargolint.session`); the password is
kept in the page's memory only.

- A reload of the tab keeps the reference, so the clerk's shipment and decisions, which live in the API's memory,
  are still there; the password is asked again. Closing the tab drops the reference; the API's session stays until
  its process ends, as feature 035 has it (no idle expiry at stage 1).
- When the API answers 404 "session not found" (it was restarted), the client drops the reference, opens a new
  session, sends the request again in it and, once that is answered, shows the notice of spec FR-004, so, when only
  one request finds the loss, the new session is first read with what the request did (a resent check's shipment and
  its origin). When two requests find the same loss, the picker can show the new session's origin between their two
  reports (backlog item 41). One lost reference gets one new session: requests that find the loss while the new
  session opens share that open, and a request whose 404 comes after the new session was stored drops nothing and goes
  again in it. Dropping whatever reference was stored would drop the new session and open a second one: a check resent
  in the first would run there unseen while the screen showed the second, empty one (code review round 3b; the
  author's answer of 2026-12-12).
- Neither value enters an address, the history or a log line (spec SC-010). The API key never reaches the browser:
  no endpoint returns it.

**Rationale**: an accidental reload must not cost a 20 to 45 s check and the decisions made since. The reference is
not a credential of a person, it is an unguessable handle to one working space on the clerk's own machine, and
`sessionStorage` is per tab and gone with it. A new tab starts with an empty `sessionStorage` and so opens a session
of its own; a duplicated tab copies it and shares the first tab's session, which the spec's edge case records. The
password is a shared secret, so it gets the stricter treatment.

**Alternatives considered**: the reference in memory only (what a Streamlit reload does: everything is lost; no gain
in safety worth that); `localStorage` (shared by all tabs and kept after they close: two tabs would share one session,
which feature 035 does not support); a cookie (the API reads a header, and a cookie would be sent by other origins'
requests too).

## R-04 The six read-only additions to the API (spec FR-048)

**Decision**: the additions of [contracts/api-additions.md](contracts/api-additions.md), each a projection of what the
store or a Streamlit-free function already gives:

| # | Addition | Reads |
|---|---|---|
| 1 | `GET /session/lines/{n}` takes `hs6`, `level` and `picked` and answers for that pick | `ui.view.block4_plan`, `vote_lines`, `rulings_captions`, `cn8_lines`, `row_cells(…, selected)`, `preselect`; `agent.decisions.availability`: the functions the page calls with the clerk's pick |
| 2 | the detail's `decided` object | `store.decided_code(line)[0]`, `store.decided_cn8(line)`, `store.decided_taric10(line)` |
| 3 | `block4.cn8_precedent` when the open form is the TARIC-10 pick | `line.current.cn8.precedent`, which `ui/expand._taric_pick` shows |
| 4 | `texts` on a queue entry of `GET /session` | the entry's own data: the typed descriptions, or the edit's two parts |
| 5 | `GET /origins` | `ui.view.ORIGIN_CODES` |
| 6 | `floor` in the answer of `GET /session/rules` | `store.shipment.auto_accept_floor`, else `agent.config.get_settings().auto_accept_floor` |

- **Why parameters on the detail, not a second endpoint.** The page computes block 3, block 4, the row's code cell
  and the two buttons from the code the clerk has selected (`ui/expand.render`). The API computed them for
  `view.default_pick` only. The same functions with the request's pick give the page's behaviour; a request with no
  parameter gets today's answer.
- **Why `decided` is in the detail only.** The answer to question 2 allows it in the row too. The table shows the
  row's code cell, which the API already returns; only the summary's level boxes and the copy button need the
  decided codes as values, and they sit in the panel. Leaving the row as it is also leaves feature 035's row test
  (`tests/api/test_lines.py`, which pins the whole row) untouched.
- **Why `floor` is in the answer of `GET /session/rules` only.** That is where the author's answer puts it. `PUT
  /session/rules` keeps answering with the three fields it can set, and the `rules` object inside `GET /session`
  keeps them too; the screen reads the rules again after a change. `PUT` takes no floor: its request model is
  unchanged, and a `floor` sent in the body is ignored.
- **What changes in feature 035's tests.** Two objects that those tests pin whole gain a field: the rules object
  as `GET` returns it (`tests/api/test_admin.py`, the assertions at lines 25, 28 and 49) and a queue entry
  (`tests/api/test_checks.py`, the assertion at line 95). Those four assertions gain the new field; nothing else in
  feature 035's tests changes (spec SC-012). Whether another feature's tests may change was the author's call, and
  the author allowed it on 2026-12-11 (spec, Clarifications); each assertion changes before the code that needs it.
  `tests/api/test_sessions.py` pins the `rules` inside `GET /session`, which keeps its three fields, and
  `tests/api/test_lines.py` pins the row, which does not change.
- **No rule in `api/`.** The mapping of the three parameters onto the view's and the rule's inputs is the mapping
  feature 035 already has for the decision endpoints (its contract §7), written out in the contract. The parameters
  are not validated as codes here: the page passes its widgets' values to the same functions unchecked, and a code
  is checked by the store when it is sent. `hs6` and `picked` are stripped of the white space around them, as the
  page strips a typed code and the decision endpoint strips its `code`, so the detail for a pick and the decision
  that sends it read the same value. Each parameter is capped at 16 characters by the request validation: a bound on
  what the view's functions are handed, since the longest real value has ten digits. The cap keeps nothing out of a
  log: the server's access log writes a request's address whatever the answer.
- **The mapping is tested against the page.** It is a second copy of how `ui/expand.py` turns the widgets' values
  into block 3, block 4 and the two buttons, and it cannot move into `ui/view.py`, which this feature leaves alone.
  A test that calls the view's functions with the same mapping would repeat the mapping's error. So one group of
  tests drives the Streamlit page in the harness's `AppTest`, makes the pick through the page's own widgets on a line
  of each kind, and compares what the page shows with the API's answer for that pick (contracts/api-additions.md
  §7), as feature 035's end-to-end test compares the API with the Streamlit path.
- **"Ask shipper" and the level.** The ask endpoint of feature 035 takes no code; with no level it computes on the
  default pick. On a line at the TARIC-10 pick with another HS-6 selected, the detail for that pick names the plain
  question, and a request with no level would ask for the subdivision. The client therefore sends `level` `hs6`
  whenever the answer's `accept_action` is `decide_hs6`; the endpoint then reads the form as none, as the page does
  for a code that is not the decided one (`api/routes/lines.py`, `ask_shipper`). No change to the endpoint.

**Alternatives considered**: no change to `api/` (the React UI would show block 3 and block 4 for the default pick
only and derive the level boxes from the row's kind: less than the Streamlit page shows, and logic in the browser);
`decided` in the row as well (not needed, and it changes a pinned row); a new endpoint for the floor (the author's
answer names the rules object); the bounds of the threshold slider served by the API (a seventh addition nobody
asked for: R-10).

## R-05 The wire types and the contract fixtures

**Decision**: the API's answers are typed by hand in `web/src/api/types.ts`, and kept true by fixtures that the
Python side generates from the real API.

- `tests/web/fixtures.py` builds, through FastAPI's `TestClient` on the page harness's knowledge base and seeded
  stores (`tests/ui/harness.py`: every state of `CN_STATES` and the others the page tests use), the API's JSON for
  every endpoint the front end calls: the list, the detail of each state with and without picks, the session with a
  running, a queued and a failed job, the rules, cost, data, quality, origins, both emails, the replace refusal and
  the other refusals. Volatile values (times, elapsed seconds, session references) are replaced by fixed ones.
- The files live in `web/src/test/fixtures/`. `python -m tests.web.fixtures --write` rewrites them.
  `tests/web/test_web_fixtures.py` runs the same module in a subprocess into a temporary folder and fails when a file
  of the repository differs from what the run wrote. So a fixture is always what the API answers today.
- The module runs outside pytest, so the offline fixture of `tests/conftest.py` does not guard it. The first thing its
  run does is `tests.web.offline_guard.install()` (R-08): the key leaves the process and the three real clients raise.
  The test gives the subprocess a dummy `OPENROUTER_API_KEY` and asserts that the run reports the key removed and no
  real client reached.
- For the same reason the fixture of `tests/api/conftest.py` that removes the demo password before every API test does
  not apply. The API and Streamlit read the same `CARGOLINT_APP_PASSWORD` (R-02), and on a machine where it is set the
  gate would refuse every request of the run with 401 "Wrong password.": wrong fixtures there, and a failing test,
  while CI, which has no such variable, passes. So the run removes `CARGOLINT_APP_PASSWORD` from its process and
  clears the settings cache right after the guard, as the offline API's launcher does at its start (R-08), and the
  test gives the subprocess a dummy password besides the dummy key. Only the `refusal.password` fixture sets the gate,
  on purpose and for its one request, as the `gate` fixture of `tests/api/conftest.py` does.
- The front end's tests import the fixtures. A typed import (`const detail: LineDetail = fixture`) makes `tsc` fail
  when a hand-written type disagrees with a real answer.
- Fields that are names from a fixed set (route, colour, kind, state, the two actions) are typed `string`, as
  `api/schemas.py` declares them, and every table that maps them (colour to chip, action to request) has a neutral
  fallback, so an unknown name is shown, not hidden.

**Rationale**: the fixtures are needed anyway for the offline component tests of every line state (spec FR-041), and
they give the types their check for free. No generator, no extra package.

**Alternatives considered**: `openapi-typescript` 7.13.0 (its peer is `typescript ^5.x`; this project's TypeScript
is 6.0.3, R-09); `@hey-api/openapi-ts` 0.99.0 (accepts TypeScript 6, but adds a 0.x generator, a committed schema
snapshot and a drift check for what about 45 interfaces, checked by the compiler against real answers, already
give); a runtime validator such as zod (a second copy of the schema that would run in the clerk's browser).

## R-06 Reading and polling the API in the front end

**Decision**: TanStack Query 5.108.7 holds the server state: one query per read (`health`, `session`, `lines`, the
open line's detail keyed by its pick, `rules`, `cost`, `data`, `quality`, `origins`, `email`), and each action is a
mutation that invalidates the reads it changes, when it is answered and also when its request failed (R-01).

- **Polling** (spec FR-012): while `GET /session` shows a job in the slot or an entry in the queue, `session` and
  `lines` are read again every second, and the open line's detail too while a job covers it; with neither, nothing
  is polled. This is also what moves the API's queue on: the API finishes a done job on the session's next request
  (feature 035, "Finishing"). When a read of `session` shows that a job has ended, the line list, the open line's
  detail, the email draft and the cost are read once more at once, so that the final list is not stale: the list's
  last poll may have been answered while the job still ran.
- **A job's end**: the client keeps the references of the jobs it started (the `job_id` of every 202) and of the
  slot's job. When one has left the slot and the queue, it reads `GET /session/jobs/{jid}` once and shows the job's
  `error` as an alert until dismissed, or opens the line when the job was the check of a single typed line.
- **A pick**: changing the selection changes the detail query's key (`hs6`, `level`, `picked`), so the API is asked
  for that pick; a typed code is sent 300 ms after the last keystroke.
- **Two screens, one app**: the Admin screen and the Check shipment screen are two views of one page, switched by
  the address with the browser's history (`/` and `/admin`), so the session, the password and the polling live
  through the switch. No router package: two addresses.

**Rationale**: polling with stop conditions, request deduplication, cancellation of stale answers and invalidation
after writes are exactly what the library does; written by hand they are the part of a front end that goes wrong.

**Alternatives considered**: `fetch` with hand-written hooks (about 150 lines of cache and timer code to test);
server-sent events (the API pushes nothing; feature 035's verdict); React Router 7 for two addresses (a package and
its concepts for one `if`).

## R-07 Offline tests of the parts (spec FR-041)

**Decision**: Vitest 5.1.2 with jsdom 31.2.0 and Testing Library (React 16.3.3, user-event 14.6.15, jest-dom 8.0.0).
Tests sit beside the code as `web/src/**/*.test.tsx`; `fetch` is replaced by a small table of `method path → fixture`
(`web/src/test/mockApi.ts`), which also records the requests made.

- **Every state**: each fixture of R-05 is rendered: the table row, the panel's head, summary and four blocks, the
  two decision buttons with their reasons.
- **No rule in the front end** (spec FR-034, SC-004): "contradiction fixtures" are real fixtures with one answer
  turned against the usual rule (a line flagged by a stop word whose `actions.accept_action` is `decide_hs6`; a Ready
  line whose `accept_action` is null with a reason; a review line whose chip reads "Accepted"; a count that does not
  match the rows). The test asserts that the screen shows the answer.
- **Hostile text** (spec FR-036, SC-006): fixtures whose descriptions, file name, reply, reasons and error texts hold
  `<img src=x onerror=…>`, `<script>` and Markdown are rendered; the test asserts the text is there as text and no
  element was created from it.
- **Requests**: a test fails on any request the table does not know, so a call to another address or an unplanned
  endpoint cannot slip in.

**Alternatives considered**: MSW 3.0.10 (a second server model to learn for the same table); Vitest's browser mode
(the real browser is Playwright's job, R-08); happy-dom (jsdom is the environment Testing Library documents first).

## R-08 Browser tests against the offline API, and the parity check (spec FR-042, FR-043)

**Decision**: Playwright 1.66.0 in `web/` (its own `web/playwright.config.ts`; the root setup with 1.65.1 and
`tests/e2e-browser/` stay untouched), against three programs it starts itself: the offline API, `vite preview` in
front of it, and a second `vite preview` whose proxy points at a port where nothing listens.

- **The offline API** (`python -m tests.web.offline_api --port 8010`): `api.app.create_app(kb=…)` on the page
  harness's knowledge base with the sample TARIC fixture (`tests/ui/harness.make_kb("sample")`), served by uvicorn on
  127.0.0.1:8010. The first thing it does is install the offline guard (the next entry); it then removes the demo
  password from its environment and clears the settings cache, so that it starts with no gate, and installs the
  harness's fakes: the recorded structured outputs (`harness.fake_client`) and a scripted agent that replays the
  harness's tool-call script for the turn it is given (the six steps of `SAMPLE_SCRIPT` with the turn's file reference
  for a file, the five steps after parsing for typed lines). It is test code under `tests/`; nothing of it is in
  `api/`.
- **The offline guard** (`tests/web/offline_guard.py`, `install()`): inside pytest, the autouse fixture of
  `tests/conftest.py` replaces the three real clients by functions that raise. A module started with `python -m`
  does not load it, and on the author's machine `OPENROUTER_API_KEY` is set, as the Streamlit app needs it. Three
  modules of this feature run that way: the offline API, the fixtures' generator (R-05) and the Streamlit baseline
  (below). Each calls `install()` before it builds a knowledge base, a store, the app or an `AppTest`: it removes
  `OPENROUTER_API_KEY` from the process's environment, clears the settings cache, and replaces
  `agent.llm.OpenRouterRawClient`, `langchain_openai.ChatOpenAI` and `rag.embeddings.OpenRouterEmbeddings` by
  functions that count the attempt and raise. The modules do nothing at import: a guard installed at import would
  also replace the clients of a `pytest -m live` run, which imports every test module when it collects them. The
  tests of the three modules start each in a subprocess with a dummy key and assert that the key is gone and that no
  real client was reached.
- **Two test controls**, routes that exist only on this launcher's app: one sets or clears the demo password (the
  environment variable and the settings cache, as the `gate` fixture of `tests/api/conftest.py` does), one sets a
  delay per scripted step, so that a running check can be observed, and a delay per recorded answer, so that a
  re-check, a reply or the steps after a decision, which make no agent turn, can be observed too. A third route,
  read-only, reports whether a key is in the environment and how many real clients were reached.
- **A real outage** (spec FR-005, R-01). The second preview server (127.0.0.1:4174, `CARGOLINT_API_URL` pointing at
  127.0.0.1:8019; started as `npm run preview -- --port 4174 --bypass-lock`, since Vite 8 refuses a second preview
  process of one project unless its lock is bypassed) lets one test see what the screen does with no API behind the
  proxy: the page shows "The API cannot
  be reached"; the test starts a second offline API on port 8019 and the page recovers by itself; the test stops that
  API and the next request brings the notice back; started once more, the API no longer knows the session, and the
  page says that the session was lost. Aborting requests in the browser would not test this: an aborted request fails,
  while the proxy of a stopped API answers. In this test `/api/health` gets no answer either, so the notice is what
  the rule of R-01 shows. The test starts the second API as the Python executable itself, in the repository root, and
  not through a shell or `npm`: on Windows a process started through one of them can outlive the stop and keep the
  port. After stopping it, the test waits until the port refuses connections before it makes the next request. Each
  offline API writes its settings under its port's name, so this second instance does not rewrite the file the parity
  check reads.
- **What the sample reaches**, probed offline on 2026-12-11: after the check, 1 line ready with its TARIC-10
  auto-completed (line 3), 7 to review (one of them at the TARIC-10 pick with nine subdivisions, three under
  anti-dumping, and "Change the code at" for both levels: line 10) and 4 that ask the shipper; accepting the review
  lines gives TARIC-10 picks with two, three and fourteen subdivisions and two lines that ask the shipper for the
  CN-8's attribute. So one API instance on the sample covers every flow of the spec; the state the sample does not
  reach (a CN-8 to pick after a disagreeing vote) is covered by the fixtures of R-05 and by feature 035's API tests.
- **Tests run one at a time** (`workers: 1`): the API runs one check at a time for all sessions, and each test's
  browser context is a new session.
- **The outage test runs last, in a project of its own** (code review round 2): on Windows the Node worker that ran
  it exited with 0xC0000409, a fail-fast with no message, in two of the three full runs of that review, while the
  other 46 tests passed. Tagged `@outage`, it is the only test of the project `outage`, which gets a worker of its
  own; as the teardown project of `chromium` it runs after every other test whatever their results (a dependent
  project would be skipped after any failure), so a crash of its worker hides no other result. `playwright test`, and
  so `npm run e2e` and the CI job, run both projects. Run alone ten times in a row on 2026-12-12, the project passed
  each time, with no crash; so did three full runs that day, 47 passed each, the outage test last. Two full runs at
  a59cadf failed on this machine all the same: in one the preview server on 4173 stopped answering during the
  twentieth test, and the 28 tests after it failed with a refused connection; in the other the outage page never
  recovered once its API was back (the preview on 4174 went silent) and the email card's test read the empty box
  before the Chinese draft, a race of the test that was then fixed. No cause was found in the repository or in the
  Windows logs, and the next runs passed. It happened again in code review round 3. In the reviewer's first full run
  at 38db584 the preview on 4173 vanished in the middle of the run: 50 passed, 1 failed (`update.spec.ts:80`, its
  page showing "The API cannot be reached"); the reviewer's other three runs, one of them with `CI=true`, passed. In
  the fix of that round's findings, one run exited with 127 right after the build, with no output, and left its
  offline API on 8010, so the next two runs refused to start ("…is already used") until that process was stopped
  (quickstart.md §5 says what to do after a run that was killed). A candidate cause of the vanishing preview, read in
  the code and not proven: Vite 8.4.2's preview exits silently when its standard input ends, unless `CI` is
  `"true"`, and after start-up Playwright ignores a web server's exit, so a preview that ended shows only as tests
  that cannot reach the API. What would end its standard input was not found. The CI job sets `CI=true`, so that
  path does not exist there.
- **The parity check** (`web/e2e/parity.spec.ts`): Playwright's global setup (`web/e2e/global-setup.ts`, written with
  the baseline module, before the first browser test, so that every story's browser tests can load the configuration)
  runs `python -m tests.web.streamlit_baseline`, which drives the Streamlit path exactly as feature 035's end-to-end
  test does ("Load sample invoice", "Check all lines", the recorded job run inline under the scripted agent, in an
  `AppTest`). That test installs the harness's `JobRecorder` with pytest's `monkeypatch`; the module has no pytest, so
  it puts the recorder's `start` in the place of `ui.jobs.start` itself and puts the original back when it is done,
  and it stops when the recorder did not record exactly one check job. With the offline guard installed first, a job
  that started for real would reach no model. The module writes, for the 12 lines, the route, the badge, the status
  text, the code cell and the confidence, the three counts, the shipment's threshold, hybrid switch, override switch,
  floor and origin, and the CSV. The test checks the sample through the React UI and compares each table row (the
  route from the row's `data-route` attribute, the rest from its text), the cards, the settings (the offline API of
  port 8010 writes its own beside the baseline, in a file named by its port) and, after "Download CSV", every column
  of the two CSV files but the time-dependent ones.
- **No third-party request** (spec SC-008): a fixture used by every test records the requests of the page and fails
  on one that does not go to the origin the test opened the page on (the base address; the second preview server in
  the outage test).

**Alternatives considered**: the real API with a key (a paid run; forbidden); mocking the API inside the browser
(then nothing checks the React UI against the real API); a second offline API on the small TARIC fixture with
planted harness states (not needed after the probe; the fixtures cover those states); one Playwright setup for both
UIs (the root setup must not change, and stage 3 merges them).

## R-09 The toolchain and its versions

**Decision**: the versions of the table in plan.md, all exact (`npm install --save-exact`; `web/package-lock.json`
committed). They are the current releases on 2026-12-11 with two deliberate exceptions.

- **The scaffold**: `npx shadcn@4.24.1 init --template vite --base base --preset nova` creates the Vite project. The
  probe showed what it pins: React 19.3.1, Vite 8.4.2, `@vitejs/plugin-react` 6.3.1, Tailwind 4.3.5 with
  `@tailwindcss/vite`, `@base-ui/react` 1.9.0, `class-variance-authority` 0.7.1, `cn` 0.5.2, `lucide-react` 1.90.0,
  `tw-animate-css` 1.4.0, the `shadcn` package itself (its `tailwind.css`), TypeScript `~6.0.2` (6.0.3), `@types/node`
  24, a `tsconfig` with `paths` and no `baseUrl`, and a `components.json` of style `base-nova`.
- **TypeScript 6.0.3, not 7.0.2.** 7.0.2 is the newest release and what Vite's own template uses. The shadcn CLI's
  template pins `~6.0.2`, and TypeScript 7's programmatic API is not ready (its own status table), which tools that
  read types need. Nothing here gains from 7; the project follows the scaffold it is built from. Revisit at stage 3.
- **Base UI, not Radix.** Since July 2026 `shadcn init` defaults to Base UI and its documentation opens on it; `-b
  radix` keeps the older primitives. The project takes the default, which is where new components land first.
- **Left out of the scaffold**: ESLint with its plugins and Prettier (eight packages; the repository's gates are tests
  and the type check, as for the Python code, and no requirement asks for a linter); the Geist font (R-11);
  `next-themes` and the theme provider (dark mode is out of scope).
- **Added**: TanStack Query (R-06), the two font packages (R-11), `sonner` with shadcn's component for the short
  messages (the origin's message, "copied"), Vitest with jsdom and Testing Library (R-07), Playwright (R-08).
- **Node**: 24.15.0 on the author's machine, npm 11.12.1. jsdom 31.2.0 needs Node `^24.15.0`; Vite 8 needs `^20.19.0`
  or `>=22.12.0`. CI installs Node 24.

**Alternatives considered**: TypeScript 7.0.2 with oxlint, as `create-vite` 9.4.0 has it (leaves the scaffold's
tested combination for no gain); Radix (`radix-ui` 1.8.4; still supported, no longer the default); Playwright 1.65.1
in `web/` to share the root's browser download (the root's version is the QA platform's, and stage 3 merges the two
setups anyway).

## R-10 What the front end may hold, and the values it shares with Python

**Decision**: the front end holds presentation only (spec FR-034). Three kinds of values that it needs and that no
answer of the API carries are written once in `web/src/lib/limits.ts` and `web/src/lib/copy.ts` and compared with
their Python source by an offline test (`tests/web/test_web_static.py`), so they cannot drift:

- the threshold slider's bounds, 60 and 99 (`agent.config.THRESHOLD_MIN`, `THRESHOLD_MAX`); the API enforces them
  and answers 422 beyond;
- the sentence "Wait for the running check" (`ui.view.WAIT`), the reason on the controls the API would refuse while
  a job holds the slot;
- the three card labels "Ready to accept", "Needs review" and "Ask shipper" (`ui.view.count_cards`): the API returns
  the counts under fixed keys, and the author's answer to question 8 keeps the page's words.

Every reason, caption and label that the API returns is shown from the answer. The rest of the front end's copy
(headings, button names, help lines; contracts/ui.md) is its own, as the Streamlit pages' copy is theirs.

The same test scans `web/src` and `web/index.html`: no `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`,
`insertAdjacentHTML`, `document.write`, `eval(` or `new Function(` (spec FR-036), no `http://` or `https://` literal
outside tests and fixtures but an XML namespace of `www.w3.org` (spec FR-006), and no `.tsx` file outside `web/`
(constitution 1.13.0).

**Alternatives considered**: reading the slider's bounds from `/openapi.json` at run time (it works, but parses the
schema's `anyOf` shape in the browser); leaving the controls enabled and showing the API's 409 (the Streamlit page
disables them, and the spec asks for the same).

## R-11 Fonts, and no request to anyone else

**Decision**: Inter and Noto Sans SC come from the packages `@fontsource-variable/inter` 5.3.1 and
`@fontsource-variable/noto-sans-sc` 5.3.2 and are served with the app; the mockup's link to Google Fonts is not
taken over. The font stack is `"Inter Variable", "Noto Sans SC Variable", system-ui, sans-serif`.

**Rationale**: spec FR-006 (no request to another host: a font request tells a third party who uses the tool and
when); constitution 1.13.0 asks for a CJK-capable font, and a bundled one also renders Chinese on a machine or CI
runner that has none installed. The Chinese font is cut into unicode ranges, so the browser loads only the pieces a
page needs.

**Alternatives considered**: the mockup's Google Fonts link (a third-party request); system fonts only (no bundled
Chinese font: boxes instead of glyphs where none is installed).

## R-12 CI and the QA platform (the author's answer to question 6)

**Decision**: `.github/workflows/tests.yml` gains one job, `web-tests`, on the same triggers as `offline-suite`
(every push, every pull request to main): Python 3.13 with `pip install -e ".[dev]"` (the offline API), Node 24 with
`npm ci` in `web/`, then the type check, the component tests, the build, `npx playwright install --with-deps
chromium` and the browser tests. No key is set. `generate-tests.yml`, `test-and-heal.yml`, the root `package.json`,
`playwright.config.ts`, `playwright.global-setup.ts`, `tests/e2e-browser/` and the `browser-tests` check are not
touched. The author adds `web-tests` to the required checks once it is green; backlog item 38 is a precondition of
stage 3.

- **An existing unit test pins the jobs of `tests.yml`.** `tests/unit/test_qa_workflows.py:89` asserts that the
  workflow's jobs are exactly `["offline-suite"]`; the pin came from PR #8's security review of the QA workflows. A
  second job breaks it, so the assertion changes first, before the workflow: the jobs are exactly `["offline-suite",
  "web-tests"]`, and, to keep what the pin is for, no job of `tests.yml` reads a secret or sets
  `OPENROUTER_API_KEY` (no `secrets.` expression in the file; no `OPENROUTER_API_KEY` in an `env` of the workflow, a
  job or a step). The author allowed the change on 2026-12-11 (spec, Clarifications) and asked for the second
  assertion. Because the pin came from a security review, the feature pull request names this change in its
  description.
- **That file carries no label of this feature.** It is one of the three files whose samples must trace no existing
  feature (`test_the_samples_of_the_traceability_tests_trace_no_existing_feature`), so the new assertions carry no
  `FEATURE` marker and no id of this spec; FR-044 is justified in `traceability.md`, with this test named there.

**Alternatives considered**: a workflow file of its own (one more file for the same triggers, and the pin on
`tests.yml` would then say nothing about the new job); the tests in the QA platform's run (item 38 is not done;
question 6).

## R-13 Traceability

**Decision**: `scripts/check_traceability.py` treats `web/` as app code and reads the front end's tests: `APP_PATHS`
gains `"web/"`, and `scanned_files` gains `web/src/**/*.test.ts`, `web/src/**/*.test.tsx` and `web/e2e/**/*.ts`. A
front-end test file names the feature with `export const FEATURE = '039'`, which the script's marker already accepts
(`(?:export\s+)?(?:(?:const|let|var)\s+)?FEATURE`). The constant is exported because the test files are type-checked:
an unused module-level constant is error TS6133 under the Vite template's `noUnusedLocals`, and an exported one is
never reported as unused. The script's docstring and its message on the app paths, docs/qa-platform.md and the README
follow. Requirements no test can check (the README, the backlog, the CI job's place, the screens' agreement with the
design reference by eye) are justified in `specs/039-react-frontend/traceability.md`, and so are the two criteria that
no test names: SC-001, whose record is the parity table with the test that reaches each row, and SC-011, which is the
traceability check itself.

- **The unit test changes first, in two ways.** `tests/unit/test_check_traceability.py` pins the message "a pull
  request that changes the app (app.py, agent/, tools/, rag/, ui/, api/) needs …" (lines 38 to 40). The message
  gains `web/`, so this existing assertion changes; the author allowed it on 2026-12-11 (spec, Clarifications). The
  new cases (a change under `web/` needs the `Spec-PR:` line; the three patterns are scanned; a marker in a `.tsx`
  test traces) use a made-up feature label such as `997w`, as the file's docstring asks: its samples "never trace a
  real feature's requirements", and `test_the_samples_of_the_traceability_tests_trace_no_existing_feature` fails
  when one does.
- **FR-045 is traced from this feature's own test.** For the same reason that file can never name this spec's
  FR-045. A test marked for this feature, in `tests/web/test_web_static.py`, asserts that `"web/"` is among
  `check_traceability.APP_PATHS` and that `scanned_files` returns the front end's three kinds of test file.

**Alternatives considered**: leaving `web/` out (a pull request that changes the React UI would then need no
`Spec-PR:` line, and the front end's tests would trace nothing); Python-only tracing with every front-end requirement
justified by hand in `traceability.md` (the tests exist; let the script read them).

## R-14 Copying, downloading, and the small things a browser does differently

- **Copy** (the code, the question, the email): `navigator.clipboard.writeText`, which works on `127.0.0.1` (a
  trustworthy origin without TLS). When it fails, the control says so and the text stays selectable (spec, Edge
  Cases).
- **Download** (the CSV, the audit trail): the bytes through the request function, the file name from the answer's
  `Content-Disposition` (`filename*` first, then `filename`), saved through a temporary object address. The name is
  set as the link's `download` attribute, never as markup.
- **Upload**: a `FormData` with `file`, `origin` and `confirm` to `POST /api/session/checks/file`; the proxy passes
  the body through, and the API's limits apply as they are. There are two of them. A file over 20 MB
  (`MAX_FILE_BYTES`) that still fits the route's body limit is refused by the parser with a 400 and its sentence ("the
  file is 21.0 MB; the limit is 21 MB"). A body over the route's limit (the 20 MB plus 64 KB for the multipart
  framing, about 21.04 MB) is cut off by the API as it reads it and answered with FastAPI's own 413, which carries no
  sentence of the product; the front end shows "The file is too large to check." for it. The component test covers the
  413, and the browser test covers the 400 with a file of 21,000,000 bytes. Whether a 413 that the API sends before
  the upload has ended reaches the page was not tried for this plan: it depends on how the proxy and the browser end
  the connection. When it does not, the request fails or the proxy answers with an error of its own, which is "no
  answer" by the rule of R-01; `/api/health` is answered then, so the failure is the upload's and shows under the drop
  zone as "The file could not be sent. It may be over the upload limit.", not as "The API cannot be reached"
  (data-model.md §5). The session is read again then, as after every failed write (R-01). The component test covers
  this sentence too. The browser test uploads a 25 MB file and accepts either sentence under the drop zone, and never
  the notice; which of the two showed is reported to the coordinator.
- **Country names**: `Intl.DisplayNames(["en"], { type: "region" })` gives the English name for an ISO code; where
  it returns the code itself (TARIC's XC, XI, XL, XS, XU) the picker shows the code alone (the author's answer to
  question 3).
- **Focus and keys** (spec FR-038): Base UI's components bring roving focus, labels and escape handling; the two
  inline confirms (replace, delete) take the focus when they open and give it back when they close.
