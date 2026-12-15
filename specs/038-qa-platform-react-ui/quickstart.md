# Quickstart: The QA Platform Starts the API and the React UI

Phase 1 of the plan: how to run each check of this feature by hand, on the author's machine (Windows, Git Bash) and
without a paid run. The commands run from the feature worktree, never from `C:\ai\CargoLint`. The shell there has
`OPENROUTER_API_KEY` set: every test command starts with `env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD`, and
the key is never printed.

## 1. Environment

```bash
uv venv .venv --python 3.13                                        # CI's version; .venv/ is git-ignored
uv pip install --python .venv/Scripts/python.exe -e ".[dev]"
npm ci                                                             # the root's Playwright, 1.65.1
PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install chromium       # its browser; keeps the other projects' browsers
npm --prefix web ci                                                # the React UI's packages
```

No knowledge base is built or copied: the offline suite and the React suite need none. Python 3.13 is the version of
CI's `offline-suite` job and of the callers' `uv run --python 3.13`; `pyproject.toml` allows 3.11 to 3.13. The
starting count of tasks.md T002 (2308 passed on 2026-12-15) was taken on 3.12, before this line named a version.

## 2. The offline suite

```bash
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD .venv/Scripts/python -m pytest -q           # 6 to 8 minutes
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD .venv/Scripts/python -m pytest -q \
  tests/unit/test_qa_callers.py tests/unit/test_react_suite.py tests/unit/test_check_traceability.py \
  tests/unit/test_qa_workflows.py tests/api/test_test_routes.py                                 # this feature's
```

`tests/unit/test_qa_callers.py` asks Playwright itself which tests the root setup lists when the root packages are
installed (§1), and skips that part where they are not, as in CI's `offline-suite` job.

## 3. The React suite by hand

Three shells. The two programs are the ones the React callers start
([contracts/callers.md](contracts/callers.md) §2), without `uv`, which the worktree's `.venv` replaces here.

```bash
# 1: the offline API on 127.0.0.1:8010
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD PYTHONDONTWRITEBYTECODE=1 \
  .venv/Scripts/python -m tests.web.offline_api --port 8010

# 2: the built React UI on 127.0.0.1:4173
npm --prefix web run build
CI=true CARGOLINT_API_URL=http://127.0.0.1:8010 npm --prefix web run preview

# 3: the ready address, then the suite
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4173/api/health        # 200 only when both run
TEST_DIR=tests/e2e-react npx playwright test                                      # the React suite, one worker
```

Which suite the root setup picks, without running a test:

```bash
TEST_DIR=tests/e2e-react npx playwright test --list | tail -n 1                   # the React suite's tests, 1 file
npx playwright test --list | tail -n 1                                            # the Streamlit suite's tests
TEST_DIR=tests/e2e-browser npx playwright test --list | tail -n 1                 # the Streamlit suite's tests
```

The settings Playwright resolves for the React suite, with `CI` set as on the runner: no retry in any project, one
worker, the same as without `CI`:

```bash
CI=true TEST_DIR=tests/e2e-react npx playwright test --list --reporter=json \
  | node -e "const c = JSON.parse(require('fs').readFileSync(0, 'utf8')).config; console.log(c.workers, c.projects.map(p => p.retries))"
```

On this machine: a run takes three to four minutes; Windows can go to idle sleep in the middle of a longer session
unless a helper holds it awake; if the preview on 4173 has ended by itself, start it again and repeat the run; after
a run that was killed, look for a program still listening on 8010 or 4173 before the next start.

### The start command itself, under Linux

Required once before the heal proof's gate (research R-02): the command of
[contracts/callers.md](contracts/callers.md) §2, word for word, under the platform's `scripts/app-server.sh`, with
the real programs. In CI the test job and the triage job start the app once. The first stop and second start in one
job happen in a heal or generate job, so without this run they would first happen inside the paid heal proof.

The Linux shell of this machine is WSL (Ubuntu 26.04). On 2026-12-15 it had neither Node nor `uv` nor `pipx`. The
task installs them there without asking, within the author's limits of that day: at user level only, and nothing
system-wide, so no `sudo`.

- Node 24, as the callers' `node_version`, through nvm or fnm, which keep it under the home folder. WSL had `curl`,
  `git` and `tar` on 2026-12-15, and no `unzip`.
- `uv` into `~/.local/bin`, where its own installer puts it: `curl -LsSf https://astral.sh/uv/install.sh | sh`.
- `pipx` beside it, with `uv tool install pipx`; `uv tool dir --bin` shows the folder. The command calls
  `pipx run --spec uv==0.13.9 uv run …`, so with `pipx` there it runs word for word: `pipx` fetches `uv` 0.13.9,
  which fetches Python 3.13 and the locked packages.

