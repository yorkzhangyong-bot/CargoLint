# Traceability: feature 035

The requirements of [spec.md](spec.md), or the parts of them, that no offline test can check on its own: the
documentation, the state of the Streamlit app, the whole-suite claims and the live smoke (docs/qa-platform.md,
"Traceability"). The tests reference what they cover as `035/FR-###` or `035/SC-###`: the refactor's unit and
integration tests (tests/unit/test_store.py `TestDeleteLine`, test_open_shipment.py, test_jobs_rules.py,
test_decisions.py, test_origin_change.py, test_view.py, test_loader.py, test_runner.py, test_settings.py,
tests/integration/test_apply_reply_line.py), the API tests under tests/api/ (sessions and the gate, checks, jobs, the
list and the detail, decisions, updates, the shipment, admin, the guardrails, the end-to-end sample) and the cost
guard's test (tests/unit/test_cost_guard.py).

- 035/FR-030: the Streamlit app is unchanged in behaviour: `git diff main --stat` of the feature branch shows, under
  `app.py` and `ui/`, only the eight files the plan's refactor table names (app.py, ui/upload.py, ui/runner.py,
  ui/jobs.py, ui/expand.py, ui/main_page.py, ui/admin.py and ui/view.py, the Streamlit-free view that gained the moved
  helpers), each calling the moved functions; the page tests named in that table, and the whole suite, passed unchanged
  at the refactor's checkpoint (T019: 1976 passed, 1873 before and 103 added by the refactor's own tests) before any
  `api/` file existed, and pass again with the API (T047). The moved rules are tested by the refactor's test files
  above, which name the page tests that pin them.
- 035/FR-031: the offline suite itself: every endpoint, refusal, the gate, the queue, the check slot, the single-line
  scope, the deletion, the adversarial fixtures, the secrets, the response time and the end-to-end test are the API
  tests under tests/api/, run by `pytest -q` without a key and without network (the offline guard of
  tests/conftest.py); every job thread a test starts is joined by the `joined_jobs` fixture before the fakes go. The
  one live check is the smoke of FR-035, outside the suite.
- 035/FR-033: documentation: README.md's section "The API" (how to start it, the endpoint table, how its tests run)
  and docs/backlog.md item 33 (stage 1's state); the constitution is not amended, the plan's Complexity Tracking
  records the departure from the Technology stack.
- 035/FR-035: the live smoke is a separate LIVE step, tests/live/test_api_smoke.py (marked live, never selected by
  `pytest -q`), run once after the offline suite was green and after the coordinator's go-ahead with the command, the
  estimate ($0.0156) and the cap ($0.03); its result and its actual cost are recorded in the pull request's
  description and below. What is offline is tested: the cost guard stopping both model paths at the cap
  (tests/unit/test_cost_guard.py, 035/FR-035, 035/SC-011).
- 035/SC-001: the whole-suite claim: every endpoint of the plan's map is called by at least one test under tests/api/
  (test_sessions.py, test_checks.py, test_jobs.py, test_lines.py, test_decisions.py, test_updates.py,
  test_shipment.py, test_admin.py, test_guardrails.py), and `pytest -q` passes without a key and without network
  (T047).
- 035/SC-004: the same evidence as 035/FR-030: the Streamlit page tests pass unchanged, and the diff under `app.py`
  and `ui/` holds the delegating files only.
- 035/SC-010: the offline suite and the checks spend nothing: `pytest -q` selects no live test (`addopts`
  deselects the `live` marker), the offline guard of tests/conftest.py fails any test that reaches OpenRouter instead
  of spending, and the API tests build the app with the harness's knowledge base, so the key is never read.
- 035/SC-011: the live smoke's result (T051), run once on 2026-12-11 after the coordinator's go-ahead: the typed line
  checked through the API in 18 s (5 tools: check_description, classify_hs6, lookup_precedent, classify_cn8,
  lookup_taric; route auto_accept, badge Ready, code 9617 00 00 00, the TARIC step run on the snapshot copy); the guard
  stopped nothing: $0.0153 over 10 model calls at the price table's listed prices (the shipment's cost $0.0153, €0.0141),
  the key's usage difference $0.0119 once it settled (OpenRouter charges below the listed price, backlog item 32), both
  under the $0.03 cap and near the $0.0156 estimate; recorded in the pull request's description too. Offline, the
  guard's stop on both paths is tests/unit/test_cost_guard.py.
