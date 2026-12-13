# Quickstart: React Frontend over the API

How to run and check the feature: the three programs side by side, the offline tests, the browser tests against the
offline API, and the parity check. Paths are relative to the worktree
`C:\Users\Yong\orca\workspaces\CargoLint\039-react-frontend`; nothing is written under `C:\ai\CargoLint`. Nothing
here calls a model except §2's last step, which is the product in use and is not part of any test.

## 1. Environment

```bash
python -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]"   # Python 3.11 to 3.13
node --version                                                            # 24.15.0 or a later 24
npm --prefix web ci                                                       # the front end's own packages, from web/package-lock.json
npm --prefix web exec playwright install chromium                         # once, for the browser tests
```

The root `package.json`, `playwright.config.ts` and `tests/e2e-browser/` belong to the Streamlit browser tests and are
not used here. For §2 the API needs a knowledge base and the key, as feature 035's quickstart says: a one-time copy of
the main checkout's store and snapshot (`cp -r /c/ai/CargoLint/store store`, `cp /c/ai/CargoLint/data/taric.jsonl
data/taric.jsonl`; both git-ignored) and `OPENROUTER_API_KEY` in the environment. The tests of §3 to §5 need neither.

## 2. The three programs side by side

Each in its own terminal, from the worktree root:

```bash
.venv/Scripts/python -m streamlit run app.py      # the Streamlit app, unchanged: http://localhost:8501
.venv/Scripts/python -m api                       # the API: http://127.0.0.1:8000
npm --prefix web run dev                          # the React UI: http://127.0.0.1:5173
```

For the built React UI instead of the last line: `npm --prefix web run build`, then `npm --prefix web run preview`
(http://127.0.0.1:4173). The React UI sends every request to its own address under `/api`, and its server forwards
them to the API; to point it at another API address, set `CARGOLINT_API_URL` before starting it.

Expected, with no model call: the React UI shows the empty state "No lines checked yet"; `/admin` shows Rules with
the threshold at 85, the floor at 95 and the hybrid search on, and Data reads as the Streamlit Admin page's; with
`CARGOLINT_APP_PASSWORD` set, both UIs ask for the password first. Stopping the API turns the React UI's screen into
"The API cannot be reached" at its next request; the page then asks for the API's health every 2 s and recovers by
itself when the API is back, with a new session and the notice that the earlier one was lost. The same notice shows
while the API still loads the knowledge base. A shipment checked in one UI does not appear in the other: each
program has its own sessions.

Checking lines in the React UI (typed lines, "Load sample invoice") calls the model through the API and spends
credits, about $0.002 a line, as on the Streamlit page. It is the product in use; no test of this feature does it.

## 3. The offline suite (Python)

```bash
.venv/Scripts/python -m pytest -q                                   # everything offline: no key, no network
.venv/Scripts/python -m pytest -q tests/api/test_039_additions.py   # the six additions to the API
.venv/Scripts/python -m pytest -q tests/web                         # the offline API launcher, the fixtures, the static checks
```

Expected: green. The Streamlit page tests pass unchanged. Six assertions of existing tests differ from `main`, by the
author's decision of 2026-12-11, and nothing else in those files besides the new cases that the two files under
`tests/unit/` gain: in feature 035's tests, four carry the added field (the rules object in `tests/api/test_admin.py`,
a queue entry in `tests/api/test_checks.py`); in `tests/unit/test_qa_workflows.py` the jobs of `tests.yml` are
`offline-suite` and `web-tests`, and none reads a secret or sets the key; in `tests/unit/test_check_traceability.py`
the message on the app paths names `web/`. `tests/web/test_web_fixtures.py` fails when a file under
`web/src/test/fixtures/` is not what the API answers today; rewrite them with:

```bash
.venv/Scripts/python -m tests.web.fixtures --write
```

This command, the offline API and the Streamlit baseline of §5 run outside pytest. Each removes `OPENROUTER_API_KEY`
from its own process and makes the real model and embedding clients raise before it does anything else, so none of
them can call a model on a machine where the key is set. The command and the offline API also remove
`CARGOLINT_APP_PASSWORD` from their own process, so a demo password set on the machine does not put the gate in front
of them.

## 4. The front end's own tests (offline, no API process)

```bash
npm --prefix web run typecheck      # tsc -b: the wire types against the fixtures, among everything else
npm --prefix web test               # Vitest: every line state, every control's reasons, contradiction and hostile fixtures
npm --prefix web run build          # the bundle in web/dist (git-ignored)
```

Expected: green, with no request leaving the test process (a request the mock table does not know fails its test).

## 5. The browser tests against the offline API, and the parity check

```bash
npm --prefix web run e2e            # builds, then Playwright; on Windows set PYTHON=.venv/Scripts/python first
```

After a run that was killed, stop what it left on ports 8010, 8019, 4173 and 4174, which Playwright refuses to reuse on
purpose; run the same command with `CI=true` for the local equivalent of the CI job.

Playwright starts three programs and stops them afterwards: the offline API (`python -m tests.web.offline_api --port
8010`: the page harness's knowledge base with the sample TARIC fixture, the recorded model outputs, a scripted agent;
the real clients replaced by functions that raise, the key removed from its environment), `vite preview` on
127.0.0.1:4173 with `CARGOLINT_API_URL=http://127.0.0.1:8010`, and a second `vite preview` on 127.0.0.1:4174 whose
proxy points at 127.0.0.1:8019, where nothing listens. Its global setup writes the Streamlit baseline
(`python -m tests.web.streamlit_baseline`).