A step that asks for `sudo` is not taken: stop and ask. One such step may come up. WSL's own Python 3.14.4 has no
`ensurepip` (read on 2026-12-15), the system package that brings it needs `sudo`, and `pipx` builds its
environments with it. If `pipx` fails for that reason, `uv tool install --python 3.13 pipx` gives the tool a Python
of uv's, still at user level; this was not tried.

What was installed, and where, is reported to the author through the coordinator, `pipx` included, and written into
the feature PR's description. The run uses a copy of the working tree on WSL's own file system, without the
git-ignored folders: the worktree's `web/node_modules` holds Windows binaries, and the run must write nothing into
the worktree.

```bash
# in WSL; W is the worktree and P the copy of the platform of §4, both as WSL sees them under /mnt/c
mkdir -p ~/cl-038 && rsync -a --delete --exclude .git --exclude .venv --exclude node_modules --exclude dist \
  --exclude test-results --exclude results "$W/" ~/cl-038/ && cd ~/cl-038
export APP_SERVER_DIR="$(mktemp -d)" APP_READY_URL=http://127.0.0.1:4173/api/health APP_READY_TIMEOUT=600
export APP_START_COMMAND="$(python3 -c "import yaml; print(yaml.safe_load(open(
  '.github/workflows/test-and-heal-react.yml'))['jobs']['qa-react']['with']['app_start_command'])")"
listening() { curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$1" || true; }
kill_listener() { kill "$(ss -ltnpH "sport = :$1" | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -n 1)"; }

bash "$P/scripts/app-server.sh" start; listening "$APP_READY_URL"         # exit 0, then 200: both programs run
kill_listener 8010; sleep 3                                               # one program dies ...
listening http://127.0.0.1:4173/; listening http://127.0.0.1:8010/health  # ... 000 and 000: the other went too
bash "$P/scripts/app-server.sh" stop                                      # warns that the app had ended; exit 0
bash "$P/scripts/app-server.sh" start; listening "$APP_READY_URL"         # a job's second start: 200 again
bash "$P/scripts/app-server.sh" stop                                      # SIGTERM to the group; exit 0
listening http://127.0.0.1:4173/; listening http://127.0.0.1:8010/health  # 000 and 000: nothing is left
```

Then the same once more with `kill_listener 4173`. The second start must reuse `web/node_modules` and `web/dist`:
its log shows neither `npm ci` nor a build. A program that still listens after a stop, or a second start that
fails, is a finding for the author before any push, not something to work around.

These lines were tried on 2026-12-15 in WSL with the two stand-in programs of research R-02 in place of the real
ones, once per port: after the kill nothing listened within three seconds, the stop warned that the app had already
ended, the second start answered, and the second stop left nothing listening. With the real programs they are run
in the feature PR.

## 4. The workspace check, dry (no agent, no model)

The platform's `scripts/check-workspace.sh` at the commit under test, run around a session of the app, names every
file a heal or generate job would stop on (research R-08).

**It deletes files.** `check` deletes every untracked file under the scratch paths: `test-results/`,
`playwright-report/`, `node_modules/.vite/`, `node_modules/.cache/` and the ones given, `store/` and
`data/taric.jsonl` in the Streamlit case. Run it only in a worktree that has no knowledge base of its own to lose.

The script comes from the working copy of the platform PR, the one tasks.md T003 makes, after a fetch there. It
never comes from the author's clone `C:\ai\agentic-qa-platform`: that clone is read-only, and it holds the platform
PR's merge commit only after a fetch, which would write into it. The platform PR changes no script
([contracts/platform.md](contracts/platform.md) §7), so `scripts/check-workspace.sh` at `<sha>` is the script of
c82a2ae unless another pull request of the platform merged in between; the `git diff` line below says which.

```bash
C="<the working copy of the platform PR>"                                # never C:\ai\agentic-qa-platform
P="$TEMP/qa-platform-under-test" && mkdir -p "$P"
git -C "$C" fetch origin && git -C "$C" archive <sha> | tar -x -C "$P"   # <sha>: the platform PR's merge commit
git -C "$C" diff --stat c82a2ae <sha> -- scripts/                        # no line: the scripts of c82a2ae
export WORKSPACE_RECORD="$TEMP/workspace-record.json" GITHUB_OUTPUT="$TEMP/workspace-output.txt"
: > "$GITHUB_OUTPUT"
```

