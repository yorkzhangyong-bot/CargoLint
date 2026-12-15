# Contract: CargoLint's four callers of the platform

The two Streamlit callers after the pin PR (spec FR-010 to FR-016) and the two React callers of the feature PR (spec
FR-020 to FR-029, FR-051). `<sha>` and `<date>` stand for the full SHA and the date of the commit that merged the
platform PR into the platform's `main`; all four callers name the same one. Facts and reasons are in
[research.md](../research.md) R-01 to R-05, R-08 and R-14.

## 1. The Streamlit callers (pin PR)

`.github/workflows/test-and-heal.yml` and `.github/workflows/generate-tests.yml`. Three things change in each, and
the comments beside them; nothing else (spec FR-013).

| | On `main` today | After the pin PR |
|---|---|---|
| `uses:` | `…@e07861991797b0b36ea95a3ce1bbf42c1c1e0227 # main 2026-11-16` | `…@<sha> # main <date>` |
| `app_start_command` | four variables, then `pipx run --spec uv==0.13.9 uv run --frozen --python 3.13 streamlit run app.py …` | the same with one more variable, `PYTHONDONTWRITEBYTECODE=1`, before `pipx run` |
| `scratch_paths` | not set | `store/, data/taric.jsonl` |

Unchanged: the workflow names, the triggers, the permissions, `framework`, `test_dir: tests/e2e-browser`,
`app_url: http://localhost:8501`, `app_ready_timeout: 600`, `engine: opencode`, `spec_path`, the two secrets, and the
job `browser-tests`. They set no `heal_label` and no `node_version`.

## 2. The start command of the React callers

One command for both React callers, the same text in each:

```yaml
      app_start_command: >-
        export PYTHONDONTWRITEBYTECODE=1 ANONYMIZED_TELEMETRY=False CI=true
        && { [ -d web/node_modules ] || npm --prefix web ci; }
        && { [ -d web/dist ] || npm --prefix web run build; }
        && { pipx run --spec uv==0.13.9 uv run --frozen --python 3.13 python -m tests.web.offline_api --port 8010
        & CARGOLINT_API_URL=http://127.0.0.1:8010 npm --prefix web run preview
        & wait -n; kill 0; }
```

