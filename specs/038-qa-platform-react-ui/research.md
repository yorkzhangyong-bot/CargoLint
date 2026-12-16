# Research: The QA Platform Starts the API and the React UI

Phase 0 of the plan. Each entry gives the facts, the decision and what was set aside. The facts were read on
2026-12-14 from CargoLint's `main` at 70cb51d and from the platform (`yorkzhangyong-bot/agentic-qa-platform`) at
c82a2ae, its `main`; line numbers of the platform's files are those of c82a2ae. "The platform PR", "the pin PR" and
"the feature PR" are the three pull requests of the spec that build the feature, and "the documents PR" is the small
one after them. Entries marked 2026-12-15 were added or corrected after the spec's first review; what they read
from GitHub was read with `gh`, and no workflow was started. Nothing in this research called a paid model: the local
checks ran on recorded answers, on stand-in programs or on a fake model.

## R-01 What the platform does with a caller's app

- **One command, one address, one ready address.** `app_start_command` is run with `bash -c` from the repository
  root by `scripts/app-server.sh start`, in the background, in a process group of its own, with its standard input
  at end-of-file and its output in a log outside the workspace. The script polls `app_ready_url` (default `app_url`)
  every second and takes a status of 2xx, 3xx or 400 to 403 as "up". It fails at once when something already answers
  there before the start, when the command ends before the address answers, and after `app_ready_timeout` seconds.
  `app-server.sh stop` sends SIGTERM to the process group, SIGKILL ten seconds later, waits until the ready address no
  longer answers, and fails when something still answers. When the command has already ended, stop sends no signal:
  it only warns and looks at the ready address.
- **Two starts in a job that runs agents.** The heal job and the generate job start the app for the agents, stop it
  after them, and start it again for the workflow's own test run. The triage job starts it once, for the agent. The
  test job starts it once, for the test run. The start with the caller's `APP_ENV` secret is the test run's; a caller
  without that secret gets two equal starts.
- **The test run.** `frameworks/playwright.json` gives `npx playwright test --reporter=junit` with
  `PLAYWRIGHT_JUNIT_OUTPUT_NAME=results/junit.xml`; the steps "Run tests" (test job, generate job) and "Verify healed
  tests" (heal job) run it from the repository root with `BASE_URL` set to `app_url`. The only install is the
  framework's `npm ci` at the root.
- **A second consumer does it already.** agentic-qa-benchmark starts an API and a web UI with one command, waits on
  an address of the API, builds once per job and reuses the build at the second start.

**Decision**: no change to how the platform starts an app. The React callers give it one command that starts both
programs (R-02) and one ready address that needs both (R-03).

## R-02 Two programs under one start command

The command must start the offline API and the React UI's preview server, must end as soon as either ends, and must
leave nothing listening (spec FR-022, FR-024). Three shapes were run on 2026-12-14 under Linux (WSL, Ubuntu 26.04, bash
5.3), with the platform's own `app-server.sh` and two stand-in programs: an "API" answering `/health` on 8010 and a
"UI" on 4173 that answers `/api/health` with the API's answer or with 502.

| Shape of the command | The API is killed | The UI is killed | The API never starts |
|---|---|---|---|
| `{ api & ui & wait -n; kill 0; }` | within two seconds the UI is gone too; stop warns that the app had ended and finds nothing listening | the API is gone too; nothing listening | the start fails at once: "The app command exited with code 143 before … answered"; nothing listening |
| `{ api & ui & wait; }` | the UI keeps answering 502 until stop, which ends the group | the API keeps running until stop, which ends the group | the start waits out the whole time limit |
| `api & ui` | not run | the shell ends with the UI, stop sends no signal, and **the API stays on 8010 after stop** | not run |

- `wait -n` returns when the first of the two background programs ends; `kill 0` then signals the command's own
  process group, which `app-server.sh` created for it, so the other program and the shell end with it. The shell's
  exit code is then 143 (SIGTERM).
- The third shape is the one that looks natural and is wrong: after the UI died, the offline API survived the stop
  step, and the next start in the same job would have met a taken port.
- **What the stand-ins do not show.** The run used two Python stand-ins, not the real chains: pipx, uv and python on
  one side, npm, a shell and vite on the other. If a process of either chain left the command's process group, a
  stop would leave it running, and the next start would meet a taken port. In CI the test job and the triage job
  start the app once, and the generate job runs only after the merge, so the first stop and second start of the
  real command would fall into the heal job of the paid heal proof, after the healer has spent. The feature PR
  therefore runs the command itself under `app-server.sh` in WSL before that proof's gate: start, one program
  killed, stop, start again, stop ([quickstart.md](quickstart.md) §3). If that run cannot be made, the proof's
  approval request says that the restart is first exercised inside the paid run.
- **Vite and standard input.** Vite 8.4.2 registers a listener that ends its server when standard input ends,
  unless `CI` is `"true"` (`web/node_modules/vite/dist/node/chunks/node.js:4776`; feature 039's research R-08 names
  it as a candidate cause of a vanishing preview, read in the code and not proven). `app-server.sh` starts the
  command with standard input at end-of-file. In a check on this machine on 2026-12-14, `npm --prefix web run
  preview` with standard input at end-of-file still answered after eight seconds, with `CI` unset and with
  `CI=true`, so the listener did not fire there. GitHub's runners set `CI=true`; the command sets it itself all the
  same, which costs nothing and takes that path away wherever the command runs.