The React programs (spec FR-028). Start them as in §3 and wait for the ready address, then:

```bash
TEST_DIR=tests/e2e-react SCRATCH_PATHS="" bash "$P/scripts/check-workspace.sh" record
TEST_DIR=tests/e2e-react npx playwright test
TEST_DIR=tests/e2e-react WORKSPACE_DIGEST="$(sed -n 's/^digest=//p' "$GITHUB_OUTPUT" | tail -n 1)" \
  bash "$P/scripts/check-workspace.sh" check
```

The Streamlit app (spec FR-012). Start it as its callers do, with a placeholder in place of the key, so that it can
call no model; the smoke test loads the page, which fetches the demo knowledge base (150 MB):

```bash
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD \
  CARGOLINT_DEMO_STORE_URL=https://github.com/yorkzhangyong-bot/CargoLint/releases/download/demo-store-v1/cargolint-demo-store-v1.zip \
  CARGOLINT_DEMO_STORE_SHA256=be92f0f446dd39326175abd81f417578c37d1799f714271ec8f9dab2c59b05d4 \
  ANONYMIZED_TELEMETRY=False PYTHONDONTWRITEBYTECODE=1 OPENROUTER_API_KEY=ci-placeholder-not-a-key \
  .venv/Scripts/python -m streamlit run app.py --server.headless true --server.address 127.0.0.1 \
  --server.port 8501 --browser.gatherUsageStats false

# in a second shell, once http://localhost:8501 answers:
TEST_DIR=tests/e2e-browser SCRATCH_PATHS="store/, data/taric.jsonl" bash "$P/scripts/check-workspace.sh" record
npx playwright test tests/e2e-browser/main-page.spec.ts
TEST_DIR=tests/e2e-browser WORKSPACE_DIGEST="$(sed -n 's/^digest=//p' "$GITHUB_OUTPUT" | tail -n 1)" \
  bash "$P/scripts/check-workspace.sh" check
```

A good result ends with "… files outside …, results/ and PR_BODY.md are as recorded before the agents", for the
Streamlit case with "deleted N files in the scratch paths". A line "added …", "changed …" or "removed …" names a
file to deal with: bytecode means the switch is missing from the command; a fixed path may become a scratch path
after the author has seen it; anything else is a finding to report. One file is expected not to show although the
preview writes it: Vite's lock of the running preview, `web/node_modules/.vite/lock/<hash>.json`, is written when
the preview starts, before the record, and stays as it is while the suite runs (research R-08). If the check names
it all the same, it goes to the author like any other fixed path. The check runs on Windows here, so the first
real job on a runner stays the last word. On this machine a `record` of the worktree took nine minutes on 2026-12-14
(39,043 files with `.venv` and the two `node_modules` folders), and a `check` takes about as long; with nothing
done in between, the check passed.

## 5. Watching a run, and cancelling it

```bash
gh run list --repo yorkzhangyong-bot/CargoLint --branch <branch> --limit 5 \
  --json databaseId,workflowName,status,conclusion
gh run view <id> --repo yorkzhangyong-bot/CargoLint --json jobs \
  --jq '.jobs[] | "\(.name)\t\(.status)\t\(.conclusion)"'
gh run cancel <id> --repo yorkzhangyong-bot/CargoLint
```

**A watched push**: every push of the pin PR, of the feature PR and of the documents PR (spec FR-014, FR-050,
FR-051). Find the push's Streamlit run, "Test & heal", and watch it from its start:

```bash
watch_run() {   # watch_run <run id> <the triage job's name>: cancels the run when that job starts
  local seen=0 out triage
  while :; do
    out="$(gh run view "$1" --repo yorkzhangyong-bot/CargoLint --json status,jobs \
      --jq '"run|\(.status)", (.jobs[] | "\(.name)|\(.status) \(.conclusion)")')"
    triage="$(printf '%s\n' "$out" | grep -F "$2|" | cut -d'|' -f2)"
    case "$triage" in
      "completed skipped") echo "no test failed"; return 0 ;;
      queued*|in_progress*) seen=$((seen + 1))
        [ "$seen" -ge 2 ] && { gh run cancel "$1" --repo yorkzhangyong-bot/CargoLint; echo "a test failed: cancelled"; return 1; } ;;
      completed*) echo "the triage job ran: $triage"; return 2 ;;
      *) seen=0; printf '%s\n' "$out" | grep -qx 'run|completed' && { echo "the run ended without a triage job"; return 3; } ;;
    esac
    sleep 5
  done
}
watch_run <id> "qa / Triage"           # the Streamlit run; "qa-react / Triage" for the React run
```

