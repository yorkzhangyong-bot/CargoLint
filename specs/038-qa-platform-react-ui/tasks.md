---

description: "Task list for feature 038, the QA platform starts the API and the React UI"
---

# Tasks: The QA Platform Starts the API and the React UI

**Input**: Design documents from `specs/038-qa-platform-react-ui/`

**Prerequisites**: plan.md, spec.md (with the decisions and answers of 2026-12-14 and 2026-12-15), research.md,
data-model.md, contracts/platform.md, contracts/callers.md, contracts/suites.md, quickstart.md,
proof/generate-spec.md.

**Tests**: included and written first, all offline. A test task comes before the task it tests and must fail until
then. A test that pins what already holds (T009, T026, T030 and two tests of T015) cannot fail first; it is seen to
fail once against a planted violation, and where the plan says so the planted case stays in the file as a test of
its own. No test calls a model, OpenRouter or any host but 127.0.0.1.

**Paid runs**: four tasks are gates (T020, T048, T051, T059). At a gate the question goes to the author through the
coordinator, with the command or event, the estimate and the cap, and the work waits for the answer. No push that
could start an agent is made before its gate. C is the DeepSeek charge of generate run 49033728049 (2026-12-12),
which the author gives before the first estimate (research R-14). Only the cost of single runs is written into a
file or a pull request, never a balance or a key's usage.

**Watched pushes** (spec FR-050, FR-051): every push of the pin PR and of the feature PR also starts the Streamlit
run, which holds the agents' key. Each push may spend up to one triage run (0.59 × C, cap 1.18 × C). The author
approves that figure once, at T020, for every push of the pin PR. The feature PR's pushes have no gate: the
author's answer of 2026-12-15 covers them at the dollar figure approved at T020, and T044 cites both. The author
is asked again only if C changes or a push would pass the cap. After every such push the Streamlit run is watched
with `watch_run` (quickstart.md §5). The sign of a failed test is the job "qa / Triage" queued or in progress
instead of skipped, because the platform's test job ends green also when a test failed. Then the run is cancelled
at once, the work stops, and the author is asked, with an estimate. From the key's commit (T050) until the merge,
the React run of each push of the feature PR is watched in the same way, by "qa-react / Triage"; the heal proof
keeps its own approval. After the merge the approved cost statement applies, except the fifth docs PR (T061).
"Push" in a task of Phases 3 and 7 to 10 always means a watched push, and so does a push of T061.

**Existing tests that change**: none, in either repository (plan "Existing tests that change"). New tests go to new
files, plus one new function in `tests/unit/test_check_traceability.py` (T024). `tests/unit/test_qa_workflows.py`
stays byte for byte. A task that finds an existing assertion in its way stops and asks.

**Organization**: by pull request, in the author's order: the platform PR (Phase 2), the pin PR (Phase 3), the
feature PR (Phases 4 to 10), then, after the merge, the generate proof on `main` and the documents PR (Phase 11).
The spec pull request, this folder, comes before all of them and is the coordinator's. Each task names its
repository through its phase and ends with the requirements and criteria it serves. Nothing under `web/`, `api/`,
`app.py`, `ui/`, `agent/`, `tools/`, `rag/`, `tests/e2e-browser/`, `tests/web/`, `playwright.global-setup.ts`, the
root `package.json` and its lock file, `.github/workflows/tests.yml` or `.github/workflows/traceability.yml` changes
in any task. Every new file is LF, UTF-8 without a byte-order mark; an edited file keeps its line endings. Nothing
in the main checkout `C:\ai\CargoLint` is written.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story the task belongs to (US1 … US6)
- A Python test of this feature carries `FEATURE = "038"` and bare ids (docs/qa-platform.md, "Traceability"). The new
  function in `tests/unit/test_check_traceability.py` carries neither: that file's samples must trace no existing
  feature
- A test file with this feature's marker holds no id of another feature, in a string or in a comment, also not
  written with its feature (`039/FR-010`): the traceability script counts every such token of a marked file for
  feature 038 (plan "Traceability"). Where a test needs feature 039's ids, it computes them
- A comparison with CargoLint's `main` uses `public/main` after `git fetch public main` in the worktree
  (quickstart.md §7); in the platform's working copy it uses `origin/main`
- "Commit" and "push" in a task mean: when the coordinator says so

---

## Phase 1: Setup

**Purpose**: the spec pull request's number and two working copies

- [x] T001 Take from the coordinator the number of the merged spec pull request; it is the `n` of every
  `Spec-PR: #n` line and of the platform PR's link. Confirm that `main` holds `specs/038-qa-platform-react-ui/`
  (FR-047)