- **What `CI=true` changes for the tests** (the author's answer of 2026-12-15: "Make sure CI=true turns on no
  Playwright retries for the React suite, or that a retried pass is reported as flaky"). `CI` reaches a run from two
  sides. The command's own `CI=true` stays inside the command's processes: the installs, the build, the offline API
  and the preview. The test run is another step of the job, and there the runner sets `CI=true` in any case. None
  of CargoLint's own files reads `CI`. So the question is what `CI` does to a Playwright run, whoever sets it. Read
  in the installed Playwright 1.65.1 (`node_modules/playwright/lib`) and in its documentation, and measured on the
  unchanged root setup on 2026-12-15 with `npx playwright test --list --reporter=json`, once with `CI` empty and
  once with `CI=true`:

  | Setting | Where Playwright takes it from | With `CI=true` |
  |---|---|---|
  | retries | the command line's `--retries`, else the project's `retries`, else the setup's, else 0 (`common/index.js:614`); a test file can ask for its own with `test.describe.configure` | no change: 0 both times. Playwright turns on no retry by itself. `retries: process.env.CI ? 2 : 0` is a line of its starter setup, which the root setup never had |
  | `forbidOnly` | the command line, else the setup, else false | no change: false both times |
  | workers | the command line, else the setup, else half the machine's cores | no change: 8 both times on this machine; the React settings fix 1 |
  | reporters | the command line's `--reporter`, else the setup's, else `list`, or `dot` when `CI` is set | the report does not change: the platform's command asks for `junit`, written to `results/junit.xml`. The terminal does: when no reporter prints there, Playwright adds `line`, or `dot` when `CI` is set (`runner/index.js:5516`) |
  | the rest | the HTML report is not opened when `CI` is set, and Playwright's own test server for agents runs its browser without a window | not part of what a run reports |

  The root setup reads `BASE_URL`, `APP_URL` and, with this feature, `TEST_DIR`; it does not read `CI`. The kept
  test files read `CARGOLINT_API_URL` and nothing else from the environment, and hold no
  `test.describe.configure`. The platform's command is `npx playwright test --reporter=junit`, with no `--retries`,
  and its healer and its generator are told to run their own tests with `--retries=0`.
- **A retried pass would not show.** Measured on 2026-12-15 with Playwright 1.65.1 and `CI=true`, on a test that
  fails on its first attempt and passes on its second: as the platform runs it, with no `--retries`, the test fails,
  the exit code is 1 and the JUnit report counts one failure; with `--retries=1` the exit code is 0 and the JUnit
  report counts no failure and says nothing of the first attempt, while only the terminal says "1 flaky"; a
  `flakyFailure` entry appears in the report only with the reporter's `includeRetries` option, which the platform's
  command does not turn on; and `--fail-on-flaky-tests` makes the exit code 1. The check `browser-tests-react` reads
  the exit code, and the platform's agents read the JUnit report: in both, a retried pass would be a pass.
- **The way the plan takes: the author's first.** A failed test of the React suite is never retried, with or
  without `CI` set. The React settings say `retries: 0` themselves, so that the rule no longer rests on a default;
  the root setup reads no `CI`; and a unit test pins both, and where the root packages are installed asks
  Playwright for the resolved settings with `CI=true` (contracts/suites.md §1). The second way is not built: with
  no retry no test can be flaky, and the report the platform reads could not show it. What the root setup cannot
  refuse is a `--retries` on the command line. The platform's command has none at the pinned commit, and "Updating
  the platform" reads what changed before a pin moves; one more line in the React settings,
  `failOnFlakyTests: true`, would turn such a pass red, and is left out while nothing asks for a retry.

**Decision**: the first shape, with `CI=true` exported in the command, and no retry in the React suite, set and
pinned, whoever sets `CI`. The full command is in [contracts/callers.md](contracts/callers.md) §2, the React
settings in [contracts/suites.md](contracts/suites.md) §1.

**Set aside**: a launcher script of CargoLint's own (more code to own and test for what one line of bash does); the
package `concurrently`, as the benchmark uses (a new dependency under `web/`, which this feature does not change).

## R-03 The ready address

- `vite preview` serves the built app on 127.0.0.1:4173 and forwards every request under `/api/` to
  `CARGOLINT_API_URL`, with the prefix removed and the browser's host kept (`web/vite.config.ts`). So
  `http://127.0.0.1:4173/api/health` is the offline API's `/health` read through the React UI's server.
- Checked on 2026-12-14 with both programs running on this machine: it answered 200 with the API's health; with the
  API stopped the preview's proxy answers with a 5xx status, which the platform does not take as "up"; with both
  stopped nothing answers. The offline API starts with no password, so the address never answers 401 at the start.
- The API allows the hosts 127.0.0.1 and localhost; the preview listens on 127.0.0.1 only. `localhost` can resolve to
  the IPv6 address first on a runner, where nothing listens, so every address of the React callers uses `127.0.0.1`.

**Decision**: `app_url` is `http://127.0.0.1:4173`, `app_ready_url` is `http://127.0.0.1:4173/api/health` (spec
FR-023). One address proves both programs; the stop step's "nothing answers any more" then also covers both.

## R-04 Installing and building the React UI in the start command

- The platform installs the root packages only, so the command installs `web/`'s packages (`npm --prefix web ci`,
  from `web/package-lock.json`) and builds (`npm --prefix web run build`, which is `tsc -b && vite build`), then
  serves `web/dist` with `npm --prefix web run preview`, as `web/e2e` does (the author's decision 3).
- **Once per job.** The second start in a job reuses `web/node_modules` and `web/dist` when they are there, as the
  benchmark's command reuses its build. In the two jobs that have a second start, the workspace check (R-08) has
  proved by then that no file outside the test folder changed since the first start, so the build that is reused is
  the one the workflow made.
- **Node.** The platform installs Node 20 unless the caller names a version. Vite 8 needs Node 20.19 or 22.12 and
  later, and CI's own job for `web/` uses 24, so the React callers set `node_version: "24"`. The Streamlit callers
  name none and keep 20.
- **Times on this machine** (Windows, 2026-12-14): `npm ci` in `web/` 19 s, the build 15 s, the offline API answering
  8 s after its start with the packages installed. On the runner the Python packages are installed by `uv` inside the
  command, as in the Streamlit callers. The first React run in CI gives the real figures, which go to the author
  (spec FR-053).
- **Where the 15 minutes of spec SC-010 come from.** Three green Streamlit runs of 2026-12-14 (49392101340,
  49389998398 and 49339109103, read on 2026-12-15) took 2 min 34 s to 3 min 34 s as a whole: 35 to 91 s of the
  test job's set-up before the app's start, most of it the install of Playwright's browsers; 8 to 9 s for the start
  of Streamlit, the `uv` install included; 67 to 87 s for the tests. A React run has the same set-up; its start
  adds the install and the build of `web/` to the `uv` install and the API's start, about one minute by the local
  figures; its suite took 3 min 24 s here, with one worker; the stop, the report and the check job follow. That is
  six to seven minutes. The criterion takes about twice that, 15 minutes, because the runner is slower than this
  machine at the build and at 53 browser tests, and the first run is the measure.

**Decision**: install, build and serve inside the command, each skipped when its folder exists; `app_ready_timeout`
600, as the Streamlit callers have it for the same `uv` install.

## R-05 The offline API on the runner

- `python -m tests.web.offline_api --port 8010` is the API's own application on the page harness's knowledge base,
  with recorded answers and a scripted agent (feature 039). Its entry point removes `OPENROUTER_API_KEY` and
  `CARGOLINT_APP_PASSWORD` from its process and replaces the three real clients by functions that refuse, before
  anything else. It writes `web/test-results/offline-api-<port>.json` once, at its start.
- **No extra packages.** Its modules import nothing that only the `dev` extra brings. Checked on 2026-12-14: in a
  fresh Python 3.13.14 environment with the project's main dependencies only (no pytest), started from the
  repository root with `PYTHONDONTWRITEBYTECODE=1`, it answered `/health` after 8 s, `/__test__/state` reported
  `{"has_key": false, "real_client_calls": 0}`, and no bytecode folder appeared. So the Streamlit callers' way of
  running Python fits as it is: `pipx run --spec uv==0.13.9 uv run --frozen --python 3.13 python -m …`.
- **What it knows.** The sample invoice (12 lines; counts 1 ready, 7 review, 4 ask shipper) and the descriptions of
  the harness's recorded outputs. Any other text is judged vague, with the reason "no recorded judgement", and is
  ranked with no candidate (`tests/fakes.py`, `default_for`). An uploaded file is read by the real parser, and its
  lines are checked on the same recordings.
- **Dates.** The harness's TARIC snapshot is dated 2026-10-01 and its rulings 2026-10-15, so the freshness warning of
  `/health` counts more days every day ("74 days old" on 2026-12-14). A test must not pin that number (spec FR-035).
- **Ports.** 8010 for the API and 4173 for the preview, the ports of `web/playwright.config.ts`; the kept tests'
  fixture file calls the test routes at `http://127.0.0.1:8010` by default.

**Decision**: the offline API as it is, on 8010; no change to `tests/web/offline_api.py`.

## R-06 Which suite a run executes: `TEST_DIR` (the author's answer 2)

- **The platform always runs the root setup.** `npx playwright test` from the repository root reads the root
  `playwright.config.ts`. The platform's README says: "Set `test_dir` to the Playwright config's `testDir`". With two
  callers and one root config, the config must choose.
- **What the platform passes.** `TEST_DIR: ${{ inputs.test_dir || needs.config.outputs.default_test_dir }}` is set at
  job level in every job that runs tests or agents: `generate-tests.yml` line 181 (the generate job) and
  `test-and-heal.yml` lines 192, 446, 709 and 1244 (the test, triage, heal and report-defects jobs). So every step of
  those jobs has it: the workflow's own test runs and the agent steps. `scripts/run-agent.sh` passes its environment
  on to the engine unchanged. The README documents `APP_URL` and `BASE_URL` as exported, and not `TEST_DIR`.
- **The author's condition.** The choice by `TEST_DIR` holds only if the test runs the agents start themselves see
  it too: the platform's own agents run `npx playwright test …` through the engine's shell tool, and Playwright's own
  healer, planner and generator (the platform's `healer: playwright` and `generator: playwright`) run tests through
  Playwright's test server, which the engine starts from its staged configuration.
- **The check, 2026-12-14.** The platform has a test that drives the real engines with a fake model and no key
  (`tests/engine-permissions/check.py`): a stand-in for `npx playwright` and a stand-in test server report what they
  were asked to do. On a copy of the platform at c82a2ae, outside both repositories, three lines were changed: the
  stand-in for `npx playwright` also printed `TEST_DIR`, the stand-in server added it to each tool's answer, and the
  engine was started with `TEST_DIR` in its environment, as the workflows' jobs start it.

  | Path | OpenCode 1.19.5 | Claude Code 2.1.345 |
  |---|---|---|
  | the shell tool: `npx playwright test x.spec.ts` (the platform's own agents) | `TEST_DIR=tests` | `TEST_DIR=tests` |
  | Playwright's test server, healer: `test_run` | `TEST_DIR=tests` | `TEST_DIR=tests` |
  | Playwright's test server, planner: `planner_setup_page` | `TEST_DIR=tests` | `TEST_DIR=tests` |
  | Playwright's test server, generator: `generator_write_test` | `TEST_DIR=tests` | `TEST_DIR=tests` |
  | the browser server (it runs no test; for comparison) | `TEST_DIR=tests` | `TEST_DIR=tests` |

  A second run with the value `probe-dir-7` showed `TEST_DIR=probe-dir-7` on both engines, so the value is the
  engine's environment and not a constant of the stand-ins. Both engines hand their environment to the shell tool's
  command and to a server they start.
- **Two limits of that check.** It ran on Windows, where the stand-in for Playwright's test server had to be started
  with `subprocess` in place of `os.execv` to keep its pipes; and Claude Code was the installed 2.1.345, not the
  2.1.283 the workflows install. The platform PR therefore adds the cases to the platform's own suite (spec FR-007).
  The local check holds so far; the platform's CI, on Linux with the engine versions the workflows install, decides.
  If a case fails there, the work stops and the author is asked (the fallback of answer 2: the choice by the app's
  address).
- **`APP_ENV`.** A caller's `APP_ENV` secret may set any variable but a few reserved ones for the workflow's own test
  runs, and `TEST_DIR` is not reserved. A consumer that set it there would make those runs differ from the agents'
  runs. Reserving it would change behaviour for existing callers, whose secret's contents are not known, so the
  platform's README only says not to set it. CargoLint's Streamlit callers set `OPENROUTER_API_KEY` there and nothing
  else; the React callers pass no `APP_ENV`.

**Decision**: the root `playwright.config.ts` exports the React suite's settings when `TEST_DIR`, without a trailing
slash, is `tests/e2e-react`, and today's Streamlit settings otherwise, also when it is not set. The platform PR
documents `TEST_DIR` and pins it with tests. The settings are in [contracts/suites.md](contracts/suites.md) §1; the
React settings retry nothing, with or without `CI` set (R-02).

**Set aside**: the choice by the app's address (the fallback of answer 2); a platform input for a second config file
(the agents' own runs would not use it).

## R-07 One heal pull request per caller: `heal_label` (the author's answer 1)

- **Today.** The heal job's step "Look for an open auto-heal pull request" (`test-and-heal.yml` lines 1147 to 1165)
  runs `gh pr list --label auto-heal --state open --base "$PR_BASE"` and takes the lowest number. "Open or update
  pull request" (lines 1167 to 1181) uses that pull request's branch, or `auto-heal/<run_id>`, with the label
  `auto-heal`, the title "Auto-heal: repair failing tests" and the commit message "test: auto-heal failing tests (run
  <run_id>)". A comment follows when an open pull request was updated. Nothing tells callers apart.
- **The setting.** An optional input `heal_label` (string, default `auto-heal`). The job's value is
  `${{ inputs.heal_label || 'auto-heal' }}`, so an empty value counts as left out, as the platform's `test_dir`
  does. The search asks for that label; the pull-request step sets it and names a new branch
  `<label>/<run_id>`. With the default every value is the one of c82a2ae.
- **Validation.** The author's answer: lowercase letters, digits and hyphens only, because the label becomes the
  start of a branch name. Two limits come with that: a branch name must not start with a hyphen, and GitHub's labels
  hold at most 50 characters. So the pattern is `^[a-z0-9][a-z0-9-]{0,49}$`, checked in the test job before anything
  is installed. The platform's own test requires "Check the healer input" to be that job's first step
  (`tests/run-tests.sh`, "healer-input-wiring"), so the new check is the second step.
- **A label of the caller's own is created by the caller; the heal job checks it.** The platform PR's first round
  created the label in a step of the heal job. Its review (2026-12-15) found that this cannot work: GitHub has
  refused, since about April 2025, to create a label for a token without `issues: write`, although its REST reference
  still names `pull-requests: write` (googleapis/release-please-action#1105; actions/labeler#870 and its README;
  shogo82148/actions-commit-and-create-pr#96). The heal job has `contents: write` and `pull-requests: write`, and a
  job's own permissions replace what the caller grants; `scripts/report-defects.sh` creates its labels in a job with
  `issues: write`. The author decided the same day: the heal job creates no label; the input's description and the
  README say that a caller with a label of its own creates it first; for a label other than `auto-heal` the heal job
  checks that the repository has it and fails with an `::error::` message when it does not, so no pull request is
  opened without its label. The check runs early, right after the platform's checkout, before anything is installed
  and before any agent runs, and it fails in the same way when the labels cannot be read. The read: `gh label list` is
  a GraphQL query on `repository.labels` (cli/cli, `pkg/cmd/label/http.go`); GitHub's REST reference names `issues:
  read` or `pull-requests: read` for the label endpoints, and neither for a public repository; on a private repository
  a GitHub App with only metadata and pull-request access read the labels through the same GraphQL field (cli/cli
  discussion #5307, 2022). No report of a refused label read was found, but none after April 2025 shows the read with
  `pull-requests` alone on a private repository; CargoLint and the platform are public. Adding a label that exists to
  a pull request needs `pull-requests: write` only. CargoLint's `auto-heal-react` is created once by the coordinator,
  before the key's commit (T050). With the default label the check does not run: such a caller would otherwise get one
  more read of the repository's labels in each heal job and a new way to fail, which is not "exactly as before". The
  platform's README keeps telling a consumer to create `auto-heal` by hand, as today.
- **"Exactly as before" as a test.** No test of the platform reads the search, the label or the branch today, so the
  platform PR adds them: a static check of the workflow (the input and its default, the job's value, the search, the
  label and branch expressions, the label check's place and `if`, and the title, commit message and comment
  unchanged), and replays of the steps' own `run` blocks with a stand-in `gh` on the path, as the platform's suite
  replays the workspace check. The replay of the default path compares the search with the command of c82a2ae and
  shows that no label step runs there: the stand-in `gh` gets the one search and no `label` call.
- **Other consumers.** Kestrel, agentic-qa-benchmark and agentic-qa-benchmark-runner call the platform at `@main`
  and have one test-and-heal caller each; none sets the input, so each keeps the default path.

**Set aside**: a hidden marker in the pull request's description that names the caller's workflow file (question 1,
option B): it changes every consumer's heal pull requests and needs a rule for pull requests opened before it. Also
set aside, by the author on 2026-12-15: creating a label of the caller's own in the heal job (the platform PR's first
round), which needs `issues: write`, by granting that permission to the heal job or in a separate job without agents
(options a and b of the platform PR's review).

## R-08 The workspace check, scratch paths and bytecode

- **What the check does** (`scripts/check-workspace.sh`, the platform's pull request #16). In the heal job and the
  generate job it records, right after the agents' app has started and before the first agent step, the SHA-256,
  mode and link target of every file in the workspace, git-ignored ones included, except the test folder, `results/`
  and `PR_BODY.md`. Right after the last agent step it deletes the untracked files under the scratch paths and
  compares the rest; any added, changed or removed file stops the job. A scratch path is an exact path or a folder,
  with no pattern; the built-in ones (`test-results`, `playwright-report`, `node_modules/.vite` and others) are
  relative to the repository root, so `web/test-results` is not one of them. The test job and the triage job do not
  run the check.
- **What the Streamlit app writes while it runs.** At its first page load, which comes after the record,
  `rag/demo_store.fetch_demo_store` unpacks the demo knowledge base into `store/…` and `data/taric.jsonl`, and
  nothing else; git tracks neither. The app's other writes are bytecode files, as modules are imported at the first
  page load and the first check. With `PYTHONDONTWRITEBYTECODE=1` Python writes none.
- **A consequence.** The check deletes the fetched files while the agents' app still runs, and the app that is
  started next finds no `store/index_meta.json` and fetches the 150 MB again, about half a minute. That is the price
  of the check and needs no setting.
- **What the two React programs write while they run.** Nothing after the record is expected: the offline API keeps
  its knowledge base, its sessions and its uploads in memory and writes its one file at the start, before the
  record; the installs and the build end before the ready address answers; the tests' own output goes to
  `test-results/` and `results/`, which the check leaves out. The preview serves `web/dist` and writes one file when
  it starts: Vite 8.4.2 keeps a process lock, `web/node_modules/.vite/lock/<hash>.json`, under its cache folder
  (`web/node_modules/vite/dist/node/cli.js`, `createCommandLockController`; one from an earlier run was in this
  worktree on 2026-12-15, since a preview ended by SIGTERM leaves its lock behind). The built-in scratch path
  `node_modules/.vite` is relative to the repository root and does not cover it. The lock is written as the preview
  starts to listen, so before the record, and it does not change while the agents work, so no scratch path follows
  from it; the dry run shows whether that holds, and a lock it names goes to the author like any other fixed path.
- **A free dry run.** `check-workspace.sh` is bash and Python and needs no workflow: `record`, then use the app, then
  `check` with the recorded digest. Run on the author's machine from a copy of the platform at the new pin, once
  around the Streamlit app and its smoke test and once around the two React programs and the React suite, it names
  every file a real job would stop on, with no agent and no model (spec FR-012, FR-028). It runs on Windows there, so
  it cannot rule out a file that only Linux writes; the first real heal or generate job is the last word. The copy
  of the platform comes from the working copy of the platform PR, after a fetch there, never from the author's
  clone, which is read-only and holds the new commit only after a fetch. The platform PR changes no script
  ([contracts/platform.md](contracts/platform.md) §7), so the script is the one of c82a2ae unless another pull
  request of the platform merged in between.
- **Why this cannot wait for CI.** The pin PR's own Test & heal run does not reach the check while its tests pass:
  only a job that runs agents records and compares.

**Decision**: the Streamlit callers get `PYTHONDONTWRITEBYTECODE=1` in their command and
`scratch_paths: store/, data/taric.jsonl`; the React callers get `PYTHONDONTWRITEBYTECODE=1` and no scratch path
unless the dry run names a fixed path. A file the dry run names that is neither bytecode nor one of the two paths
goes to the author before anything is added.

## R-09 What changed on the platform since the pin

Between e078619 (2026-11-16) and c82a2ae (2026-12-14), ten pull requests merged. What a CargoLint run meets:

| Platform pull request | What it brings | A Streamlit run after the pin |
|---|---|---|
| #9 verdict job | `enable_verdict`, off by default | nothing |
| #10 healer switch, #14 generator switch | `healer`, `generator`, the platform's own by default | nothing |
| #11 healer: every copy of a locator; #17 locator check gaps | the healer's instructions; healers prefer role and name | a later heal follows the new instructions |
| #12 init-agents check clean-up, #13 README | none in a run | nothing |
| #15 unsafe browser tools denied | `browser_run_code_unsafe`, `browser_file_upload`, `browser_drop` refused | an agent cannot upload a file while exploring |
| #16 workspace check | R-08 | the heal and generate jobs stop without the two settings of the pin PR |
| #18 locator record | the test run preloads a probe that notes what each locator points to, and a green run keeps the record | the test job's Playwright processes get `NODE_OPTIONS=--require …`; the probe only reads the page |

The platform PR of this feature comes on top. The pin PR's description lists these (spec FR-010), read again from the
compare view at the time, as "Updating the platform" in `docs/qa-platform.md` asks.

## R-10 The 53 kept tests

- **Where they are.** The branch `auto-generate/49033728049` of CargoLint (pull request #32, closed unmerged on
  2026-12-13): `tests/e2e-browser/react-ui.spec.ts` (941 lines, 53 tests in six groups, numbered 1 to 57 with gaps),
  `tests/e2e-browser/react-fixtures.ts` and `tests/e2e-browser/pages/react/{AdminPage,CheckShipmentPage,GatePage,
  LineDetailPanel}.ts`. The platform's anti-cheat check passed on them.
- **What they need.** The React UI at the base address (they open `/` and `/admin`), the offline API at
  `process.env.CARGOLINT_API_URL ?? 'http://127.0.0.1:8010'` for the test routes and for dropping the session, and
  nothing else: uploads are made from buffers, downloads are read from Playwright's own folder. Every test's
  `afterEach` in the kept branch's spec file resets the delay, drops the tab's session and clears the password. Their
  titles cite feature 039's requirements as bare ids.
- **The first run, 2026-12-14.** On this machine (Windows, `main` at 70cb51d, the offline API on 8010 behind
  `vite preview` on 4173, one worker, a 1280 × 720 window, Playwright 1.66.0 from `web/`, because the browser of the
  root's 1.65.1 is not installed here): 42 passed, 11 failed, 3 minutes 24 seconds.

  | Test | What failed | First reading |
  |---|---|---|
  | 3 sample invoice, 12 lines | expects `data-route` values "ask", "review", "ready"; the rows carry the API's routes `ask_shipper`, `review`, `auto_accept`, and line 10 sits among the review lines with the route `auto_accept` | the test's values are not the API's |
  | 4 progress and disabled controls | sets a step delay of 1.5 s and expects the count of finished steps to be 1, then 2, then 3, each within 2 s (`toHaveCount(finished, { timeout: 2_000 })`); the first was not shown in time | the 2 s are no wait to adjust: they are feature 039's SC-007, "a finished step shows on screen within two seconds", which the title cites, so the limit is an expectation and stays (spec FR-033). Open: whether the test's own steps are at fault (its delay leaves the screen half a second, and it asks for the counts one by one, which a screen that polls can jump over) or the UI shows a finished step later than the clause allows; in the second case an issue and `test.fixme` |
  | 6 replaces the shipment on Replace | after replacing with an uploaded two-line CSV it expects 2 rows; the table went from 12 rows to none, until the test's 30 s ran out | the test's file has a description column only, and the parser refuses a file without a quantity, weight, volume or value column ("no header row found"), so no line is checked: the test's input is not a packing list. The test is about the replacement, not about a refusal, so its input is corrected (the next point) |
  | 13 origin picker in both tabs | expects the field's value "CN"; it is "CN · China" | feature 039's `contracts/ui.md`: each code shows as "{code} · {English name}" |
  | 15 review line, summary and four blocks | expects one level box with the text "Heading"; two boxes hold it | the locator is too wide ("Subheading" holds "heading") |
  | 16 solid and dashed levels | reads the levels of a second line right after opening it and gets none | the read does not wait for the panel |
  | 29 failed Accept | aborts the request to `…/lines/3/decision` and expects "The request failed: no answer came back."; the box is not found | open: line 3 is the ready line, and the API has a route `…/accept` beside `…/decision`, so the aborted address may not be the one this "Accept" calls; to be read against feature 039's FR-037 and its clarification on a failed write |
  | 33 empty re-check | expects that no request is sent; one is sent and the API's refusal shows | feature 039's FR-026: the API's refusals show at the field; the front end holds no rule |
  | 49 lost session | expects the notice's exact text; the element also holds its "Dismiss" button | the assertion takes the whole element's text |
  | 55 failed clipboard copy | expects the exact sentence; the element also shows the code to copy by hand | the same |
  | 57 narrow window | expects the "Origin" header whole at 1024 px with the panel open; it is 9 px short | feature 039's `contracts/ui.md` records the author's answer of 2026-12-12: the header ends in "…" below about 1120 px, under the supported 1280 px |

  The readings are a first look, not the verdict. The feature PR's task runs each of the 53 again and decides by
  feature 039's spec and the API's contract (spec FR-033): by this reading nine of the eleven hold a wrong
  expectation, a wrong input (test 6), a locator that is too wide or a read that comes too early, tests 33 and 57
  among the wrong expectations; tests 4 and 29 are open; and none shows a defect of the UI yet.
- **A wait that is the requirement.** Kept test 4 shows why the first way of spec FR-033, a corrected wait, has a
  limit. Its 2 000 ms are not patience for a slow element: they are the two seconds of feature 039's SC-007. Raised
  "because the step comes a moment later", the test would still pass and would no longer check that criterion. So
  such a wait counts as an expectation: it changes only to follow its clause, and when the UI is slower than the
  clause the test gets an issue and `test.fixme`.
- **Kept test 6 does not check a refusal, so its input is corrected** (the author's answer of 2026-12-15: "A
  test's input is corrected only where the test's own purpose isn't the refusal; if test 6 is meant to check the
  refusal path, its input stays. List each corrected input in the PR with its clause."). Decided from the test's
  own text. Its title is `6. replaces the shipment only on Replace [FR-010] [FR-028]`. It checks the sample, offers
  a second file, presses "Check all lines", sees the confirm, downloads the CSV from the confirm and sees the
  confirm still open, presses "Replace", and then expects two rows and the confirm gone. Two rows are the two
  descriptions of its file. It asserts no sentence of a refusal, no upload error and no failed check. The refusals
  are the subject of the test after it, `7. shows the API's file refusals beside the upload [FR-008] [FR-037]`,
  which offers a file of a kind the API refuses and a file over the size limit and asserts their two sentences. So
  test 6 means its file to be checked: its purpose is the replacement on "Replace" alone (feature 039's FR-010)
  and the download in the confirm (feature 039's FR-028). Its file, though, has one column, `description`, and the
  parser takes a row as the header only when at least two known column names match (feature 001's
  `contracts/tools.md` §1.1, the rules of `parse_packing_list`: "header row = first row where ≥ 2 known header
  aliases match"). So the check that the API starts for the file (feature 035's `contracts/api.md` §3,
  `POST /session/checks/file`: "The agent's parse step reads the file by reference") finds no line. The corrected
  input keeps the test's two descriptions and gives the file a second column: `description,quantity`, then
  `Ceramic coffee mugs,10` and `Wooden chopsticks,20`. Checked on 2026-12-15: the parser reads that file as two
  lines with the two descriptions, both of which have recorded answers, and the test as generated, with only that
  line changed, passed twice against the two programs. Its outcome in the list is "corrected (input)", with the two
  clauses its corrected input follows: feature 001's `contracts/tools.md` §1.1, the header rule, and feature 035's
  `contracts/api.md` §3, the check of an uploaded file. None of its assertions changes. Test 5 offers a file that is
  no packing list either and is left as it is: it presses "Cancel", its file is never checked, and it passes.
- **One worker.** The offline API runs one check at a time for all sessions, and its delay and its password are
  shared by every session. The 53 tests are one file, which Playwright runs in order in one worker; a second file,
  such as one a later generate run adds, would run beside it. So the React settings fix one worker.
- **The marker.** The kept tests trace feature 039's requirements once their file carries `const FEATURE = '039';`
  (docs/qa-platform.md, "Generating tests"). The traceability check of this feature reads requirement ids of feature
  038 only, so the marker costs this feature nothing.

**Decision**: the six files move to `tests/e2e-react/` (the page objects directly under `pages/`), with the marker and
with their notes on the generation run replaced; each failing test is handled as spec FR-033 says, before the first
push. A test's input is corrected only where the test's own purpose is not the refusal of that input: test 6's is
corrected, and the list names it with its two clauses. A wait whose limit is itself the asserted requirement, as in
test 4, counts as an expectation and keeps its limit.

## R-11 Existing tests and what they pin

Read before the plan says that a file stays as it is:

- `tests/unit/test_qa_workflows.py`: the two Streamlit callers by name (`CALLERS`); one full SHA with a
  `# main YYYY-MM-DD` comment, the same in both, and no particular commit; generation by hand only; the two secrets
  and the Streamlit command's parts; the job `browser-tests`; the triggers of `traceability.yml`; the jobs of
  `tests.yml`. The pin PR's changes (a new SHA and date, one more variable in the command, one more input) and the
  feature PR's (two more workflow files) break none of its assertions. It stays byte for byte (the author's answer
  4).
- `tests/unit/test_check_traceability.py`: the files the script scans, in a temporary folder that has no
  `tests/e2e-react`; a path that does not exist yields nothing, as `web/` already shows there. One test asserts that
  the three sample files (this one, `test_check_spec.py`, `test_qa_workflows.py`) trace no existing feature, and
  `038` becomes an existing feature with this folder. So the new function in this file uses a made-up label.
- `tests/web/test_web_static.py`: which files under `web/` the script scans; unaffected.
- `tests/api/test_sessions.py`: no route carries the session in its path (`all_paths`); nothing about `/__test__/`.
  `tests/web/test_offline_api.py`: the three test routes answer in the offline API, and the gate set through
  `/__test__/gate` closes `/health`; it does not ask a test route itself without the password.
- No test reads `playwright.config.ts`, the root `package.json` or `docs/qa-platform.md`.
- The platform's `tests/run-tests.sh`: no test reads the heal job's search, its label, its branch or the README's
  table of inputs; "healer-input-wiring" requires the healer check as the test job's first step.

**Decision**: no assertion of an existing test changes, in either repository. New tests go to new files, and one new
function is added to `tests/unit/test_check_traceability.py` ([plan.md](plan.md), "Tests").

## R-12 Traceability and the kinds of pull request

- `scripts/check_traceability.py` decides by the changed files. A pull request that changes none of `app.py`,
  `agent/`, `tools/`, `rag/`, `ui/`, `api/`, `web/`, `tests/`, `scripts/` and `data/` is spec-only and gets the spec
  check of the branch's feature folder. Any other gets tests-traceability for the feature the branch's name starts
  with, and the description rules when it changes the app.
- **The spec PR** (branch `038-qa-platform-react-ui`, this folder only): spec-only; `scripts/check_spec.py` passes.
  The script asks no line of a spec-only pull request's description: the rules for `Spec-PR:` and `spec-change:`
  are read only for an implementation pull request.
- **The pin PR** changes `tests/unit/test_qa_callers.py`, so it is an implementation pull request. On a branch whose
  name starts with `038-` the check would ask for every requirement of this spec before the feature's tests exist.
  It comes from a branch without a feature label (`pin-qa-platform`), where tests-traceability is skipped; it changes
  no app path, so the script asks for no line, and it carries `Spec-PR: #<n>` all the same (spec FR-047).
- **The feature PR** (branch `038-qa-platform-react-ui`) changes `tests/` and `scripts/` and no app path. All 43
  requirements and 11 criteria must be traced or justified. It ticks tasks in this folder, so it also carries a
  `spec-change:` line.
- **The documents PR** (a branch without a feature label, `docs/backlog.md` only) changes none of those paths, so the
  script takes it as spec-only; its branch names no feature, so there is no spec to check, and the script asks no
  line of its description.
- **The React suite's folder.** `scanned_files` reads `tests/**/*.py`, `tests/e2e-browser/**/*.ts` and the React
  UI's tests under `web/`. It gains `tests/e2e-react/**/*.ts` (the author's answer 3).
- **What a test cannot name.** The three sample files may carry no real feature id (R-11), so the checks of this
  feature live in files of their own with `FEATURE = "038"`. The platform PR's requirements are tested in the
  platform's repository; a run in CI, a document, a setting of the repository and an approval are not tests. Each is
  justified in `traceability.md`, with the place that holds its evidence.
- **No id of another feature in a marked file.** In a file with the marker of feature 038, `traced_ids` counts
  every `FR-###` and `SC-###` token for feature 038, whatever stands before it. Checked on 2026-12-15: a file of two
  lines, the marker and a set holding `039/FR-010` and `039/SC-007`, traced both ids for 038 as well as for 039; the
  same set in a file without the marker traced nothing for 038. Writing another feature's id with its feature
  therefore does not keep it out of this feature's count. Most ids of feature 039 that the kept tests cite exist in
  this spec too, so one such literal could hide a missing line of `traceability.md`. The Python tests of this
  feature hold no id of another feature in any spelling and compute feature 039's ids where they need them
  ([contracts/suites.md](contracts/suites.md) §3).

## R-13 The test routes (the author's decision 1)

- `/__test__/gate`, `/__test__/delay` and `/__test__/state` are added by `tests/web/offline_api.build_app` to the
  application it builds, with `app.add_api_route`; `api/` holds no such route, and `api/__main__.py` serves
  `api.app:create_app`. No module under `api/` imports from `tests` today, and no test says so.
- Through the preview's proxy the routes are reachable as `/api/__test__/…` on the React UI's address, on the runner
  only, where the API is the offline one.

**Decision**: one new test file, `tests/api/test_test_routes.py`: the product application has no path that starts
with `/__test__`, and each of the three is answered 404 there; a parsed import scan of `api/` finds no import from
`tests` (the scanner of `tests/api/test_guardrails.py`, called with that one module); and on the offline API's
application, built in-process, each of the three routes answers, and with a password set each is refused without it
and answers with it, which the existing test does not ask.

## R-14 Paid runs, and how none starts by accident

- **Who is paid.** The platform's agents, on DeepSeek, through the repository secret `DEEPSEEK_API_KEY`. In a
  test-and-heal run: triage when a test failed; then the healer and the pull-request writer when triage found drift,
  and the defect reporter when it found a real bug. In a generate run: planner, generator, pull-request writer.
  CargoLint's own key is not in a React run at all.
- **No key, no agent.** With `engine: opencode` and no provider key, the triage job's first step, "Check engine
  credentials" (`test-and-heal.yml` lines 455 to 485), ends the job with an error before any install. The heal and
  defect jobs need triage's outputs and are skipped. The platform's call then fails as a whole, so CargoLint's own
  check job is red, as it should be for a failing test. A React caller without a `secrets:` block can therefore show
  a red or a green suite and cannot spend (the author's answer 6).
- **The Streamlit run holds the key on every push.** The Streamlit test-and-heal caller passes `DEEPSEEK_API_KEY`
  and `APP_ENV` today and keeps both. Every push to a pull request of CargoLint, and every push to `main`, starts
  it. Three of its tests check one line each with CargoLint's CI key. And when a Streamlit test fails, its triage
  starts by itself, and after it maybe a heal or a defect report, with no question asked. That holds for every pull
  request of the repository, this feature's spec pull request and documents PR included. Two pull requests of this
  feature change files that run loads: the pin PR (the pin and the callers' settings) and the feature PR (the root
  `playwright.config.ts`). A red Streamlit run there could be this feature's own doing, so their pushes are watched
  (the author's answers of 2026-12-15; "A watched push" below).
- **Time limits.** On OpenCode a turn is emulated as 30 seconds: triage 15 turns, 7.5 minutes; healer 40 turns, 20
  minutes; defect reporter 20 turns, 10 minutes; pull-request writer 20 turns, 10 minutes; planner 20 turns, 10
  minutes; generator 80 turns, 40 minutes.
- **The figure.** The logs print no usage. The reference is generate run 49033728049 of 2026-12-12: planner 6 min 45
  s, generator 4 min 36 s, pull-request writer 1 min 18 s, 12 minutes 39 seconds of agents (759 s). The author gives
  that run's DeepSeek charge, called C here, before the first estimate. An estimate is C times the agents' minutes
  of the run in question, divided by 12.65.
- **Estimates at the limits.** An agent cannot run past its limit, so the estimate of a run is taken at the limits of
  the agents it can start:

  | Run | Agents at their limits | Estimate |
  |---|---|---|
  | one triage (the worst case of one watched push of the pin PR or the feature PR) | 7.5 min | 0.59 × C |
  | a failing push, triage plus heal | 7.5 + 20 + 10 min | 2.96 × C |
  | a failing push, triage plus defect report | 7.5 + 10 min | 1.38 × C |
  | a failing push with drift and a real bug, the worst case of one push | 7.5 + 20 + 10 + 10 min | 3.75 × C |
  | the heal proof (one planted locator) | as triage plus heal | 2.96 × C |
  | the generate proof (a three-requirement spec) | 10 + 40 + 10 min | 4.74 × C |

  The cap of every run is twice its estimate; the generate proof's is 9.48 × C.
- **The generate proof is estimated at the limits too** (the author's answer of 2026-12-15). The plan had first
  taken the reference run itself, 1.00 × C, because the proof's spec is far smaller than that run's. The review
  showed why that run is no measure of a run on the React UI: its agents could not reach the React UI (the kept
  spec file's header says that "none of these tests could be executed here"), so its generator stopped after 4 min
  36 s without running a test. In the proof the agents can explore the React UI and run their tests, so a longer run
  is likely. C stays the only figure for a charge per agent minute, and it comes from that same run, so every
  estimate here assumes its rate. After the proof, the run's own cost is reported next to its estimate: it is the
  first real figure for a run on the React UI, and later estimates build on it.
- **Keeping a cap.** A paid run is watched from its start (`gh run view --json jobs`, every few seconds), and
  cancelled (`gh run cancel`) when its agent steps have run for the minutes that correspond to the cap. An agent
  cannot run past its limit, so a run estimated at the limits cannot pass its estimate in minutes; the watch then
  shows that each agent step ended at or before its limit.
- **A watched push** (the pin PR and the feature PR; spec FR-050; the author's answers of 2026-12-15). Each push may
  spend up to one triage run, 0.59 × C, with a cap of 1.18 × C. The author approves that figure once, before the
  pin PR's first push, for every push of the pin PR. The feature PR's pushes get no gate of their own: the author's
  answer of 2026-12-15 covers them at the dollar figure approved for the pin PR, the pull request cites both, and
  the author is asked again only if C changes or a push would pass the cap. The Streamlit run of each push is
  watched and cancelled as soon as its test job has failed; then the work stops and the author is asked, with an
  estimate.
- **The React run is watched too, from the key's commit until the merge** (spec FR-051; the author's answer of
  2026-12-15). In that time a failing React test job on a push of the feature PR is cancelled in the same way, and
  the author is asked. The heal proof keeps its own approval. After the merge the approved cost statement applies,
  except the fifth docs PR (T061): the author's second answer of that day keeps both runs of the documents PR
  watched, with any triage that starts there cancelled (R-15).
- **The sign of a failed test is the triage job, not the test job.** The platform's step "Run tests" has
  `continue-on-error`, so the job "qa / Run playwright tests", and that step in it, end with the conclusion
  "success" also when a test failed; and CargoLint's own job `browser-tests` turns red only after the agents have
  run. The test job's `failed` output is not in what `gh run view` shows. What shows at once is the job
  "qa / Triage": after a test job without a failure it is listed as completed and skipped; after a failed test it is
  queued and then in progress. Checked on 2026-12-15, read-only, against two past runs of this repository:

  | Run | "qa / Run playwright tests" | "qa / Triage" | `browser-tests` |
  |---|---|---|---|
  | 48565849288, red (2026-12-10, a pull request) | ended 14:20:18, "success"; its step "Run tests" also "success" | started 14:20:21; its agent step "Triage (triage agent)", the 19th in the run's numbering, ran from 14:21:19 to 14:26:11 | "failure" at 14:26:30 |
  | 49392101340, green (2026-12-14, a push to `main`) | ended 21:05:25, "success" | skipped at 21:05:25 | "success" at 21:05:31 |

  In the red run 58 seconds lay between the start of the triage job and the agent's first call: the credentials
  check, the checkouts, the installs and the app's start. A run cancelled in that time has spent nothing. Both runs
  were read after they had ended, so the states in between were not seen live; the watcher therefore acts when it
  has seen the sign in two looks in a row, five seconds apart ([quickstart.md](quickstart.md) §5). For the React
  caller the job is "qa-react / Triage"; without the agents' key it ends by itself at its first step.
- **What is written down.** For each paid run: its command or event, the estimate, the cap, the author's approval
  with its date, the run's number and its own cost as the author reads it, next to the estimate. Never a balance and
  never a key's usage (the author's answer 8).

## R-15 The two proof runs (the author's answer 8)

- **The heal proof**, before the merge, after the agents' key is in. A branch `proof/038-heal` from the feature
  branch plants one locator change in a page object of the React suite that a single test uses (the gate page's
  "Continue" button), and opens a pull request into the feature branch. Its React run fails on that one test; triage
  should call it drift; the healer repairs the locator; the heal job opens its pull request into `proof/038-heal`.
- **"Not reusing a Streamlit one."** The heal job's search cannot tell who opened a pull request, only its label and
  base. So the scene needs an open pull request labelled `auto-heal` for the same base branch. A paid Streamlit heal
  is not needed for that: a pull request made by hand into `proof/038-heal`, from a branch with one harmless line,
  and labelled `auto-heal` by hand, stands where a Streamlit heal's pull request would stand. The proof holds when
  the React heal opens a second pull request, labelled `auto-heal-react`, on a branch `auto-heal-react/<run_id>`,
  and the stand-in has no new commit and no comment.
- **The stand-in runs no workflow** (the author's answer of 2026-12-15). It only needs to exist, open and labelled,
  so its one commit carries `[skip ci]` in its message. GitHub then starts no workflow for a push of that commit
  and none for a pull request whose head commit it is (GitHub's documentation, "Skipping workflow runs": the marker
  holds for the `push` and `pull_request` events). So the stand-in starts neither test-and-heal run, and cannot
  spend.
- **The proof's own pull request starts both runs.** Opening the pull request of `proof/038-heal` starts the React
  run, which is the proof, and the Streamlit run, which is not wanted but cannot be kept away without keeping the
  React run away too. The Streamlit run is watched like a push of the feature PR and cancelled when its triage job
  starts (R-14); the proof's approval request names it, with its worst case of one triage beside the proof's own
  estimate.
- **Both throwaway pull requests go into the feature branch or the proof branch, not into `main`**, so that neither
  is a pull request to `main`: no traceability run and no required check is involved.
- **If triage reads the plant as a real bug**, the defect reporter opens an issue and nothing is healed. The issue
  is closed, the outcome recorded, and a second attempt needs a new approval.
- **Afterwards** the pull requests of the proof are closed and their branches deleted: the plant, the stand-in and
  the heal pull request. The label stays.
- **The generate proof**, after the merge. GitHub starts a workflow by hand only once it is on the default branch,
  so the run is `gh workflow run generate-tests-react.yml --ref main -f spec_path=…` once the feature PR has merged.
  Its spec is a small file of this folder, [proof/generate-spec.md](proof/generate-spec.md): three requirements on
  what the React UI shows on recorded answers, with its own ids (`P-1` to `P-3`, which the spec check does not read
  as requirement ids) and a section on the known behaviour of the offline back end, which the platform's agents are
  told to respect. The run's pull request goes into `main`; the proof holds when it changes files under
  `tests/e2e-react/` only and the run's summary shows that the tests ran against the React UI.
- **Afterwards** the generate proof's pull request is closed unmerged and its branch deleted, since its tests repeat
  what the suite holds.
- **The documents PR.** The proof's result is known only after the feature PR has merged, so it needs a pull
  request of its own, the fifth of this feature. Option A of question 8, which the author picked, already said so:
  "its result goes into backlog item 38 in a small docs pull request". The author confirmed it on 2026-12-15: in
  CargoLint, from a branch without a feature label, after the feature PR has merged, changing `docs/backlog.md`
  only. It holds the run's number, its outcome and the run's own cost next to its estimate, never a balance or a
  key's usage. If the generate proof succeeded, it also marks item 38 done and notes it in item 33's stage-2
  paragraph ("item 38 ...; done, PR #n"), as item 41 stands there today with the number of the pull request that
  did it. Its pushes start both test-and-heal runs, like every pull request once the React callers are live; it
  changes no file a test run loads. Both runs of each of its pushes are watched all the same, and a triage job that
  starts is cancelled and the author asked: the documents PR is the exception to the rule that the cost statement
  applies after the merge (the author's answer of 2026-12-15; spec FR-051).

## R-16 GitHub's rules that shape the order

- A workflow with `workflow_dispatch` can be started by hand only when its file is on the default branch
  (docs/qa-platform.md, "Generating tests"). So the React generate caller cannot run before the feature PR merges.
- A workflow with a `pull_request` trigger runs on the pull request that adds it, from that pull request's own
  files. So the React test-and-heal caller runs from the first push that holds it (R-14).
- A pull request opened with the workflow's token starts no workflow, so a heal or generate pull request shows no
  check until it is closed and reopened.
- A required check is named by its job. `browser-tests-react` is a name no other workflow has.
- The platform checks out a pull request's head commit, not its merge with the base (seen for CargoLint's pull
  request #22). The feature branch therefore takes `main` in, with the new pin, before the React callers are added.
- The platform queues runs by the caller workflow's `name` and the ref (`test-and-heal.yml` lines 164 to 167). The
  React callers' names differ from the Streamlit ones, so the two do not queue behind each other.

## R-17 This machine

For the local steps of quickstart.md: the root's Playwright (1.65.1) needs a Chromium build that is not installed
here (`PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install chromium` installs it and keeps the other projects'
browsers); Windows goes to idle sleep in the middle of a long run unless a helper holds it awake; the Vite preview on
4173 has ended by itself in some earlier runs on this machine (feature 039's research R-08; `CI=true` takes away the
one cause that was read in the code); and the shell has `OPENROUTER_API_KEY` set, so every local test command is
prefixed with `env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD`. A Linux shell for checks of bash's behaviour is
there as WSL (Ubuntu 26.04). The run of the start command itself, which the feature PR needs before the heal proof
(R-02), needs more there: Node 24, `uv` and `pipx`, none of which WSL had on 2026-12-15. The author allows that
task to install them, at user level only (two answers of 2026-12-15): Node 24 through nvm or fnm, `uv` into
`~/.local/bin`, and `pipx` beside it with `uv tool install pipx`, so that the command runs word for word; nothing
system-wide, so no `sudo`; and what was installed, and where, is reported, `pipx` included. WSL's own Python
3.14.4 has no `ensurepip` (read on 2026-12-15), and the system package that brings it needs `sudo`; `pipx` builds
its environments with it, so the tool may need a Python of uv's (quickstart.md §3). The run also needs a copy of
the working tree on WSL's own file system, because the worktree's `web/node_modules` holds Windows binaries.
