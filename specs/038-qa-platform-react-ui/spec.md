# Feature Specification: The QA Platform Starts the API and the React UI

**Feature Branch**: `038-qa-platform-react-ui`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Backlog item 38: the agentic QA platform must start CargoLint's API and React UI, so it
can generate and heal tests for them (precondition of item 33's stage 3). Changes may be needed in both repositories
(CargoLint and yorkzhangyong-bot/agentic-qa-platform); name which repository each change goes to; each repository gets
its own pull request. No paid runs (the generate and heal workflows call a model) without the author's approval and an
estimate (2x cap). Spec-PR line and traceability as usual."

## Background

What exists today, checked on 2026-12-14 against CargoLint's `main` at 70cb51d and the platform's `main` at c82a2ae:

- **The platform.** The agentic QA platform (`yorkzhangyong-bot/agentic-qa-platform`) is two reusable GitHub Actions
  workflows. `test-and-heal.yml` runs a repository's browser tests; when a test fails, its agents classify the failure,
  repair a drifted locator in a heal pull request and report a real bug as an issue. `generate-tests.yml` turns a spec
  into browser tests, explored against the running app, and returns them as a pull request. A workflow of a consumer
  repository that uses one of them is called a caller here. CargoLint has two callers
  (`.github/workflows/test-and-heal.yml` and `generate-tests.yml`, the Streamlit callers), both pinned to the
  platform's commit e078619 of 2026-11-16, which is ten merged pull requests (#9 to #18) behind the platform's
  `main`.
- **What the callers start today.** Each caller gives the platform one start command, and that command starts
  Streamlit on 127.0.0.1:8501. The tests are the Playwright tests in `tests/e2e-browser` (the Streamlit suite), run
  with the root `playwright.config.ts`; the check `browser-tests` says whether they ran and passed.
- **Why that is not enough.** Feature 035's generate run (48822235167, 2026-12-11) wrote API tests that started the
  API themselves, with waits the platform's anti-cheat check refuses, so no test came back. Feature 039's generate run
  (49033728049, 2026-12-12) wrote 53 browser tests for the React UI, and none could run, because nothing served the
  React UI or an API on the runner; their pull request (#32) was closed unmerged and its branch
  `auto-generate/49033728049` kept. Item 33's stage 3 rewrites the browser tests for the React UI and retires
  Streamlit, so by then the platform must start the API and the React UI.
- **What the platform offers for starting an app.** One start command per caller, run with bash from the repository
  root in a process group of its own; one address for the agents' browser and the tests; one address that says the
  app is up; a time limit for it. In a job that runs agents the app is started twice: once for the agents and once,
  fresh, for the workflow's own test run. The test run is always `npx playwright test` from the repository root, so
  the root `playwright.config.ts` decides which tests run. The caller's test folder tells the agents where to write,
  and every job that runs tests or agents has it in its environment as `TEST_DIR`, which the platform's README does
  not document for consumers. The platform installs the root packages and nothing under `web/`. Nothing in this
  stops a command from starting two programs: another consumer of the platform (agentic-qa-benchmark) starts an API
  and a web UI with one command today.
- **What is new on the platform since CargoLint's pin.** Above all the workspace check (the platform's pull request
  #16, merged 2026-12-14): in a job that runs agents, every file of the workspace is recorded once the agents' app
  has started and compared before the workflow's own test run, and the job stops when a file outside the test folder
  was added, changed or removed in between. A caller names the fixed places its app writes to while it runs as
  scratch paths; the files there are deleted instead of compared. The Streamlit app fetches the demo knowledge base
  at its first page load, and Python writes bytecode files as modules are imported, both after the record, so the
  Streamlit callers need settings for this before their pin can move. Also new: a record of what each locator pointed
  to in the last green run, a final verdict job (off unless a caller asks for it), a choice of healer and of generator
  (the platform's own by default), and three browser tools denied to the agents.
- **One heal pull request per base branch.** The heal job reuses the first open pull request labelled `auto-heal` for
  the same base branch, whichever caller opened it. With a second caller in one repository, a heal of the React
  tests would be pushed into the Streamlit tests' open heal pull request, and the other way round.
- **Other consumers.** Kestrel, agentic-qa-benchmark and agentic-qa-benchmark-runner use the platform at `@main`,
  unpinned, so a change to the platform reaches them the moment it merges. Each has one test-and-heal caller.
- **The offline API.** `python -m tests.web.offline_api` (feature 039) is the API's own code on test data: the page
  harness's knowledge base, recorded model answers and a scripted agent. Its entry point removes the key from the
  process and replaces the three real clients by functions that refuse, so it calls no model and needs no key. It adds
  three test routes, `/__test__/gate`, `/__test__/delay` and `/__test__/state`. The React UI's own browser tests
  (`web/e2e`, the job `web-tests` of `tests.yml`) run against it, behind the built React UI served by `vite preview`.
  A description the recorded answers do not know is judged vague and gets no code. No test pins yet that the API as
  the clerk runs it has no `/__test__/` route.
- **The 53 kept tests.** Six files on the branch `auto-generate/49033728049`: `react-ui.spec.ts`,
  `react-fixtures.ts` and four page objects. They open the pages by relative addresses, call the offline API's test
  routes at `http://127.0.0.1:8010` and cite feature 039's requirements. They have never run in CI. A local run on
  2026-12-14 (Windows, `main` at 70cb51d, the offline API on 8010 behind `vite preview` on 4173) passed 42 of them as
  generated and failed 11 (tests 3, 4, 6, 13, 15, 16, 29, 33, 49, 55 and 57), in 3 minutes 24 seconds; the plan's
  research lists each failure.
- **What costs money here.** In a React run CargoLint's own model is not involved: the offline API has no key. The
  platform's agents run on a model of their own (DeepSeek, the repository secret `DEEPSEEK_API_KEY`). They run when a
  browser test fails in a test-and-heal run (triage, then the healer and the defect reporter) and when a generate run
  is started by hand (planner, generator, pull-request writer). While the tests pass, a React test-and-heal run costs
  runner minutes only. A caller that passes no agents' key cannot spend: the platform's triage job then stops at its
  first step, before any agent. The Streamlit run of every pull request keeps what it costs today: three of its
  tests check one line each with CargoLint's CI key, about $0.002 a line (docs/qa-platform.md, "Cost"). It also
  keeps the agents' key, as today: a Streamlit test that fails starts the platform's agents without a question, on
  every pull request and on `main`.

## Clarifications

### Session 2026-12-14

Before the spec was written, the author decided four points (through the coordinator, 2026-12-14). They are binding:

- Q: Which back end do the platform's agents and test runs use for the React UI: the API as the clerk runs it
  (`python -m api`, with a key and the model) or the offline API? → A: The offline API
  (`python -m tests.web.offline_api`), for the agents' exploration and for the test runs, and the 53 kept React tests
  are reused. This replaces the backlog item's `python -m api`. The reasons: these tests check what the screen does
  with the API's answers, not what the model answers; runs on recorded answers cost nothing and give the same result
  each time; and the model's path is covered by the evaluations. The spec confirms that `/__test__/delay` and
  `/__test__/gate`, and every other `/__test__/` route, exist only in the offline API and never in `python -m api`,
  with a test if none pins it yet.
- Q: Do the React tests replace the Streamlit tests on the platform now? → A: No, side by side until stage 3. The
  Streamlit callers stay as they are. React callers are added, with their own start command, their own test folder
  and their own browser-tests check. In the platform's repository, the heal job reuses only a heal pull request of
  the same caller; the callers that exist (CargoLint's Streamlit callers and the other consumers) behave exactly as
  before, and a test proves it. Before the React callers go live, the author is shown when they start paid runs and
  what those are expected to cost. A caller that runs on pull requests runs on the very pull request that adds it,
  so "before they go live" means before the first push of a branch that holds them. The answer on the two steps,
  below, refines this: the first push holds the callers without the agents' key, which cannot spend, and the cost
  statement comes before the commit that adds the key.
- Q: How is the React UI served on the runner? → A: Built with `npm run build` and served by `vite preview` on
  127.0.0.1:4173, as `web/e2e` does. The build time of the first run is reported to the author.
- Q: How does CargoLint's pin of the platform move? → A: In a pull request of its own, as `docs/qa-platform.md`
  requires, after the platform's pull request has merged, together with the Streamlit callers' scratch paths; its
  Test & heal run must pass. Python's bytecode files are switched off with `PYTHONDONTWRITEBYTECODE=1` in the callers'
  commands instead of being listed, and scratch paths are used only for fixed paths such as the demo knowledge
  base's files. If that run fails and would start a paid heal, the work stops and the author is asked first, with an
  estimate.

The order of the pull requests is also the author's: the spec pull request (CargoLint, spec files only), the platform
pull request (agentic-qa-platform), the pin pull request (CargoLint), the feature pull request (CargoLint). A fifth,
the documents pull request (CargoLint, `docs/backlog.md` only), follows the feature pull request's merge: option A of
question 8 named it, and the author confirmed it on 2026-12-15 (below).

Nine questions then went to the author through the coordinator (`orca orchestration ask`), with seven assumptions of
the draft, and the author answered them the same day. They are more than the five questions `/speckit-clarify`
allows: the author's rule is that every open point goes to the author and none is settled by a guess.

- Q: How does the heal job tell one caller's heal pull request from another's? → A: By its label (option A): an
  optional setting of `test-and-heal.yml`, `heal_label`, with the default `auto-heal`. The default path stays
  unchanged and is pinned by a test. The heal job creates the label when the repository does not have it, which the
  same test covers. The label may hold only lowercase letters, digits and hyphens, since it becomes the start of a
  branch name. On 2026-12-15 the author narrowed the creation to a label other than `auto-heal` (below), so that the
  default path runs no label step. After the platform pull request's first review, the same day, the author dropped
  the creation (below): a caller creates its own label, and the heal job checks that the repository has it.
- Q: How does a run execute its own caller's tests, when the platform always runs the root Playwright setup? → A: The
  root setup chooses by `TEST_DIR` (option B), and the platform's pull request documents `TEST_DIR` and pins it with
  a test, provided that `TEST_DIR` is also set in the test runs the agents start themselves, while they explore and
  heal, for the platform's own agents and for Playwright's own, on both engines; otherwise the choice falls back to
  the app's address and the author is told. It was checked the same day, before the plan: on a copy of the platform
  at c82a2ae, its own test of the agents' permissions (the real engines driven by a fake model, no key) was extended
  so that the stand-ins for `npx playwright test` and for Playwright's test server report `TEST_DIR`. On OpenCode
  1.19.5 and on Claude Code 2.1.345, a test run started through the shell tool and the test server started for
  Playwright's healer, planner and generator all saw the value, and a second run with another value showed that
  value. The platform's pull request adds these cases to its test suite. The local check holds so far; the
  platform's CI, on Linux with the engine versions the workflows install, decides. If a case fails there, the work
  stops and the author is asked (the fallback of answer 2: the choice by the app's address).
- Q: Where do the React tests live, and does the traceability check read the folder? → A: In `tests/e2e-react/` (the
  spec file, the fixtures, `pages/`), read by `scripts/check_traceability.py` as `tests/e2e-browser/` is (option A).
  The kept tests get feature 039's marker. The new unit test comes first, and no existing assertion changes.
- Q: Where do the new checks of the workflows go? → A: Into a new file, `tests/unit/test_qa_callers.py`, with this
  feature's marker (option A). `tests/unit/test_qa_workflows.py` stays unchanged: it names no commit, it asks for one
  full SHA with its date, the same in both Streamlit callers, so the pin pull request changes none of its
  assertions. The test of the root Playwright setup checks the choice by `TEST_DIR`.
- Q: What happens to the 11 kept tests that fail today? → A: They are handled by hand before the first push (option
  A), with one change: a test that a defect of the React UI blocks is marked `test.fixme` with the issue's number, not
  removed. Each corrected expectation cites the clause of feature 039's spec or of the API's contract that it now
  follows. Feature 039's spec decides tests 33 and 57; where the UI is wrong, an issue is opened. The feature pull
  request lists all 53 tests with their outcome.
- Q: Do the React callers go live in two steps? → A: Yes (option A). They are pushed without `DEEPSEEK_API_KEY`
  first. The author is shown the React suite green on Linux, then the events that start a paid run and the expected
  cost. The key goes in a commit of its own after the author's approval. The React check is not made required on
  `main` until that is done and green.
- Q: When does the React test-and-heal caller run? → A: On every push to a pull request and every push to `main`,
  like the Streamlit caller (option A). The cost statement gives the cost of one failing push (triage plus heal, or
  triage plus defect report), since stage 3 and backlog item 40 will cause more red runs. The author makes
  `browser-tests-react` a required check once it is green. Since the review of 2026-12-15 the statement also gives
  the case in which a heal and a defect report both follow one triage, which is the worst case of one push.
- Q: Does the feature include paid proof runs, and on which figure do the estimates build? → A: Two proof runs
  (option A): a heal on a throwaway pull request before the merge, and one small generate run after the merge, each
  with its own estimate and the author's approval, capped at twice the estimate. The heal proof must show the React
  heal opening its own `auto-heal-react` pull request, not reusing a Streamlit one; the throwaway pull request is
  closed and its branch deleted afterwards. For the figure, the author gives the DeepSeek charge of generate run
  49033728049 (2026-12-12) before the first estimate, which is the pin pull request's worst-case triage cost. Only
  costs of single runs go into the repository, never a balance or a key's usage.
- Q: What happens when the pin pull request's Test & heal run fails? → A: The run is watched and cancelled as soon as
  its test job fails; then the work stops and the author is asked (option A). Before that push, the author is told
  the worst-case cost of one triage run, its limit of 7.5 minutes, and approves up to that amount for that push only.
  If triage started, what it did is reported. On 2026-12-15 the author widened the approval to every push of the pin
  pull request, and gave the feature pull request the same rule (below).
- Q: Are the draft's seven assumptions right? → A: Six stand as written: tests that call the API without the
  browser can reach the offline API through the React UI's address, and this feature proves browser tests only; the
  React callers pass no `APP_ENV` and no `CI_APP_OPENROUTER_API_KEY`; defect reports stay on for the React caller;
  the spec pull request holds the spec folder only, and backlog item 38's text is brought up to date in the feature
  pull request; the pin pull request comes from a branch without a feature label and still carries the Spec-PR line;
  the React suite runs with one worker. The seventh is replaced: the heal job creates `auto-heal-react` when it is
  missing, and the author adds `browser-tests-react` to the required checks themselves, after the key's commit and a
  green run. Its first half changed on 2026-12-15 (below): the heal job creates no label, and the coordinator creates
  `auto-heal-react` once, by hand.

### Session 2026-12-15

The plan made seven choices beyond these answers (plan.md, "The plan's questions"). They went to the author through
the coordinator, and the author answered on 2026-12-15: five stand as the plan wrote them, and two change.

- Q: Does a wrong input of a kept test count with a wrong expectation, as the plan proposed for kept test 6? → A:
  Only where the test is not about the refusal. In the author's words: "A test's input is corrected only where the
  test's own purpose isn't the refusal; if test 6 is meant to check the refusal path, its input stays. List each
  corrected input in the PR with its clause." Kept test 6 is not meant to check a refusal, by its own text (the
  plan's research R-10), so its input is corrected.
- Q: May the React callers' start command set `CI=true`? → A: Yes, on a condition. In the author's words: "Make
  sure CI=true turns on no Playwright retries for the React suite, or that a retried pass is reported as flaky." The
  plan takes the first way: a failed test of the React suite is never retried, with or without `CI` set, and a unit
  test pins it (the plan's research R-02).
- Q: Do the other five choices stand? → A: Yes, as written: an empty `heal_label` counts as left out, and the label
  has at most 50 characters and no hyphen at its start; the heal proof's stand-in pull request, labelled `auto-heal`
  by hand, and both throwaway pull requests into the feature or proof branch; the generate proof's small spec, and
  its pull request closed unmerged; estimates at the agents' time limits, with caps kept by watching; and the names.
  After the review, below, the author changed one point of these: the generate proof is estimated at the limits
  too, and the stand-in's commit carries `[skip ci]`.

The spec folder was then reviewed (round 1: no must-fix finding, 13 should-fix findings, 17 nits). Five findings
were the author's to decide. They went to the author through the coordinator, and the author answered on 2026-12-15;
the other 25 were corrected as the review directed.

- Q: The draft's SC-007 said that pushes of the feature branch cost nothing until the key's commit. But every push
  also starts the Streamlit run, which holds the agents' key, and this feature changes the root Playwright setup
  that run loads; the heal proof's stand-in pull request starts it too. What holds? → A: Only the React runs are
  free. Every push of the feature pull request is watched, and the run is cancelled as soon as a Streamlit test job
  fails; then the author is asked, with an estimate. The worst-case cost of one triage run is approved beforehand
  for each push, as for the pin pull request. The stand-in pull request only needs to exist, open and labelled, so
  its commit carries `[skip ci]` and it starts no workflow.
- Q: The pin pull request may be pushed more than once. What does its approval cover? → A: One approval covers every
  push of the pin pull request: each push may spend up to one triage run (0.59 × C, with a cap of twice that), still
  watched and cancelled on a failing test job, and past the cap the author is asked again. The same rule holds for
  the pushes of the feature pull request.
- Q: On which figure is the generate proof estimated, when the reference run's agents could not reach the React UI
  and ended early? → A: At the agents' limits: 4.74 × C, with a cap of 9.48 × C. After the run, its own cost is
  reported next to the estimate, so that later estimates for the React UI have a real basis.
- Q: The heal job creates a missing label. Does a caller that does not use `heal_label` then behave exactly as
  before? → A: Yes, because the step that creates the label runs only when `heal_label` is set to something other
  than `auto-heal`. Callers without the setting behave exactly as today. `auto-heal-react` is still created when it
  is missing. The platform's test of the default path also shows that the default path runs no label step. After the
  platform pull request's first review the creation was dropped (below); the rule holds for the label check that
  replaced it.
- Q: The generate proof's result is known only after the feature pull request has merged. Where does it go? → A:
  Into a fifth pull request, the documents pull request, which option A of question 8 already named ("its result
  goes into backlog item 38 in a small docs pull request"): in CargoLint, from a branch without a feature label,
  after the feature pull request has merged, changing `docs/backlog.md` only. If the generate proof succeeds, it
  also marks item 38 done and notes it in item 33's stage-2 paragraph ("item 38 ...; done, PR #n"). It holds the
  cost of the run alone, never a balance or a key's usage.

The fix round wrote a few of these answers down by a reading of its own and marked them as such. They went to the
author through the coordinator, and the author answered the same day, 2026-12-15, in two rounds. T020, T039, T044
and T061 in the author's words are tasks of tasks.md: the request for the pin pull request's approval, the run of
the start command under Linux, the task before the feature pull request's first push, and the documents pull
request.

- Q: Does the feature pull request get an approval gate of its own before its first push? → A: No. In the author's
  words: "No T044 gate: cite my answer of 2026-12-15 and the dollar figure approved at T020. Ask again only if C
  changes or a push would pass the cap."
- Q: Once the agents' key is in, is the React run of the feature pull request's pushes watched as the Streamlit run
  is? → A: Until the merge, yes. In the author's words: "From the key's commit until the merge, a failing React test
  job is also cancelled and I'm asked; the heal proof keeps its own approval. After the merge the approved cost
  statement applies."
- Q: The run of the start command under Linux needs software in WSL, on the author's machine. May the task install
  it? → A: Yes, within limits. In the author's words: "Yes, install in WSL for task T039, user-level only: Node 24
  via nvm or fnm, uv into ~/.local/bin; no system-wide (sudo) installs. Report what was installed and where."
- Q: The command calls `pipx`, which WSL does not have and which that answer does not name. How does the task get
  it? → A: In the author's words: "uv tool install pipx (user-level, ~/.local/bin, no sudo); run the command word
  for word. Add it to the report of what was installed."
- Q: Do the other readings stand? → A: Yes, as written: a test file marked for this feature holds no id of another
  feature, in any spelling; "PR #n" in item 33's note is the feature pull request's number; and the pushes of the
  documents pull request are watched.
- Q: After the merge the cost statement applies, and the documents pull request comes after the merge. Is its React
  run still watched? → A: Yes. In the author's words: "T061 wins for the docs PR: both its runs are watched and any
  starting triage is cancelled. Add "except the fifth docs PR (T061)" to FR-051's last sentence."

The platform pull request's first review (2026-12-15) found that GitHub has refused, since about April 2025, to create
a label for a token without `issues: write`, although its documentation still names `pull-requests: write` as enough.
The heal job's token has `contents: write` and `pull-requests: write` only. So the job could not create
`auto-heal-react`, and its pull-request step would open the pull request and then fail to add the missing label, on
every run. The question went to the author through the coordinator, and the author answered the same day:

- Q: How does a heal label of the caller's own come to exist, when the heal job may not create it? → A: The caller
  creates it, and the heal job checks it. In the author's words: "Drop the platform's label-creation step. The input
  description and README say a caller with its own heal_label creates it first. The heal job checks the label exists
  before opening the PR and fails with a clear message if not (no unlabelled PR). I approve the coordinator running
  `gh label create auto-heal-react` on CargoLint once, before the key commit." On the three points this left open, in
  the author's words: "The label-exists check runs only for a heal_label other than auto-heal; default callers see
  c82a2ae's steps unchanged."; "If the labels can't be read: clear ::error:: message, the job fails, no PR opened.";
  and "Run the label-exists check early, right after the checkouts and 'Check the platform checkout', before any
  install or agent." The author approved the wording "provided FR-004 says: the caller creates its own heal_label; the
  check runs only for a non-default heal_label, early, before any install or agent; a missing or unreadable label
  fails the job with a clear ::error:: and opens no PR."

## User Scenarios & Testing *(mandatory)*

The people in these stories are the author, who maintains both repositories, reviews every pull request and approves
every paid run; a reviewer of a pull request; and the platform's agents, which act only inside a workflow run.

### User Story 1 - Every pull request shows whether the React UI's browser tests pass (Priority: P1)

The author pushes to a pull request. Beside the Streamlit check, a second run starts the offline API and the built
React UI on the runner, runs the React suite against them and reports one check of its own. While its tests pass, no
agent runs in it and that run spends nothing.

**Why this priority**: it is the item itself. Until the platform can start the two programs, no React test can run
there, and neither generation nor healing has anything to stand on.

**Independent Test**: push a branch that holds the React test-and-heal caller and the React suite; the run starts the
two programs, the suite runs, and the check `browser-tests-react` is green with no agent job started.

**Acceptance Scenarios**:

1. **Given** a pull request whose React suite passes, **When** it is pushed, **Then** the React test-and-heal run
   installs the React UI's packages, builds it, starts the offline API and the React UI on 127.0.0.1, runs every test
   of the React suite that is not marked `test.fixme` and no test of the Streamlit suite, and `browser-tests-react`
   is green; no triage, heal or defect job runs.
2. **Given** the same push, **When** the Streamlit test-and-heal run starts, **Then** it runs the Streamlit suite and
   no React test, and `browser-tests` reports as before.
3. **Given** a pull request that breaks a React test, **When** it is pushed, **Then** `browser-tests-react` is red
   although the platform's own test job is green, and `browser-tests` is not affected.
4. **Given** the offline API or the React UI does not come up, **When** the run starts the app, **Then** the job fails
   at the start step within the time limit, shows the end of the programs' output, runs no test, and
   `browser-tests-react` is red.
5. **Given** the React callers, **When** their files are read, **Then** they name no secret of the app, so no step of
   a React run holds CargoLint's model key; and the back end they start is the offline API, whose own guard takes any
   key out of its process and makes every real model client refuse, as feature 039's tests of it pin.
6. **Given** one of the two programs stops while the other runs, **When** the platform stops or restarts the app,
   **Then** neither is left listening.
7. **Given** a React test that fails on its first attempt and would pass on a second, **When** the run executes it,
   on the runner or on a developer's machine, **Then** it is not run again, and `browser-tests-react` is red.

---

### User Story 2 - Nothing changes for the callers that exist (Priority: P1)

The platform gains one setting and documents one value it already passes. Kestrel, the benchmark and CargoLint's
Streamlit callers do not use the setting and see no difference: the one new step of the heal job, which checks that
the label exists, runs only for a caller that set a label of its own. CargoLint then moves its pin to the new platform
commit in a pull request of its own, and its Streamlit callers get the two settings the newer platform needs.

**Why this priority**: three other repositories run the platform at `@main`, and CargoLint's Streamlit pages are the
product until stage 3. A change that disturbs them costs more than the feature gains.

**Independent Test**: on the platform, the test suite passes with a new test that replays the heal job's pull-request
steps without the new setting and finds them as they were, with no label step run; on CargoLint, the pin pull
request's Test & heal run is green and its diff of the two Streamlit callers holds only the pin, the scratch paths
and the bytecode switch, with their comments.

**Acceptance Scenarios**:

1. **Given** a caller that does not set the new setting, **When** its heal job looks for an open heal pull request
   and opens or updates one, **Then** the label, the search, the branch name, the title and the comment are what they
   were at c82a2ae, and the job reads and creates no label.
2. **Given** a caller that set a heal label of its own, which the repository does not have, **When** its heal job
   starts, **Then** the job fails early, right after the platform's checkout, before anything is installed and before
   any agent runs, with an `::error::` message that names the label and says how to create it, and opens and updates
   no pull request; where the label exists, the job goes on. The job creates no label.
3. **Given** the platform's pull request has merged, **When** CargoLint's pin pull request is opened, **Then** both
   Streamlit callers name the new commit by its full SHA with its date, and nothing else in them differs from `main`
   but the scratch paths and `PYTHONDONTWRITEBYTECODE=1`, with their comments.
4. **Given** the pin pull request, **When** the Test & heal run of one of its pushes ends, **Then** `browser-tests`
   is green; if the test job fails instead, the run is cancelled, the work stops and the author is asked before any
   further paid step.
5. **Given** the new pin, **When** a later heal or generate job of a Streamlit caller reaches the workspace check,
   **Then** the demo knowledge base the app fetched and the modules Python imported while the agents worked do not
   stop the job.

---

### User Story 3 - A failing React test is healed in a pull request of its own (Priority: P2)

A React test fails because a locator drifted. The React caller's heal job repairs it and opens a heal pull request
that belongs to the React caller alone. A Streamlit heal for the same branch never lands in it, and a React heal
never lands in the Streamlit one.

**Why this priority**: without it the two suites' repairs mix in one pull request, and a reviewer can no longer tell
which run produced which change. It needs the caller of User Story 1 first.

**Independent Test**: with the label `auto-heal-react` created in the repository beforehand and an open pull request
labelled `auto-heal` for a branch, a React heal for the same branch opens a second pull request labelled
`auto-heal-react` and leaves the first untouched; a second React heal updates the React one.

**Acceptance Scenarios**:

1. **Given** an open heal pull request of the Streamlit caller for a base branch, **When** the React caller heals a
   test on the same base branch, **Then** it opens its own pull request, labelled `auto-heal-react`, and the
   Streamlit one gets no commit and no comment.
2. **Given** an open heal pull request of the React caller for a base branch, **When** the React caller heals again
   on that base branch, **Then** it pushes to that pull request and comments on it, as the platform does today for a
   single caller.
3. **Given** an open heal pull request of the React caller, **When** the Streamlit caller heals on the same base
   branch, **Then** it does not reuse it.
4. **Given** a heal pull request of the React caller, **When** a reviewer reads it, **Then** it changes files in the
   React suite's folder only.
5. **Given** the React caller's healer, **When** it runs a test to check its repair, **Then** that run executes the
   React suite's test, as the workflow's own run does.

---

### User Story 4 - The author generates tests for a React feature from a spec (Priority: P2)

The author starts the React generate caller by hand with a spec's path. The agents explore the React UI on the
runner, served over the offline API, write tests into the React suite's folder, and the run executes them against a
fresh start of the two programs. The tests come back as a pull request into the branch the run started from, a draft
when they fail.

**Why this priority**: it is what item 38 was written for, and what stage 3 needs. It comes after the two stories
that make a React run possible and safe.

**Independent Test**: start the React generate caller with a small spec; the pull request it opens holds tests in the
React suite's folder only, and the run's summary shows that they were executed against the React UI.

**Acceptance Scenarios**:

1. **Given** the React generate caller on `main`, **When** the author runs it with a spec's path, **Then** the agents
   reach the React UI at its address, and a check they start there is answered by the offline API.
2. **Given** the caller, **When** its triggers are read, **Then** it runs only by hand with a spec's path: no issue,
   no label and no push starts it.
3. **Given** a generate run, **When** it ends, **Then** its pull request changes files in the React suite's folder
   only, and the Streamlit suite is as it was.
4. **Given** an agent that types a description the recorded answers do not know, **When** the check ends, **Then**
   the line is shown as vague with no code, and no model was called.

---

### User Story 5 - No paid run starts without the author's approval (Priority: P1)

Every step that can spend the agents' budget is named before it can happen: which event starts it, what it is
expected to cost, and the cap. The author approves or declines. A step that only could spend, because a test might
fail, is made unable to spend until the author has seen the figures. Where that cannot be done, because the
Streamlit caller keeps its agents' key, the run is watched under an approval of its worst case and cancelled before
an agent starts.

**Why this priority**: it is the author's standing rule, and a caller that runs on pull requests starts by itself on
the pull request that adds it.

**Independent Test**: the pull requests' descriptions list every paid run with its command, estimate, cap and
approval; the history of the feature branch shows that the React callers had no agents' key until the commit that
follows the author's approval.

**Acceptance Scenarios**:

1. **Given** the feature branch before the author's approval of the key, **When** a push starts the React
   test-and-heal run and a React test fails, **Then** no agent runs in that run, because the caller passes no
   agents' key yet.
2. **Given** the React suite green in CI and the statement of paid runs with their expected cost, **When** the author
   approves, **Then** the callers get the agents' key in a commit of its own, and from then on a failing React test
   starts the triage agent.
3. **Given** the author's approval of the worst-case cost of one triage run for each push, asked once before the pin
   pull request's first push and extended to the feature pull request's pushes by the answer of 2026-12-15, **When**
   a push of either pull request is made, **Then** its Streamlit run is watched; a failing test job cancels the run,
   and the author is asked before any further paid step.
4. **Given** a proof run that calls the agents on purpose, **When** it is due, **Then** the author gets its command,
   its estimate and a cap of twice the estimate first, and the run starts only after the approval.
5. **Given** a paid run has ended, **When** the pull request is read, **Then** its description shows what was
   approved and what the run did, as the cost of that run and nothing else.

---

### User Story 6 - The kept React tests become the React suite, each one checked (Priority: P2)

The 53 tests of the closed pull request #32 are taken over into a folder of their own. Before the first run in CI
each is run against today's React UI. A test that passes stays as it is. A test that fails is looked at: the reason is
recorded, and it is corrected, or marked as blocked by a defect that is reported.

**Why this priority**: the suite is the material of User Story 1, and the tests were never run. Pushing them
unchecked would start with eleven failures.

**Independent Test**: the feature pull request's description accounts for each of the 53 tests, and the React suite
passes on the author's machine and in the React test-and-heal run.

**Acceptance Scenarios**:

1. **Given** the 53 kept tests, **When** the feature pull request is opened, **Then** each is listed as unchanged,
   corrected with the clause it now follows, or marked `test.fixme` with its issue.
2. **Given** a kept test that fails because its expectation contradicts feature 039's spec or the API's contract,
   **When** it is corrected, **Then** the corrected test asserts what the clause says, the clause is cited, and no
   assertion is removed to make it pass.
3. **Given** a kept test that fails because the API refuses the input it sends, **When** the test's own purpose is
   not that refusal, **Then** its input is corrected and listed with the clause it follows; a test that is meant to
   check a refusal keeps its input.
4. **Given** a kept test that fails because the React UI contradicts feature 039's spec, **When** it is found,
   **Then** the UI is not changed in this feature: an issue is opened, and the test stays in the file, marked
   `test.fixme` with the issue's number.
5. **Given** the React suite, **When** its tests end, **Then** each has reset the offline API's test controls and
   dropped its session, so one test's failure does not fail another.

---

### Edge Cases

- **A port is taken.** Something already answers at the React UI's address before the start: the platform fails the
  start at once, as it does for any caller.
- **The offline API starts and the React UI does not, or the other way round.** The ready address is the React UI's
  address for the API's health, so it answers only when both run. Until then the start waits, and fails at the time
  limit or as soon as the command ends.
- **One program dies in the middle of a run.** The start command ends and takes the other program with it, so the
  tests fail on a refused connection, the stop step finds nothing listening, and the next start in the same job finds
  both ports free.
- **An agent uses a test route.** While exploring, an agent can reach `/__test__/gate` and `/__test__/delay` through
  the React UI's address, set a password or a delay and leave it. The workflow's own test run starts both programs
  afresh, and the offline API starts with no password and no delay.
- **An unknown description.** The recorded answers know the sample invoice and a short list of descriptions. Any
  other text is judged vague and gets no code. A test generated from such an exploration asserts that outcome, which
  is the offline API's, not the model's.
- **Text that changes with the date.** The offline API's knowledge base has fixed dates, so its freshness warning
  counts more days every day. A React test must not pin that number.
- **The demo knowledge base under the workspace check.** With the new pin, the files the Streamlit app fetched are
  deleted before the workflow's own test run, and the app started for that run fetches them again, about half a
  minute.
- **A file the app writes that is no scratch path.** The workspace check stops the job and names the file. The
  remedy is the bytecode switch for bytecode and a scratch path for a fixed path; a pattern of changing names is not
  listed.
- **No test folder named, or another one.** Run from a developer's machine with no `TEST_DIR`, or with any value but
  the React suite's folder, the root Playwright setup runs the Streamlit suite, as today.
- **A heal label the repository does not have.** For a label of the caller's own, the heal job checks that the
  repository has it, early, right after the platform's checkout, before anything is installed and before any agent
  runs. When it does not, the job fails at that check with an `::error::` message that names the label and says how to
  create it; when the labels cannot be read, it fails there with an `::error::` message that names the label and says
  that the read failed. Either way no pull request is opened without its label. The job creates no label: GitHub
  refuses that to a token without `issues: write`, which the heal job does not have. With the default label no label
  step runs, as today.
- **Two runs for one branch.** The platform queues runs per caller workflow and branch. The React and the Streamlit
  callers have different workflow names, so they do not wait for each other.
- **A pull request the platform opened.** GitHub starts no workflow for it, so neither check runs on a heal or
  generate pull request until it is closed and reopened, as today.
- **A pull request from a fork.** It gets no secrets, so the platform skips triage, healing and defect reports there,
  as today; the checks still report.
- **A generated React test with a long wait.** A test that waits longer than the platform's anti-cheat limit of 60
  seconds, or sleeps a fixed time, is refused by that check, as today. The check has no rule against a test that
  starts a program itself; the platform starts both programs, so a test has no reason to, and the review of a
  generate pull request looks for it.
- **A React test blocked by a defect.** It is reported as skipped, not as failed, so the check stays green; the
  issue's number in the file says why, and closing the issue is the moment to take the mark out.
- **A React test that passes only on a second try.** The React suite retries nothing, whether or not the run's
  environment says it is CI, so such a test fails the run and the check is red. A retried pass would otherwise be
  written as a plain pass into the report the platform reads.
- **A Streamlit test that fails on a push of the pin PR or the feature PR.** The Streamlit caller holds the agents'
  key, so its triage agent would start by itself. The platform's test job ends green also when a test failed, so the
  sign is the run's job `qa / Triage`, which is queued and then running instead of skipped. The run is watched for
  it and cancelled, and the author is asked (FR-050).

## Requirements *(mandatory)*

Each requirement names its repository and its pull request: the **platform PR**
(`yorkzhangyong-bot/agentic-qa-platform`), the **pin PR** (CargoLint), the **feature PR** (CargoLint) or the
**documents PR** (CargoLint: a small pull request from a branch without a feature label, opened after the feature PR
has merged, that changes `docs/backlog.md` only). The spec pull request (CargoLint) holds this folder only. The order
is spec PR, platform PR, pin PR, feature PR, documents PR.

### Functional Requirements

**The platform: one heal pull request per caller, and the test folder as a documented value (platform PR)**

- **FR-001** (platform PR): `test-and-heal.yml` MUST take an optional setting that names the label of the caller's
  heal pull requests, `heal_label`, with the default `auto-heal`. The heal job MUST look for an open pull request
  that has exactly this label and the same base branch, MUST reuse no pull request without it, and MUST set this
  label on a pull request it opens.
- **FR-002** (platform PR): With the setting left out, the heal job MUST do what it does at c82a2ae: the same search,
  the label `auto-heal`, the branch `auto-heal/<run_id>`, the same title, description, commit message and comment on
  an updated pull request, and no step that reads or creates a label. With another label, the branch MUST be
  `<label>/<run_id>` and the rest the same.
- **FR-003** (platform PR): The label MAY hold only lowercase letters, digits and hyphens, since it becomes the start
  of a branch name: 1 to 50 characters, the first not a hyphen. An empty value counts as left out. Any other value
  MUST stop the run before a test runs, with a message that names the setting.
- **FR-004** (platform PR): The heal job MUST create no label. A caller that sets a label other than `auto-heal`
  creates it in its repository before its first heal run, and for such a label the heal job MUST check, early, right
  after the platform's checkout, before anything is installed and before any agent runs, that the repository has it.
  When the repository does not have the label, the job MUST fail there, with an `::error::` message that names the
  label and says how to create it. When its labels cannot be read, the job MUST fail there, with an `::error::`
  message that names the label and says that the read failed. In both cases it MUST open and update no pull request.
  With the default label, also when a caller wrote `auto-heal` out or left the setting empty, the job MUST run no
  label step: it reads no label, as at c82a2ae.
- **FR-005** (platform PR): The platform's test suite (`tests/run-tests.sh`) MUST prove FR-001 to FR-004: that the
  setting defaults to `auto-heal`; that with the default the search, the label and the branch are the ones of
  c82a2ae and no label step runs; that with another label the search asks for that label only, so a pull request
  labelled `auto-heal` is not found, and the other way round; that with another label the label check passes when the
  repository has the label and fails with its `::error::` message when the repository does not have it or its labels
  cannot be read, and that after a failed check no step that opens, updates or comments on a pull request runs; and
  that an invalid label stops the run before the tests.
- **FR-006** (platform PR): Every test run the two workflows start and every agent step MUST get the caller's test
  folder as `TEST_DIR` (the framework's default folder when the caller names none), as they do at c82a2ae, and the
  platform's README MUST say so, so that a consumer's test setup may choose its tests by it.
- **FR-007** (platform PR): The platform's test suite MUST prove FR-006: each job of the two workflows that runs tests
  or agents sets `TEST_DIR` for all its steps; and on both engines, driven by a fake model, a test run that an agent
  starts sees the same value, through the shell tool for the platform's own agents and through Playwright's test
  server for Playwright's own healer, planner and generator.
- **FR-008** (platform PR): The input's description, the platform's README (the workflow reference, the paragraph on
  the heal pull request, the onboarding steps on labels and on the values the workflows export) and the caller
  template MUST describe the setting, that a caller creates a label of its own in its repository before the first heal
  run, and `TEST_DIR`. `generate-tests.yml`, the other jobs of `test-and-heal.yml`, the scripts, the agents and the
  settings MUST NOT change in behaviour, no assertion of the platform's existing tests changes, and the platform's CI
  MUST pass.

**CargoLint: the pin and the Streamlit callers (pin PR)**

- **FR-010** (pin PR): Both Streamlit callers MUST name the platform by the full SHA of the commit that merged the
  platform PR into the platform's `main`, with that commit's date as a comment, following "Updating the platform" in
  `docs/qa-platform.md`. The pull request's description MUST list what changed on the platform since e078619 that a
  CargoLint run can meet.
- **FR-011** (pin PR): The start command of both Streamlit callers MUST set `PYTHONDONTWRITEBYTECODE=1`, so that the
  app writes no bytecode file while the agents work.
- **FR-012** (pin PR): Both Streamlit callers MUST name as scratch paths the fixed paths the app writes while it
  runs, and no other: the demo knowledge base's folder `store/` and its file `data/taric.jsonl`. The list MUST be
  checked without a paid run: the platform's workspace check is run on the author's machine around a session of the
  app, and it MUST name no file.
- **FR-013** (pin PR): Nothing else in the two Streamlit callers MAY change but the comments beside these three
  settings: their triggers, permissions, test folder, address, start of Streamlit, time limit, engine, secrets and
  the job `browser-tests` stay as they are.
- **FR-014** (pin PR): The pin PR MUST NOT merge before the Test & heal run of its last push has passed
  (`browser-tests` green). Before its first push the author is told the worst-case cost of one triage run, at the
  triage agent's limit of 7.5 minutes, and gives the one approval that covers every push of the pin PR. Each push
  then follows the watch rule of FR-050: its Streamlit run is watched; when its test job has failed, the run is
  cancelled at once, the work stops, and the author is asked, with an estimate, before any further paid step. When
  triage had started, what it did is reported.
- **FR-015** (pin PR): `docs/qa-platform.md` MUST say what the new pin brings: the workspace check and what it stops,
  the scratch paths and why bytecode is switched off instead of listed, that the demo knowledge base is fetched a
  second time in a job that runs agents, and the new pin in "Updating the platform".
- **FR-016** (pin PR): The settings of FR-010 to FR-013 MUST be pinned by offline unit tests written before the
  callers change, in a new file, `tests/unit/test_qa_callers.py`. `tests/unit/test_qa_workflows.py` MUST stay as it
  is, and no assertion of an existing test changes.

**CargoLint: the React callers (feature PR)**

- **FR-020** (feature PR): CargoLint MUST gain two callers beside the Streamlit ones: a React test-and-heal caller
  (`.github/workflows/test-and-heal-react.yml`) and a React generate caller
  (`.github/workflows/generate-tests-react.yml`). Both MUST name the platform by the same full SHA and date as the
  Streamlit callers, and their workflow names MUST differ from the Streamlit callers' names.
- **FR-021** (feature PR): The React test-and-heal caller MUST run on every push to a pull request and on every push
  to `main`, as the Streamlit one does. The React generate caller MUST run only by hand, with a required spec path,
  and MUST have no issue trigger.
- **FR-022** (feature PR): The React callers' start command MUST install the React UI's packages from `web/`'s lock
  file, build the React UI, start the offline API (`python -m tests.web.offline_api`) on 127.0.0.1:8010 and serve the
  built React UI with `vite preview` on 127.0.0.1:4173, forwarding `/api/` to the offline API. It MUST NOT start
  `python -m api` or Streamlit, MUST set `PYTHONDONTWRITEBYTECODE=1`, and MUST hold no secret and no key, since it is
  printed in the log.
- **FR-023** (feature PR): The address the agents and the tests get MUST be `http://127.0.0.1:4173`. The address that
  says the app is up MUST be one that answers only when both programs run: the API's health read through the React
  UI's address. The time limit MUST cover the installs and the build.
- **FR-024** (feature PR): When either of the two programs ends, the start command MUST end and stop the other, so
  that a stop or a restart never finds a program still listening.
- **FR-025** (feature PR): The React callers MUST pass no secret of the app: no `APP_ENV` and no
  `CI_APP_OPENROUTER_API_KEY`. Their only secret is the agents' key, added as FR-051 says. A React run MUST make no
  call to a model of CargoLint's.
- **FR-026** (feature PR): The React test-and-heal caller MUST end with a job of CargoLint's own,
  `browser-tests-react`, green only when the platform's call succeeded and its test run did not fail, as
  `browser-tests` is for the Streamlit caller. `docs/qa-platform.md` MUST name it among the checks to require on
  `main`; the author adds it there, after the key's commit and a green run.
- **FR-027** (feature PR): The React test-and-heal caller MUST set the platform's `heal_label` to `auto-heal-react`,
  so that its heal pull requests and the Streamlit caller's never mix.
- **FR-028** (feature PR): The React callers MUST name a scratch path only for a fixed path the two programs write
  while they run. Whether one is needed MUST be found without a paid run, with the platform's workspace check on the
  author's machine around a run of the React suite.
- **FR-029** (feature PR): The React generate caller MUST grant what the platform's generate job declares and no
  more, and the React test-and-heal caller what its heal and defect jobs declare, as the Streamlit callers do.

**CargoLint: the two suites (feature PR)**

- **FR-030** (feature PR): The React suite MUST live in a folder of its own, `tests/e2e-react/` (the spec file, the
  fixtures and `pages/`), and the React callers MUST name it as their test folder. `tests/e2e-browser/` stays the
  Streamlit suite and MUST NOT change.
- **FR-031** (feature PR): The root Playwright setup MUST run the suite the platform names in `TEST_DIR`: when it is
  the React suite's folder, the React suite, with one worker, without the Streamlit suite's first page load and
  without starting Streamlit; when it is anything else, or not set, the Streamlit suite with exactly today's
  settings. This holds for the workflow's own test runs and for the test runs an agent starts. A run MUST never mix
  tests of the two suites. A failed test of the React suite MUST NOT be retried, with or without `CI` set: the
  setup does not read `CI`, and a test that would pass only on a second try makes the check red.
- **FR-032** (feature PR): The React suite MUST start from the six files of the branch `auto-generate/49033728049`.
  Each of the 53 tests MUST be run against the React UI of the feature's base before the first run in CI, and the
  feature PR's description MUST list all 53 with their outcome: unchanged, corrected, or marked `test.fixme`. For
  each corrected expectation and each corrected input the list MUST name the clause it follows.
- **FR-033** (feature PR): A kept test that fails MUST be handled by hand, before the first push, in one of three
  ways. First, its locator or its wait is corrected when the element is there under another name or a moment later.
  A wait whose limit is itself the requirement the test asserts counts as an expectation, not as such a wait: it
  changes only to follow its clause, cited at the line, and its limit is never raised because the element comes a
  moment later; when the React UI is slower than the clause says, the third way applies.
  Second, what the test expects or sends is corrected. Its expectation is corrected when it contradicts feature
  039's spec or the API's contract; the corrected test asserts what the clause says. The input a test sends is
  corrected only where the test's own purpose is not the refusal of that input; a test that is meant to check a
  refusal keeps its input. Each corrected expectation and each corrected input cites the clause it now follows.
  Third, when the React UI contradicts feature 039's spec, the UI is not changed here: an issue is opened, and the
  test stays in the file, marked `test.fixme` with the issue's number. No assertion is removed or weakened, and no
  test is taken out. Feature 039's spec decides tests 33 and 57.
- **FR-034** (feature PR): The React suite MUST keep the rules the platform's anti-cheat check applies to an agent's
  change: no focused or skipped test, no fixed sleep, no wait above 60 seconds, no try or catch around an assertion.
  The only test marked as known-broken is one that a defect of the React UI blocks, with its issue's number
  (FR-033). Every test MUST leave the offline API as it found it: the delay and the password reset and its session
  dropped, also when an assertion failed.
- **FR-035** (feature PR): A test of the React suite MUST NOT pin a value that changes with the date or the machine.
- **FR-036** (feature PR): The traceability check MUST read the React suite's folder as it reads
  `tests/e2e-browser/`, so that a test the platform generates there for a later feature can trace that feature's
  requirements. The kept tests cite feature 039's requirements and MUST carry feature 039's marker. The script's new
  unit test MUST come before the script changes.

**CargoLint: the guard on the test routes (feature PR)**

- **FR-040** (feature PR): An offline test MUST prove that the API as the clerk runs it has no `/__test__/` route:
  the application `python -m api` serves has no path that starts with `/__test__`, a request to
  `/__test__/gate`, `/__test__/delay` or `/__test__/state` is answered "not found" there, and nothing under `api/`
  imports from `tests`.
- **FR-041** (feature PR): An offline test MUST prove that the offline API has the three test routes and that they sit
  behind the password gate like every path; where an existing test proves this already, it is named and not
  repeated.

**CargoLint: tests, documents and traceability (feature PR)**

- **FR-044** (feature PR): The settings of FR-020 to FR-029 and the choice of FR-031 MUST be pinned by offline unit
  tests written before the callers and the setup change, in `tests/unit/test_qa_callers.py`; the test of the root
  Playwright setup checks the choice by `TEST_DIR`. `tests/unit/test_qa_workflows.py` MUST stay as it is, and no
  assertion of an existing test changes.
- **FR-045** (feature PR): `docs/qa-platform.md` MUST describe the React callers beside the Streamlit ones: what runs
  when, the checks to require, the two programs on the runner and why they are the offline API and the built React
  UI, the React suite and how to run it on a developer's machine, how to generate tests for the React UI, the heal
  label, and what a React run costs. `README.md`, `CLAUDE.md` and backlog items 38 and 33 MUST follow; item 38 is
  marked done only in the documents PR (FR-054).
- **FR-046** (feature PR): Every requirement and criterion of this spec MUST be traced by a test that names it or
  justified in `specs/038-qa-platform-react-ui/traceability.md`. A requirement of the platform PR is justified there
  by the platform's test and pull request, since the platform's tests are not CargoLint's.
- **FR-047** (pin PR, feature PR, documents PR): The pin PR and the feature PR MUST each carry a `Spec-PR: #<n>` line
  that names the merged spec pull request. The feature PR, on the branch `038-qa-platform-react-ui`, passes the
  tests-traceability check. The pin PR comes from a branch without a feature label, because it changes tests before
  the feature's tests exist. The platform PR names CargoLint's spec pull request in its description. The documents
  PR changes no code path, so the traceability check asks no line of it; its description names the feature PR.

**The rules for paid runs (all pull requests)**

- **FR-050**: No step of this feature MAY start a paid run without the author's approval of that run, given after its
  command or event, an estimate and a cap of twice the estimate. The estimates build on the DeepSeek charge of
  generate run 49033728049 (2026-12-12), called C, which the author gives before the first estimate. Each approval
  and what the run did MUST be listed in the description of the pull request it belongs to, with the run's own cost
  next to its estimate. Only the cost of single runs is written into the repository or a pull request, never a
  balance or a key's usage. A React run spends none of CargoLint's model key.
  The Streamlit run is a standing exposure. Every push to a pull request of CargoLint starts it, today as after this
  feature. It spends CargoLint's CI key on the lines its own tests check, and this feature adds no such test. It
  also holds the agents' key: when a Streamlit test fails, it starts a paid triage, and after it maybe a heal or a
  defect report, with no question asked. The pin PR and the feature PR change files that run loads: the pin and the
  callers' settings, and the root Playwright setup.
  So the pushes of the pin PR and of the feature PR follow one watch rule. Each push may spend up to one triage run,
  at the triage agent's limit of 7.5 minutes (0.59 × C, with a cap of twice that). The author approves that figure
  once, before the pin PR's first push, and the approval covers every push of the pin PR. The feature PR's pushes
  need no new question: the author's answer of 2026-12-15 covers them at the figure approved for the pin PR, and
  the feature PR's description cites both. The author is asked again only if C changes or a push would pass the
  cap. The Streamlit run of each push is watched from its start and cancelled as soon as its test job has failed.
  The platform's test job ends green also when a test failed, so the sign is the run's job `qa / Triage`: queued and
  then running, where a run without a failed test shows it skipped. Then the work stops and the author is asked,
  with an estimate, before any further paid step; what a triage that had started did is reported.
- **FR-051** (feature PR): The React callers MUST go live in two steps. First they are pushed without the agents'
  key: with no key the platform's triage job stops at its first step, before any agent, so a failing React test
  costs nothing. Then the author is shown the React suite green in CI, on Linux, and the statement of FR-052. Only
  after the author's approval does a commit of its own add the agents' key. From that commit until the feature PR
  has merged, the React run of each push of the feature PR is watched like the Streamlit run, by its job
  `qa-react / Triage`: a failing React test job is also cancelled, and the author is asked. The heal proof keeps its
  own approval. After the merge the approved cost statement applies, except the fifth docs PR (T061): both runs of
  the documents PR are watched, and any triage that starts there is cancelled. `browser-tests-react` is not made a
  required check before the key's commit is in and the run after it is green.
- **FR-052** (feature PR): Before the agents' key is added, the author MUST be shown which events start a paid run
  of the React callers and what each is expected to cost: one failing push to a pull request or to `main`, in its
  three forms, triage plus heal, triage plus defect report, and both after one triage, when one failing test has
  drifted and another shows a real bug, which is the worst case of one push; and one generate run started by hand
  (planner, generator and pull-request writer); with the time limits of those agents, and with the note that stage
  3 and backlog item 40 will bring more red runs.
- **FR-053** (feature PR): The build time and the time from the start command to the first answer of the ready
  address, taken from the first React run in CI, MUST be reported to the author.
- **FR-054** (feature PR, then `main` and the documents PR): Two proof runs show that the platform can heal and
  generate for the React UI, each only after its own estimate and the author's approval under FR-050. Before the
  merge: a heal of one planted locator change on a throwaway pull request, while a stand-in pull request labelled
  `auto-heal` is open for the same base branch. The stand-in only needs to exist, open and labelled, so its commit
  carries `[skip ci]` and it starts no workflow. The React heal MUST open its own pull request labelled
  `auto-heal-react` and leave the stand-in untouched; afterwards the throwaway pull requests are closed and their
  branches deleted, and the result is recorded in the feature PR: in its description and in backlog item 38. After
  the merge, once the React generate caller is on `main`, where GitHub allows a run by hand: one generate run on a
  small spec, estimated at its agents' limits. Its result goes into backlog item 38 through the documents PR, with
  the run's own cost next to its estimate, so that later estimates for the React UI have a real basis. If the
  generate proof succeeded, the documents PR also marks item 38 done and notes it in item 33's stage-2 paragraph
  ("item 38 ...; done, PR #n", as item 41 is noted there).

### Key Entities

- **Caller**: a workflow of a consumer repository that uses one of the platform's two workflows, with its start
  command, its addresses, its test folder, its secrets and its pin. CargoLint has two today and four after this
  feature.
- **Suite**: the browser tests of one screen in one folder: the Streamlit suite (`tests/e2e-browser/`) and the React
  suite (`tests/e2e-react/`). A run executes one suite, the one its caller's test folder names. The React suite
  retries nothing.
- **Pin**: the platform commit a caller names, a full SHA with its date. One pin for all of CargoLint's callers.
- **Heal pull request**: the pull request a heal job opens or updates for a base branch, found again by its caller's
  heal label.
- **Scratch path**: a fixed file or folder an app writes while the agents work, which the workspace check deletes
  instead of comparing.
- **The two programs**: the offline API and the built React UI served in front of it, started and stopped as one.
- **Paid run**: a workflow run in which a platform agent calls its model, with its trigger, estimate, cap, the
  author's approval and its own cost.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the feature pull request, one run started by a push executes every test of the React suite that is
  not marked `test.fixme` against the two programs it started itself, all of them pass, the check
  `browser-tests-react` is green, and no agent job ran.
- **SC-002**: Each of the 53 kept tests is listed in the feature pull request as unchanged, corrected with the clause
  it follows, or marked `test.fixme` with its issue; each corrected input is named there with its clause; none was
  taken out, and the 42 that passed on 2026-12-14 still pass.
- **SC-003**: The Streamlit check `browser-tests` is green on the pin pull request and on the feature pull request,
  with the same tests as on `main`; the two Streamlit callers differ from `main` only by the pin, the scratch paths
  and the bytecode switch, with their comments, after the pin pull request, and not at all in the feature pull
  request.
- **SC-004**: On the platform, a caller that does not use the new setting gets the same label, search, branch name,
  title and comment as before, and its heal job runs no label step; a test run an agent starts sees the caller's
  test folder on both engines; the platform's test suite proves both and passes with no assertion of its existing
  tests changed, and no other consumer's caller has to change.
- **SC-005**: A React run uses no key of CargoLint's and calls no model of CargoLint's: the React callers name no
  secret of the app, which this feature's unit test pins; and the back end they start is the offline API, whose guard
  takes any key out of its process and makes every real client refuse, which feature 039's tests pin
  (`tests/web/test_offline_guard.py`, `tests/web/test_offline_api.py`).
- **SC-006**: The offline suite passes in CI and on the author's machine with the new tests; no assertion of an
  existing test changed, and `tests/unit/test_qa_workflows.py` is as on `main`.
- **SC-007**: Up to the commit that adds the agents' key, the React runs of the feature branch cost nothing, whatever
  the tests do. The Streamlit run of each push of the pin pull request and of the feature pull request was watched
  under FR-050, and no push spent more than its approval covers. Every paid run is listed in its pull request with
  its estimate, its cap, the approval and its own cost, and none exceeded its cap.
- **SC-008**: The two proof runs worked: the planted locator change came back repaired in a pull request labelled
  `auto-heal-react`, while the open pull request labelled `auto-heal` for the same base branch got no commit and no
  comment; and the generate run returned a pull request whose tests, in the React suite's folder only, were executed
  against the React UI, and its own cost stands next to its estimate in backlog item 38.
- **SC-009**: A test proves that the API as the clerk runs it serves no `/__test__/` route.
- **SC-010**: While its tests pass, a React test-and-heal run finishes within 15 minutes, and the author has the
  measured build time and start time of its first run. The 15 minutes are about twice what the measured parts add
  up to before the first run (the plan's research R-04); the first run in CI gives the real figure.
- **SC-011**: The traceability check passes for this feature: each requirement and criterion is traced by a test that
  names it or justified in `traceability.md`.

## Assumptions

- **Browser tests of the React UI, not tests of the model.** The offline API answers from recordings. A React test
  proves what the screen does with an answer; the answer's quality is the evaluations' subject. A test that calls the
  API without the browser can reach it through the React UI's address (`/api/…`), on the offline API; this feature
  proves browser tests only.
- **The real API is not started by the platform.** `python -m api` needs the key and loads the full knowledge base.
  It stays covered by the offline suite's API tests and by feature 035's live smoke test.
- **Side by side until stage 3.** The Streamlit callers, suite and check stay. Stage 3 retires them, and with them
  the choice of FR-031.
- **Two suites test the React UI for now.** `web/e2e` (feature 039, the job `web-tests`) and the React suite of this
  feature both run against the offline API. Stage 3 decides what remains.
- **The React UI is not changed.** The feature changes no file under `web/`, `api/`, `app.py`, `ui/`, `agent/`,
  `tools/` or `rag/`. A test that would need such a change is marked and reported, not satisfied.
- **Defect reports stay on.** The React test-and-heal caller keeps the platform's default: a real bug becomes an
  issue labelled `bug` and `agentic-qa`, as for the Streamlit caller.
- **The spec pull request holds spec files only.** Backlog item 38's text, which still names `python -m api`, is
  brought up to date in the feature pull request, with the heal proof's result. The generate proof's result, and
  the mark "done" when that proof succeeded, follow in the documents pull request.
- **The required checks are the author's.** The author adds `browser-tests-react` to the required checks of `main`
  themselves, after the key's commit and a green run; the documents say when. The React caller's heal label is created
  by hand, once: the coordinator creates `auto-heal-react` in CargoLint before the key's commit (T050), as the author
  approved on 2026-12-15. The heal job creates no label.
- **GitHub's rules stand.** A workflow can be started by hand only once it is on `main`, and a pull request the
  platform opens starts no workflow.
- **A consumer's own variables.** The platform lets a consumer's `APP_ENV` set variables for the workflow's own test
  runs. One that set `TEST_DIR` there would make those runs choose differently from the agents' runs; the platform's
  README says not to, and CargoLint's callers do not.
- **Out of scope**: retiring Streamlit and rewriting its browser tests (stage 3); the agent chat on the React Admin
  screen (item 40); tests against the real API or a real model; the platform's verdict job, its choice of healer and
  generator, and any platform change beyond the heal label and the documented `TEST_DIR`; changes to Kestrel or the
  benchmark repositories; deployment (stage 4).