| Part | What it does | Why |
|---|---|---|
| `PYTHONDONTWRITEBYTECODE=1` | Python writes no bytecode file | the workspace check (the author's decision 4) |
| `ANONYMIZED_TELEMETRY=False` | the vector store's library sends nothing | as the Streamlit callers set it |
| `CI=true` | Vite registers no listener that ends its server when standard input ends. It stays inside the command's own processes; the test run has `CI=true` from the runner in any case, and neither turns on a retry in the React suite ([suites.md](suites.md) §1) | the platform starts the command with standard input at end-of-file; a guard, since the listener did not fire in the local check (research R-02) |
| `[ -d web/node_modules ] \|\| npm --prefix web ci` | the React UI's packages from `web/package-lock.json`, once per job | the platform installs the root packages only |
| `[ -d web/dist ] \|\| npm --prefix web run build` | the build, once per job | the author's decision 3 |
| `… python -m tests.web.offline_api --port 8010 &` | the offline API on 127.0.0.1:8010, with the locked packages through `uv`, as the Streamlit callers run Python | the author's decision 1 |
| `CARGOLINT_API_URL=… npm --prefix web run preview &` | `vite preview` on 127.0.0.1:4173, forwarding `/api/` to the offline API | the author's decision 3 |
| `wait -n; kill 0` | when either program ends, the command's process group ends | spec FR-024 (research R-02) |

The command holds no secret, no key, no `${{ }}` expression, no `python -m api` and no `streamlit`.

## 3. The React test-and-heal caller (feature PR)

`.github/workflows/test-and-heal-react.yml`:

```yaml
name: Test & heal (React)
on:
  push:
    branches: [main]
  pull_request:
jobs:
  qa-react:
    uses: yorkzhangyong-bot/agentic-qa-platform/.github/workflows/test-and-heal.yml@<sha> # main <date>
    permissions: { contents: write, pull-requests: write, issues: write }
    with:
      framework: playwright
      test_dir: tests/e2e-react
      app_url: http://127.0.0.1:4173
      app_ready_url: http://127.0.0.1:4173/api/health
      app_start_command: (§2)
      app_ready_timeout: 600
      node_version: "24"
      engine: opencode
      heal_label: auto-heal-react
    secrets:                                   # the key's commit only (§5)
      DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}

  browser-tests-react:
    needs: qa-react
    if: always()
    runs-on: ubuntu-latest
    permissions: {}
    steps:
      - name: The React browser tests ran and passed
        env:
          RESULT: ${{ needs.qa-react.result }}
          FAILED: ${{ needs.qa-react.outputs.failed }}
        run: test "$RESULT" = success && test "$FAILED" = false
```

- The job's name `qa-react` keeps the platform's jobs apart from the Streamlit caller's in a pull request's list of
  checks ("qa-react / Run playwright tests" beside "qa / Run playwright tests").
- `browser-tests-react` is the check to require. It is red when a test failed, when no test ran, and when the
  platform's call failed for any reason, the missing agents' key of §5 among them.
- No `scratch_paths` unless the dry run of research R-08 names a fixed path; no `APP_ENV`; no `report_defects`,
  `enable_verdict` or `healer` (the platform's defaults).

## 4. The React generate caller (feature PR)

`.github/workflows/generate-tests-react.yml`:

```yaml
name: Generate tests (React)
on:
  workflow_dispatch:
    inputs:
      spec_path: { description: "Spec Kit feature folder or spec markdown file for the React UI (e.g. specs/039-react-frontend)", required: true }
jobs:
  generate-react:
    uses: yorkzhangyong-bot/agentic-qa-platform/.github/workflows/generate-tests.yml@<sha> # main <date>
    permissions: { contents: write, pull-requests: write, issues: read }
    with:
      framework: playwright
      test_dir: tests/e2e-react
      app_url: http://127.0.0.1:4173
      app_ready_url: http://127.0.0.1:4173/api/health
      spec_path: ${{ inputs.spec_path }}
      app_start_command: (§2)
      app_ready_timeout: 600
      node_version: "24"
      engine: opencode
    secrets:                                   # the key's commit only (§5)
      DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
```

It has no other trigger, no `if`, no `issue_number`. `issues: read` is there because the platform's generate job
declares it, as in the Streamlit caller.

## 5. The two states of the React callers (spec FR-051)

| State | `secrets:` | A failing React test | A generate run |
|---|---|---|---|
| Before the author's approval | no `secrets:` block in either caller | `browser-tests-react` is red; the platform's triage job ends at "Check engine credentials", before any agent; the React run spends nothing | cannot start: the file is not on `main`, and without a key the job ends at its credentials check |
| After the key's commit | `DEEPSEEK_API_KEY` only, in both | triage runs; then the healer for drift and the defect reporter for a real bug | planner, generator and pull-request writer run |

The key's commit changes the two `secrets:` blocks and its unit test, and nothing else.

The table is about the React run only. Every push of the feature PR also starts the Streamlit run, which holds the
agents' key in both states: it is watched under spec FR-050. From the key's commit until the merge, the React run
of each push of the feature PR is watched with it: a failing React test job is also cancelled, and the author is
asked. The heal proof keeps its own approval. After the merge the approved cost statement applies, except the fifth
docs PR (T061) (spec FR-051; [quickstart.md](../quickstart.md) §5).

## 6. What the unit tests pin

`tests/unit/test_qa_callers.py`, offline, with `FEATURE = "038"`. `tests/unit/test_qa_workflows.py` is not touched.
The file names no requirement of another feature, in any spelling ([suites.md](suites.md) §3, "Ids of another
feature").

| Test | Pull request | Pins |
|---|---|---|
| every caller of the platform names one full SHA with its date | pin PR; the feature PR adds the two React files to the expected list | each workflow under `.github/workflows/` with a job that `uses:` the platform: the path of one of its two workflows, a 40-character SHA, the comment `# main YYYY-MM-DD` on the same line; one SHA and one date for all (FR-010, FR-020) |
| the Streamlit callers switch bytecode off and name their scratch paths | pin PR | `PYTHONDONTWRITEBYTECODE=1` stands as a variable before `pipx run` in both commands; `scratch_paths`, split at commas, is `store/` and `data/taric.jsonl` and nothing else (FR-011, FR-012) |
| the Streamlit callers are otherwise as they were | pin PR | per caller: the keys under `with:`, the whole command with `PYTHONDONTWRITEBYTECODE=1 ` taken out equal to the command of `main` at 70cb51d, the triggers, the permissions, the two secrets, the workflow name; the jobs of `test-and-heal.yml` (FR-013) |
| the React callers' names, jobs, triggers and permissions | feature PR | §3 and §4: the two names differ from "Test & heal" and "Generate tests"; `push` to `main` and `pull_request` with no filter; `workflow_dispatch` only, `spec_path` required, no `if`, no `issue_number` (FR-020, FR-021, FR-029) |
| the React callers start the offline API and the built React UI | feature PR | the two commands are equal; each part of §2 is there in its order; none of the forbidden words; `app_url`, `app_ready_url`, `app_ready_timeout`, `node_version`, `engine` (FR-022 to FR-024); `test_dir` is `tests/e2e-react` in both, and `tests/e2e-browser` in the Streamlit callers (FR-030) |
| the React callers pass no secret of the app | feature PR | no `APP_ENV` key, and neither file holds `CI_APP_OPENROUTER_API_KEY` or `OPENROUTER` (FR-025, SC-005) |
| the React check is red unless the React tests ran and passed | feature PR | the job `browser-tests-react` as in §3, the last of the two jobs (FR-026) |
| the React heals get a label of their own | feature PR | `heal_label` is `auto-heal-react`; the Streamlit caller sets none; the generate callers set none (FR-027) |
| the React callers name no scratch path, or fixed ones only | feature PR | no `scratch_paths`, or entries without `*`, `?` or `__pycache__` (FR-028) |
| the React callers pass only the agents' key | feature PR, the key's commit | in both, the keys under `secrets:` are `DEEPSEEK_API_KEY` alone (FR-025, FR-051) |
| the root Playwright setup picks the suite by `TEST_DIR`, and the React suite retries nothing, with or without `CI` set | feature PR | [suites.md](suites.md) §1 (FR-031) |
