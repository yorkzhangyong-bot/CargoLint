# QA platform

CargoLint uses the [agentic QA platform](https://github.com/yorkzhangyong-bot/agentic-qa-platform): reusable GitHub
Actions workflows whose AI agents write Playwright browser tests from a spec, triage failing tests, repair selector
drift and report real bugs. The agents run on OpenCode with DeepSeek. Everything they produce comes back as a pull
request or an issue for review; they merge nothing.

## What runs when

| Workflow | Runs on | What it does |
|---|---|---|
| `.github/workflows/test-and-heal.yml` | every push to a pull request, every push to `main` | Runs the Playwright tests in `tests/e2e-browser` against the app started on the runner. No agent runs while they pass. When a test fails, the triage agent classifies each failure; selector drift goes to the healer, which opens an `auto-heal` pull request, and a real bug becomes an issue labelled `bug` and `agentic-qa`. |
| `.github/workflows/generate-tests.yml` | a manual run with `spec_path`, nothing else | The planner and generator agents turn the spec into tests, checked against the running app; the tests run once more and come back as an `auto-generate` pull request, a draft when they fail. |
| `.github/workflows/test-and-heal-react.yml` | every push to a pull request, every push to `main` | The same for the React UI: the Playwright tests in `tests/e2e-react` against the offline API behind the built React UI ([The React UI in CI](#the-react-ui-in-ci)); selector drift goes to an `auto-heal-react` pull request. While the caller passes no agents' key, a failing test ends the triage job at its credentials check, and no agent runs. |
| `.github/workflows/generate-tests-react.yml` | a manual run with `spec_path`, nothing else | The same for the React UI: tests in `tests/e2e-react`, explored against the offline API behind the built React UI. |
| `.github/workflows/traceability.yml` | every pull request to `main`: opened, pushed to, reopened, or its description edited | No agent and no model: the spec check, or the tests-traceability check and the description rules ([Traceability](#traceability)). |

All four callers pin the platform to the same commit of its `main`, so a push to the platform changes nothing here
until the pin is bumped ([Updating the platform](#updating-the-platform)).

## Required checks

The checks to require on `main`, as GitHub names them: `offline-suite` and `web-tests` (`tests.yml`), `traceability`
(`traceability.yml`) and `browser-tests` (`test-and-heal.yml`). `browser-tests` is the check for the browser tests: a
job of CargoLint's own after the platform's, green only when the tests ran and passed. The platform's checks are no
substitute: `qa / Run playwright tests` stays green when a browser test fails, because the platform's "Run tests" step
has `continue-on-error` so that triage and healing can follow, and `qa / Triage`, `qa / Heal selector drift`,
`qa / Report defects` and `qa / Verdict` are skipped while the tests pass. The pull requests the platform opens
(auto-heal, auto-generate) start no workflow, as GitHub starts none for the workflow token's events: close and reopen
such a pull request to run its checks.

`browser-tests-react` (`test-and-heal-react.yml`) is the React UI's check, built the same way: a job of CargoLint's own
after the platform's, green only when the React tests ran and passed. The author adds it to the required checks once
the agents' key is in the React callers and the run after that commit is green. The platform's React jobs are no
substitute either: `qa-react / Run playwright tests` stays green when a React test fails.

## Secrets

Two repository secrets, under Settings › Secrets and variables › Actions › Repository secrets (secrets of a GitHub
Environment never reach the platform's reusable workflows):

| Secret | What it is for |
|---|---|
| `DEEPSEEK_API_KEY` | The agents' model: OpenCode with the platform's default model, `deepseek/deepseek-flash`. A dedicated key with a low spending limit, because within an agent step it sits in the agent's environment. |
| `CI_APP_OPENROUTER_API_KEY` | CargoLint's own key in CI, separate from the demo's and the refresh workflow's. The callers pass it to the app as `OPENROUTER_API_KEY` inside the `APP_ENV` secret, which the platform loads only into the test runs and masks in the logs, never into an agent step. Never pass it as the platform's top-level `OPENROUTER_API_KEY` secret: that one goes to the OpenCode agents. The test runs execute the generated and healed tests, code an agent wrote, with this key in their environment, so such code can read and spend it: its credit limit at OpenRouter is the real cap. A test must never log its environment, because the JUnit report, the `test-results` artifact and a green run's locator record, the artifact `locator-record-<sha>`, are public. |

The React callers pass the agents' key only, `DEEPSEEK_API_KEY`, and only from the commit that adds it after the
author's approval: until then they pass no secret, and a failing React test starts no agent. They pass no `APP_ENV`:
the offline API calls no model and needs no key of CargoLint's.

Repository settings the platform needs: Settings › Actions › General › "Allow GitHub Actions to create and approve pull
requests" is on (the auto-heal and auto-generate pull requests). The default workflow permissions stay read-only; the
callers grant what their jobs need.

## The app in CI

The workflows start the app themselves (`app_start_command`): `uv` installs the locked dependencies (`uv.lock`, Python
3.13, as the cloud demo runs), then Streamlit listens on 127.0.0.1:8501 only (`--server.address 127.0.0.1`), which the
tests and agents reach as `http://localhost:8501` (`app_url`). The command is printed in the log, so it holds settings
only: the demo knowledge base, release `demo-store-v1`, with its checksum (`CARGOLINT_DEMO_STORE_URL`,
`CARGOLINT_DEMO_STORE_SHA256`), the two telemetry switches, and `PYTHONDONTWRITEBYTECODE=1` (below).
`app_ready_timeout` (600 s) covers the install.

A fresh runner has no `store/`, so the first page load downloads the 150 MB demo store and opens it, about half a
minute. `playwright.global-setup.ts` makes that load before the tests start and waits for it, up to five minutes; the
tests then load the page in a few seconds.

In a job that runs agents the platform starts the app twice: without `APP_ENV` for the agents, and with it for the test
run, so no agent can read the key from the app's process. The start command sets
`OPENROUTER_API_KEY="${OPENROUTER_API_KEY:-ci-placeholder-not-a-key}"`: the test runs keep the key from `APP_ENV`, and
the agents' app gets a placeholder that is no key. The agents therefore explore the app without a model: the pages and
the knowledge base load, and a line check fails with 401 there ("check failed", routed to ask shipper). Only the
workflow's own test runs classify lines. The key's value never appears on a command line or in the log: the platform
prints the command as written, and bash expands the key into the app's environment only. Without the
`CI_APP_OPENROUTER_API_KEY` secret the test runs get the placeholder too (the platform warns about the empty `APP_ENV`
value), and a test that checks lines fails.

In such a job the platform's workspace check (`scripts/check-workspace.sh`, since its pull request #16) records every
file of the workspace, git-ignored ones included, right after the agents' app has started, and compares them right
after the last agent step, before any step with `APP_ENV` (the app's second start and the test run). A file outside
the test folder, `results/` and `PR_BODY.md` that was added, changed or removed in between stops the job, and the log
names it. The app itself writes two kinds of files while the agents work, and the callers keep both from stopping the
job:

- **Python's bytecode.** Modules imported at the first page load and the first check would write `__pycache__` folders
  all over the source tree and in `.venv/`, where `uv run` keeps the project's environment, inside the workspace. A
  scratch path is an exact path or folder, with no pattern, so they can't be listed; the start command sets
  `PYTHONDONTWRITEBYTECODE=1` instead, and Python writes none.
- **The demo knowledge base.** The app fetches it at its first page load, after the record, into `store/` and
  `data/taric.jsonl`. The callers name these two fixed paths in `scratch_paths`: at the check their untracked files
  are deleted instead of compared. The app started for the test run then finds no `store/` and fetches the 150 MB a
  second time, about half a minute more in such a job.

The list was checked without a paid run: the platform's script, run on the author's machine around a page load that
fetched the demo knowledge base and the smoke test, named no file but the scratch files it deleted (the description
of pull request #42). It checked no line, no upload and no export, and it ran on Windows, so the first heal or
generate job on a runner is the last word. If the check names another file there, a fixed path the app writes may
become a scratch path after a review.

## The React UI in CI

The React callers start two programs with one command (`app_start_command`, the same in both):

- the offline API, `python -m tests.web.offline_api --port 8010`, on 127.0.0.1:8010: the API's own code (`api/`) on
  the page harness's knowledge base and recorded model answers, behind a guard that removes the key and refuses every
  model call. `uv` runs it with the locked dependencies, as the Streamlit callers run the app;
- the built React UI: the command installs `web/`'s packages from `web/package-lock.json` and builds the UI once per
  job, a second start in the same job reusing both, and `vite preview` serves it on 127.0.0.1:4173, forwarding `/api/`
  to the offline API.

The offline API, not `python -m api` with a key and the model: these tests check what the screen does with the API's
answers, not what the model answers; runs on recorded answers cost nothing and give the same result each time; and the
model's path is covered by the evaluations. A description the recorded answers do not know is judged vague and gets no
code.

The tests and the agents get `http://127.0.0.1:4173` (`app_url`). The ready address,
`http://127.0.0.1:4173/api/health` (`app_ready_url`), answers only when both programs run. `app_ready_timeout` (600 s)
covers the installs and the build, and the job sets up Node 24 (`node_version`), as the `web-tests` job of `tests.yml`
does. When either program ends, the command ends and stops the other (`wait -n; kill 0`), so a stop or a second start
never finds a program still listening; before the feature's first push the command ran that way under the platform's
`app-server.sh` on Linux: start, one program killed, stop, start again, stop, once for each program. It sets
`PYTHONDONTWRITEBYTECODE=1`, as the Streamlit callers do, and `CI=true`, so that Vite's preview does not end when its
standard input does. It holds no secret, since it is printed in the log.

The first React run in CI (49739141680, 2026-12-16): the ready address answered 17 s after the start command, and the
React UI's install, build and preview start took at most about 14 s of that (the log keeps only the app's last 30
lines, so the build's own line is not there); the suite ran its 53 tests in 1.7 minutes; the test job took 2 min 46 s
and the whole run 3 min 5 s, well within the 15 minutes a green React run may take.

The platform sets `TEST_DIR` from `test_dir`, and the root `playwright.config.ts` runs the suite of that folder:
`tests/e2e-react` runs the React suite, with one worker, no retry, no global setup and no web server of its own;
anything else, or nothing, runs the Streamlit suite with its settings of before. A run never mixes the two.

The workspace check of a heal or generate job finds nothing that the two programs and the React suite write after the
record: a dry run on the author's machine, the platform's script around the two programs and a run of the React suite,
ended "as recorded" (the description of the feature's pull request), so the React callers name no `scratch_paths`.
The preview's lock file, `web/node_modules/.vite/lock/<hash>.json`, is written when the preview starts, before the
record, and stays as it is. The run was on Windows, so the first heal or generate job on a runner is the last word.

## Browser tests

- `tests/e2e-browser/` holds the Playwright tests (`*.spec.ts`). `playwright.config.ts` reads the base URL from
  `BASE_URL` or `APP_URL` (default `http://localhost:8501`), writes the JUnit report `results/junit.xml` that the
  platform reads, and has a `webServer` that reuses an app already listening there (`reuseExistingServer: true`) or
  starts `streamlit run app.py` when nothing does.
- `main-page.spec.ts` is the smoke test: the main page loads with its knowledge base (the header, the TARIC snapshot
  date, the two input tabs). It checks no line, so no model is called.
- The Node tooling is test-only: `package.json` pins `@playwright/test`, and the app needs none of it.
- `tests/e2e-react/` holds the React suite: the 53 tests kept from a generate run of the platform, which the root
  `playwright.config.ts` runs when `TEST_DIR` is `tests/e2e-react`, against the offline API behind the built React UI.
  Its [README](../tests/e2e-react/README.md) gives the inputs with recorded answers, the offline API's test routes and
  the fixture's helpers, the rules for its tests and how to run it by hand;
  `specs/038-qa-platform-react-ui/kept-tests.md` lists the 53 with their outcome.

To run them locally, from the repository root, with `OPENROUTER_API_KEY` set, a knowledge base in `store/` and the
`.venv` active (the `webServer` runs `streamlit`):

```bash
npm ci
npx playwright install chromium
npx playwright test               # reuses the app on port 8501, or starts it
```

The React suite needs no key and no knowledge base: start the offline API and the built React UI, each in a shell of
its own, then run `TEST_DIR=tests/e2e-react npx playwright test` ([its README](../tests/e2e-react/README.md), "Running
the suite by hand").

## Generating tests

Run "Generate tests" from the Actions tab with `spec_path`, a Spec Kit feature folder such as
`specs/014a-retrieval-evidence` or a single markdown file, or from the command line:

```bash
gh workflow run generate-tests.yml -f spec_path=specs/014a-retrieval-evidence
```

GitHub runs a workflow by hand only once it is on `main`. The tests come back as an `auto-generate` pull request into
the branch the run started from. They cite requirements as bare ids (`/** Covers FR-003 */`); add the feature marker of
[Traceability](#traceability) when you take them into a feature.

The agents cannot upload a file while they explore: the platform refuses them the browser server's upload tools, and
when a file chooser opens the page waits until the agent navigates away or closes it (the platform's `AGENT-RULES.md`).
CargoLint's main page starts with an upload, so expect fewer upload tests from a generate run; a test the agents write
can still set files with `setInputFiles` and run.

For the React UI, run "Generate tests (React)" (`generate-tests-react.yml`) the same way, with a spec of the React UI:
`gh workflow run generate-tests-react.yml -f spec_path=specs/039-react-frontend`. Its tests come back in
`tests/e2e-react`. The agents explore the React UI over the offline API, so they see recorded answers: the sample
invoice through "Load sample invoice", and the descriptions the kept tests type; any other description comes out vague,
with no code ([tests/e2e-react/README.md](../tests/e2e-react/README.md)). Until the agents' key is in the React
callers, a run ends at the platform's credentials check, before any agent.

The platform template's other trigger, an issue labelled `ready-for-tests`, is left out: the platform reads the issue
when the job runs, so its raw text, hidden HTML comments and edits made after the label included, would become agent
input in a job that holds a write token and both keys. CargoLint's specs are Spec Kit folders, which `spec_path`
covers. The caller still grants `issues: read`, although it passes no issue and nothing reads one: the platform's
generate job declares that permission, and GitHub refuses to start a reusable workflow whose job asks for more than its
caller grants.

## Reviewing the platform's pull requests

The platform's anti-cheat check forbids changes to `src/` and its built-in paths (`.github/`, `*.config.*`,
`playwright.config.*`, `package*.json`, `.env*` and the like), but not to `app.py`, `agent/`, `tools/`, `rag/`, `ui/`,
`api/`, `web/src/`, `tests/web/`, `data/`, `scripts/`, `pyproject.toml`, `uv.lock` or `playwright.global-setup.ts`.
OpenCode's own edits stay in the caller's test folder, `tests/e2e-browser` or `tests/e2e-react`, but test code it writes
runs in the job and can change any file, and the pull request commits every change. Until the platform offers a caller
input for forbidden or allowed paths, check every `auto-heal`, `auto-heal-react` and `auto-generate` pull request for
files outside its test folder before you merge it.

Since the platform's pull request #16 the heal and generate jobs stop before any step with `APP_ENV` when a file
outside the test folder, `results/` and `PR_BODY.md` was added, changed or removed while the agents worked, whoever
changed it: an agent through a tool, or a test it ran while exploring or healing (the workspace check in [The app in
CI](#the-app-in-ci)). The check runs before the steps with `APP_ENV`; the agents' tests run in those steps, in the
workflow's own test run, by design; and the pull request then commits what they changed. So the review above stays.

## Labels

| Label | Meaning |
|---|---|
| `ready-for-tests` | Not used by CargoLint: `generate-tests.yml` has no issue trigger ([Generating tests](#generating-tests)). |
| `auto-generate` | Set by the platform on a pull request of generated tests. |
| `auto-heal` | Set by the platform on a pull request of healed tests. A later heal for the same base branch updates the open one. |
| `auto-heal-react` | Set by the platform on a pull request of healed React tests (the `heal_label` of `test-and-heal-react.yml`), so that React and Streamlit heals never mix. Created by hand, once, before the agents' key is added to the React callers (`gh label create auto-heal-react`); the heal job checks that it exists, fails early with an error when it does not, and creates none. |
| `bug`, `agentic-qa` | Set by the platform on the issue of a real bug; it finds the open issue for the same failure again by `agentic-qa`. |

## Cost

- While the browser tests pass, no agent runs: a pull request costs runner minutes only (the install, the demo store
  download, Chromium).
- Each push to a pull request whose browser tests fail runs the triage agent, then the healer and the defect reporter,
  on DeepSeek. The budget options of the platform's template: heal pull requests only on request (the label-gated
  variant in the comments of `test-and-heal.yml`: `pull_request: types: [labeled]`, the job's `if:` and a
  `heal-tests` label), no defect issues (`report_defects: false`), and smaller turn budgets (`triage_max_turns` 15,
  `heal_max_turns` 40 and `defect_max_turns` 20 by default; `plan_max_turns` 20 and `generate_max_turns` 80 for
  generation; on OpenCode a turn is emulated as 30 s).
- A generate run costs a planner, a generator and a pull-request writer.
- A React run is free while its tests pass, as the Streamlit run is: runner minutes only (the installs, the build,
  Chromium). Once the agents' key is in the React callers, each push to a pull request or to `main` whose React tests
  fail starts the triage agent, then the healer, the defect reporter or both, and a run of "Generate tests (React)"
  starts a planner, a generator and a pull-request writer; before that commit none of them starts. A React test never
  spends the app's key: the offline API calls no model.
- The app's key is spent by tests that check lines: about $0.002 a line, from the end-to-end evaluation's $0.27 for 120
  lines. The smoke test checks none; a generated test that checks lines spends on every run of `test-and-heal.yml`.
- The spending limits on the two keys are the hard cap.

## Updating the platform

All four callers name the platform by a full commit SHA, with the date of that commit on the platform's `main` as a
comment (`@b0748c1998b0c2b154b83451e8b2f48aa978df12 # main 2026-12-15`); the platform's scripts, agents and settings
come from the same commit. `@main` would run whatever is pushed there next, with this repository's write token and
both keys, before anyone reviews it. Bump the pin deliberately, in a pull request of its own:

1. Read what changed since the pinned commit, above all in `.github/workflows/`, `scripts/`, `agents/` and `settings/`:
   `gh api repos/yorkzhangyong-bot/agentic-qa-platform/compare/<pinned SHA>...main --jq '.files[].filename'`, then the
   diffs themselves.
2. Take the new commit and its date:
   `gh api repos/yorkzhangyong-bot/agentic-qa-platform/commits/main --jq '.sha + " " + .commit.committer.date'`.
3. Put the full SHA and the date into the four callers, `test-and-heal.yml`, `generate-tests.yml`,
   `test-and-heal-react.yml` and `generate-tests-react.yml` (`tests/unit/test_qa_workflows.py` checks that the two
   Streamlit callers' pins are one full SHA, and `tests/unit/test_qa_callers.py` that every caller of the platform
   names the same SHA and date), and merge only after the pull request's two Test & heal runs pass.

## Traceability

The `traceability` workflow (`.github/workflows/traceability.yml`) runs `scripts/check_traceability.py`, which uses
`scripts/check_spec.py` (unit tests in `tests/unit/test_check_spec.py` and `tests/unit/test_check_traceability.py`). It
runs on every pull request to `main`, and again when the description is edited, so adding a missing line clears a
failure without a push. The changed files decide a pull request's kind:

- **Spec-only**, when it changes none of `app.py`, `agent/`, `tools/`, `rag/`, `ui/`, `tests/`, `scripts/` and `data/`:
  the spec check of the branch's feature folder, `specs/<label>-*` (branch `014a-retrieval-evidence`: label `014a`).
  - It fails when `spec.md` defines an `FR-###` or `SC-###` more than once, or when an id in the folder's markdown
    files is malformed. Only `spec.md` defines (`- **FR-001**`): the same line in another file, such as a success
    criterion restated in `quickstart.md`, defines nothing. Gaps in the numbering are allowed, and ids in code spans
    are ignored.
  - Another feature's requirement written with its feature is no reference of this one: `002/FR-020` (or
    `002-FR-020`), "feature 002's FR-020", "(feature 002, FR-020)" and "feature 002 FR-020". Each id needs its own
    feature: in "feature 002's FR-014 and FR-018" only FR-014 counts as feature 002's.
  - Any other id that `spec.md` does not define is a warning, an annotation on the run, not a failure: another
    feature's requirement written without its feature ("its FR-018"), or a typo. The specs 003, 004 and 008 have such
    warnings and pass.
  - A branch without a feature label has nothing to check.
- **Implementation**, otherwise:
  - **Tests-traceability** for the branch's feature: every `FR-###` and `SC-###` that `specs/<label>-*/spec.md`
    defines is referenced by a test that names the feature, either as a scoped token `014a/FR-001` (or
    `014a-FR-001`) anywhere in a test (`tests/**/*.py`, `tests/e2e-browser/**/*.ts`, `tests/e2e-react/**/*.ts`), or
    as a bare `FR-001` in a test file with the module-level marker `FEATURE = "014a"` (`const FEATURE = '014a';` in
    TypeScript). A requirement no test can check (an evaluation result, a manual step, a setting) is justified in
    `specs/<label>-*/traceability.md` by a line `014a/FR-001: <reason>`. A branch without a feature label skips this
    check.
  - **Description rules**: a pull request that changes the app (`app.py`, `agent/`, `tools/`, `rag/`, `ui/`, `api/`,
    `web/`), on any branch, has a line `Spec-PR: #<n>` naming the merged spec pull request; one that changes a spec
    file as well has a line `spec-change: <reason>`.

Only the branch's own feature is checked, so the features before 014a, whose tests cite requirements without the
feature label, are not checked again.
