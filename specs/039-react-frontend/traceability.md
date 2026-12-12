# Traceability: feature 039

The requirements of [spec.md](spec.md), or the parts of them, that no test marked for this feature can check: the
agreement with the design reference by eye, the CI job that a test pins without this feature's label, the documents,
the comparison with `main`, and the two criteria that no test names (docs/qa-platform.md, "Traceability"). The tests
reference what they cover as `039/FR-###` or `039/SC-###`, or name the requirements in a file marked
`FEATURE = "039"`: the API's additions (tests/api/test_039_additions.py), the Python side of the front end's tests
(tests/web/), the component tests (web/src/\*\*/\*.test.ts(x)) and the browser tests against the offline API
(web/e2e/), whose shared request guard in web/e2e/fixtures.ts checks SC-008 in every browser test.

- 039/FR-002: the agreement of both screens with the design reference in layout, spacing and states, beyond what the
  tests read (in web/e2e/check.spec.ts the page background, the card borders and corners, the accent, the text colours,
  the fonts and the base size, the text sizes of the chips, the table headers and the panel's description, the
  padding of the table headers and the count cards on the 16 px root, and the lines table's "Origin" header whole with
  the panel open at 1280 and 1160 px; the Admin cards' border in web/e2e/admin.spec.ts),
  is compared by eye at 1440 px with `design/check-shipment.dc.html` and `design/admin.dc.html` (tasks T075); every
  difference from the reference is listed with its reason in contracts/ui.md §6.
- 039/FR-044: the job `web-tests` of `.github/workflows/tests.yml`, on the workflow's triggers with no key and no
  secret, is pinned by `tests/unit/test_qa_workflows.py` (the job list `["offline-suite", "web-tests"]`, and no
  `secrets.` expression and no `OPENROUTER_API_KEY` in any `env` of the workflow, a job or a step). That file cannot
  carry this feature's label: `test_the_samples_of_the_traceability_tests_trace_no_existing_feature` scans it. The
  job's run is CI's; the QA platform's workflows, the root browser-test setup and `tests/e2e-browser/` are unchanged
  (SC-003's comparison below).
- 039/FR-046: the documents: the README's section "The React UI (stage 2)", its "Continuous integration" (the job
  `web-tests`, `web/` among the app paths) and "Repository layout" (`web/`, `tests/web/`); CLAUDE.md's four commands
  and the line on the offline API; docs/qa-platform.md's app paths and required checks; docs/backlog.md item 33's
  stage 2, with the two exceptions and items 38 and 40 before stage 3. No test reads prose; the review does.
- 039/SC-001: no test names it. Its record is the parity table below: every row of the plan's parity table marked
  "Same" or "New", with the test files that reach it. The two exceptions the spec records, C2 (the switchable "Before
  you upload" notice) and A8 (the agent chat), are not offered and have no test.
- 039/SC-003: half of it is a comparison with `main`: `git diff --stat main -- app.py ui/ tests/e2e-browser/
  package.json package-lock.json playwright.config.ts playwright.global-setup.ts` is empty (tasks T075). The other
  half, every existing Streamlit test and browser test passing unchanged, is the run of the offline suite
  (`pytest -q`, tests/ui among it, with `git diff --stat main -- tests/ui tests/integration tests/adversarial` empty)
  and the `browser-tests` check of the pull request, over files this feature does not change.
- 039/SC-011: the traceability check itself: `scripts/check_traceability.py`, which `traceability.yml` runs on every
  pull request to main and again when its description is edited, with this file among its inputs.

## The parity table and its tests (SC-001)

The rows of the plan's parity table ([plan.md](plan.md), "Parity table"), each with the test files that reach it.
Paths are under `web/`.

### The check page

| # | Mark | Tests |
|---|---|---|
| C1 | Same | src/features/gate/gate.test.tsx; e2e/guard.spec.ts |
| C3 | Moved to the API's start | the screen's part, "The API cannot be reached" and the retries: src/features/gate/gate.test.tsx, src/api/client.test.ts; e2e/guard.spec.ts (a real outage) |
| C4 | Same | src/features/gate/gate.test.tsx |
| C5 | Same, other place | src/App.test.tsx (the header); src/features/check/CountCards.test.tsx (the lead line) |
| C6 | Same, other place | src/features/check/OriginPicker.test.tsx, src/features/check/InputCard.test.tsx, src/features/gate/gate.test.tsx (the freshness warning); e2e/shipment.spec.ts |
| C7 | Same | src/features/check/OriginPicker.test.tsx; e2e/shipment.spec.ts |
| C8 | Same, other labels and order | src/features/check/InputCard.test.tsx; e2e/check.spec.ts |
| C9 | Same, extended | src/features/check/InputCard.test.tsx; e2e/check.spec.ts |
| C10 | Same | src/features/check/InputCard.test.tsx; e2e/check.spec.ts |
| C11 | Same | src/api/queries.test.tsx; e2e/check.spec.ts |
| C12 | Same, later | src/features/check/InputCard.test.tsx; e2e/check.spec.ts |
| C13 | Same | src/features/check/InputCard.test.tsx; e2e/check.spec.ts |
| C14 | Same | src/features/check/InputCard.test.tsx |
| C15 | Same, extended | src/features/check/InputCard.test.tsx; e2e/check.spec.ts, e2e/shipment.spec.ts |
| C16 | Same, extended | src/features/check/Progress.test.tsx; e2e/check.spec.ts |
| C17 | Same | src/features/check/Progress.test.tsx, src/api/queries.test.tsx |
| C18 | Same | src/features/check/Progress.test.tsx, src/api/queries.test.tsx |
| C19 | Same, extended | src/features/check/CountCards.test.tsx; e2e/check.spec.ts, e2e/parity.spec.ts |
| C20 | Same, other place | src/features/check/CountCards.test.tsx; e2e/decide.spec.ts |
| C21 | Same, other place | src/features/check/CountCards.test.tsx; e2e/shipment.spec.ts, e2e/parity.spec.ts |
| C22 | Same | src/features/check/LineTable.test.tsx |
| C23 | Same, regrouped | src/features/check/LineTable.test.tsx; e2e/parity.spec.ts |
| C24 | Same | src/features/check/LineTable.test.tsx, src/lib/format.test.ts; e2e/parity.spec.ts |
| C25 | Same, other place | src/features/check/LineTable.test.tsx, src/features/detail/DetailPanel.test.tsx |
| C26 | Same | e2e/decide.spec.ts (the open row shows a typed HS-6's code) |
| C27 | Same | src/features/detail/DetailPanel.test.tsx |
| C28 | Same | src/features/detail/Block1.test.tsx; e2e/decide.spec.ts |
| C29 | Same | src/features/detail/Block1.edit.test.tsx; e2e/update.spec.ts |
| C30 | Same | src/features/detail/Block2.test.tsx; e2e/decide.spec.ts |
| C31 | Same | src/features/detail/Block3.test.tsx |
| C32 | Same | src/features/detail/Block4.test.tsx; e2e/decide.spec.ts |
| C33 | Same | src/features/detail/Actions.test.tsx, src/test/contradiction.test.tsx; e2e/decide.spec.ts |
| C34 | Same | src/features/check/EmailCard.test.tsx; e2e/shipment.spec.ts |
| C35 | Same | src/api/queries.test.tsx |
| C36 | Same | src/api/client.test.ts; e2e/guard.spec.ts |
| N1 | New | src/features/detail/Block1.edit.test.tsx; e2e/update.spec.ts |
| N2 | New | src/features/detail/DeleteConfirm.test.tsx; e2e/update.spec.ts |
| N3 | New | src/features/detail/Summary.test.tsx, src/features/detail/DetailPanel.test.tsx; e2e/decide.spec.ts |
| N4 | New | src/features/check/LineTable.test.tsx, src/features/check/InputCard.test.tsx; e2e/check.spec.ts |
| N5 | New | src/features/gate/gate.test.tsx, src/api/client.test.ts; e2e/guard.spec.ts |

### The Admin page

| # | Mark | Tests |
|---|---|---|
| A1 | Same | src/App.test.tsx; e2e/admin.spec.ts |
| A2 | Same, other words | src/features/admin/AdminScreen.test.tsx, src/features/admin/Data.test.tsx |
| A3 | Same, other place | src/features/admin/AdminScreen.test.tsx |
| A4 | Same, extended | src/features/admin/Rules.test.tsx; e2e/admin.spec.ts |
| A5 | Same | src/features/admin/Data.test.tsx; e2e/admin.spec.ts |
| A6 | Same | src/features/admin/Cost.test.tsx; e2e/admin.spec.ts |
| A7 | Same | src/features/admin/Quality.test.tsx; e2e/admin.spec.ts |
| A9 | Same | src/App.test.tsx (a job seen from the Admin screen) |