- [x] T002 [P] Create the CargoLint worktree's environment (quickstart.md §1): `uv venv .venv --python 3.13`, the
  version of CI's offline suite, `uv pip install -e ".[dev]"`, `npm ci`, `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright
  install chromium`, `npm --prefix web ci`; run `env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD
  .venv/Scripts/python -m pytest -q` on the unchanged branch and note the pass count as the starting point (2308
  passed on 2026-12-15, at 70cb51d with this folder, on Python 3.12). No knowledge base is built or copied (SC-006)
- [x] T003 [P] Get a working copy of `yorkzhangyong-bot/agentic-qa-platform` for the platform PR, in the place the
  coordinator names, on a branch `feat/heal-label` from its `main`; the author's clone `C:\ai\agentic-qa-platform`
  is read only. Run `bash tests/run-tests.sh` on the unchanged branch and note the result, and which engines
  (`claude`, `opencode`) are installed for the engine cases. This working copy is also where the dry runs of T017
  and T040 take the platform's script from (FR-008)

---

## Phase 2: The platform PR (repository `yorkzhangyong-bot/agentic-qa-platform`)

**Purpose**: one heal pull request per caller, and the test folder as a documented value
(contracts/platform.md; research R-06, R-07). Every path in this phase is a path of the platform's repository.

**Independent Test**: `bash tests/run-tests.sh` passes with the new tests, and with `heal_label` left out the
search, the label and the branch are the ones of c82a2ae and no label step runs.

- [x] T004 [US2] In `tests/run-tests.sh`, add the section "test-and-heal.yml, heal_label input" with the static test
  `heal-label-wiring` (contracts/platform.md §4, first row, without the place, the `if` and the token of the label
  check, which T007 adds), written like `healer-input-wiring`, and describe the new tests in the file's header
  comment. It also pins that the check step's own text sets `LC_ALL=C` where it compares. Run it and see it fail
  (FR-005)
- [x] T005 [US2] In `tests/run-tests.sh`, add the replays `heal-label-check`, `heal-label-default-search` and
  `heal-label-own-search` (contracts/platform.md §4): each takes the step's own `run` block from the workflow and
  runs it with a stand-in `gh` on the path, a script in the test's work folder that logs its arguments and answers
  `pr list` by the `--label` it was given. The default search is compared word for word with the command of
  c82a2ae; its part on the label step comes with T007. Run them and see them fail (FR-005)
- [x] T006 [US2] In `.github/workflows/test-and-heal.yml`: the input `heal_label` after `healer`; the step "Check
  the heal label" as the test job's second step; `HEAL_LABEL` in the heal job's `env`; `--label "$HEAL_LABEL"` and
  the two messages in "Look for an open auto-heal pull request"; the two expressions of "Open or update pull
  request" (contracts/platform.md §1 and §2). T004's and T005's tests pass; `healer-input-wiring` still passes
  (FR-001, FR-002, FR-003)
- [x] T007 [US3] In `tests/run-tests.sh`, add the replay `heal-label-exists` (contracts/platform.md §4), for
  `auto-heal-react`: the label listed, listed with capitals, not listed, the list failing; and that after a failed
  check no step that opens, updates or comments on a pull request runs. Add to `heal-label-wiring` the place of the
  label check, right after "Check the platform checkout", its `if`, word for word, its `GH_TOKEN`, and that `gh label`
  stands in no other `run` block. Add to `heal-label-default-search` the part that shows that the default path runs no
  label step: for a caller without the setting, for an empty value and for `auto-heal` written out, the check's `if`
  is false, and the stand-in `gh` gets the one search and no `label` call. Run the three and see them fail. In the
  platform PR's first round this task tested a step that created the label; fix round 1, after the review of
  2026-12-15, put the check in its place (FR-005)
- [x] T008 [US3] In `.github/workflows/test-and-heal.yml`, add the step "Check that the heal label exists" right after
  "Check the platform checkout", with its `if`: the label not being `auto-heal` (contracts/platform.md §2). No step
  creates a label. T007's tests pass (FR-004)
- [x] T009 [P] [US2] In `tests/run-tests.sh`, add the static test `test-dir-wiring` for both workflows
  (contracts/platform.md §4). It passes on the unchanged workflows, since it pins what holds; see it fail once on a
  copy of a workflow with one job's `TEST_DIR` taken out (FR-007)
- [x] T010 [US2] The engine cases for `TEST_DIR` (contracts/platform.md §5): in `tests/engine-permissions/check.py`
  start the engine with `TEST_DIR=tests`, let the stand-in for `npx playwright` print its second line, and add the
  four cases for both engines; in `tests/playwright-healer/fake_mcp.py` add `TEST_DIR` to each tool's answer. Every
  existing case keeps its marker and passes. Where the engines are installed, run `python3
  tests/engine-permissions/check.py claude <work folder>` and the same for `opencode`, and once more with another
  value in the engine's environment, which the stand-ins must then show (FR-007)
- [x] T011 [P] [US2] The platform's documents (contracts/platform.md §6): `README.md` (the row for `heal_label`; the
  two `test_dir` rows; "Pull request."; the diagram of "How it works"; onboarding steps 4, 7 and 9; the part "Two
  suites in one repository"; the new tests in "Development"), the header comment of
  `.github/workflows/test-and-heal.yml`, `templates/caller-test-and-heal.yml` (the commented `heal_label` line; the
  comment on its `test_dir` line) and `BACKLOG.md` (one ticked line). No text says that the heal job creates a label
  (FR-006, FR-008)
- [x] T012 [US2] Run `bash tests/run-tests.sh` whole. Check with `git diff origin/main -- tests` that no assertion
  of an existing test changed: additions, and the three changes to the stand-ins of T010. Commit, push and open the
  platform PR; its description says what the input does, that nothing changes without it, how it is tested, and
  names CargoLint's spec pull request (`yorkzhangyong-bot/CargoLint#n`). List its checks after the push (`ci.yml`,
  and `browser-install.yml`, which runs when a workflow changes) until all are green. On the engine cases for
  `TEST_DIR`: the local check holds so far; the platform's CI, on Linux with the engine versions the workflows
  install, decides. **If a case fails there, the work stops and the author is asked** (the fallback of answer 2: the
  choice by the app's address) (FR-005, FR-007, FR-008, SC-004)
- [x] T013 [US2] Wait for the author's merge. Then read the platform PR's merge commit from the pull request itself,
  with `gh pr view <n> --repo yorkzhangyong-bot/agentic-qa-platform --json mergeCommit`, and that commit's
  committer date (quickstart.md §6): these are `<sha>` and `<date>` of every caller. The head of the platform's
  `main` is the same commit only while nothing else has merged after it. Start no run of another consumer (FR-010)

**Checkpoint**: the platform's `main` holds `heal_label` and the documented `TEST_DIR`; its suite is green.

---

## Phase 3: The pin PR (CargoLint, branch `pin-qa-platform`)

**Purpose**: the new pin with the two settings the newer platform needs, and nothing else
(contracts/callers.md §1, §6; research R-08, R-09, R-12). The branch has no feature label on purpose: it changes
tests, and on a `038-…` branch the traceability check would ask for the whole spec.

**Independent Test**: the pin PR's Test & heal run is green, and its diff of the two Streamlit callers holds the
pin, the scratch paths and the bytecode switch, with their comments, and nothing else.

- [x] T014 [US2] Create the branch `pin-qa-platform` from the current `main` of CargoLint, in a worktree of its own
  as the coordinator sets it up, with the environment of T002 (FR-047)
- [x] T015 [US2] Write `tests/unit/test_qa_callers.py` (new, `FEATURE = "038"`, offline), with helpers that take the
  workflows' folder as a parameter, and the three tests of contracts/callers.md §6: every caller of the platform
  names one full SHA with its date; the Streamlit callers switch bytecode off and name their scratch paths; the
  Streamlit callers are otherwise as they were, the expected command being today's text. The second fails on the
  unchanged callers. The first and the third pin what holds: add for each a test on a planted folder (two different
  SHAs; a caller with a changed trigger) that the helper must refuse. The file names no requirement of another
  feature (FR-016)
- [x] T016 [US2] In `.github/workflows/test-and-heal.yml` and `.github/workflows/generate-tests.yml`: the pin
  `@<sha> # main <date>`, `PYTHONDONTWRITEBYTECODE=1` before `pipx run`, `scratch_paths: store/, data/taric.jsonl`,
  and the comments beside them. Nothing else. T015's tests pass, and `tests/unit/test_qa_workflows.py` passes
  unchanged (FR-010, FR-011, FR-012, FR-013)
- [x] T017 [US2] The dry run of the workspace check around the Streamlit app (quickstart.md §4, the Streamlit case),
  with the platform's script at `<sha>`, taken from T003's working copy after a fetch there and never from the
  author's clone, in a worktree that has no knowledge base of its own. It must end "as recorded", with the scratch
  files deleted. Bytecode named: the switch is missing from the command. Another fixed path named: **stop and ask
  the author** before it is added. Keep the script's last lines for the description (FR-012)
- [x] T018 [P] [US2] `docs/qa-platform.md`, the pin PR's part: "The app in CI" (the bytecode switch; the workspace
  check, what it stops and what the scratch paths are; the demo knowledge base fetched a second time in a job that
  runs agents), "Reviewing the platform's pull requests" (what the workspace check now stops, and what a reviewer
  still checks), "Updating the platform" (the new pin in the example; `tests/unit/test_qa_callers.py` beside the
  existing test) (FR-015)
