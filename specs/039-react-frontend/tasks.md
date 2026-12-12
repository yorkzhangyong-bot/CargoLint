---

description: "Task list for feature 039, the React frontend over the API"
---

# Tasks: React Frontend over the API

**Input**: Design documents from `specs/039-react-frontend/`

**Prerequisites**: plan.md, spec.md (with the clarifications of 2026-12-11), research.md, data-model.md,
contracts/api-additions.md, contracts/ui.md, quickstart.md, and the visual reference in `design/`.

**Tests**: included and written first, all offline. The requirement asks for component tests and browser tests
(spec FR-041, FR-042), and the six additions to the API follow feature 035's rule of the test first (spec FR-048). A
test task comes before the task it tests and must fail until then. No task calls a model, OpenRouter or any host but
127.0.0.1; no task is live; no task spends credits (spec FR-047). A step that would need a paid run is not in this
list: it needs the author's approval first, with the command, an estimate and a cap of twice the estimate.

**Existing tests that change**: six assertions in four files, by the author's decision of 2026-12-11 (spec,
Clarifications; plan "Existing tests that change"), each in a task that comes before the code that needs it: T004
(`tests/api/test_admin.py` and `tests/api/test_checks.py`, before the API's additions), T018
(`tests/unit/test_check_traceability.py`, before the script) and T071 (`tests/unit/test_qa_workflows.py`, before the
CI job). No other assertion of an existing test changes.

**Organization**: Phase 2 is the API's six read-only additions, first and apart from the rest. Phase 3 scaffolds
`web/`. Phase 4 builds the Python test helpers and the traceability script. Phase 5 is the front end's foundation.
Then the user stories in priority order: US1 the check, US2 the panel and the decisions, US6 the guardrails, US3 the
updates, US4 the shipment, US5 Admin. The last phase holds the parity check, the CI job and the documents. Nothing
under `app.py`, `ui/`, `agent/`, `tools/`, `rag/`, the root `package.json`, `package-lock.json`,
`playwright.config.ts`, `playwright.global-setup.ts` or `tests/e2e-browser/` changes in any task. Every new file is
LF, UTF-8 without a byte-order mark. Nothing in the main checkout `C:\ai\CargoLint` is written.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story the task belongs to (US1 … US6)
- Each task ends with the requirements and criteria it serves. A Python test carries `FEATURE = "039"`, a front-end
  test `export const FEATURE = '039'` (exported, so that the type check never reports it as unused), with bare ids
  (docs/qa-platform.md, "Traceability"). The two changed files under `tests/unit/` carry neither: their samples must
  trace no existing feature
- Element names in quotes such as `accept` are the test names of contracts/ui.md

---

## Phase 1: Setup

**Purpose**: the worktree's environment and a green starting point (quickstart.md §1)

- [X] T001 Create the worktree's environment in `C:\Users\Yong\orca\workspaces\CargoLint\039-react-frontend`: `python
  -m venv .venv`, then `.venv/Scripts/python -m pip install -e ".[dev]"` (`.venv/` is git-ignored; never use or change
  `C:\ai\CargoLint\.venv`); check `node --version` (24.15.0 or a later 24) and `npm --version`; run
  `.venv/Scripts/python -m pytest -q` on the unchanged branch and note the pass count as the starting point. No
  knowledge base is built or copied for the tests; `python -m rag.loader` is not run (FR-040, FR-047, SC-003, SC-005)

---

## Phase 2: The API's six read-only additions (first, tests first)

**Purpose**: the data the front end needs and the API does not return yet (plan "The API's six additions";
contracts/api-additions.md; research R-04). No write, no job, no model call, no rule in `api/`.

- [X] T002 Write `tests/api/test_039_additions.py` (`FEATURE = "039"`, offline, on `tests/ui/harness.py`'s seeded
  stores through the fixtures of `tests/api/conftest.py`), one group of tests per row of contracts/api-additions.md §7
  but the row "against the page" (T003): the detail for `hs6` (a second candidate, an empty value, a typed code with
  no CN-8 line, a value with spaces around it, which is answered as the stripped value), for `level` (`cn8`,
  `taric10`, a level the line does not offer, an unknown level → 422), for `picked` (the decided code, another code,
  `taric.ezt_code`, a value with spaces around it), for an over-long parameter (17 characters → 422) and for a covered
  line, each compared with the view's functions and `agent.decisions.availability` called with the same pick, with the
  store's versions and audit records unchanged and `guard.calls == 0`; a request with no parameter against the answer
  built from `view.default_pick`; the actions: on the harness's `taric_two` line with `hs6` = another code the detail
  names `accept_action` `decide_hs6` and `ask_action` `ask_shipper`, `POST …/ask-shipper` with `level` `hs6` then
  writes the plain question while the same request with no level asks for the subdivision, and for one pick of each
  action name (`decide_hs6`, `confirm_cn8`, `confirm_taric10`, `accept_ready`, `ask_shipper`, `ask_for_taric`) the
  request of contracts/api-additions.md §1's table performs the action the detail named; `decided` against
  `store.decided_code`, `decided_cn8`, `decided_taric10` on every harness state; `block4.cn8_precedent` at the
  TARIC-10 pick and in the "Change the code at" TARIC-10 form, `null` elsewhere; the three `texts` shapes of a queue
  entry; `GET /origins` against `list(view.ORIGIN_CODES)`, without a session and behind the gate; `floor` with and
  without a shipment, a `PUT` with `floor` in its body, no `floor` in the answer of `PUT` or in the `rules` of `GET
  /session`; no secret in any of these responses with both secrets set; each within 1 s. Run it and see it fail
  (FR-048, SC-012)
- [X] T003 Add to `tests/api/test_039_additions.py` the comparison of addition 1 with the Streamlit page itself
  (contracts/api-additions.md §7, the row "against the page"; research R-04), first: plant the store in the API's
  session (`planted`) and open the same store in the harness's `AppTest` (`harness.app(store, kb)`); open the line
  (`open_{n}`), make the pick through the page's own widgets (the radio `pick_{n}_{vn}_hs6`, the field
  `typed_{n}_{vn}`, a pick button `pick_{n}_{vn}_{kind}_{form}_{value}`, the control `change_level_{n}_{vn}`), and ask
  the API for the same pick. The lines, one of each kind, in the harness's states: `review` and `hs6_veto` with their
  second candidate (`hs6_veto` has a ruling vote, so its marks move), and `review` with a typed code that has no CN-8
  line; `cn8_pending` with another CN-8 picked; `taric_two` with its other subdivision picked; `accepted_taric` with
  "Change the code at" CN-8, then TARIC-10. Compare with what the page rendered, never with `ui/view.py` or
  `agent/decisions.py` called by the test: the vote lines (mark, code, countries) with `block3.votes`; the captions
  with `block3.captions` and the plan's caption; the codes of the CN-8 lines or of the pick rows with `block4`'s; the
  row that reads "◉ Picked" with the answer's pre-selection or `picked`; the label, the disabled state and the help of
  `accept_{n}_{vn}` and `ask_{n}_{vn}` with `actions`; afterwards the store is unchanged and `guard.calls == 0`. Run
  it and see it fail (FR-048, SC-012)
- [X] T004 Change four assertions of feature 035's tests, first, and nothing else in the two files (the author's
  decision of 2026-12-11; plan "Existing tests that change"): in `tests/api/test_admin.py` the three assertions on the
  answer of `GET /session/rules` (lines 25, 28 and 49) gain `"floor": 95`, and the two on the answer of `PUT
  /session/rules` (lines 37 and 60) stay as they are; in `tests/api/test_checks.py` the queue entry at line 95 gains
  `"texts": ["Wooden chopsticks", "Gift"]`. Run the two files and see the three tests that hold these assertions fail
  (FR-048, SC-012)
- [X] T005 `api/schemas.py` and `api/views.py`: `LineDetail.decided` (`hs6`, `cn8`, `taric10`, each text or null) from
  `store.decided_code(line)[0]`, `store.decided_cn8(line)` and `store.decided_taric10(line)`; `Block4.cn8_precedent`
  from `line.current.cn8.precedent` when the plan's form is `taric10`, else null (contracts/api-additions.md §2, §3)
  (FR-048)
- [X] T006 `api/routes/lines.py` and `api/views.py`: `GET /session/lines/{n}` takes the optional query parameters
  `hs6` (at most 16 characters, may be empty), `level` (`cn8` or `taric10`) and `picked` (at most 16 characters);
  `hs6` and `picked` are stripped of the white space around them, as `decide` strips its `code`; `line_detail` builds
  `status`, `block3`, `block4` and `actions` from them with the mapping of contracts/api-additions.md §1, calling
  `view.block4_plan`, `vote_lines`, `rulings_captions`, `cn8_lines`, `row_cells`, `preselect` and
  `agent.decisions.availability`; no parameter gives today's answer; no code is checked here. The groups of T002 and
  T003 on addition 1 pass (FR-048)
- [X] T007 `api/schemas.py` and `api/views.py`: `QueueEntry.texts` in `session_view`: the typed descriptions of a
  check entry, the two parts of a re-check's edit as they are stored, null for the other entries
  (contracts/api-additions.md §4); the queue-entry assertion of T004 passes (FR-048)
- [X] T008 `api/routes/sessions.py` (beside the origin change; the admin router carries the `/admin` prefix) and
  `api/schemas.py`: `GET /origins` returns `{"codes": [...]}` from `ui.view.ORIGIN_CODES`, with no session
  (contracts/api-additions.md §5) (FR-048)
- [X] T009 `api/routes/sessions.py` and `api/schemas.py`: a rules model with `floor` for the answer of `GET
  /session/rules`: the open shipment's `auto_accept_floor`, else `get_settings().auto_accept_floor`; `PUT
  /session/rules` (its request and its answer) and the `rules` of `GET /session` unchanged (contracts/api-additions.md
  §6); the three rules assertions of T004 pass (FR-048)
- [X] T010 Run `.venv/Scripts/python -m pytest -q`: `tests/api/test_039_additions.py` passes and every other test
  passes; `tests/api/test_guardrails.py` is unchanged; `git diff main -- tests/api/test_admin.py
  tests/api/test_checks.py` shows the four assertions of T004 and nothing else, and no other existing file under
  `tests/api/` differs from `main` (FR-048, SC-012, SC-003)
- [X] T011 [P] `specs/035-api-layer/contracts/api.md`: add the six additions as contracts/api-additions.md defines
  them (§8 there says where), each marked "(feature 039)": §2 (the queue's `texts`), §3 (`GET /origins`, beside `PUT
  /session/origin`), §6 (the three parameters with their stripping and their cap, `decided`, `cn8_precedent`) and §10
  (`floor` in the row of `GET /session/rules`; the row of `PUT /session/rules` names its own answer, `200
  {"threshold", "hybrid", "source"}`, in place of "the same shape"); §5 is not touched; the feature pull request then
  carries a `spec-change:` line (FR-048)

**Checkpoint**: the API answers for a pick, names the decided codes, the origins and the floor; the offline suite is
green; nothing under `app.py` or `ui/` changed.

---

## Phase 3: The scaffold of `web/`

**Purpose**: the Node package with its exact versions, the look's tokens, the proxy and the two test runners (plan
"Dependencies"; research R-01, R-09, R-11)

- [X] T012 Scaffold `web/` from the repository root with `npx shadcn@4.24.1 init --template vite --base base --preset
  nova --name web --yes --no-monorepo --no-rtl`; then in `web/package.json`: name the package `cargolint-web`, remove
  `eslint`, `@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`, `typescript-eslint`,
  `prettier`, `prettier-plugin-tailwindcss` and `@fontsource-variable/geist` with their scripts and config files
  (`eslint.config.js`), delete `src/components/theme-provider.tsx`, `src/assets/` and the template's README; set every
  version exact as plan "Dependencies" lists them (react and react-dom 19.3.1, typescript 6.0.3, vite 8.4.2,
  `@vitejs/plugin-react` 6.3.1, tailwindcss and `@tailwindcss/vite` 4.3.5, shadcn 4.24.1, `@base-ui/react` 1.9.0,
  class-variance-authority 0.7.1, cn 0.5.2, lucide-react 1.90.0, tw-animate-css 1.4.0, `@types/react` 19.3.3,
  `@types/react-dom` 19.3.0, `@types/node` 24.19.5); add with `npm install --save-exact`: `@tanstack/react-query`
  5.108.7, `sonner` 2.0.8, `@fontsource-variable/inter` 5.3.1, `@fontsource-variable/noto-sans-sc` 5.3.2, and as
  development packages `vitest` 5.1.2, `jsdom` 31.2.0, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2,
  `@testing-library/user-event` 14.6.15, `@testing-library/jest-dom` 8.0.0, `@playwright/test` 1.66.0; the scripts
  `dev`, `build` (`tsc -b && vite build`), `typecheck` (`tsc -b`), `preview`, `test` (`vitest run`) and `e2e` (`npm
  run build && playwright test`); add `web/package-lock.json` to the change set (it is committed with the rest when
  the coordinator says so); confirm with `git status` that `web/node_modules/` and `web/dist/` are ignored and
  `web/src/lib/` is not, and that the root `package.json` and `package-lock.json` are untouched (FR-002, FR-040)
- [X] T013 `web/vite.config.ts`: the React and Tailwind plugins, the `@` alias, `server` and `preview` with host
  `127.0.0.1`, ports 5173 and 4173 and `strictPort`, `server.proxy["/api"]` with the target
  `process.env.CARGOLINT_API_URL ?? "http://127.0.0.1:8000"`, the rewrite that removes `/api`, and `changeOrigin` left
  at its default; the Vitest settings (environment `jsdom`, `setupFiles` `./src/test/setup.ts`, tests
  `src/**/*.test.{ts,tsx}`) (FR-006, FR-035, FR-040)
- [X] T014 [P] `web/src/index.css` and `web/index.html`: Tailwind with the tokens of contracts/ui.md §1 as theme
  variables (page background, the card with its two borders and its two shadows, control, accent, the four text
  colours, destructive, warning, the five chip looks), the two font packages imported and the font stack `"Inter
  Variable", "Noto Sans SC Variable", system-ui, sans-serif`, the root 16 px and the body text 14 px, no dark
  variant, no link to another host; `<html lang="en">` and the title "CargoLint" (FR-002, FR-006, FR-039)
- [X] T015 [P] Add the shadcn components with `npx shadcn@4.24.1 add alert badge button card collapsible combobox
  input label popover radio-group skeleton slider sonner switch table tabs textarea toggle-group tooltip --yes` in
  `web/` (they land in `web/src/components/ui/`); in `sonner.tsx` remove the `next-themes` import and fix the theme to
  light, and remove `next-themes` from `web/package.json` if the CLI added it (FR-002, FR-038)
- [X] T016 [P] `web/src/test/setup.ts` (the jest-dom matchers for Vitest, the cleanup after each test) and
  `web/src/test/mockApi.ts`: `mockApi(table)` replaces `fetch` by a table of `"METHOD /api/path"` → a fixture or a
  function, records every request (method, path, query, headers, body) and fails the test on a request the table does
  not know or that does not start with `/api/` (FR-041, FR-006)
- [X] T017 [P] `web/playwright.config.ts` and `web/e2e/fixtures.ts`: `testDir` `e2e`, one worker, the list and JUnit
  reporters (`test-results/junit.xml`), `baseURL` `http://127.0.0.1:4173`, Chromium in two projects (added in code
  review round 2; research R-08): `outage`, the teardown project of `chromium`, runs the outage test of T058 (tagged
  `@outage`) alone, after the other tests and in a worker of its own, and `chromium` runs the rest; `webServer` with
  three entries: `${process.env.PYTHON ?? "python"} -m tests.web.offline_api --port 8010` run in the repository root and
  waited for at `http://127.0.0.1:8010/health`; `npm run preview` with `CARGOLINT_API_URL=http://127.0.0.1:8010`, waited
  for at the base address; and `npm run preview -- --port 4174 --bypass-lock` (Vite 8 refuses a second preview process
  of one project unless its lock is bypassed) with `CARGOLINT_API_URL=http://127.0.0.1:8019`, a port where
  nothing listens until the outage test of T058 starts an API there, waited for at `http://127.0.0.1:4174`; no
  `globalSetup` entry yet (T026 adds it together with the file it names); in `fixtures.ts` a `test` whose page records
  every request and fails the test when one goes to another origin than the one the test opened the page on (the base
  address, or `http://127.0.0.1:4174` in the outage test; `data:` and `blob:` allowed), and helpers to check the
  sample, to call the test controls, to read the session reference from `sessionStorage`, and to start and stop an
  offline API on a given port as a child process of the test. The start helper runs the Python executable itself
  (`process.env.PYTHON ?? "python"` with the arguments `-m tests.web.offline_api --port N`; not through a shell or
  `npm`, where a stop on Windows can leave the Python process running and the port bound) in the repository root, as
  the 8010 entry runs, and waits for its `/health`; the stop helper ends the process and waits until the port refuses
  connections; the process is stopped when the test ends, whatever its result (FR-042, FR-005, SC-008)

---

## Phase 4: The Python test helpers and the traceability script

**Purpose**: the offline API the browser tests run against, the guard that keeps a module run with `python -m` away
from a real model, the fixtures the component tests render, the Streamlit baseline of the parity check, the static
checks, and the script that reads the front end's tests (research R-05, R-08, R-10, R-13)

- [X] T018 Write, first: (a) in `tests/unit/test_check_traceability.py`, change the existing assertion on the message
  of the `Spec-PR:` rule (lines 38 to 40; the author's decision of 2026-12-11) so that the message lists `web/` after
  `api/`, and add cases with a made-up feature label such as `997w`, as the file's docstring asks, never with this
  feature's label or ids (`test_the_samples_of_the_traceability_tests_trace_no_existing_feature` scans this file): a
  pull request that changes `web/src/App.tsx` is not spec-only and needs a `Spec-PR:` line; `scanned_files` returns
  `web/src/**/*.test.ts`, `web/src/**/*.test.tsx` and `web/e2e/**/*.ts` of a temporary tree; a requirement referenced
  only in such a file with `export const FEATURE = '997w'` counts as traced for `997w`; (b) `tests/web/__init__.py`
  and `tests/web/test_web_static.py` (`FEATURE = "039"`) with its first test: `"web/"` is in
  `check_traceability.APP_PATHS`, and `scanned_files` of a temporary tree returns a `.test.ts` and a `.test.tsx` file
  under `web/src/` and a `.ts` file under `web/e2e/`, and no other file of `web/`. See them fail (FR-045)
- [X] T019 `scripts/check_traceability.py`: `APP_PATHS` gains `"web/"`; `scanned_files` gains the three patterns; the
  docstring (the app paths and the tests it reads) and the message that lists the app paths name `web/`. T018 passes
  (FR-045)
- [X] T020 Write `tests/web/test_offline_guard.py` and `tests/web/test_offline_api.py` (`FEATURE = "039"`, first). The
  guard, in a subprocess (`python -c`) with `OPENROUTER_API_KEY` set to a dummy value, so that the test process keeps
  its own clients: importing `tests.web.offline_guard` and `tests.web.offline_api` changes neither the key nor the
  three clients; after `tests.web.offline_guard.install()` the key is gone from `os.environ`, building each of
  `agent.llm.OpenRouterRawClient`, `langchain_openai.ChatOpenAI` and `rag.embeddings.OpenRouterEmbeddings` raises, and
  the guard counted three attempts. The offline API: start `python -m tests.web.offline_api --port <free port>` in a
  subprocess with `OPENROUTER_API_KEY` set to a dummy value in its environment; wait for `/health`; open a session,
  `POST /session/checks/sample`, poll the job to `done` and read 12 lines with the counts 1, 7 and 4; check two typed
  lines the recorded outputs know; `GET /__test__/state` then reports `has_key` false and `real_client_calls` 0; set
  the gate through its test control and get 401 without the password and 200 with it; set a step delay and see a job
  still `running` after the first poll; set a call delay and see a re-check still `running` after the first poll;
  stop the process. See them fail (FR-042, FR-047, SC-005)
- [X] T021 `tests/web/offline_guard.py`: `install()` removes `OPENROUTER_API_KEY` from `os.environ`, clears the
  settings cache, and replaces `agent.llm.OpenRouterRawClient`, `langchain_openai.ChatOpenAI` and
  `rag.embeddings.OpenRouterEmbeddings` by functions that count the attempt and raise, as `tests/conftest.py` does
  inside pytest; it returns the guard, whose `calls` is the count; the module does nothing at import.
  `tests/web/offline_api.py` (`python -m tests.web.offline_api --port N`), whose entry point calls
  `offline_guard.install()` before anything else and does nothing at import: then it removes `CARGOLINT_APP_PASSWORD`
  from the environment and clears the settings cache; installs `tests.ui.harness.fake_client` as the client factory,
  wrapped so that it sleeps the set call delay before each answer, and, as the chat-model factory, a scripted model
  that replays the harness's tool-call script for the turn it is given (`SAMPLE_SCRIPT` with the turn's file
  reference when the request names one, the five steps after parsing otherwise) and sleeps the set step delay before
  each step; builds `api.app.create_app(kb=harness.make_kb("sample"))`; adds to this app instance only the two test
  controls (`POST /__test__/gate` sets or clears `CARGOLINT_APP_PASSWORD` and clears the settings cache, `POST
  /__test__/delay` sets the step delay and the call delay: a re-check, a reply and the steps after a decision make no
  agent turn, so only the call delay keeps them running long enough to be seen) and `GET /__test__/state` (`has_key`:
  whether a key is in the environment; `real_client_calls`: the guard's count); writes the settings its shipments open
  with (threshold, hybrid, override switch, floor, origin) to `web/test-results/offline-api-<port>.json`, a file per
  port, so that the instance T058 starts on 8019 does not rewrite the file of 8010 that T070 reads; serves with
  uvicorn on 127.0.0.1 at the given port. Nothing of this is imported by `api/`. T020 passes (FR-042, FR-047)
- [X] T022 [P] Write `tests/web/test_web_fixtures.py` (`FEATURE = "039"`, first): run `python -m tests.web.fixtures
  --write --out <temporary folder>` in a subprocess with `OPENROUTER_API_KEY` and `CARGOLINT_APP_PASSWORD` each set to
  a dummy value (on a machine where the demo password is set, the gate must not refuse the run's requests); it ends
  with exit code 0, and its last line reports the key removed and 0 real clients reached; every name of data-model.md
  §7 has a file under `web/src/test/fixtures/`, and each of these files equals the file of the same name that the run
  wrote, compared as parsed JSON, with a message that names the command to rewrite them (`python -m tests.web.fixtures
  --write`); no file holds a time, a session reference or a secret that was not replaced; importing
  `tests.web.fixtures` runs nothing. See it fail (FR-041, FR-047, SC-004, SC-005)
- [X] T023 `tests/web/fixtures.py`: `build()` returns name → JSON for every fixture of data-model.md §7, through
  FastAPI's `TestClient` on `harness.make_kb()` with planted `harness.store_with(...)` stores for every state of
  `harness.CN_STATES` and the other states the page tests use, the picks of contracts/api-additions.md §1 (among them
  `taric_two` with a typed other HS-6), a running job with finished steps, a queued typed check, a queued re-check
  whose Chinese part is empty, queued steps after a decision, a check that waits for another session's check and a
  failed job (the harness's `JobRecorder`, which the module puts in the place of `ui.jobs.start` itself and takes out
  again in a `finally`, since no pytest `monkeypatch` is there), the sample store for `lines.sample`, both emails, the
  rules with and without a shipment, cost, data, quality with and without rows, origins and the refusals, of which
  `refusal.password` alone sets the gate, for its one request (the variable and the settings cache, set and put back
  as the `gate` fixture of `tests/api/conftest.py` does); times, elapsed seconds and session references are replaced
  by fixed values. `python -m tests.web.fixtures --write [--out DIR]`: the entry point calls
  `tests.web.offline_guard.install()` before anything else, then removes `CARGOLINT_APP_PASSWORD` from the environment
  and clears the settings cache, as the offline API's entry point does (T021), so that the gate refuses no request of
  the run on a machine where the demo password is set; then it builds and writes the files as UTF-8 JSON with LF and a
  final newline into `web/src/test/fixtures/` (or into DIR), prints as its last line that the key is removed and the
  guard's count, and exits with 1 when the count is not zero; the module does nothing at import. Run it and add the
  fixtures to the change set; T022 passes (FR-041, FR-047)
- [X] T024 [P] Write `tests/web/test_streamlit_baseline.py` (`FEATURE = "039"`, first):
  `tests.web.streamlit_baseline.build()` returns 12 lines, each with route, badge, status text, code and confidence,
  the counts 1, 7 and 4, the five settings and the CSV's text; the rows equal `view.row_cells` and
  `store.effective_route` on the store the page path built; after `build()`, `ui.jobs.start` is the function it was
  before; and `python -m tests.web.streamlit_baseline --out <temporary folder>`, run in a subprocess with
  `OPENROUTER_API_KEY` set to a dummy value, ends with exit code 0, reports as its last line the key removed and 0
  real clients reached, and writes the two files with 12 lines and the counts 1, 7 and 4; importing the module runs
  nothing. See it fail (FR-043, FR-047, SC-005)
- [X] T025 `tests/web/streamlit_baseline.py`: `build()` drives the Streamlit path as `tests/api/test_e2e_sample.py:
  page_store` does ("Load sample invoice", "Check all lines" in the harness's `AppTest`, the recorded job run inline
  under `ModelGuard(script=sample_script(…))`), with the harness's `JobRecorder` installed without pytest's
  `monkeypatch`: the module puts `recorder.start` in the place of `ui.jobs.start` itself, puts the original back in a
  `finally`, and stops with an error unless the recorder recorded exactly one job, of kind `check`; it returns the
  baseline. `python -m tests.web.streamlit_baseline [--out DIR]`: the entry point calls
  `tests.web.offline_guard.install()` before anything else, then builds and writes
  `web/test-results/streamlit-sample.json` and `streamlit-sample.csv` (or into DIR), prints as its last line that the
  key is removed and the guard's count, and exits with 1 when the count is not zero; the module does nothing at
  import. T024 passes (FR-043, FR-047)
- [X] T026 `web/e2e/global-setup.ts` (runs `${process.env.PYTHON ?? "python"} -m tests.web.streamlit_baseline` in the
  repository root before the tests, and fails the run when the command fails) and, in `web/playwright.config.ts`, the
  entry `globalSetup` `./e2e/global-setup.ts`: the file exists before the first browser test is written, so the
  browser tests of every story can load the configuration and run in their own phase (FR-042, FR-043)
- [X] T027 [P] Add to `tests/web/test_web_static.py` (first): under `web/src` (tests and fixtures left out) and in
  `web/index.html` no `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`,
  `eval(` or `new Function(`, and no `http://` or `https://` literal but an XML namespace of `www.w3.org`;
  `web/src/lib/limits.ts` holds `agent.config.THRESHOLD_MIN` and `THRESHOLD_MAX`; `web/src/lib/copy.ts` holds
  `ui.view.WAIT` and the three labels of `ui.view.count_cards`; no `.tsx` file exists outside `web/`; no file under
  `app.py` or `ui/` names `web/`; `web/package.json` pins every version exactly (no `^`, `~` or `*`). See it fail
  (FR-006, FR-034, FR-036, FR-040)
- [X] T028 `web/src/lib/limits.ts` (`THRESHOLD_MIN = 60`, `THRESHOLD_MAX = 99`) and `web/src/lib/copy.ts` (the front
  end's static copy of contracts/ui.md, the sentence "Wait for the running check" and the three card labels among it);
  `tests/web/test_web_static.py` passes (FR-030, FR-011, FR-013)

**Checkpoint**: `pytest -q` is green with the new tests; the offline API serves the sample with no key, also on a
machine where the key is set; the fixtures are written and current; Playwright's configuration loads.

---

## Phase 5: The front end's foundation

**Purpose**: the request function, the wire types, the reads with their polling, the shell with the gate (plan
"Project Structure"; data-model.md §1 to §6; research R-03, R-05, R-06)

- [X] T029 [P] Write `web/src/api/client.test.ts` (`export const FEATURE = '039'`, first): a request goes to `/api`
  plus the path; `X-CargoLint-Session` is on every request to `/api/session` and under `/api/session/` once a session
  is open and on no other (`/api/sessions`, `/api/health`, `/api/origins`, `/api/admin/…`); `X-CargoLint-Password` is
  on every request after `setPassword` and on none before; neither value appears in any request's address; the
  reference is read from and written to `sessionStorage["cargolint.session"]`, the password to no storage; an answer
  of the API that is not 2xx throws `ApiError` with `status`, `detail` and `confirm`, a 500 whose body is the API's
  `{"detail": …}` included, and a 4xx without a JSON `detail` with the status text as its `detail`; a 404 "session not
  found" drops the reference, opens a new session once, repeats the request and reports the loss once it is answered;
  one lost reference gets one new session: requests that find the loss while it opens share it, and a request whose 404
  comes after it was stored drops nothing and goes again in it; for no answer of the API's, in both cases of
  data-model.md §5 (a `fetch` that rejects; an answer of status 500 or above whose body is not the API's JSON `detail`:
  a 500 with an empty `text/plain` body, the plain-text 500 "Internal Server Error" of an unexpected error inside the
  API, a 502 with an HTML body, a 504 with no body), `/api/health` decides: a request to `/api/health` itself throws
  `ApiUnreachable`; any other request reads `/api/health` once, at once, and throws `ApiUnreachable` when that read gets
  no answer of the API's either, and `RequestFailed` when it is answered with 200 or 401, with the `status` of the
  answer that came and none after a `fetch` that rejected; so a plain-text 500 from an action while `/api/health`
  answers 200 is a `RequestFailed` with `status` 500, never an `ApiUnreachable`; two requests that fail together lead to
  one read of `/api/health`; a download returns the bytes and the name from `Content-Disposition` (`filename*` first, a
  Chinese name included). See it fail (FR-003, FR-004, FR-005, FR-028, FR-037, SC-010)
- [X] T030 `web/src/api/client.ts`: the one request function with those rules, `openSession`, `setPassword`,
  `download` (FR-003, FR-004, FR-005, FR-028)
- [X] T031 [P] `web/src/api/types.ts` and `web/src/api/types.test.ts`: the wire types of data-model.md §5, the
  additions included, with the fixed-set names typed `string`; the test assigns every fixture of
  `web/src/test/fixtures/` to its type, so `npm --prefix web run typecheck` fails on a disagreement (FR-035, SC-004)
- [X] T032 [P] Write `web/src/lib/format.test.ts` (first): a code cut into its two-digit groups and into the 4-2-2-2
  label, the digits for the clipboard; the chip's look for each `colour` and `accepted` and for an unknown colour;
  money (€0.10, three decimals under one cent, zero), tokens with separators, whole seconds; a country's English name,
  and the code alone for XC, XI, XL, XS and XU. See it fail (FR-009, FR-013, FR-017, FR-032)
- [X] T033 `web/src/lib/format.ts` and `web/src/lib/path.ts` (the screen from the address, changed with the browser's
  history, `/admin` and `/`) (FR-001, FR-017, FR-032)
- [X] T034 Write `web/src/api/queries.test.tsx` (first, with fake timers and `mockApi`): with a job or a queue entry
  in `GET /session`, `session` and `lines` are polled every 1000 ms and never faster, and the open line's detail too
  while a job covers it; with neither, no request is repeated; a 202 makes `session` be read at once; a tracked job
  that left the slot and the queue is read once: `failed` gives its `error`, a typed check of one line gives the line
  to open; a queue entry that waits while the slot holds no job has its job read with `session`, for its label; while
  the API cannot be reached `health` is read every 2 s, and its first answer ends that; the detail's request carries
  `hs6`, `level` and `picked` of the pick and a typed code only 300 ms after the last keystroke; selecting another
  HS-6 clears `level` and `picked`; a write whose request failed is followed by the reads of an answered write (the
  author's decision of 2026-12-11): "Accept" answered with a plain-text 500 while `/api/health` answers 200 throws
  `RequestFailed`, and `session`, `lines` and that line's detail are then read again, so the detail holds what the
  API stored (the second answer, in which the line is accepted); when a read of `session` shows that a job has ended,
  the line list, the open line's detail, the email draft and the cost are read once more at once, and only once (the
  line list also when it was read while the job ran). See it fail (FR-005, FR-012, FR-015, FR-023, FR-037, SC-007).
  Departure, accepted by the author on 2026-12-12: these tests were written after T035's code and committed with it;
  they were checked by mutation instead, each seen to fail with its code broken on purpose
- [X] T035 `web/src/api/queries.ts` and `web/src/api/mutations.ts`: the query keys and hooks of data-model.md §2, the
  polling state, the tracked jobs, the pick's parameters; one mutation per action of plan "Action-to-endpoint map",
  each invalidating the reads it changes, when it is answered and also when its request failed, so that the screen
  shows what the API stored (FR-012, FR-035, FR-037). Departure: built before T034's tests, in the same commit (see
  T034)
- [X] T036 Write `web/src/App.test.tsx` and `web/src/features/gate/gate.test.tsx` (first): `/` shows Check shipment
  and `/admin` Admin; the Check shipment header holds no "Admin" entry, the Admin header holds "Check shipment", and
  going there keeps the session (one `POST /sessions` in the whole test); a 401 from `/api/health` shows the password
  field alone, a second 401 the API's `detail`, a 200 the app; a request that fails and an answer of 502 without the
  API's JSON each show `api-unreachable` when `/api/health` gets no answer of the API's either (at the start, or read
  at once after another request), and a later answer of `/api/health` removes it; while `/api/health` answers 200, a
  read answered with the plain-text 500 "Internal Server Error" shows no `api-unreachable` but the box
  `request-failed` with "The request failed: the API answered 500. Its terminal shows the error.", which goes with
  "Dismiss" and with that read's next answer, and a read whose request fails shows the box with "The request failed:
  no answer came back."; a lost session shows `session-lost` until dismissed; `freshness_warning` and
  `fetch_failures` show as the boxes of contracts/ui.md §2. See them fail (FR-001, FR-003, FR-004, FR-005, FR-037)
- [X] T037 `web/src/main.tsx`, `web/src/App.tsx` and `web/src/features/gate/` (`PasswordGate.tsx`,
  `ApiUnreachable.tsx`, `FailedRequest.tsx`, `SessionLost.tsx`, `KbNotices.tsx`): the query client, the header, the
  screen from the address, the gate and the notices, the box of a failed read among them (FR-001, FR-003, FR-004,
  FR-005, FR-037)

**Checkpoint**: `npm --prefix web run typecheck` and `npm --prefix web test` are green; the app starts, asks for the
password when the API wants one, and opens a session.

---

## Phase 6: User Story 1 - The clerk checks goods descriptions or a file and follows the check (Priority: P1) 🎯 MVP

**Goal**: the input card, the progress, the cards and the table, in the reference's layout.

**Independent Test**: against the offline API, the sample invoice through the screen's own buttons ends with 12 rows
and the cards 1, 7 and 4; component tests render every list fixture.

### Tests for User Story 1 (first; they must fail)

- [X] T038 [P] [US1] Write `web/src/features/check/InputCard.test.tsx`: the two tabs, "Goods description" open first;
  "Check lines" sends each non-empty line of the box as one description, with `origin` only while no shipment is open,
  and is disabled while the box is empty; a 400 keeps the text and shows the `detail` under the box; the three "Try:"
  chips fill the box and send nothing; the notice line reads as contracts/ui.md §3.1 and stands in the Goods
  description tab only; a dropped file or "Load sample invoice" shows "Ready to check: {name}" and enables "Check all
  lines", which sends the file as multipart or calls the sample endpoint; a 400 shows the parser's message under the
  zone; a 413 on the file check shows "The file is too large to check." under the zone, a 413 on the text check "The
  text is too long to check." under the box, and neither shows `api-unreachable`; while `/api/health` answers 200, a
  file check whose request fails, or is answered with a plain-text 500, shows "The file could not be sent. It may be
  over the upload limit." under the zone, a text check answered with a plain-text 500 shows "The request failed: the
  API answered 500. Its terminal shows the error." under the box, which keeps its text, and neither shows
  `api-unreachable` (the reads that follow a failed write are T034's test); with a job or a queue entry in the session
  the zone, the sample button and "Check all lines" are disabled with "Wait for the running check" and "Check lines"
  is not; a 409 with `confirm` opens the replace confirm with the API's question and four counts, "Download CSV first"
  downloads, "Cancel" closes it with no request, "Replace" repeats the request with the confirmation, and the focus
  moves into the confirm and back (FR-007, FR-008, FR-010, FR-011, FR-037, FR-038)
- [X] T039 [P] [US1] Write `web/src/features/check/OriginPicker.test.tsx`: the options are the codes of the `origins`
  fixture with their English names and the code alone where the browser has none; it opens on the shipment's origin,
  else the session's; typing narrows the list; the description and the snapshot caption show (FR-009, FR-005)
- [X] T040 [P] [US1] Write `web/src/features/check/Progress.test.tsx`, `CountCards.test.tsx` and `LineTable.test.tsx`:
  the job's label and, under it, one row per finished step of the fixture's `job.steps` (the mark by `ok`, the tool, "
  (app)" by `run_by`, the summary, the seconds), with nothing read from `step_lines` and no asterisk on screen; with
  no job in the slot, the status line in the label's place and no step; a queued typed check with its descriptions and
  "Waits for the running check"; a queued re-check as "Re-check line {n}: " with the edit's non-empty parts only (the
  fixture's empty Chinese part leaves no " / " in front); queued steps after a decision not listed; a check that waits
  for another session's check with its job's label; a failed job's error until dismissed; four cards with the API's
  counts; "Accept all K ready" with the API's label, hidden at K 0 and while a check runs; "Download CSV" disabled
  with the reason while a check runs; the rows in the array's order, 50 a page with "Page p of P"; per row the chip's
  word and look, the status text as tooltip, the description or "(no readable text)", the need, the code with its
  note, the confidence, the shipment's origin, `data-line-no` and `data-route`; no button on a checking row; the open
  row marked; the foot line; "This shipment has no lines." for a shipment without one; the empty state before any
  shipment (FR-012, FR-013, FR-014, FR-015)
- [X] T041 [US1] Write `web/e2e/check.spec.ts` against the offline API (the scenarios of spec User Story 1): the empty
  state; two typed lines end as two rows; the sample ends with 12 rows and the cards 12, 1, 7 and 4; with a step delay
  set, the running step and seconds show and each finished step is on screen as its row within 2 s of the poll that
  first reports it, a checking row has no button, and "Accept all" and "Download CSV" are unavailable; a second file
  on a checked shipment opens the confirm, and nothing changes before "Replace"; a `.docx` shows the API's message,
  and so does a file of 21,000,000 bytes ("the file is 21.0 MB; the limit is 21 MB"); a 25 MB file shows under the
  drop zone "The file is too large to check." when the API's 413 reaches the page, or "The file could not be sent. It
  may be over the upload limit." when it does not, and never `api-unreachable`: the test accepts either sentence,
  since which one shows depends on how the proxy and the browser end the connection, and which one showed is reported
  to the coordinator (research R-14); a typed line during a check waits and is checked afterwards; a single typed line
  opens by itself; a "Try:" chip fills the box; the page's computed styles carry the tokens (background `#F6F7FB`, the
  accent on "Check lines", 16 px card corners, the input card's border `#ECEDF3`, a font family starting with Inter)
  and `document.fonts.check` is true for a Chinese glyph in "Noto Sans SC Variable" (FR-042, FR-002, FR-008, FR-039,
  SC-007)

### Implementation for User Story 1

- [X] T042 [P] [US1] `web/src/features/check/OriginPicker.tsx`: the combobox of contracts/ui.md §3.1 over `GET
  /api/origins`; a change calls `PUT /api/session/origin` (FR-009)
- [X] T043 [US1] `web/src/features/check/InputCard.tsx`, `GoodsBox.tsx`, `UploadTab.tsx` and `ReplaceConfirm.tsx`, and
  `unsentInput.tsx` (added in code review round 2 and moved above the shell in round 3: the typed text, the waiting file
  and the refusal of their last check, kept when the session is lost, through "The API cannot be reached", the password
  field and a visit to Admin) (FR-004, FR-007, FR-008, FR-010, FR-011)
- [X] T044 [P] [US1] `web/src/features/check/Progress.tsx` (the progress row with the finished steps, the queue, the
  job error), `CountCards.tsx`, `StatusChip.tsx`, `LineTable.tsx` and `EmptyState.tsx` (FR-012, FR-013, FR-014,
  FR-015)
- [X] T045 [US1] `web/src/features/check/CheckScreen.tsx` and `PageHead.tsx`: the lead line, the heading, "Accept all
  K ready" and "Download CSV", the input card, the progress row, the cards, the table with the panel's place beside
  it, the empty state; the line that opens by itself after a single typed line's check. T038 to T041 pass (FR-013,
  FR-015, FR-028)

**Checkpoint**: the sample checks in the React UI against the offline API.

---

## Phase 7: User Story 2 - The clerk opens a line, reads its evidence and decides (Priority: P1)

**Goal**: the detail panel with its summary, four blocks and decisions, every value and availability from the API.

**Independent Test**: each `detail.<state>` fixture rendered; each decision driven through the browser against the
offline API.

### Tests for User Story 2 (first; they must fail)

- [X] T046 [P] [US2] Write `web/src/features/detail/DetailPanel.test.tsx` and `Summary.test.tsx`, over every
  `detail.<state>` fixture: the head ("Line {n} · {N} lines" from the line's number and `summary.lines`, "1 line" for
  one line, and a number above the count shown as it is, "Line 12 · 11 lines"; the chip, the description, the status
  text, the contradiction note, the reply's fields); the summary's five boxes solid exactly where `decided` holds the
  level, the suggested HS-6 digits dashed, "··" where there is no code, the title by `decided.hs6`, the confidence
  with the first caption, the snapshot caption, no summary on a line that asks the shipper or is being checked; "Copy
  {code}" puts the digits of the most specific decided code, else of the selected candidate, on the clipboard, and
  says so when copying fails; the four jump links scroll to their blocks; the foot stays; a checking line shows the
  shimmer and the status text (FR-016, FR-017, FR-018, FR-025)
- [X] T047 [P] [US2] Write `web/src/features/detail/Block2.test.tsx` and `Block3.test.tsx`: the candidates as one
  choice with code, label, confidence and "history only", opened on `preselected` or on "Other HS-6 code" with
  `held_code`; "Why (AI)" with the selected candidate's reasoning text; the estimate caption; selecting a candidate or
  typing a code asks for the detail with `hs6` and renders that answer; the vote rows with the API's `chosen` marks,
  the captions, the explanation; each candidate's precedent with reference, member state, code, validity, description
  and link (FR-020, FR-021, FR-023)
- [X] T048 [P] [US2] Write `web/src/features/detail/Block4.test.tsx`, over the plan of every fixture: the caption; the
  CN-8 lines with the follow sentence; the CN-8 pick table with "model estimate", the precedent and the pre-selection;
  the TARIC-10 pick table with duty, anti-dumping in the destructive colour unless "none", "suggested · n %", the
  pre-selection, the suggestion error, the suggested caption and the CN-8's precedent; the decided box with the API's
  decided line; the tariff box from `decided` with the duty line or the 8-digit note; "Change the code at" with the
  offered levels only, the change note, and a click asking for the detail with `level`; a pick asking for it with
  `picked`; the requirements, all measures in their three groups with "none" for an empty one, the two links and the
  EZT code (FR-022, FR-023)
- [X] T049 [P] [US2] Write `web/src/features/detail/Actions.test.tsx`: the label, the code beside it and the disabled
  state with the reason follow `actions` of each fixture; a click sends what `accept_action` names (`decide_hs6`,
  `confirm_cn8`, `confirm_taric10` → the decision with `level` and `code`; `accept_ready` → the acceptance); an
  unknown action name disables the button and shows the name; "Ask shipper" sends `level` `hs6` when the fixture's
  `accept_action` is `decide_hs6` (among the fixtures `detail.taric_two.hs6-typed`, a line at the TARIC-10 pick with
  another HS-6 typed), the open level of "Change the code at" when one is open, and no level otherwise, and is
  disabled with the API's reason when the fixture names no `ask_action`; a 409 shows "Not confirmed: {detail}" and
  changes nothing else; a plain-text 500 while `/api/health` answers 200 shows "The request failed: the API
  answered 500. Its terminal shows the error." at the buttons by itself, with no "Not confirmed:" in front (the reads
  that follow a failed write are T034's test); after a 200 the panel stays on the line and reads the detail again; on
  a covered line every control of the panel is disabled with the API's reason (FR-023, FR-025, FR-037)
- [X] T050 [US2] Write `web/e2e/decide.spec.ts` against the offline API on the checked sample (the scenarios of spec
  User Story 2): a review line opens with dashed boxes; a typed "Other HS-6 code" changes block 4's CN-8 lines and the
  button's code before anything is written, and "Accept" decides it; line 10's TARIC-10 pick lists nine subdivisions,
  three with anti-dumping, the pre-selected one picked, and picking another and "Accept" makes all five boxes solid
  with "confirmed by you"; in a test of its own, on line 10 again, a typed other HS-6 and then "Ask shipper" asks the
  plain question: the row reads "Ask: what exactly are the goods?" and the question in block 1 lists no TARIC
  subdivision; line 3 reads "auto-completed" and "Accept" makes it "Accepted"; a line flagged by an ICS2 term has both
  buttons disabled with the API's reasons; "Change the code at" CN-8 on a decided line, another pick, "Accept";
  "Accept all 1 ready"; "Ask shipper" on a review line; a malformed typed code gives "Not confirmed: …"; the copy
  button fills the clipboard; a decision's result is on screen within 1 s (FR-042, FR-023, SC-007)

### Implementation for User Story 2

- [X] T051 [P] [US2] `web/src/features/detail/usePick.ts`, `DetailPanel.tsx` and `Summary.tsx` (FR-016, FR-017,
  FR-018)
- [X] T052 [P] [US2] `web/src/features/detail/Block2.tsx`, `Block3.tsx` and `Precedent.tsx` (FR-020, FR-021)
- [X] T053 [P] [US2] `web/src/features/detail/Block4.tsx`, `PickTables.tsx` and `Measures.tsx` (FR-022)
- [X] T054 [US2] `web/src/features/detail/Actions.tsx` and the read-only part of `Block1.tsx` (original, description
  check, wording caption, reason line, question with "Copy question"); the panel wired into `CheckScreen.tsx`; the
  open row shows the detail's `status` code and confidence for the pick. T046 to T050 pass (FR-019, FR-023, FR-025,
  FR-014)

**Checkpoint**: every decision of the Streamlit page can be made in the React UI.

---

## Phase 8: User Story 6 - The front end adds no rule of its own, and Streamlit stays as it is (Priority: P1)

**Goal**: proof that the screen follows the API, shows untrusted text as text, sends nothing elsewhere and keeps no
secret, and that Streamlit is untouched.

**Independent Test**: the contradiction and hostile fixtures; the browser tests of the gate, the lost session and the
unreachable API; the offline suite unchanged but for the assertions the author allowed.

- [X] T055 [P] [US6] Write `web/src/test/contradiction.test.tsx`: from real fixtures with one answer turned (a line
  flagged by a stop word whose `accept_action` is `decide_hs6`; a Ready line with no `accept_action` and a reason; a
  review row whose `badge` is "Accepted" and `colour` `green`; counts that do not match the rows; an offered level on
  a line that asks the shipper; a `decided.taric10` on a row whose chip says "Review"), the table, the cards, the
  summary and the buttons show the answer's values and nothing derived (FR-034, SC-004)
- [X] T056 [P] [US6] Write `web/src/test/hostile.test.tsx`: a description, a file name, a reply, a need, a status
  text, a reason, a question, an email text, a refusal's `detail`, a job's error, a finished step's summary and a
  queue text holding `<img src=x onerror=alert(1)>`, `<script>alert(1)</script>` and Markdown show as that text in the
  table, the tooltip, the panel, the progress row, the queue, the confirm, the email card and the boxes, and no `img`
  or `script` element exists (FR-036, SC-006)
- [X] T057 [P] [US6] Write `web/src/test/keyboard.test.tsx`: with the keyboard alone a line is typed and checked, a
  row opened, a candidate selected, a subdivision picked, "Accept" pressed, the delete confirm opened and cancelled;
  every control has an accessible name; the focus is visible on each (a focus style class) and returns to the opener
  when a confirm closes; a chip's state is in its text (FR-038, FR-039)
- [X] T058 [US6] Write `web/e2e/guard.spec.ts` against the offline API: with the gate set through the test control,
  the app shows the password field alone, "Wrong password." for a wrong entry and the app after the right one, and
  afterwards the address, the history, `sessionStorage` and `localStorage` hold neither the password nor a key, and no
  request's address holds the session reference; a session dropped with `DELETE /api/session` shows the "session was
  lost" notice and an empty screen with a new session; a real outage, with no request aborted or mocked, on the second
  preview server of T017 (`http://127.0.0.1:4174`, its proxy pointing at port 8019): with nothing listening there the
  page shows `api-unreachable` and no other part of the app; the test starts `python -m tests.web.offline_api --port
  8019` with the start helper of T017 (the Python executable itself, in the repository root) and, with no reload, the
  notice goes and the empty state shows with a new session; the test stops that process with the stop helper, which
  waits until port 8019 refuses connections, then types a description and clicks "Check lines", and the notice comes
  back; the test starts the process again, and the notice goes, `session-lost` shows and a new session is open; the
  process is stopped when the test ends, whatever its result; a typed description with markup shows as text in the
  table and the panel; a reload keeps the checked shipment; and, through the fixture of T017, no request of any test
  left the origin its page was opened on (FR-003, FR-004, FR-005, FR-006, FR-036, FR-042, SC-006, SC-008, SC-010)
- [X] T059 [P] [US6] Write `tests/web/test_side_by_side.py` (`FEATURE = "039"`): with the offline API running in a
  subprocess and the Streamlit page in the harness's `AppTest`, the sample checked through the API is absent from the
  page's store and a line checked on the page (the recorded job run inline) is absent from the API's session; the two
  commands of quickstart.md §2 exist (`python -m api`, the `dev` script of `web/package.json`) and name the ports 8000
  and 5173 (FR-040, SC-009)
- [X] T060 [US6] Make T055 to T059 pass: fix what they find in `web/src/` (a derived value, a text rendered as markup,
  a control without a name, a request elsewhere); run `.venv/Scripts/python -m pytest -q tests/ui tests/unit
  tests/integration tests/adversarial` and confirm that no test file under them changed but the ones the author
  allowed: `git diff --stat main -- tests/ui tests/integration tests/adversarial` is empty, and `git diff --stat main
  -- tests/unit` names only `tests/unit/test_check_traceability.py` (and `tests/unit/test_qa_workflows.py` once T071
  is done); and `git diff --stat main -- app.py ui/ package.json package-lock.json playwright.config.ts
  playwright.global-setup.ts tests/e2e-browser/` is empty (FR-034, FR-036, FR-038, FR-040, SC-003). Departure:
  `EmailCard.tsx` and `DeleteConfirm.tsx` were built here, since T056's and T057's tests needed them, before their own
  tests (T064, T061), which were checked by mutation instead (see T034)

**Checkpoint**: the three P1 stories are done: the React UI checks, shows and decides, and adds no rule.

---

## Phase 9: User Story 3 - The clerk updates a line: edit, reply, delete (Priority: P2)

**Goal**: the description field with the re-check, the reply box, the deletion with its confirm.

**Independent Test**: component tests of the three controls; the browser tests on the sample's lines.

- [X] T061 [P] [US3] Write `web/src/features/detail/Block1.edit.test.tsx` and `DeleteConfirm.test.tsx` (first): the
  field holds the current description; "Re-check this line" sends it, and a 400 or 409 shows the `detail` under the
  field; the reply box shows only on a line that asks the shipper, "Apply reply and re-check" sends its text, its
  refusals (an empty reply, a reply over 1,500 characters) show under the box, and while the session shows a job or a
  queue entry the button is disabled with "Wait for the running check" on a line no job covers and sends nothing;
  "Delete line" opens the confirm with the sentence of contracts/ui.md §4, "Cancel" sends nothing, "Delete" calls the
  endpoint, and afterwards the panel moves to the next row of the list or closes; a 409 shows its reason; all three
  are disabled on a covered line (`detail.covered`) with the API's reason, the reply button too (FR-019, FR-024,
  FR-025, FR-026, FR-037). Departure: `DeleteConfirm.test.tsx` came after its code, built in T060, and was checked by
  mutation instead (see T034)
- [X] T062 [US3] Write `web/e2e/update.spec.ts` against the offline API (the scenarios of spec User Story 3): a
  flagged line re-checked with a clear description the recorded outputs know ends in review; an emptied field shows
  "Write the goods description first."; a reply on a line that asks the shipper re-checks that line only and shows the
  reply's fields; deleting line 3 leaves 11 rows, the cards follow, line 12 then reads "Line 12 · 11 lines" in the
  panel's head, and the downloaded CSV has 11 lines; during a delayed check of a typed line (a step delay), which
  covers every line of the shipment, a line that asks the shipper opens with its chip, and its edit, reply, deletion
  and both decision buttons are disabled with "a job is running on this line"; during a delayed re-check of another
  line (a call delay), which covers that line only, a line that asks the shipper has "Apply reply and re-check"
  disabled with "Wait for the running check" (FR-042, FR-016, FR-025, FR-026)
- [X] T063 [US3] `web/src/features/detail/Block1.tsx` (the field, the re-check, the reply box) and
  `DeleteConfirm.tsx`, wired into `Actions.tsx` and `DetailPanel.tsx`. T061 and T062 pass (FR-019, FR-024, FR-026)

---

## Phase 10: User Story 4 - The clerk finishes the shipment: origin, email, CSV (Priority: P2)

**Goal**: the origin change with its message, the email card, the CSV download.

**Independent Test**: component tests of the messages and the card; the browser tests on the checked sample.

- [X] T064 [P] [US4] Write `web/src/features/check/EmailCard.test.tsx` and add to `OriginPicker.test.tsx` (first): the
  card shows while `summary.ask` is above zero, with the count from `line_nos`, the draft's text with its line breaks,
  the switch to 中文 reading the Chinese draft, and "Copy email" putting the text on the clipboard; a change of origin
  shows the API's `message` as a short message, a 400 shows its `detail` at the picker and puts the picker back, and a
  running job does not disable the picker (FR-009, FR-027, FR-037, FR-039). Departure: these tests came after their
  code (the email card, built in T060; the picker's message and refusal, built with User Story 1; the short messages,
  with the shell) and were checked by mutation instead (see T034)
- [X] T065 [US4] Write `web/e2e/shipment.spec.ts` against the offline API (the scenarios of spec User Story 4): the
  origin changed to US on the checked sample shows "Origin US — TARIC rules re-applied to n lines, no model call", and
  the origin column and block 4 read US; with no shipment the message reads "Origin US kept for the next shipment" and
  the next check opens with US; the email card counts the questions, switches to 中文 and copies; "Download CSV" saves a
  file whose name and bytes equal `GET /api/session/export.csv` read by the test, also in the replace confirm; a
  shipment with no asking line has no email card (FR-042, FR-028)
- [X] T066 [US4] `web/src/features/check/EmailCard.tsx`; the origin change's message and refusal in
  `OriginPicker.tsx`; the short messages (`sonner`) in `App.tsx`. T064 and T065 pass (FR-009, FR-027, FR-028)

---

## Phase 11: User Story 5 - The operator uses the Admin screen (Priority: P3)

**Goal**: Rules with the read-only floor, Data, Cost, Quality with the audit export.

**Independent Test**: component tests against the admin fixtures; the browser tests against the offline API.

- [X] T067 [P] [US5] Write `web/src/features/admin/AdminScreen.test.tsx`, `Rules.test.tsx`, `Data.test.tsx`,
  `Cost.test.tsx` and `Quality.test.tsx` (first): the heading and its sentence; the side list "Rules", "Data", "Cost",
  "Quality" and no "Ask the agent"; Rules shows the API's threshold on a slider from 60 to 99, the floor as a value
  with no control, the hybrid switch, their three texts (the threshold's begins "At the HS-6, the higher of this and
  the floor applies."), sends a change with `PUT`, reads the rules again and shows the answer, and shows a 422's
  reason; Data shows each statement of the fixture as it is, "Releases" only when present, the warning and the
  failures, and the disabled "Refresh data (later)"; Cost shows the six figures in the formats of contracts/ui.md §5
  and "—" with no shipment; Quality shows the rows under their keys, the captions, the `empty` sentence with no row,
  the history sentence, and "Export audit trail" disabled with no shipment (FR-029, FR-030, FR-031, FR-032, FR-033,
  FR-037)
- [X] T068 [US5] Write `web/e2e/admin.spec.ts` against the offline API (the scenarios of spec User Story 5): `/admin`
  opens directly with Rules at 85, the floor at 95 and the hybrid search on, and the Rules cards' computed border
  colour is `#E4E4E7`; the threshold set to 90 is kept and the Check shipment screen then shows the lines as the API
  routes them; Data reads as `GET /api/admin/data`; Cost shows the checked sample's figures; "Export audit trail"
  saves the bytes of `GET /api/session/audit.csv` and is disabled before a shipment; the Check shipment header has no
  "Admin" entry, and "Check shipment" in the Admin header returns to the shipment as it was (FR-042, FR-001, FR-002)
- [X] T069 [US5] `web/src/features/admin/AdminScreen.tsx`, `Rules.tsx`, `Data.tsx`, `Cost.tsx` and `Quality.tsx`. T067
  and T068 pass (FR-029, FR-030, FR-031, FR-032, FR-033)

---

## Phase 12: The parity check, CI and the documents

**Purpose**: the sample invoice in React against Streamlit, the CI job, the documents, the last checks

- [X] T070 `web/e2e/parity.spec.ts`: check the sample through the React UI; compare each of the 12 rows with
  `web/test-results/streamlit-sample.json`, which the global setup of T026 wrote (the route from `data-route`, the
  chip's word, the status text from the tooltip, the code, the confidence); the three counts; the five settings
  against `web/test-results/offline-api-8010.json`, the file of the offline API that Playwright's configuration
  started; then "Download CSV" and every column of the file against `streamlit-sample.csv`, the time-dependent columns
  left out and named in the test (FR-043, SC-002)
- [X] T071 Change `tests/unit/test_qa_workflows.py`, first (the author's decision of 2026-12-11; plan "Existing tests
  that change"): the assertion at line 89 becomes `list(load("tests.yml")["jobs"]) == ["offline-suite", "web-tests"]`,
  and a new test asserts that no job of `tests.yml` reads a secret or sets `OPENROUTER_API_KEY`: the file's text holds
  no `secrets.` expression, and `OPENROUTER_API_KEY` is a key of no `env` mapping of the workflow, of a job or of a
  step. Nothing else in the file changes, and no `FEATURE` marker and no id of this feature goes into it
  (`test_the_samples_of_the_traceability_tests_trace_no_existing_feature` scans it). See the job-list assertion fail
  (FR-044, SC-005)
- [X] T072 `.github/workflows/tests.yml`: a second job `web-tests` on the workflow's triggers, with no key and no
  secret: checkout, Python 3.13 with `pip install -e ".[dev]"`, Node 24 (`actions/setup-node@v7`, the npm cache keyed
  on `web/package-lock.json`), `npm ci` in `web/`, `npm run typecheck`, `npm test`, `npx playwright install
  --with-deps chromium`, `npm run e2e`, and the upload of `web/test-results/` when a step fails; the job
  `offline-suite` and the other workflow files are not touched. T071 passes (FR-044, FR-047, SC-005)
- [X] T073 [P] `README.md`: a section "The React UI (stage 2)" with what it is, the three commands and addresses of
  quickstart.md §2, the two exceptions (the agent chat, the switchable notice), how its tests run and that they need
  no key; the "Continuous integration" section names the job `web-tests` and `web/` among the app paths; the
  "Repository layout" names `web/` and `tests/web/`. `CLAUDE.md`: the four commands (`npm --prefix web ci`, `run dev`,
  `test`, `run e2e`) under "Commands" and one line on the offline API. `docs/qa-platform.md`: `web/` among the app
  paths of "Traceability" and the job `web-tests` among the checks to require. `docs/backlog.md`: item 33 records
  stage 2 as built (feature 039), with the two exceptions and what stage 3 needs first (items 38 and 40) (FR-046,
  FR-045)
- [X] T074 `specs/039-react-frontend/traceability.md`: one line `039/FR-###: <reason>` or `039/SC-###: <reason>` for
  each requirement and criterion no test marked for this feature can check (FR-002's agreement with the design
  reference by eye, beyond the tokens T041 and T068 read; FR-044's job, which `tests/unit/test_qa_workflows.py` pins
  without this feature's label; FR-046's documents; the half of SC-003 that is a comparison with `main`; SC-001, which
  no test names: its record is the parity table below, with the test that reaches each row; SC-011, which no test
  names either: it is the traceability check itself, which `traceability.yml` runs on every pull request to main); and
  the parity table of plan.md with, for each row marked "Same" or "New", the test file that reaches it (SC-001,
  SC-011)
- [X] T075 The last run, in this order: `.venv/Scripts/python -m pytest -q` (once with no key in the environment, and
  the three `python -m` helpers once with a dummy key set, as their tests run them); `npm --prefix web run typecheck`;
  `npm --prefix web test`; `npm --prefix web run e2e`; `.venv/Scripts/python scripts/check_spec.py
  specs/039-react-frontend`; the traceability check as CI runs it (quickstart.md §6) with every FR and SC traced; `git
  ls-files --eol` over the changed files (all LF); the `git diff --stat` commands of T060 as it describes them; `git
  diff main -- tests/api/test_admin.py tests/api/test_checks.py tests/unit/test_qa_workflows.py
  tests/unit/test_check_traceability.py` shows the six assertions the author allowed and the new cases of T018 and
  T071, and nothing else; compare the two screens with `design/check-shipment.dc.html` and `design/admin.dc.html` by
  eye at 1440 px and note each difference that contracts/ui.md §6 does not list; write down for the coordinator what
  the feature pull request's description must carry: the `Spec-PR:` line, the `spec-change:` line for
  `specs/035-api-layer/contracts/api.md`, and the sentence that names the change to `tests/unit/test_qa_workflows.py`
  (the pinned job list grew by `web-tests`; no job reads a secret or sets the key), because that pin came from PR #8's
  security review (SC-001, SC-003, SC-005, SC-011, SC-012, FR-044)

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1** first. **Phase 2** (the API's additions) needs Phase 1 and nothing of `web/`.
- **Phase 3** (the scaffold) needs Phase 1; it can run beside Phase 2.
- **Phase 4** needs Phase 2 (the fixtures hold the additions) and Phase 3 (`web/src/` exists); T018 and T019 need
  neither.
- **Phase 5** needs Phases 3 and 4.
- **US1** needs Phase 5. **US2** needs US1 (the table opens the panel). **US6** needs US1 and US2.
- **US3** and **US4** need US2; **US5** needs Phase 5 only. US3, US4 and US5 can run beside each other.
- **Phase 12** needs every story: T070 needs US1 and T026; T072 needs T071 and every test to exist; T074 and T075
  are last.

### Tests before code

- Within Phase 2: T002, T003 and T004 are written and seen to fail before T005 to T009.
- An existing test changes before the code that needs it: T004 before T007 and T009; T018 before T019; T071 before
  T072.
- A helper's test before the helper: T020 before T021, T022 before T023, T024 before T025; T026 follows T025, whose
  module it runs.

### Within a story

The test tasks come first and are seen to fail; component tests before components (three departures: see plan
"Constitution Check", row VII); the browser test of a story is written with its component tests and passes when the
story's last implementation task is done. Playwright's configuration loads from T026 on, so each story's browser test
runs in its own phase.

### Parallel opportunities

- T005 to T009 touch the same files of `api/` and run one after another; T011 runs beside them.
- T014 to T017 after T012 and T013. T022, T024 and T027 beside T020.
- T029, T031 and T032; then T038, T039 and T040; then T046 to T049; T055 to T057 and T059.
- T073 beside T070; T071 and T072 one after the other.

## Parallel Example: User Story 2

```text
T046 DetailPanel and Summary tests      T047 Block 2 and Block 3 tests
T048 Block 4 tests                      T049 Actions tests
then
T051 the panel and the summary          T052 blocks 2 and 3          T053 block 4
then T054 (the actions, block 1's read-only part, the wiring) and T050's browser tests green
```

## Implementation Strategy

- **MVP**: Phases 1 to 6: the API's additions, the scaffold, the helpers, the foundation and US1. The clerk can check
  lines in the React UI and read the table; the parity check's rows already compare.
- **The P1 set**: then US2 and US6. This is the first state worth showing: every decision, with the proof that no
  rule lives in the browser.
- **Then** US3, US4 and US5 in any order, and Phase 12.
- **Commits**: nothing is committed or pushed before the coordinator says so. Until then a task's files join the
  change set of the working tree. When the coordinator allows it: the API's additions in their own commits (T002 to
  T011), as feature 035's refactor was; then one commit per task or per test-and-code pair.
- **Stop and ask** the coordinator, and wait: when a task seems to need a change under `app.py`, `ui/`, `agent/`,
  `tools/` or `rag/`; when the API would need a seventh addition; when an assertion of an existing test would have to
  change other than the six the author allowed, which are the four of T004 in `tests/api/test_admin.py` and
  `tests/api/test_checks.py`, the message assertion of T018 in `tests/unit/test_check_traceability.py` and the
  job-list assertion of T071 in `tests/unit/test_qa_workflows.py`; when a version of plan "Dependencies" cannot be
  installed as pinned; when the 25 MB upload of T041 shows neither of its two sentences.