Expected: green, with or without `OPENROUTER_API_KEY` in the environment: the Python programs of the run remove it
from their own process, and nothing else reads it. `parity.spec.ts` checks the sample invoice through the React UI
and finds, for each of the 12 lines, the route, the chip, the status text, the code and the confidence of the
Streamlit path, the same counts (1 ready to accept, 7 to review, 4 to ask the shipper) and the same CSV but for its
time-dependent columns (spec SC-002). `guard.spec.ts` opens the page on the second
preview server and sees "The API cannot be reached"; it starts an offline API on port 8019 and the page recovers; it
stops that API and the notice returns (spec FR-005). Every test also fails on a request to another host (spec
SC-008).

To watch a run: `npm --prefix web run e2e -- --headed`. To use the offline API by hand: start
`.venv/Scripts/python -m tests.web.offline_api --port 8010` and, in a second terminal,
`CARGOLINT_API_URL=http://127.0.0.1:8010 npm --prefix web run dev`; the sample then checks in about a second, with no
key and no cost.

## 6. Before the pull request

```bash
.venv/Scripts/python scripts/check_spec.py specs/039-react-frontend    # the ids: well-formed and unique
.venv/Scripts/python -m pytest -q                                      # the whole offline suite
npm --prefix web run typecheck && npm --prefix web test && npm --prefix web run e2e
git diff --stat main -- app.py ui/ package.json package-lock.json playwright.config.ts playwright.global-setup.ts tests/e2e-browser/   # empty
git ls-files --eol web api tests/web tests/api scripts/check_traceability.py .github/workflows/tests.yml README.md CLAUDE.md docs   # all LF
```

Then the traceability check as CI runs it (the memory note "CargoLint local checks": a temporary `origin/main` ref,
`GITHUB_BASE_REF=main`, `GITHUB_HEAD_REF=039-react-frontend`, `PR_BODY` with the `Spec-PR:` line and, since the
feature pull request also changes `specs/035-api-layer/contracts/api.md`, a `spec-change:` line), with
`specs/039-react-frontend/traceability.md` for the requirements no test can check. In CI the same tests run in the
jobs `offline-suite` and `web-tests` of `tests.yml`; the `browser-tests` check keeps running the Streamlit tests.

The feature pull request's description names, besides the `Spec-PR:` and `spec-change:` lines, the change to
`tests/unit/test_qa_workflows.py`: the job list it pins grew by `web-tests`, and it now also asserts that no job of
`tests.yml` reads a secret or sets `OPENROUTER_API_KEY`. That pin came from PR #8's security review, so the change is
said openly (the author's decision of 2026-12-11).
