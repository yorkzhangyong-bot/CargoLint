# Implementation Plan: The QA Platform Starts the API and the React UI

**Branch**: `038-qa-platform-react-ui` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/038-qa-platform-react-ui/spec.md`, with the author's four decisions of
2026-12-14 (the offline API as the back end; side by side with the Streamlit callers; `npm run build` and
`vite preview`; the pin in a pull request of its own) and the nine answers of the same day (1A `heal_label`, with a
label of the caller's own created and its characters limited; 2B the choice by `TEST_DIR`, on a condition that
holds in the local check and that the platform's CI decides; 3A `tests/e2e-react/`; 4A a new test file; 5A by hand,
with `test.fixme` for a defect; 6A two steps; 7A every push; 8A two proof runs; 9A watch and cancel), with the
author's answers of 2026-12-15 on this plan's seven choices (five stand; a test's input is corrected only where the
test is not about the refusal; `CI=true` must turn on no retry in the React suite), and with the author's five
answers of the same day after the spec's first review (one approval for all pushes of the pin PR, and the same
figure for those of the feature PR, each push watched; the generate proof estimated at the agents' limits; no label
step on the default path; the stand-in pull request with `[skip ci]`; the documents PR) and three more on the fix
round's readings (no gate of its own for the feature PR's pushes; the React run watched from the key's commit
until the merge; user-level installs in WSL for the Linux run). After the platform PR's first review the author
dropped the label's creation (2026-12-15): a caller creates a label of its own, and the heal job checks that it
exists. The facts behind each decision are in [research.md](research.md); the exact settings in
[contracts/platform.md](contracts/platform.md), [contracts/callers.md](contracts/callers.md) and
[contracts/suites.md](contracts/suites.md); the configuration as a table in [data-model.md](data-model.md); the
commands in [quickstart.md](quickstart.md); the generate proof's input in
[proof/generate-spec.md](proof/generate-spec.md).

## Summary

Four pull requests follow the spec pull request, in two repositories: three build the feature, and the fourth, the
documents PR, records the generate proof's result afterwards. None changes the app: no file under `web/`,
`api/`, `app.py`, `ui/`, `agent/`, `tools/` or `rag/`.

- **The platform PR** (`yorkzhangyong-bot/agentic-qa-platform`, spec FR-001 to FR-008). `test-and-heal.yml` gets one
  optional input, `heal_label`, default `auto-heal`: the heal job searches for that label, sets it, starts its
  branch name with it, and, for a label other than the default, checks early, right after the platform's checkout,
  before anything is installed and before any agent runs, that the repository has it, failing with an `::error::`
  message and opening no pull request when it does not or when its labels cannot be read; the caller creates its
  label. Left out, every value is the one of c82a2ae and no label step runs. `TEST_DIR`, which the workflows already
  give every test run and agent step, becomes a documented value. Tests first, in the platform's own suite: static
  checks of the workflow, replays of the steps with a stand-in `gh`, and four cases per engine that show `TEST_DIR` in
  a test run an agent starts ([contracts/platform.md](contracts/platform.md)).
- **The pin PR** (CargoLint, branch `pin-qa-platform`, spec FR-010 to FR-016). Both Streamlit callers name the
  commit that merged the platform PR, set `PYTHONDONTWRITEBYTECODE=1` in their command and name
  `store/, data/taric.jsonl` as scratch paths; nothing else in them changes but the comments beside these. Tests
  first, in a new file, `tests/unit/test_qa_callers.py`. The scratch paths are checked by a dry run of the
  platform's workspace check on the author's machine. Before its first push the author gives one approval for all
  its pushes, each up to the worst-case cost of one triage run; the Streamlit run of every push is watched and
  cancelled when its test job has failed.
- **The feature PR** (CargoLint, branch `038-qa-platform-react-ui`, spec FR-020 to FR-054).
  - Two React callers beside the Streamlit ones, with one start command for two programs: it installs and builds
    `web/`, starts the offline API on 127.0.0.1:8010 and `vite preview` on 127.0.0.1:4173, and ends both when either
    ends. The ready address is the API's health read through the React UI's address
    ([contracts/callers.md](contracts/callers.md)).
  - The root `playwright.config.ts` exports the React suite's settings when `TEST_DIR` is `tests/e2e-react` and
    today's Streamlit settings otherwise ([contracts/suites.md](contracts/suites.md) §1). The React settings retry
    nothing, with or without `CI` set.
  - The React suite: the six kept files in `tests/e2e-react/`, each of the 53 tests run and accounted for, the 11
    failing ones handled by hand; a README for people and agents. A test's input is corrected only where the test's
    own purpose is not the refusal of that input.
  - The traceability script reads the folder; a new test proves that the API as the clerk runs it has no
    `/__test__/` route.
  - The callers go live in two steps: first without the agents' key, which cannot spend; then, after the React suite
    is green in CI and the author has approved the cost statement, the key in a commit of its own.
  - Every push of the feature PR also starts the Streamlit run, which holds the agents' key. The author's answer of
    2026-12-15 covers all its pushes, each up to one triage run at the figure approved for the pin PR's pushes, with
    no gate of its own; every push is watched, and its run cancelled when its test job has failed. From the key's
    commit until the merge the React run of each push is watched in the same way.
  - Two proof runs, each approved first: a heal on a throwaway pull request before the merge, a small generate run
    on `main` after it.
- **The documents PR** (CargoLint, a branch without a feature label, after the feature PR has merged, spec FR-054).
  `docs/backlog.md` only: the generate proof's result, with the run's own cost next to its estimate; item 38 marked
  done when that proof succeeded.
- **No assertion of an existing test changes**, in either repository. `tests/unit/test_qa_workflows.py`,
  `tests/e2e-browser/`, `playwright.global-setup.ts` and the root `package.json` stay as they are.

## Technical Context

**Language/Version**: GitHub Actions workflows (YAML) and bash for the callers and the platform's steps; Python 3.13
on the runner through `uv` 0.13.9, as the Streamlit callers run it, and 3.11 to 3.13 for the offline tests;
TypeScript for the Playwright tests, on Node 24 in the React callers (the platform's default, 20, stays for the
Streamlit callers). The platform's test suite is bash and Python 3 with PyYAML.

**Primary Dependencies**: none new. CargoLint: the root's `@playwright/test` 1.65.1 and `web/`'s packages as they
are. The platform: the `gh` command and `peter-evans/create-pull-request`, both as it uses them today.

**Storage**: none.

**Testing**: pytest, offline (`tests/unit/test_qa_callers.py`, `tests/unit/test_react_suite.py`,
`tests/api/test_test_routes.py`, one new function in `tests/unit/test_check_traceability.py`); the React suite,
Playwright from the repository root against the offline API (no key, no model); the platform's `tests/run-tests.sh`
with its engine cases on a fake model. The only runs that call a paid model are the platform's agents, each behind
the author's approval.

**Target Platform**: GitHub's `ubuntu-latest` runners; the author's machine (Windows, Git Bash) for the local checks.

**Project Type**: the existing project and the platform's repository; CI configuration, test tooling and one test
suite.

**Performance Goals**: a React test-and-heal run within 15 minutes while its tests pass (spec SC-010); the start of
the two programs within the ready time limit of 600 seconds, installs and build included.

**Constraints**: no paid run without the author's approval, with an estimate and a cap of twice the estimate (spec
FR-050); every push of the pin PR and of the feature PR watched, because the Streamlit run holds the agents' key
(FR-050); no key of CargoLint's in a React run (FR-025); the Streamlit callers changed by three settings and their
comments only, in the pin PR (FR-013); existing callers of the platform unchanged, with no label step on the
default path (FR-002, FR-004); no retry of a failed test in the React suite, with or without `CI` set (FR-031); no
assertion of an existing test changed; no change to the app; LF line endings and UTF-8 without a byte-order mark
for every new file; nothing written under `C:\ai\CargoLint`, and the local clone `C:\ai\agentic-qa-platform` read
only, never written or fetched into.

**Scale/Scope**: the platform: one workflow (about 40 lines), its tests (about 250 lines in `tests/run-tests.sh`,
three small changes to two stand-ins, four cases per engine), the README, the caller template, the backlog.
CargoLint, the pin PR: two workflows (three settings each), one new test file, one document. CargoLint, the feature
PR: two new workflows, the root Playwright setup, one new test folder of seven files, one script, two new test
files (`tests/unit/test_react_suite.py` and `tests/api/test_test_routes.py`), more tests in
`tests/unit/test_qa_callers.py`, which the pin PR creates, one new test function, four documents, the backlog.
CargoLint, the documents PR: the backlog. Four gates, each a question to the author for an approval: the pushes of
the pin PR, the agents' key, and each of the two proof runs. The pushes of the feature PR have no gate: the
author's answer of 2026-12-15 covers them at the figure approved for the pin PR's pushes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Checked against constitution 1.13.0.

| Principle | Check | Status |
|---|---|---|
| I. Guardrails live in code | No route, gate, threshold, floor, lock or code check is added, moved or copied. The feature is CI configuration and a browser test suite; the React suite asserts what the API returns. The test routes that set a password or a delay exist in the offline API only, and a new test proves that the API as the clerk runs it serves none (FR-040). | Pass |
| II. Untrusted input | The React generate caller runs only by hand from a spec path, with no issue trigger, as the Streamlit one: no issue text becomes agent input. The start command holds no secret and is printed as written. A React run holds no key of CargoLint's: the offline API removes the key from its process, and the callers name no app secret (FR-025). The agents' key is the platform's own secret, never printed. Page text, spec text and logs stay data for the agents, by the platform's rules. | Pass |
| III. Grounded, cited | Untouched. | Pass |
| IV. Hybrid retrieval | Untouched. | Pass |
| V. Typed tools | No tool added or changed. | Pass |
| VI. A UI that shows its work | Neither UI changes. The Streamlit pages stay the product and keep their callers, suite and check until stage 3; the React UI in `web/` is tested as it is and not changed (spec Assumptions). | Pass |
| VII. Test-first | Tests first for everything this feature changes in code or configuration: the platform's workflow (its static checks and replays before the YAML), the Streamlit callers' three settings, the React callers, the root Playwright setup, and the traceability script (its new unit test before the script). The two tests of the test routes pin what holds already; each is seen to fail once against a route or an import planted for the purpose. All unit tests run offline with no key; the React suite runs on recorded answers. The principle's "live-model checks are a separate, explicitly marked run" is met by the proof runs: each is named, estimated and approved before it starts. | Pass |
| Architecture | Dependencies keep their direction. The offline API is test code that builds the API's own application; nothing under `api/` imports from `tests`, which FR-040 now pins. | Pass |
| UI Design Contract | Untouched. | Pass |
| Technology stack | Nothing added to the app. The Node tooling at the repository root is test-only and exists since the platform was onboarded; the React callers use `web/`'s toolchain, which feature 039's plan recorded. | Pass |
| Out of scope for the MVP | Nothing is sent to a shipper or to customs; no account, no persistence. | Pass |

**Post-design re-check** (after Phase 1: data-model.md, contracts/, quickstart.md, proof/): unchanged. The design adds
two workflows, one test folder, three test files and one input on the platform; no tool, prompt, routing input,
setting of the app or write.

## The platform PR

Repository `yorkzhangyong-bot/agentic-qa-platform`, a branch `feat/heal-label` from its `main`. The contract is
[contracts/platform.md](contracts/platform.md); the reasons are research R-06 and R-07.

- **Order inside it**, tests before the lines they test, as tasks.md has it: the static test `heal-label-wiring` and
  the replays `heal-label-check`, `heal-label-default-search` and `heal-label-own-search` first, seen failing; then
  the workflow's input, the check step, the heal job's value, the search and the two expressions of the
  pull-request step. Then the replay `heal-label-exists`, the label check's place, `if` and token in the wiring test
  and the "no label step" part of the default path's replay, seen failing; then the label check. The first round had a
  step that created the label here; fix round 1 replaced it, tests first, after the review of 2026-12-15. Then
  `test-dir-wiring`, which pins what holds and is seen to fail on a copy of a workflow with one job's `TEST_DIR` taken
  out, and the engine cases with the three changes to the stand-ins. Then the README, the template and the backlog.
- **The default path runs no label step** (the author's answer of 2026-12-15): the label check's `if` is the condition
  that the label is not `auto-heal`, and the replay of the default path shows that the stand-in `gh` gets the one
  search and no `label` call.
- **Its own CI** is the judge of the engine cases: it installs Claude Code 2.1.283 and OpenCode 1.19.5 on Linux and
  runs them on a fake model. The local check holds so far; the platform's CI, on Linux with the engine versions the
  workflows install, decides. If a case fails there, the work stops and the author is asked (the fallback of answer
  2: the choice by the app's address).
- **Nothing paid**: the platform's suite needs no key, and no workflow of the platform that calls a model is started.
- **After the merge** the pin is the platform PR's merge commit, read from the pull request itself, with that
  commit's committer date (quickstart.md §6). The head of the platform's `main` is the same commit only while
  nothing else has merged after it.

## The pin PR

CargoLint, a branch `pin-qa-platform` from `main`, opened after the platform PR has merged. The contract is
[contracts/callers.md](contracts/callers.md) §1 and §6; the reasons are research R-08, R-09 and R-12.

- **Order inside it**: `tests/unit/test_qa_callers.py` with its three tests; the two callers; the dry run of the
  workspace check around the Streamlit app (quickstart.md §4); `docs/qa-platform.md`; the offline suite. Of the
  three tests only the second, the bytecode switch and the scratch paths, fails on the unchanged callers. The first
  and the third pin what holds, and each is seen to fail on a planted folder.
- **Before the first push**: the author gives C, the DeepSeek charge of generate run 49033728049; the worst case of
  one triage run is 0.59 × C (research R-14); the author gives one approval that covers every push of the pin PR,
  each up to that amount, with a cap of twice that.
- **Every push and its run**: the Streamlit run is watched (quickstart.md §5). Green: the pull request is ready for
  the author. A failed test, which shows as the job "qa / Triage" starting instead of being skipped: the run is
  cancelled at once, the work stops, and the author is asked. Past the cap the author is asked again.
- **Its description** carries `Spec-PR: #<n>`, the list of what changed on the platform since e078619 (research
  R-09, read again at the time), the dry run's result, and the approval.