- [x] T019 [US2] Run the offline suite whole: the pass count of T002 plus the new tests. `git diff public/main --stat
  -- tests` names `tests/unit/test_qa_callers.py` only. Read what changed on the platform between e078619 and
  `<sha>` from the compare view, as "Updating the platform" says, and write the list of what a CargoLint run can
  meet, starting from research R-09 (FR-010, FR-016, SC-006)
- [x] T020 [US5] **Gate, paid.** Ask the author through the coordinator: for C, unless it was given; and for the one
  approval that covers every push of the pin PR (the author's answer of 2026-12-15). Each push may spend up to one
  triage run: 0.59 × C (7.5 of the reference run's 12.65 agent minutes, research R-14), with a cap of 1.18 × C. The
  request names the rule: the Streamlit run of each push is watched and cancelled as soon as its test job has
  failed, and past the cap the author is asked again. Wait. No push of this branch before the answer (FR-014,
  FR-050)
- [x] T021 [US2] Commit, push and open the pin PR. Its description: `Spec-PR: #n`; the three settings; the list of
  T019; the dry run's result of T017; the approval of T020. Watch the Streamlit run of this push from its start
  with `watch_run <id> "qa / Triage"` (quickstart.md §5). The test job ends green also when a test failed; the
  sign of a failed test is the job "qa / Triage" queued or in progress instead of skipped. Skipped, and the run
  green: list every check again (`offline-suite`, `web-tests`, `traceability`, `browser-tests`) and hand the pull
  request to the author. The sign: the run is cancelled at once; **stop and ask the author** with an estimate
  before any further paid step, and report what the triage agent did if it had started. Every further push of the
  pin PR, after a review for example, is watched in the same way under the approval of T020 (FR-014, FR-047,
  SC-003)
- [x] T022 [US2] Wait for the author's merge of the pin PR

**Checkpoint**: `main` of CargoLint runs the Streamlit suite on the new platform; a later heal or generate job of a
Streamlit caller passes the workspace check.

---

## Phase 4: The feature PR, foundations (CargoLint, branch `038-qa-platform-react-ui`)

**Purpose**: the new pin on the feature branch, the traceability script and the guard on the test routes. From here
to Phase 10 every path is a path of CargoLint, on the feature branch.

- [x] T023 Take `public/main`, with the pin PR, into the branch `038-qa-platform-react-ui`. Run the offline suite:
  `tests/unit/test_qa_callers.py` passes there (FR-020)
- [x] T024 [P] [US4] In `tests/unit/test_check_traceability.py`, add one function, with a made-up feature label, for
  the React suite's folder (contracts/suites.md §4): two `.ts` files under `tests/e2e-react/` of a temporary folder
  are scanned, a `README.md` beside them is not, and a bare id under the marker is traced. Run it and see it fail.
  No existing function of the file changes (FR-036)
- [x] T025 [US4] In `scripts/check_traceability.py`: a constant for `tests/e2e-react`, its `*.ts` files in
  `scanned_files`, and the folder in the module's description. T024's function passes; the file's other tests and
  `tests/web/test_web_static.py` pass unchanged (FR-036)
- [x] T026 [P] [US1] Write `tests/api/test_test_routes.py` (new, `FEATURE = "038"`, offline) with the three tests of
  contracts/suites.md §5: no path of the product application starts with `/__test__`, and each of the three routes
  is answered 404 there; nothing under `api/` imports from `tests`, with the scanner of
  `tests/api/test_guardrails.py`, and a planted package that does import from `tests` is refused; the offline API's
  application, built in-process, has the three routes, and with a password set each is refused without it and
  answers with it, the password cleared and the environment restored afterwards. They pass on the unchanged code;
  see the first fail once with a route `/__test__/x` added to the application inside the test's own process
  (FR-040, FR-041, SC-009)

---

## Phase 5: The root setup and the React suite (User Stories 1 and 6)

**Purpose**: the root Playwright setup picks the suite by `TEST_DIR`; the 53 kept tests become the React suite, each
one checked (contracts/suites.md §1 to §3; research R-06, R-10)

**Independent Test**: `TEST_DIR=tests/e2e-react npx playwright test` passes on the author's machine against the two
programs, and `npx playwright test --list` without `TEST_DIR` lists the Streamlit suite's tests as before.

- [x] T027 [US1] In `tests/unit/test_qa_callers.py`, add the test of the root Playwright setup (contracts/suites.md
  §1): on the file's text, the choice by `TEST_DIR`, the `streamlit` block with each of today's lines, the `react`
  block with one worker, `retries: 0` and neither a global setup nor a web server, and no `process.env.CI` and no
  other `retries` in the whole file; and, where `node_modules/@playwright/test` exists, what `npx playwright test
  --list` lists with and without `TEST_DIR`, and the settings Playwright resolves for `TEST_DIR=tests/e2e-react`
  (`--list --reporter=json`), which are the same with `CI=true` and with `CI` empty: no retry in any project, one
  worker. Before the change, note the list of the Streamlit suite's tests that the unchanged setup gives. Run the
  test and see it fail (FR-031, FR-044)
- [x] T028 [US1] `playwright.config.ts` as contracts/suites.md §1, the React settings with `retries: 0` and the file
  without a read of `CI`. T027's text part passes; `npx playwright test --list` without `TEST_DIR`, and with
  `TEST_DIR=tests/e2e-browser`, gives the list noted in T027 (FR-031)
- [x] T029 [US6] Create `tests/e2e-react/` from the six files of `public/auto-generate/49033728049`, each taken with
  `git show` into its place (contracts/suites.md §2), with the three changes of that section: the four imports,
  `const FEATURE = '039';`, the notes at the top of the spec file and the fixture file. `TEST_DIR=tests/e2e-react npx
  playwright test --list` lists 53 tests in one file, and T027's test passes whole. After code review round 1 of the
  feature PR (the author's answer of 2026-12-16) the spec file's `afterEach` moves into an automatic fixture of
  `react-fixtures.ts` that clears the password first, then resets the delay and drops the session, and every spec
  file imports `test` from it (FR-030, FR-032, FR-036)
- [x] T030 [US6] Write `tests/unit/test_react_suite.py` (new, `FEATURE = "038"`, offline), on the files' text: the
  numbers of the 53 kept tests are all there; no `.only`, no `.skip`; `test.fixme` only under a comment `// blocked
  by #<n>: …`; no `waitForTimeout`, no bare `setTimeout`, no `test.slow`, no `test.describe.configure`, no time
  limit above 60 000 ms; no `try` or `catch` within five lines of an assertion, counted as the platform's
  anti-cheat script counts it, so not inside a string or a comment (the test id `try-chip` is no hit); no day count
  of the freshness warning; the fixture file's automatic cleanup clears the password first, then resets the delay
  and drops the session, and every `*.spec.ts` of the folder imports `test` from the fixture file, not from
  `@playwright/test` (code review round 1);
  `scripts/check_traceability.py` scans the folder's `.ts` files and reads feature 039's ids from the spec file.
  For that last check the test computes feature 039's ids, from the bracketed ids of the spec file's titles, and
  writes none of them out, in a string or in a comment: with this file's marker each such token would count for
  feature 038. Each rule has a planted copy in a temporary folder that the same check refuses (FR-032, FR-033,
  FR-034, FR-035, FR-036, SC-002)
- [x] T031 [US6] Start the two programs (quickstart.md §3) and run all 53 tests with `TEST_DIR=tests/e2e-react npx
  playwright test`. Write down for each failing test its number, its title and the first lines of its error, and
  compare with research R-10 (42 passed and 11 failed on 2026-12-14) (FR-032)
- [x] T032 [US6] Handle each failing test by hand, one at a time (contracts/suites.md §3; spec FR-033), reading the
  test, the screen and the clause in `specs/039-react-frontend/spec.md`, `specs/039-react-frontend/contracts/ui.md`,
  `specs/039-react-frontend/contracts/api-additions.md` and `specs/035-api-layer/contracts/api.md`: correct the
  locator or the wait; or correct the expectation, with the clause in a comment at the corrected line; or correct
  the input, with its clause there too, only where the test's own purpose is not the refusal of that input, read
  from its title, its steps and what it asserts, while a test that is meant to check a refusal keeps its input; or,
  where the React UI contradicts feature 039's spec, open an issue with the test's name, the clause and what the
  screen shows, and mark the test `test.fixme` with `// blocked by #<n>: …`. A wait whose limit is itself the
  requirement the test asserts counts as an expectation, not as a wait to correct: it changes only to follow its
  clause, cited at the line, and its limit is never raised because the element comes a moment later; when the
  React UI is slower than the clause says, the test gets an issue and `test.fixme`. Kept test 4 is the case: the
  2 000 ms of its `toHaveCount` are the two seconds of feature 039's SC-007 and stay. No assertion is removed or
  weakened and no test is taken out. Research R-10 has a first reading of the eleven, tests 33 and 57 among them;
  feature 039's spec decides. Kept test 6 is decided there: it is about the replacement, so its input becomes
  `description,quantity` with its two descriptions. Repeat until the suite passes three times in a row, each test
  on its first attempt. **Stop and ask the author** when a test can be made to pass only by changing a file under
  `web/` or `api/`, or by none of the three ways (FR-033, FR-034, FR-035)
- [x] T033 [US6] Write `specs/038-qa-platform-react-ui/kept-tests.md`: one row for each of the 53 tests with its
  number, its title, its outcome (unchanged, corrected, `test.fixme`), for each corrected expectation and each
  corrected input the clause it follows, and for a marked test its issue; and the totals. Each title stands in a
  code span, because the titles carry feature 039's ids in brackets, and a clause of feature 039 is written with
  its feature ("feature 039's FR-026"): the spec check would read a bare id as this feature's. Run
  `scripts/check_spec.py specs/038-qa-platform-react-ui` afterwards: it passes with no warning (FR-032, SC-002)
- [x] T034 [P] [US6] Write `tests/e2e-react/README.md` (contracts/suites.md §2): the app under test and its recorded
  answers, the inputs that have answers, the test routes and the fixture's helpers, the rules of contracts/suites.md
  §3, how to run the suite by hand (FR-034)
- [x] T035 [US6] Run `tests/unit/test_react_suite.py`, `tests/unit/test_qa_callers.py` and the suite once more;
  `git status` shows nothing changed under `tests/e2e-browser/`, `web/` or `api/` (FR-030, SC-002)

**Checkpoint**: the React suite is green on the author's machine and the Streamlit suite's list is what it was.

---

## Phase 6: The React callers, without the agents' key (User Stories 1, 4 and 5)

**Purpose**: the two callers that start the two programs, in their first state, which cannot spend
(contracts/callers.md §2 to §6; research R-01 to R-05, R-14)

**Independent Test**: the offline suite passes with the callers' tests, and neither file holds a secret.

- [x] T036 [US1] In `tests/unit/test_qa_callers.py`, add the React callers' tests (contracts/callers.md §6): their
  names, jobs, triggers and permissions; the start command, equal in both, with each part in its order, `CI=true`
  among them, and none of the forbidden words; the addresses, the time limit, the Node version, the engine and the
  test folder; no secret of the app; the job `browser-tests-react`; the heal label; no scratch path, or fixed ones
  only. The test of the one pin now expects four files. Run them and see them fail (FR-044, SC-005)
- [x] T037 [US1] Write `.github/workflows/test-and-heal-react.yml` (contracts/callers.md §2 and §3), without a
  `secrets:` block, with a comment at its top: what it runs and against what, that it runs on the pull request that
  changes it, what a failing run costs once the key is there, and where the documents are (FR-020 to FR-024,
  FR-026, FR-027, FR-029)
- [x] T038 [US4] Write `.github/workflows/generate-tests-react.yml` (contracts/callers.md §2 and §4), without a
  `secrets:` block, with a comment at its top. T036's tests pass (FR-020 to FR-025, FR-029)
- [x] T039 [US1] Try the start command before any push. First its parts: the two programs as quickstart.md §3
  starts them, both answering at the ready address. Then the command itself, word for word from the caller, with
  the real programs, under the platform's `scripts/app-server.sh` in WSL (quickstart.md §3, "The start command
  itself, under Linux"): start; one program killed, and nothing listens; stop; start again, with the installs and
  the build reused; stop, and nothing listens; once for each of the two programs. This run is required before the
  heal proof's gate (T051): in CI the test job and the triage job start the app once, so the first stop and second
  start of the real command would otherwise happen in the heal job of the paid heal proof, after the healer has
  spent. WSL had neither Node nor `uv` nor `pipx` on 2026-12-15. The task installs them there without asking,
  within the author's limits of 2026-12-15: at user level only, Node 24 through nvm or fnm, `uv` into
  `~/.local/bin`, and `pipx` beside it with `uv tool install pipx`; nothing system-wide, so no `sudo`. With `pipx`
  there the command runs word for word. The task reports to the author, through the coordinator, what it installed
  and where, `pipx` included. A program left listening, or a second start that fails: **stop and ask the author**.
  If the run cannot be made within those limits, write that down for T051, whose request then says that the
  restart is first exercised inside the paid run (FR-022, FR-023, FR-024)
- [x] T040 [US1] The dry run of the workspace check around the two programs and the React suite (quickstart.md §4,
  the React case), with the platform's script from T003's working copy, as in T017. It must end "as recorded".
  Bytecode named: the switch is missing. A fixed path named, Vite's lock of the running preview included (research
  R-08): **stop and ask the author**; after the answer it goes into `scratch_paths` of both React callers. Keep the
  script's last lines for the description (FR-028)
- [x] T041 [P] [US1] `docs/qa-platform.md`, the feature PR's part: "What runs when" (the two React workflows; all
  four callers at one pin), "Required checks" (`browser-tests-react`, when the author adds it, and that the
  platform's own jobs are no substitute), "Secrets" (the React callers pass the agents' key only), a part on the
  React UI in CI (the two programs and why they are the offline API and the built React UI, the command, the ready
  address, Node 24, the two suites and the choice by `TEST_DIR`), "Browser tests" (the React suite and how to run it
  by hand), "Generating tests" (the React generate caller, and what an agent can explore on recorded answers),
  "Reviewing the platform's pull requests" and "Labels" (`auto-heal-react`, created by hand once before the key's
  commit; the heal job checks it and creates none), "Cost" (a React run: free while green; the events that start an
  agent), "Updating the platform" (four callers), "Traceability" (the React suite's folder) (FR-026, FR-045)
- [x] T042 [P] [US1] `README.md` (the paragraph on the QA platform: the React callers, their suite and check) and
  `CLAUDE.md` (the command of the React suite beside the browser-test commands). Check each file's line endings
  before the edit and keep them (FR-045)
- [x] T043 [US1] Run the offline suite whole, `scripts/check_spec.py specs/038-qa-platform-react-ui` and the
  comparison of quickstart.md §7: no line changed under the paths this feature must not touch, and `git diff
  public/main -- .github/workflows/test-and-heal.yml .github/workflows/generate-tests.yml
  tests/unit/test_qa_workflows.py` is empty (SC-003, SC-006)

---

## Phase 7: The first push, the measurements, green on Linux (User Stories 1 and 5)

**Purpose**: the React run in CI, while the React callers cannot spend; every push watched, because the Streamlit
run holds the agents' key

- [x] T044 [US5] Before the feature PR's first push, cite what its pushes run under. This is no gate and asks
  nothing: the author's answer of 2026-12-15 covers every push of the feature PR, each up to one triage run, at the
  dollar figure the author approved at T020 (0.59 × C, with a cap of 1.18 × C). Write the answer's date and that
  figure into the description T045 opens the pull request with. The reason for the rule: every push also starts
  the Streamlit run, which holds the agents' key, and this pull request changes the root Playwright setup that run
  loads. The rule: the Streamlit run of each push is watched and cancelled as soon as its test job has failed, the
  sign being the job "qa / Triage" queued or in progress instead of skipped; from the key's commit (T050) until the
  merge the React run of each push is watched in the same way, by "qa-react / Triage". **Ask the author again**
  only if C has changed since T020 or a push would pass the cap (FR-050)
- [x] T045 [US1] Commit, push and open the feature PR as a draft, with `Spec-PR: #n`, a `spec-change:` line (the
  tasks are ticked and two records are added to the spec folder) and T044's citation. Watch both runs of the push.
  The Streamlit run: `watch_run <id> "qa / Triage"` (quickstart.md §5); either its triage job is skipped and
  `browser-tests` is green as on `main`, or the run is cancelled at the sign and **the author is asked**. The React
  run costs nothing whatever it does, since the callers pass no key: a failing React test ends its triage job at
  "Check engine credentials". The check `traceability` is red on this pull request until T055 writes
  `traceability.md`; that is expected and is no failure of this task (FR-047, FR-050, FR-051, SC-007)
- [x] T046 [US1] From the first React run's log, take the build time, the time from the start command to the first
  answer of the ready address, the suite's time and the run's whole time, and report them to the author through the
  coordinator. When the start fails or a test fails on Linux only: correct the command or the test as T032 does,
  and push again. The React run of each such push is free; its Streamlit run is watched as in T045, under the
  approval T044 cites (FR-053, SC-010)
- [x] T047 [US1] The React run is green: `browser-tests-react` green; the run's report holds every test of the
  React suite and no other, all passed but those marked `test.fixme`, which it shows as skipped; its log shows no
  retry and no flaky test; no triage, heal or defect job ran; the Streamlit run's report holds the Streamlit tests
  only. List every check of the pull request again; `traceability` stays red until T055, as T045 says (FR-031,
  SC-001, SC-003)

**Checkpoint**: every pull request now shows whether the React UI's browser tests pass, and the React callers cannot
spend.

---

## Phase 8: The agents' key (User Story 5)

**Purpose**: the second step of going live, after the author has seen the figures

- [x] T048 [US5] **Gate, paid.** Give the author, through the coordinator, the cost statement (spec FR-052): the
  green React run of T047; the events that start a paid run of the React callers; the cost of one failing push in
  its three forms, triage plus heal (2.96 × C), triage plus defect report (1.38 × C), and both after one triage,
  when one failing test has drifted and another shows a real bug, which is the worst case of one push (3.75 × C);
  the cost of one generate run (4.74 × C); all at the agents' time limits (research R-14), with C filled in; that
  stage 3 and backlog item 40 will bring more red runs; and that taking the key out again stops every paid run of
  the React callers. Wait for the approval (FR-050, FR-052)
- [x] T049 [US5] In `tests/unit/test_qa_callers.py`, add the test that the React callers pass only the agents' key.
  Run it and see it fail (FR-044)
- [x] T050 [US5] Before this commit the coordinator creates the label `auto-heal-react` in CargoLint, once, with `gh
  label create auto-heal-react --repo yorkzhangyong-bot/CargoLint` (the author's approval of 2026-12-15); this task
  confirms with `gh label list --repo yorkzhangyong-bot/CargoLint` that it exists before the push, and T057 records it
  in the feature PR's description. The key's commit: the `secrets:` block with `DEEPSEEK_API_KEY` in
  `.github/workflows/test-and-heal-react.yml` and `.github/workflows/generate-tests-react.yml`, with T049's test and
  nothing else. Push, and watch both runs of this push and of every later push of the feature PR until the merge: the
  Streamlit run as before, and now the React run too, with `watch_run <id> "qa-react / Triage"`. A failing React test
  job is cancelled in the same way, and the author is asked; the heal proof keeps its own approval (T051). After the
  merge the approved cost statement applies, except the fifth docs PR (T061). The React run is green again and no
  agent ran (FR-025, FR-051, SC-007)

---

## Phase 9: The heal proof (User Stories 3 and 5)

**Purpose**: a React heal opens a pull request of its own (research R-15)

**Independent Test**: for the base branch `proof/038-heal`, an open pull request labelled `auto-heal` stays as it
was, and a second one, labelled `auto-heal-react`, holds the repair.

- [x] T051 [US5] **Gate, paid.** Ask the author through the coordinator for the heal proof's approval: the scene
  (the branches `proof/038-heal` and `proof/038-standin`; the planted change of one locator in
  `tests/e2e-react/pages/GatePage.ts`; the stand-in pull request, labelled `auto-heal` by hand, in place of a
  Streamlit heal's, with `[skip ci]` in its commit, so that it starts no workflow); the event (opening the pull
  request of `proof/038-heal`); the agents (triage, healer, pull-request writer); the estimate 2.96 × C and the cap
  5.92 × C; that the run is cancelled at the cap; that a plant read as a real bug ends the attempt, and a second
  one needs a new approval; that opening the proof's pull request also starts the Streamlit run, which checks its
  three lines with CargoLint's CI key as on every pull request and is watched like a push of the feature PR, with
  the worst case of one triage (0.59 × C) beside the proof's own estimate; whether the Linux run of T039 was made,
  and if it was not, that the restart of the start command is first exercised inside this paid run; the clean-up.
  Wait (FR-050, FR-054)
- [x] T052 [US3] Set the scene, in this order, so that the stand-in is open before any heal job looks: create
  `proof/038-standin` from the feature branch with one harmless line in `tests/e2e-react/README.md`, in a commit
  whose message carries `[skip ci]`, and `proof/038-heal` from the feature branch with the planted locator; push
  both branches, which starts no test-and-heal run; open the stand-in's pull request into `proof/038-heal` and
  label it `auto-heal` by hand; see with `gh run list --repo yorkzhangyong-bot/CargoLint --branch
  proof/038-standin` that no workflow started for it; then open the pull request of `proof/038-heal` into the
  feature branch (FR-054)
- [x] T053 [US3] Watch both runs of that pull request (quickstart.md §5). The Streamlit run: `watch_run <id>
  "qa / Triage"`, cancelled at the sign. The React run is the proof: the test job fails on the one test, triage
  runs, then the healer and the pull-request writer; note each agent step's minutes and cancel at the cap. The
  proof holds when `gh pr list --base proof/038-heal --state open` shows the stand-in, with no new commit and no
  comment, and a second pull request labelled `auto-heal-react`, on a branch `auto-heal-react/<run_id>`, that
  changes `tests/e2e-react/pages/GatePage.ts` only, and when the heal job's label check passed. Triage read the plant
  as a real bug: close the issue it opened, write the outcome down, and stop (FR-054, SC-008)
- [x] T054 [US3] Clean up: close the three pull requests of the proof unmerged and delete their branches
  (`proof/038-heal`, `proof/038-standin`, `auto-heal-react/<run_id>`); the label stays. Write down the run's
  number, the agents' minutes, the outcome and the run's own cost as the author reads it, next to the estimate
  (FR-050, FR-054)

---

## Phase 10: Documents, traceability and the hand-over

**Purpose**: the records, the checks and the description of the feature PR

- [x] T055 [P] Write `specs/038-qa-platform-react-ui/traceability.md`: one line `038/<id>: <reason>` for each id
  of the plan's second traceability table (20 requirements and 8 criteria), with the platform PR's number and
  tests, the run numbers and the pull requests that hold the approvals. With it the feature PR's `traceability`
  check turns green (FR-046)
- [x] T056 [P] `docs/backlog.md`: item 38 (what was built, in which pull requests; that the offline API replaces
  `python -m api` and why; the heal proof's result; what stage 3 takes over) and item 33's sentence on the items
  that come before stage 3. Item 38 is not marked done here: the documents PR does that when the generate proof
  has succeeded (T061). `docs/qa-platform.md`: the measured times of T046 (FR-045)
- [x] T062 [P] `docs/qa-platform.md`, the five documentation nits of the pin PR's review (pull request #42, review
  round 1, findings 2 to 6; the author's decision of 2026-12-15): "Required checks" names `qa / Verdict` too among the
  platform's checks that are skipped while the tests pass; "Reviewing the platform's pull requests" says, in this
  order, that the workspace check runs before the steps with `APP_ENV`, that the agents' tests run in those steps, and
  that the pull request then commits what they changed, so the review stays; "The app in CI" says what the dry run
  covered (a page load that fetched the demo knowledge base, and the smoke test), cites pull request #42, and says
  that bytecode would land in `.venv/` as well as in the source tree; "Secrets" names the public artifact
  `locator-record-<sha>` beside the JUnit report and the `test-results` artifact; "Generating tests" says that the
  agents cannot upload a file while they explore (FR-015)
- [x] T057 Run the offline suite, `scripts/check_spec.py specs/038-qa-platform-react-ui` and the traceability check
  as CI runs it (quickstart.md §7). Write the feature PR's description: `Spec-PR: #n` and the `spec-change:` line;
  the 53 tests with their outcome, from `kept-tests.md`, each corrected expectation and each corrected input with
  the clause it follows; each approval with its estimate, cap, run and cost, among them what the pushes ran under
  (T044: the author's answer of 2026-12-15 and the figure approved at T020), with whether a triage started in any
  push; the measured times; the two dry runs' results; the Linux run of T039, with what was installed in WSL and
  where; the label `auto-heal-react`, created by the coordinator before T050, with its date; what the pull request
  does not change; the choices of plan "The plan's questions". Tick the tasks, push, mark the pull request ready, list
  every check again and hand it to the author (FR-046, FR-047, SC-006, SC-007, SC-011)

---

## Phase 11: After the merge: the required check, the generate proof, the documents PR (User Stories 1, 4 and 5)

**Purpose**: the platform generates tests for the React UI, and the result is recorded (research R-15, R-16)

**Independent Test**: the run's pull request changes files under `tests/e2e-react/` only, and the run's summary
shows that the tests were executed against the React UI.

- [ ] T058 [US1] After the key's commit, the author's merge and a green React run on `main`: tell the author
  through the coordinator that `browser-tests-react` can now be made a required check, as `docs/qa-platform.md`
  says; a pull request opened before the merge needs `main` taken in to report it (FR-026)
- [ ] T059 [US5] **Gate, paid.** Ask the author through the coordinator for the generate proof's approval: the
  command `gh workflow run generate-tests-react.yml --repo yorkzhangyong-bot/CargoLint --ref main -f
  spec_path=specs/038-qa-platform-react-ui/proof/generate-spec.md`; the agents (planner, generator, pull-request
  writer); the estimate at the agents' limits, 4.74 × C (10, 40 and 10 minutes), and the cap 9.48 × C (the author's
  answer of 2026-12-15); why it is not the reference run's own 1.00 × C: that run's agents could not reach the
  React UI, and its generator stopped after 4 min 36 s without running a test; that the run is watched and each
  agent step's minutes are noted; that its pull request is closed unmerged once the result is written down; and
  that the result goes into backlog item 38 through the documents PR, an ordinary pull request whose pushes start
  both test-and-heal runs. Wait (FR-050, FR-054)
- [ ] T060 [US4] Start the run and watch it. The proof holds when its pull request, labelled `auto-generate`, into
  `main`, changes files under `tests/e2e-react/` only, and the run's summary and report show the generated tests
  executed against the React UI together with the suite. Note the agents' minutes (FR-054, SC-008)
- [ ] T061 [US4] The documents PR: from a branch of `public/main` without a feature label, change `docs/backlog.md`
  only. Item 38 gets the generate proof's result: the run's number, its outcome, the agents' minutes, and the
  run's own cost as the author reads it, next to the estimate of T059, so that later estimates for the React UI
  have a real basis; never a balance or a key's usage. If the proof succeeded, mark item 38 done and note it in
  item 33's stage-2 paragraph ("item 38 ...; done, PR #n", with the feature PR's number, as item 41 stands
  there); if it did not, item 38 stays open, with what happened. The description names the feature PR. Watch both
  runs of each of its pushes, the Streamlit run and the React run, as quickstart.md §5 says: it changes no file a
  test run loads, and a triage job that starts all the same is cancelled and the author asked. This pull request
  is the exception to the rule that the cost statement applies after the merge (spec FR-051; the author's answer of
  2026-12-15). Close the generate proof's pull request unmerged and delete its branch (FR-050, FR-051, FR-054)

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1** first; T001 needs the merged spec pull request.
- **Phase 2** (the platform PR) needs T003. It needs nothing of CargoLint but the spec pull request's number.
- **Phase 3** (the pin PR) needs T013, the merged platform PR.
- **Phase 4** needs T022, the merged pin PR. T024 to T026 need nothing else and can be written while Phases 2 and 3
  wait for the author, but they are committed on the feature branch only after T023.
- **Phase 5** needs T025 (T030 reads the script). **Phase 6** needs Phase 5 (the callers name the suite's folder)
  and T023 (the pin).
- **Phase 7** needs Phases 4 to 6 complete: the first push holds the suite, the setup and the callers together.
- **Phase 8** needs T047. **Phase 9** needs T050, and T039's Linux run or the note that it could not be made.
  **Phase 10** needs Phase 9. **Phase 11** needs the feature PR merged; T061 needs T060.

### Tests before code

- T004 and T005 before T006; T007 before T008; T015 before T016; T024 before T025; T027 before T028; T036 before
  T037 and T038; T049 before T050.
- T009, T026 and T030 pin what holds when they are written, and so do two of T015's three tests; each is seen to
  fail on a planted violation.

### Gates

- T020 before T021's push. T048 before T050. T051 before T052. T059 before T060. At each, the work waits for the
  author's answer; an answer that does not come is not an approval.
- T044 is no gate. It comes before T045's push and cites the approval the feature PR's pushes run under; the author
  is asked again only if C has changed since T020 or a push would pass the cap.

### Parallel opportunities

- T002 and T003. T009 and T011 beside T004 to T008. T018 beside T015 to T017.
- T024 and T026. T034 beside T031 to T033. T041 and T042 beside T036 to T040. T055 and T056.

## Parallel Example: the feature PR's foundations

```text
T024 the traceability function (fails)      T026 the test routes' tests
then
T025 the script                             T027 the root setup's test (fails)
then T028 the root setup, T029 the six files, T030 the suite's rules
```

## Implementation Strategy

- **The smallest useful state** is the end of Phase 7: every pull request shows the React check, the suite is
  green in CI, and the React callers cannot spend. Phases 2 and 3 come first because the callers need the
  platform's new input and its pin.
- **Then** the key (Phase 8) and the heal proof (Phase 9), each behind its gate, and the hand-over (Phase 10). The
  generate proof and the documents PR (Phase 11) can only follow the merge.
- **Commits**: nothing is committed or pushed before the coordinator says so. One commit per task or per
  test-and-code pair; the key's commit (T050) holds the two `secrets:` blocks and their test alone.
- **Stop and ask** the coordinator, and wait: at the four gates; when an engine case for `TEST_DIR` fails in the
  platform's CI (T012); when the triage job of a watched push starts (T021, and every push from T045 to T057); when
  C has changed since T020, or a push of the feature PR would pass the cap (T044); when the start command leaves a
  program listening in WSL, or its run there would need an install outside the author's limits (T039); when a
  dry run names a fixed path that is no scratch path yet (T017, T040); when a kept test can be made to pass only by
  changing the app or by none of the three ways (T032); when an assertion of an existing test, in either
  repository, would have to change; when a task seems to need a change under `web/`, `api/`, `app.py`, `ui/`,
  `agent/`, `tools/`, `rag/`, `tests/e2e-browser/` or `tests/web/`; when a paid run reaches its cap.
