# Quickstart: API Layer over the Check Flow

How to validate the feature: the offline suite, the API by hand, the end-to-end check, and the one live smoke the
author approved with a cap of $0.03. Paths are relative to the worktree
`C:\Users\Yong\orca\workspaces\CargoLint\035-api-layer`; nothing is written under `C:\ai\CargoLint`.

## 1. Environment and the offline suite

```bash
python -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]"
cp -r /c/ai/CargoLint/store store                      # once; a copy, not a junction; read only; store/ is git-ignored
cp /c/ai/CargoLint/data/taric.jsonl data/taric.jsonl   # once; the TARIC snapshot, read only; git-ignored
.venv/Scripts/python -m pytest -q                      # offline: no key, no network, live tests deselected
.venv/Scripts/python -m pytest -q tests/api            # the API tests alone
```

Expected: green, with the Streamlit tests unchanged and every `tests/api/` test passing. The offline suite needs
neither `store/` nor `data/taric.jsonl`: the API tests use the harness's small index, the sample TARIC fixture and
the recorded outputs; the two copies are for §2 and §5 only. Building a knowledge base (`python -m rag.loader`, with
or without `--demo`) or a TARIC snapshot (`--taric`) is forbidden: the first embeds through OpenRouter, the second is
out of scope. `OPENROUTER_API_KEY` may be set in the environment; the offline guard of `tests/conftest.py` makes any
test that reaches OpenRouter fail instead of spending.

## 2. Starting the API

```bash
.venv/Scripts/python -m api
# or: .venv/Scripts/python -m uvicorn api.app:create_app --factory --host 127.0.0.1 --port 8000
```

The knowledge base loads at start-up through the same function `streamlit run app.py` loads it with (the demo store
or the releases are fetched when configured and missing), from the store copy and the TARIC snapshot copy of §1;
loading it calls no model.
`OPENROUTER_API_KEY` is read by name from the environment and is required: without it the start-up stops with the
key's name, as the page stops. When `CARGOLINT_APP_PASSWORD` is set, every request needs `X-CargoLint-Password`. The
interface's documentation pages (`/docs`, `/redoc`) are off; the schema is at `/openapi.json` behind the gate. The
Streamlit app runs beside it, unchanged, on its own port.

## 3. A walk-through by hand (offline parts first)

With the API started, `P` the password header when the gate is set (`-H "X-CargoLint-Password: ..."`, left out
otherwise) and, after the second command, `S` the session header (`-H "X-CargoLint-Session: $SID"`):

```bash
curl -s $P http://127.0.0.1:8000/health
curl -s $P -X POST http://127.0.0.1:8000/sessions                      # {"session_id": "..."}; keep it as SID
curl -s $P $S http://127.0.0.1:8000/session/rules
curl -s $P $S -X PUT -H "Content-Type: application/json" -d '{"origin": "US"}' http://127.0.0.1:8000/session/origin
curl -s $P http://127.0.0.1:8000/admin/data
curl -s $P http://127.0.0.1:8000/admin/quality
```

Expected: the health line names the model and the snapshot; the rules read 85 and hybrid on with source "session";
the origin answer says "Origin US kept for the next shipment" (no shipment yet); the data and quality answers read as
the Admin page's.

Everything below starts a job, which calls the model and spends credits: it is what the live smoke of §5 does under
its cost guard, and it runs only after the coordinator's go-ahead.

```bash
curl -s $P $S -X POST -H "Content-Type: application/json" -d '{"descriptions": ["Stainless steel vacuum flask, 500 ml"], "origin": "CN"}' \
     http://127.0.0.1:8000/session/checks/text                         # 202 {"job_id": "j1", "state": "running", "line_nos": [1]}
curl -s $P $S http://127.0.0.1:8000/session/jobs/j1                    # poll once a second until "state": "done"
curl -s $P $S http://127.0.0.1:8000/session/lines
curl -s $P $S http://127.0.0.1:8000/session/lines/1
curl -s $P $S -X POST http://127.0.0.1:8000/session/lines/1/accept
curl -s $P $S "http://127.0.0.1:8000/session/email?lang=zh"
curl -s $P $S -o export.csv -D - http://127.0.0.1:8000/session/export.csv
curl -s $P $S -o audit.csv http://127.0.0.1:8000/session/audit.csv
```

## 4. The end-to-end check (offline)

```bash
.venv/Scripts/python -m pytest -q tests/api/test_e2e_sample.py
```

The test builds the Streamlit baseline through the page's own controls ("Load sample invoice", "Check all lines",
the recorded job run inline) on `data/samples/sample_packing_list.xlsx` (12 lines) with the recorded outputs and the
scripted agent of `tests/ui/harness.py`, then checks the same sample through `POST /session/checks/sample`, polls the
job to its end, and compares every line's route, badge and status text, the three counts and the two shipments'
settings. Expected: equal, line by line (spec SC-002).

Also offline: the response-time check (`tests/api/test_guardrails.py`, every endpoint under 1 s with no model call,
spec SC-003), the parsed import scan with its self-test and the fresh-process import (SC-009), the secrets scan
(SC-007), the two-sessions check (SC-012), the adversarial fixtures through the text check, the re-check and the reply
(SC-006), and the cost guard stopping both model paths at the cap (`tests/unit/test_cost_guard.py`, SC-011).

## 5. The live smoke (approved on 2026-12-11, hard cap $0.03; never part of the offline suite)

```bash
env | cut -d= -f1 | grep -x OPENROUTER_API_KEY                 # the key present, by name only; never print its value
.venv/Scripts/python -m pytest -m live tests/live/test_api_smoke.py -s
```

One typed line through `checks/text` on the configured model (`google/gemini-3.8-flash`, reasoning low), polled to
its end, then the list, the detail and `GET /session/cost` (spec FR-035; research R-13). The estimate is $0.0156: a
single-line check through the agent turn measured on 2026-12-08 (21 s, 9 model calls); the cap is twice that. The test
runs the free key checks first, reads the key's usage from OpenRouter's key endpoint before and after, installs a cost
guard on both model paths (the tools' structured client and the agent's chat model) that stops the run once the spend
reaches $0.03 (the guard refuses the next call: the line fails, the agent loop stops, the job ends, and nothing more
is spent beyond the one call in flight, so the final spend can pass the cap by at most one call's cost; the
embedding calls are the uncovered remainder, well under a tenth of a cent, counted in the key's usage), and prints the shipment's cost and the
key's usage difference against the cap in a `finally`, whatever happened. Expected: the line checked, the job done,
about $0.016. Run it once, after the offline suite is green and only after the implementation worker has asked the
coordinator with the command, the estimate and the cap and been told to go; report the actual cost in the pull
request. It changes no test and no product code.

## 6. Before the pull request

```bash
.venv/Scripts/python scripts/check_spec.py specs/035-api-layer         # the ids: well-formed and unique
git ls-files --eol api tests/api tests/cost_guard.py tests/live tests/unit tests/integration pyproject.toml app.py agent rag/loader.py ui scripts/check_traceability.py docs/backlog.md docs/qa-platform.md README.md   # all LF
.venv/Scripts/python -m pytest -q                                      # the whole offline suite
```

Then the traceability check as CI runs it (the memory note "CargoLint local checks": a temporary `origin/main` ref,
`GITHUB_BASE_REF=main`, `GITHUB_HEAD_REF=035-api-layer`, `PR_BODY` with the `Spec-PR:` and `spec-change:` lines), with
`specs/035-api-layer/traceability.md` for the requirements no offline test can check (the README, the backlog, the
lock file, the live smoke's result).