## The feature PR

CargoLint, the branch `038-qa-platform-react-ui`, after the pin PR has merged and `main` has been taken into the
branch (the platform tests a pull request's head commit, so the branch needs the new pin itself).

### The two programs and their callers

[contracts/callers.md](contracts/callers.md) §2 to §5; research R-01 to R-05.

- One command starts both programs and ends both when either ends; its shape was run under Linux with the
  platform's own start script and stand-in programs (research R-02). The command a shorter way, with the API in the
  background only, leaves the API listening after the React UI has died; it is not used.
- The command itself, with the real programs, is run under that script in WSL before the heal proof's gate: start,
  one program killed, stop, start again, stop (quickstart.md §3). In CI the test job and the triage job start the
  app once, so the first stop and second start of the real command would otherwise fall into the heal job of the
  paid heal proof. WSL gets what the run needs at user level only, as the author allowed on 2026-12-15: Node 24
  through nvm or fnm, `uv` into `~/.local/bin` and `pipx` with `uv tool install pipx`, no `sudo`, and a report of
  what was installed and where. If that run cannot be made, the proof's approval request says so.
- The ready address needs both programs. The time limit is 600 seconds, as for the Streamlit callers, for the same
  `uv` install.
- No scratch path is expected for the two programs; the dry run of quickstart.md §4 decides.
- The call job is `qa-react` and CargoLint's own check `browser-tests-react`; the generate caller's job is
  `generate-react`.

### The root Playwright setup

[contracts/suites.md](contracts/suites.md) §1; research R-06. One file changes, `playwright.config.ts`: today's
settings become the `streamlit` object, unchanged, and a `react` object is added; the default export picks by
`TEST_DIR`. The unit test reads the file's text, and asks Playwright for its test list where the root packages are
installed.

**No retry in the React suite, with or without `CI` set** (the author's answer of 2026-12-15; research R-02).
`CI=true` in the start command stays inside the command's processes, and the test run has `CI=true` from the
runner in any case. Playwright turns on no retry by itself, and the root setup has never read `CI`: measured on the
unchanged setup, retries, `forbidOnly`, the workers and the report are the same with and without `CI=true`; only
the terminal's reporter differs. Of the author's two ways the plan takes the first and makes it explicit: the
`react` object says `retries: 0`, the file reads no `CI`, and the unit test pins both and, where the root packages
are installed, asks Playwright for the resolved settings with `CI=true`. The second way is not built: a test that
passed on a second try would be a plain pass in the report the platform reads and in the check's exit code.

### The React suite

[contracts/suites.md](contracts/suites.md) §2 and §3; research R-10.

- The six files are taken from the kept branch with `git show`, into `tests/e2e-react/`, with three mechanical
  changes (the imports, feature 039's marker, the notes at the top).
- All 53 tests are run on the author's machine against the two programs. Each failing test is read against feature
  039's spec and the API's contract and handled in one of the three ways of spec FR-033. Research R-10 has a first
  reading of the 11 that failed on 2026-12-14; it is a starting point, not the verdict.
- A test's input is corrected only where the test's own purpose is not the refusal of that input; a test that is
  meant to check a refusal keeps its input (the author's answer of 2026-12-15). The purpose is read from the test's
  own text. Kept test 6 is about the replacement, not about a refusal, so its one-column file becomes a file the
  parser accepts; with that line alone changed the test passed twice (research R-10).
- A wait whose limit is itself the requirement the test asserts counts as an expectation, not as a wait to correct:
  it changes only to follow its clause, and its limit is never raised because the element comes a moment later.
  Kept test 4 is the case: its two seconds are feature 039's SC-007, so they stay; when the React UI is slower than
  that, the test gets an issue and `test.fixme` (research R-10).
- `specs/038-qa-platform-react-ui/kept-tests.md` holds the list of all 53 with their outcome, and for each
  corrected expectation and each corrected input the clause it follows; the feature PR's description takes its
  list from there. The titles carry feature 039's ids in brackets, so each title stands in a code span there, and a
  clause of feature 039 is written with its feature: the spec check would read a bare id as this feature's.
- `tests/unit/test_react_suite.py` pins, on the files' text, what a later change must not undo: the numbers of the 53
  kept tests are all there; no `.only` and no `.skip`; `test.fixme` only under a comment that names an issue; no
  fixed sleep, no `test.slow`, no `test.describe.configure`, no time limit above 60 000 ms; no `try` or `catch`
  within five lines of an assertion; no day count of the freshness warning; the fixture file's automatic cleanup
  clears the password first, then resets the delay and drops the session, and every spec file imports `test` from
  the fixture file; the traceability script scans the folder and reads feature 039's marker. The file computes
  feature 039's ids where it needs them and writes none out ("Traceability" below).

### Going live, and the paid runs

Research R-14 and R-15; [data-model.md](data-model.md) §4 and §5.

1. The pushes of the feature PR need no gate of their own. The author's answer of 2026-12-15 covers each of them up
   to one triage run, at the dollar figure approved for the pin PR's pushes (0.59 × C, cap 1.18 × C), and the pull
   request's description cites both before the first push. The author is asked again only if C changes or a push
   would pass the cap. The reason for the rule: the Streamlit run of every push holds the agents' key, and this
   pull request changes the root Playwright setup that run loads (spec FR-050).
2. The React callers are pushed without a `secrets:` block. Whatever the React suite does in CI, the React run
   spends nothing. The Streamlit run of this push and of every later one is watched, and cancelled when its job
   "qa / Triage" starts instead of being skipped (quickstart.md §5).
3. The first React run gives the build time and the start time, which go to the author (spec FR-053). The suite is
   brought to green on Linux.
4. The author is shown the green run and the cost statement (spec FR-052): one failing push as triage plus heal
   (2.96 × C at the agents' limits), as triage plus defect report (1.38 × C) and as both after one triage, the
   worst case of one push (3.75 × C); one generate run (4.74 × C); the limits; and that stage 3 and backlog item 40
   will bring more red runs.
5. After the approval, one commit adds `DEEPSEEK_API_KEY` to both callers, with its unit test first. From that
   commit until the merge, the React run of each push of the feature PR is watched like the Streamlit run, by its
   job "qa-react / Triage": a failing React test job is also cancelled, and the author is asked. The heal proof
   keeps its own approval. After the merge the approved cost statement applies, except the fifth docs PR (T061)
   (spec FR-051).
6. The heal proof, after its own estimate (2.96 × C) and approval: research R-15. Its stand-in pull request starts
   no workflow (`[skip ci]`); the Streamlit run of the proof's own pull request is watched, and the approval
   request names it.
7. After the merge: the generate proof, after its own estimate at the agents' limits (4.74 × C, cap 9.48 × C) and
   approval. Its result goes into backlog item 38 through the documents PR, with the run's own cost next to the
   estimate; when the proof succeeded, that pull request also marks item 38 done and notes it in item 33's stage-2
   paragraph.
8. The author adds `browser-tests-react` to the required checks of `main`, after the key's commit and a green run.

Every paid run is watched and cancelled at its cap (quickstart.md §5).

## Tests

| Kind | Where | Runs | Needs |
|---|---|---|---|
| The platform's change | the platform's `tests/run-tests.sh`, `tests/engine-permissions/check.py` | the platform's CI | nothing: a fake model, no key |
| The four callers and the root setup, with the React suite's settings: one worker, no retry, no read of `CI` | `tests/unit/test_qa_callers.py` (new) | `pytest -q` (the job `offline-suite`) | nothing; one part asks Playwright for its test list and its resolved settings, with and without `CI=true`, where the root packages are installed, and is skipped elsewhere |
| The React suite's rules, and that the traceability check reads it | `tests/unit/test_react_suite.py` (new) | `pytest -q` | nothing |
| The traceability script | `tests/unit/test_check_traceability.py` (one new function) | `pytest -q` | nothing |
| The test routes | `tests/api/test_test_routes.py` (new) | `pytest -q` | nothing |
| The React suite | `tests/e2e-react/` | the React test-and-heal caller on every push to a pull request and to `main`; by hand, quickstart.md §3 | the two programs; no key |
| The Streamlit suite | `tests/e2e-browser/` (unchanged) | the Streamlit test-and-heal caller, as today | as today |

- **Seen to fail first**: each test of a setting is written before the setting and fails on the unchanged file
  (the platform's wiring test and its replays, the second of the pin PR's three tests, the React callers' tests,
  the root setup's test, the traceability function, the key's test). The other tests pin what holds when they are
  written: the platform's `test-dir-wiring`, the first and the third test of the pin PR, the tests of
  `tests/api/test_test_routes.py` and the suite's rules. Each of these is run once against a planted violation (a
  copy of a workflow with one job's `TEST_DIR` taken out, a folder of callers with two different SHAs or a changed
  trigger, a `/__test__/x` route added to the application in the test's own process, an import of `tests` planted
  in a copy of a module, a `.only` in a copy of the spec file) and seen to fail there.
- **Nothing paid in a test**: the offline suite stubs every client; the React suite runs on the offline API; the
  platform's engine cases run on a fake model.

### Existing tests that change

None. Checked against what each existing test pins (research R-11):

| File | What it pins that this feature comes near | Why no assertion changes |
|---|---|---|
| `tests/unit/test_qa_workflows.py` | one full SHA with its date in both Streamlit callers; their command's parts; their secrets; the job `browser-tests`; the jobs of `tests.yml` | it names no commit; the pin PR adds a variable and an input and removes nothing it asks for; the React callers are other files; `tests.yml` is not touched. The file stays byte for byte (the author's answer 4) |
| `tests/unit/test_check_traceability.py` | the files the script scans in a temporary folder | none of its folders holds `tests/e2e-react`; one new function is added, with a made-up feature label |
| `tests/web/test_offline_api.py`, `tests/api/test_sessions.py`, `tests/api/test_guardrails.py` | the offline API's controls; the paths of the application; the imports of `api/` | the new file calls their helpers and changes none |
| the platform's `tests/run-tests.sh` | "Check the healer input" is the test job's first step | the new check is the second step; the stand-ins gain output that every existing marker still matches |

If a task finds that an existing assertion would have to change after all, it stops and the question goes to the
author.

## Traceability

The feature PR is the pull request the tests-traceability check reads, for the 43 requirements and 11 criteria of the
spec (research R-12). A Python test names the feature with `FEATURE = "038"` and bare ids. The three sample files of
the traceability tests carry no id of this feature.

**No id of another feature in a test file of this feature.** With the marker, the script counts every `FR-###` and
`SC-###` token of the file for feature 038, also one written with its feature, such as `039/FR-010` (checked on
2026-12-15, research R-12). Most ids of feature 039 that the kept tests cite exist in this spec too, so such a
literal would trace this feature's requirement of the same number by accident and could hide a missing line of
`traceability.md`. So `tests/unit/test_qa_callers.py`, `tests/unit/test_react_suite.py` and
`tests/api/test_test_routes.py` hold no id of another feature, in a string or in a comment. The test that the
script reads feature 039's ids from the React suite computes them, from the spec file's titles or from
`specs/039-react-frontend/spec.md`, and writes none out ([contracts/suites.md](contracts/suites.md) §3).

| Traced by a test | In |
|---|---|
| FR-010 to FR-013, FR-020 to FR-031, SC-005 | `tests/unit/test_qa_callers.py` |
| FR-032 to FR-036, SC-002 | `tests/unit/test_react_suite.py` |
| FR-040, FR-041, SC-009 | `tests/api/test_test_routes.py` |

| Justified in `traceability.md` | By |
|---|---|
| FR-001 to FR-008, SC-004 | the platform's tests and its pull request: CargoLint's tests cannot read the platform's repository |
| FR-014, FR-050 to FR-054, SC-007, SC-008 | the approvals, the runs and their results, listed in the pull requests' descriptions and in backlog item 38: an approval and a paid run are not a test |
| FR-015, FR-045 | the documents themselves |
| FR-016, FR-044, SC-006 | the new test files, and the comparison with `main` that shows no changed assertion and `tests/unit/test_qa_workflows.py` as it was |
| FR-046, FR-047, SC-011 | the traceability check itself, which `traceability.yml` runs on every pull request to `main`, and the pull requests' descriptions and branches |
| SC-001, SC-003, SC-010 | the runs in CI: the React run and the Streamlit run of the feature pull request and of the pin pull request, with their numbers and times |

`specs/038-qa-platform-react-ui/traceability.md` is written in the feature PR, one line per id of the second table,
in the form `038/FR-001: <reason>`. Its reasons name runs and pull requests that exist only late in the work, so it
is written after the heal proof. Until then the feature PR's `traceability` check is red: that is expected, and it
is no failure of the pushes before it.

## Project Structure

### Documentation (this feature)

```text
specs/038-qa-platform-react-ui/
├── spec.md                      # the specification, with the decisions and answers of 2026-12-14 and 2026-12-15
├── plan.md                      # this file
├── research.md                  # Phase 0: R-01 to R-17
├── data-model.md                # Phase 1: the four callers, the two suites, the heal pull request, a paid run,
│                                # the five pull requests
├── contracts/platform.md        # Phase 1: the platform's input, steps, tests and documents
├── contracts/callers.md         # Phase 1: the four callers' settings and what the unit tests pin
├── contracts/suites.md          # Phase 1: the root Playwright setup, the React suite's rules, the two guards
├── quickstart.md                # Phase 1: the local commands, the dry run, watching a run
├── proof/generate-spec.md       # Phase 1: the generate proof's small spec
├── checklists/requirements.md
├── tasks.md                     # /speckit-tasks
├── kept-tests.md                # written in the feature PR: the 53 kept tests and their outcome
└── traceability.md              # written in the feature PR
```

### Source Code

```text
# yorkzhangyong-bot/agentic-qa-platform (the platform PR)
.github/workflows/test-and-heal.yml        # the input heal_label; the check step; the heal job's value, label check,
                                           # search and pull-request step
tests/run-tests.sh                         # heal-label-wiring, the four replays, test-dir-wiring
tests/engine-permissions/check.py          # TEST_DIR in the engine's environment; four cases per engine
tests/playwright-healer/fake_mcp.py        # the stand-in server reports TEST_DIR
README.md, templates/caller-test-and-heal.yml, BACKLOG.md

# CargoLint, the pin PR (branch pin-qa-platform)
.github/workflows/test-and-heal.yml        # the pin, PYTHONDONTWRITEBYTECODE=1, scratch_paths
.github/workflows/generate-tests.yml       # the same three
tests/unit/test_qa_callers.py              # new: one pin for every caller; the two settings; the rest as it was
docs/qa-platform.md                        # the pin, the workspace check, the scratch paths, bytecode

# CargoLint, the feature PR (branch 038-qa-platform-react-ui)
.github/workflows/test-and-heal-react.yml  # new: the React test-and-heal caller and the job browser-tests-react
.github/workflows/generate-tests-react.yml # new: the React generate caller
playwright.config.ts                       # the suite by TEST_DIR; the Streamlit settings unchanged
tests/e2e-react/react-ui.spec.ts           # new: the 53 kept tests, checked
tests/e2e-react/react-fixtures.ts          # new
tests/e2e-react/pages/{AdminPage,CheckShipmentPage,GatePage,LineDetailPanel}.ts   # new
tests/e2e-react/README.md                  # new: the back end, the recorded inputs, the rules
scripts/check_traceability.py              # the React suite's folder among the scanned files
tests/unit/test_qa_callers.py              # the React callers, the root setup, the key
tests/unit/test_react_suite.py             # new: the suite's rules on its text; the folder scanned, the marker read
tests/unit/test_check_traceability.py      # one new function
tests/api/test_test_routes.py              # new: no test route in the product API; the three in the offline API
docs/qa-platform.md, README.md, CLAUDE.md, docs/backlog.md
specs/038-qa-platform-react-ui/kept-tests.md, traceability.md, tasks.md (ticked)

# CargoLint, the documents PR (a branch without a feature label, after the feature PR has merged)
docs/backlog.md                            # item 38: the generate proof's result and cost; done when it succeeded;
                                           # item 33's stage-2 paragraph

# not changed, in any pull request
tests/unit/test_qa_workflows.py, tests/e2e-browser/, playwright.global-setup.ts, package.json, package-lock.json,
.github/workflows/tests.yml, .github/workflows/traceability.yml, tests/web/, web/, api/, app.py, ui/, agent/, tools/, rag/
```

**Structure Decision**: no new top-level folder. The React suite is a sibling of the Streamlit suite under `tests/`,
where the traceability script and the platform's test glob (`tests/**/*.spec.ts`) already look; the React callers
are files of their own beside the Streamlit ones, so that stage 3 can delete the Streamlit pair, its suite and the
choice in the root setup without touching the React side.

## Order of the work

The order of tasks.md, by pull request:

1. **The spec pull request** (this folder) is opened and merged by the coordinator's process; its number is the `n`
   of every `Spec-PR:` line.
2. **The platform PR**: its tests first, the workflow, the engine cases, the documents; its CI green; the author
   merges; the merge commit and its date are read from the pull request.
3. **The pin PR**: the tests, the two callers, the dry run, the document; the author's one approval for its pushes,
   each up to one triage run's worst case; every push watched, to a green run; the author merges.
4. **The feature PR**, on the branch with `main` taken in:
   1. the traceability script, its test first;
   2. the guard on the test routes;
   3. the root setup, its test first; the six files; the suite's rules; all 53 tests run and handled; the list;
   4. the React callers without the key, their tests first; the start command run under Linux; the dry run; the
      documents;
   5. the approval its pushes run under, cited; the first push, watched like every later one; the React run's times
      to the author; green on Linux;
   6. the cost statement; the author's approval; the key's commit;
   7. the heal proof, approved first; its clean-up;
   8. `traceability.md`, the backlog, the description with the 53 tests, the approvals and the measurements; the
      checks; the author merges.
5. **After the merge**: the author makes `browser-tests-react` a required check; the generate proof, approved
   first.
6. **The documents PR**: the generate proof's result in backlog item 38, with the run's own cost next to its
   estimate; item 38 marked done, and noted in item 33's stage-2 paragraph, when the proof succeeded.

## Complexity Tracking

No violation of the constitution: no entry.

## The plan's questions

None is open. The author's nine answers settle the points that were theirs. Seven choices of this plan went beyond
what the answers spell out, and went to the author through the coordinator. The author answered on 2026-12-15:
choices 1, 2, 3, 4 and 6 were accepted as written, and choices 5 and 7 changed. After the spec's first review, the
same day, the author changed one point of choice 4 and added one to choice 2. All are written below as they stand:

1. **An empty `heal_label` counts as left out, and the label is at most 50 characters and does not start with a
   hyphen.** The answer gives the characters; a branch name cannot start with a hyphen, GitHub's labels end at 50
   characters, and the platform treats an empty `test_dir` the same way (research R-07).
2. **The stand-in of the heal proof.** "Not reusing a Streamlit one" is shown against an open pull request labelled
   `auto-heal` by hand for the same base branch, which costs nothing, in place of a second paid heal; and both
   throwaway pull requests go into the feature branch or the proof branch, not into `main` (research R-15). The
   approval request of the proof names this scene, so the author decides it there. Added by the author on
   2026-12-15: the stand-in's commit carries `[skip ci]`, so it starts no workflow; it only needs to exist, open
   and labelled.
3. **The generate proof's spec and its pull request.** A three-requirement file of this folder; its pull request is
   closed unmerged once its result is recorded, since its tests repeat what the suite holds (research R-15). The
   approval request says so.
4. **Estimates at the agents' time limits, caps kept by watching.** An agent cannot run past its limit, so the
   estimate of a run is the sum of the limits of the agents it can start. A run is cancelled when its agent minutes
   reach the cap's (research R-14). The plan had made one exception, the generate proof at the reference run's own
   figure (1.00 × C). The author took it back on 2026-12-15, after the review: the reference run's agents could not
   reach the React UI, so the proof is estimated at the limits too, 4.74 × C with a cap of 9.48 × C, and its own
   cost is reported next to the estimate afterwards.
5. **A test's input is corrected only where the test's own purpose is not the refusal of that input** (changed by
   the author: "A test's input is corrected only where the test's own purpose isn't the refusal; if test 6 is meant
   to check the refusal path, its input stays. List each corrected input in the PR with its clause."). The plan had
   proposed that a wrong input counts with a wrong expectation. Kept test 6 is not about a refusal, by its own
   text: its title is the replacement, it expects the two rows of its file, and the refusals are test 7's subject.
   So its input is corrected, and the feature PR's list names it with the two clauses the corrected input follows:
   feature 001's `contracts/tools.md` §1.1 and feature 035's `contracts/api.md` §3 (research R-10; spec FR-032 and
   FR-033).
6. **Names**: the jobs `qa-react` and `generate-react`, the workflows "Test & heal (React)" and "Generate tests
   (React)", the files `tests/unit/test_react_suite.py` and `tests/api/test_test_routes.py`, the list
   `kept-tests.md`, the branches `feat/heal-label`, `pin-qa-platform`, `proof/038-heal` and `proof/038-standin`.
7. **`CI=true` in the start command, and the installs and the build reused at a job's second start** (accepted on a
   condition, in the author's words: "Make sure CI=true turns on no Playwright retries for the React suite, or that
   a retried pass is reported as flaky."). The plan takes the first way: no retry in the React suite, with or
   without `CI` set, said in the React settings and pinned by a unit test (research R-02, R-04; spec FR-031;
   "The root Playwright setup" above).

**Decided by the author, not by this plan** (2026-12-15): the input rule of choice 5 and the condition of choice 7.

**Decided by the author after the spec's first review** (2026-12-15; spec, Clarifications): every push of the
feature PR is watched, with the worst case of one triage run approved beforehand for each push, and the heal
proof's stand-in carries `[skip ci]`; one approval covers every push of the pin PR, and the same rule holds for the
feature PR; the generate proof is estimated at the agents' limits, and its own cost is reported next to the
estimate; the step that creates a label runs only for a label other than `auto-heal`; and the documents PR, with
what it marks when the generate proof succeeded. On the fix round's readings the author added, the same day: the
feature PR's pushes get no gate of their own, because the answer and the figure approved for the pin PR's pushes
cover them, and the author is asked again only if C changes or a push would pass the cap; from the key's commit
until the merge a failing React test job is cancelled too, and the heal proof keeps its own approval; after the
merge the approved cost statement applies, except the fifth docs PR (T061), whose two runs are both watched; and
the Linux run of the start command may install software in WSL, at user level only: Node 24 through nvm or fnm,
`uv` into `~/.local/bin`, and `pipx` with `uv tool install pipx`.

**Decided by the author after the platform PR's first review** (2026-12-15; spec, Clarifications): the heal job
creates no label, because GitHub refuses that to a token without `issues: write`; a caller with a label of its own
creates it first; for a label other than `auto-heal` the heal job checks, early, right after the platform's checkout,
before anything is installed and before any agent runs, that the repository has it, and fails with an `::error::`
message, opening no pull request, when it does not or when the labels cannot be read; and the coordinator creates
`auto-heal-react` in CargoLint once, before the key's commit.

**Decided by the author, not by this plan** (2026-12-14): the back end, the side-by-side callers, the build and the
preview, the pin's own pull request, the bytecode switch and the scratch paths (the four decisions); the label, the
choice by `TEST_DIR` and its condition, the folder, the new test file, the handling of the failing tests, the two
steps, the triggers, the proof runs and the figure, and the watch-and-cancel rule (the nine answers). On the
condition of answer 2 (research R-06): the local check holds so far; the platform's CI, on Linux with the engine
versions the workflows install, decides. If a case fails there, the work stops and the author is asked (the
fallback of answer 2: the choice by the app's address).
