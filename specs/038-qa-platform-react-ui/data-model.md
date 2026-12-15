# Data model: The QA Platform Starts the API and the React UI

Phase 1 of the plan. The feature stores nothing and adds no type to the app. Its "data" is configuration: what a
caller tells the platform, which suite a run executes, and what is written down about a paid run. The exact values
are in [contracts/callers.md](contracts/callers.md), [contracts/platform.md](contracts/platform.md) and
[contracts/suites.md](contracts/suites.md).

## 1. Caller

A workflow of CargoLint that uses one of the platform's two workflows. Four after this feature.

| Field | Streamlit test-and-heal | Streamlit generate | React test-and-heal | React generate |
|---|---|---|---|---|
| File under `.github/workflows/` | `test-and-heal.yml` | `generate-tests.yml` | `test-and-heal-react.yml` | `generate-tests-react.yml` |
| Workflow name | Test & heal | Generate tests | Test & heal (React) | Generate tests (React) |
| Job that calls the platform | `qa` | `generate` | `qa-react` | `generate-react` |
| Pin | one full SHA with its date, the same in all four | | | |
| Runs on | push to a pull request, push to `main` | by hand, `spec_path` | push to a pull request, push to `main` | by hand, `spec_path` |
| `test_dir` | `tests/e2e-browser` | `tests/e2e-browser` | `tests/e2e-react` | `tests/e2e-react` |
| `app_url` | `http://localhost:8501` | the same | `http://127.0.0.1:4173` | the same |
| `app_ready_url` | not set (the app's address) | not set | `http://127.0.0.1:4173/api/health` | the same |
| Programs the command starts | Streamlit | Streamlit | the offline API and `vite preview` | the same |
| `node_version` | not set (20) | not set | `"24"` | `"24"` |
| `scratch_paths` | `store/, data/taric.jsonl` | the same | none | none |
| `heal_label` | not set (`auto-heal`) | no such input | `auto-heal-react` | no such input |
| Secrets | `DEEPSEEK_API_KEY`, `APP_ENV` (the app's key) | the same | `DEEPSEEK_API_KEY`, after the key's commit | the same |
| CargoLint's own check | `browser-tests` | none | `browser-tests-react` | none |

Rules: one pin for all four; a React caller never names a secret of the app; the two test-and-heal callers have
different workflow names (the platform queues runs by that name) and different heal labels.

## 2. Suite

| Field | Streamlit suite | React suite |
|---|---|---|
| Folder | `tests/e2e-browser/` | `tests/e2e-react/` |
| Chosen by the root setup when `TEST_DIR` is | anything else, or not set | `tests/e2e-react` |
| Default address | `http://localhost:8501` | `http://127.0.0.1:4173` |
| Before the tests | the first page load is awaited (`playwright.global-setup.ts`) | nothing |
| Starts a program itself | Streamlit, when nothing answers | never |
| Workers | Playwright's default | 1 |
| Retries of a failed test | Playwright's default, none | none, set in the settings, with or without `CI` set |
| Changed by this feature | no | created |

A run executes exactly one suite.

## 3. Heal pull request

| Field | Value |
|---|---|
| Label | the caller's `heal_label`: `auto-heal` for the Streamlit caller, `auto-heal-react` for the React caller |
| Base branch | the branch the failing run tested |
| Branch | the open pull request's own, or `<label>/<run_id>` for a new one |
| Reused when | it is open, has the caller's label and has the same base branch |
| Who creates the label | the caller, by hand, before the first heal run: `auto-heal` as the platform's README says, `auto-heal-react` by the coordinator before the key's commit (T050); the heal job creates none |
| Checked by the heal job | only a label other than `auto-heal`, early, right after the platform's checkout, before anything is installed and before any agent runs: when the repository does not have it, or its labels cannot be read, the job fails with an `::error::` message and opens no pull request |

## 4. The React callers' two states

```text
without the agents' key  --(the React suite green in CI, the cost statement, the author's approval)-->  with the agents' key
```

Without the key a failing React test makes the check red and starts no agent. With the key it starts triage. The
step back, taking the key out again, is always possible and is the way to stop every paid run of the React callers
at once. The Streamlit caller holds the agents' key in both states, so the Streamlit run of each push is watched
(§5). With the key, from its commit until the merge, the React run of each push of the feature PR is watched in the
same way; the heal proof keeps its own approval. After the merge the approved cost statement applies, except the
fifth docs PR (T061), whose two runs are both watched.

## 5. Paid run (a record, not a file format)

Written into the description of the pull request the run belongs to, and for the generate proof into backlog item
38, through the documents PR:

| Field | Example of what stands there |
|---|---|
| What starts it | a push of the pin PR or of the feature PR, whose Streamlit run could start a triage; opening the pull request of `proof/038-heal`; `gh workflow run generate-tests-react.yml …` |
| Agents it can start | triage; triage, healer, pull-request writer; planner, generator, pull-request writer |
| Estimate | a multiple of C, the charge of generate run 49033728049, as research R-14 derives it |
| Cap | twice the estimate |
| Approval | the author's, with its date; one approval covers every push of the pin PR, and the author's answer of 2026-12-15 covers every push of the feature PR at the same figure, with no gate of its own |
| The run | its number, what each agent step did and how long it ran |
| Its cost | the cost of this run alone, as the author reads it, next to the estimate; never a balance or a key's usage |

For the watched pushes, the pull request's description cites the approval they ran under and says whether a triage
started in any push; a run in which one started is recorded like any paid run.

## 6. The five pull requests

| Order | Pull request | Repository, branch | Holds | Needs first |
|---|---|---|---|---|
| 1 | spec PR | CargoLint, `038-qa-platform-react-ui` | `specs/038-qa-platform-react-ui/` only | nothing |
| 2 | platform PR | agentic-qa-platform, `feat/heal-label` | `heal_label`, the check that a label of the caller's own exists, `TEST_DIR` documented, their tests | the spec PR's number, for its description |
| 3 | pin PR | CargoLint, `pin-qa-platform` | the new pin, the bytecode switch and the scratch paths of the Streamlit callers, their tests, the document | the platform PR merged; the author's one approval for its pushes, each up to one triage run's worst case |
| 4 | feature PR | CargoLint, `038-qa-platform-react-ui` | the React callers and suite, the root setup, the traceability script, the guard, the documents | the pin PR merged and taken into the branch; for its pushes no gate: the author's answer of 2026-12-15 and the figure approved for the pin PR's pushes, cited |
| 5 | documents PR | CargoLint, a branch without a feature label | `docs/backlog.md` only: the generate proof's result and its own cost next to the estimate; item 38 marked done and noted in item 33's stage-2 paragraph when the proof succeeded | the feature PR merged; the generate proof run on `main` |