- **The sign of a failed test is the job "qa / Triage", not the test job.** The platform's step "Run tests" has
  `continue-on-error`: the job "qa / Run playwright tests" ends with "success" also when a test failed, and
  CargoLint's own `browser-tests` turns red only after the agents have run.
- **"qa / Triage" completed and skipped**: no test failed. The watch of this run is over.
- **"qa / Triage" queued or in progress, in two looks in a row**: a test failed. The run is cancelled at once; then
  stop, and ask the author, with an estimate, before any further paid step.
- **"qa / Triage" completed with another conclusion**: it ran before the watch could cancel. Report what its agent
  step did and how long it ran.
- **Why the cancel comes in time.** Checked read-only on 2026-12-15 against two past runs (research R-14). In the
  red run 48565849288 the triage job started three seconds after the test job had ended, and its agent step 58
  seconds after that, behind the credentials check, the checkouts, the installs and the app's start. In the green
  run 49392101340 the triage job was skipped in the second in which the test job ended. So a cancel within the
  triage job's first minute spends nothing. Both runs were read after their end; the second look is there because
  the states in between were not seen live.
- **The function itself** was tried the same day: read-only against those two runs (it reports "the triage job
  ran" for the red one and "no test failed" for the green one), and against a stand-in `gh` that plays a triage job
  being queued and started, where it calls `gh run cancel` once, at the second look.
- **The React run**, "Test & heal (React)", has the job "qa-react / Triage". Before the key's commit that job ends
  by itself at "Check engine credentials" and needs no watch. From the key's commit until the merge, the React run
  of each push of the feature PR is watched like the Streamlit run: a failing React test job is also cancelled, and
  the author is asked. The heal proof keeps its own approval. After the merge the approved cost statement applies,
  except the fifth docs PR (T061): both runs of each push of the documents PR are watched with `watch_run`, the
  Streamlit run by "qa / Triage" and the React run by "qa-react / Triage" (spec FR-051).

**A capped run** (the two proof runs): add up the minutes of its agent steps as they run; cancel when they reach
the minutes that correspond to the cap (research R-14). A run estimated at its agents' limits cannot pass its
estimate in minutes; each agent step's minutes are noted for the record all the same.

List the checks again after every push before reporting them green: the check job of a caller appears late.

## 6. The platform PR

In a clone of `yorkzhangyong-bot/agentic-qa-platform`, on a branch from its `main`:

```bash
bash tests/run-tests.sh                 # the fixture tests; with claude and opencode installed, the engine cases too
```

Its CI runs the same with `REQUIRE_ENGINES=1`, on Linux, with the engine versions the workflows install, and that
run is the one that counts for the engine cases of [contracts/platform.md](contracts/platform.md) §5. After the
merge, the pin is the platform PR's merge commit, read from the pull request itself: the head of the platform's
`main` is the same commit only while nothing else has merged after it.

```bash
sha="$(gh pr view <n> --repo yorkzhangyong-bot/agentic-qa-platform --json mergeCommit --jq .mergeCommit.oid)"
gh api "repos/yorkzhangyong-bot/agentic-qa-platform/commits/$sha" --jq '.sha + " " + .commit.committer.date'
```

`<n>` is the platform PR's number. The date in the callers' comment, `# main <date>`, is the day of that committer
date.

## 7. Before each pull request of CargoLint

Every comparison with CargoLint's `main` uses `public/main`, the branch on the repository's one remote, after a fetch
in the worktree. The local branch `main` belongs to the main checkout, which is not touched, and can lag behind.

```bash
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD .venv/Scripts/python -m pytest -q
.venv/Scripts/python scripts/check_spec.py specs/038-qa-platform-react-ui
git fetch public main
git diff --stat public/main -- tests/unit/test_qa_workflows.py tests/e2e-browser playwright.global-setup.ts \
  package.json package-lock.json web api app.py ui agent tools rag        # the feature PR: no line
git diff --stat public/main -- tests                                     # the pin PR: its one new test file
git diff public/main -- .github/workflows/test-and-heal.yml .github/workflows/generate-tests.yml \
  tests/unit/test_qa_workflows.py                                         # the feature PR: no line
```

The traceability check as CI runs it needs a base ref named `origin/main`, which this repository's one remote,
`public`, does not give: `git update-ref refs/remotes/origin/main public/main`, then
`GITHUB_BASE_REF=main GITHUB_HEAD_REF=<branch> PR_BODY="<the description>" .venv/Scripts/python
scripts/check_traceability.py` on the committed branch, then `git update-ref -d refs/remotes/origin/main`.
