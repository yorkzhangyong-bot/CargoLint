# Contract: the two suites, the root Playwright setup and the React suite's rules

The feature PR's side of spec FR-030 to FR-036, FR-040 and FR-041. Facts and reasons are in
[research.md](../research.md) R-06, R-10, R-12 and R-13.

## 1. The root Playwright setup picks the suite by `TEST_DIR`

The platform runs `npx playwright test` from the repository root for every caller, and gives each run, and each test
run its agents start, the caller's test folder as `TEST_DIR` ([platform.md](platform.md) §3). The root
`playwright.config.ts` exports one of two settings:

| `TEST_DIR` | Suite | Settings |
|---|---|---|
| `tests/e2e-react` (a trailing slash is ignored) | the React suite | below, `react` |
| anything else, or not set | the Streamlit suite | today's settings, unchanged, `streamlit` |

```ts
import { defineConfig, devices } from '@playwright/test';

// Browser tests for the agentic QA platform (docs/qa-platform.md): two suites, one per screen, each with callers of
// its own. The platform runs `npx playwright test` from the repository root for every caller and gives each run, and
// each test run its agents start, the caller's test folder as TEST_DIR. This file picks the suite by it: the React
// UI's (tests/e2e-react) when TEST_DIR names that folder, the Streamlit pages' (tests/e2e-browser) otherwise, also
// when TEST_DIR is not set, as on a developer's machine. The address comes from BASE_URL or APP_URL in both.
const REACT_SUITE = 'tests/e2e-react';
const reactSuite = (process.env.TEST_DIR ?? '').replace(/\/+$/, '') === REACT_SUITE;
const address = process.env.BASE_URL || process.env.APP_URL;

// The Streamlit pages. The workflows start the app themselves; locally the webServer below starts it when nothing
// answers there yet.
const streamlitURL = address || 'http://localhost:8501';
const streamlit = defineConfig({
  testDir: 'tests/e2e-browser',
  globalSetup: './playwright.global-setup.ts', // waits for the app's first page load: the knowledge base
  // results/junit.xml is the report the platform reads (frameworks/playwright.json: report_glob results/*.xml)
  reporter: [['list'], ['junit', { outputFile: 'results/junit.xml' }]],
  use: { baseURL: streamlitURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `streamlit run app.py --server.headless true --server.port ${new URL(streamlitURL).port || '8501'}`,
    url: streamlitURL,
    reuseExistingServer: true, // the agentic-qa workflows start the app themselves
  },
});

// The React UI over the offline API (python -m tests.web.offline_api). The workflow starts both programs; on a
// developer's machine they are started by hand (docs/qa-platform.md). One worker: the offline API runs one check at a
// time for all sessions, and its test controls, the delay and the password, are shared. No global setup and no
// webServer: nothing here starts a program. No retry, with or without CI set: the report the platform reads shows
// a test that passed on a second try as a plain pass, so such a test must fail the run.
const react = defineConfig({
  testDir: REACT_SUITE,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['junit', { outputFile: 'results/junit.xml' }]],
  use: { baseURL: address || 'http://127.0.0.1:4173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

export default reactSuite ? react : streamlit;
```

- **The Streamlit settings are today's**: the same test folder, global setup, reporters, base address, project and
  web server; only the constant that holds the address has another name. `playwright.global-setup.ts`, the root
  `package.json` and its lock file do not change.
- **The React settings** have the same reporter line, since the platform reads `results/junit.xml`, and the same
  browser project. The default test time limit of 30 seconds stays.
- **No retry in the React suite, with or without `CI` set** (spec FR-031; the author's answer of 2026-12-15). The
  React settings say `retries: 0` themselves, and the file reads `TEST_DIR`, `BASE_URL` and `APP_URL` and never
  `CI`, so nothing in it can differ between the runner and a developer's machine. Playwright turns on no retry by
  itself when `CI` is set, and a pass on a second try would be a plain pass in the report the platform reads
  (research R-02). A `--retries` on the command line would still win over the settings; the platform's command has
  none.
- **What the unit test pins** (`tests/unit/test_qa_callers.py`, on the file's text, since the offline suite's job has
  no Node packages): the file reads `process.env.TEST_DIR` and compares it with `tests/e2e-react`; the default export
  is `reactSuite ? react : streamlit`; the `streamlit` block holds each of today's lines (the test folder, the global
  setup, the reporter line, the web server's command, `reuseExistingServer: true`); the `react` block holds
  `workers: 1`, `fullyParallel: false` and `retries: 0`, the same reporter line, and neither `globalSetup` nor
  `webServer`; and the whole file holds no `process.env.CI` and no other `retries`. Where the root packages are
  installed, the same test also asks Playwright itself: `npx playwright test --list` with
  `TEST_DIR=tests/e2e-react` lists tests of `tests/e2e-react` only, and without it tests of `tests/e2e-browser`
  only; and `npx playwright test --list --reporter=json` with `TEST_DIR=tests/e2e-react`, once with `CI=true` and
  once with `CI` empty, gives the same resolved settings both times: no retry in any project, one worker. That part
  is skipped where `node_modules/@playwright/test` is missing.
- **In CI** the evidence is the two runs themselves: the React run's report holds the React tests and no other, the
  Streamlit run's report the Streamlit tests and no other (spec SC-001, SC-003).

## 2. The React suite's folder

`tests/e2e-react/`, from the six files of the branch `auto-generate/49033728049`:

| On the kept branch | In the suite |
|---|---|
| `tests/e2e-browser/react-ui.spec.ts` | `tests/e2e-react/react-ui.spec.ts` |
| `tests/e2e-browser/react-fixtures.ts` | `tests/e2e-react/react-fixtures.ts` |
| `tests/e2e-browser/pages/react/AdminPage.ts` | `tests/e2e-react/pages/AdminPage.ts` |
| `tests/e2e-browser/pages/react/CheckShipmentPage.ts` | `tests/e2e-react/pages/CheckShipmentPage.ts` |
| `tests/e2e-browser/pages/react/GatePage.ts` | `tests/e2e-react/pages/GatePage.ts` |
| `tests/e2e-browser/pages/react/LineDetailPanel.ts` | `tests/e2e-react/pages/LineDetailPanel.ts` |
| none | `tests/e2e-react/README.md` |

What changes when they are taken over, before any test is corrected:

- the spec file's four imports of `./pages/react/…` become `./pages/…`;
- the spec file gets `const FEATURE = '039';` at its top, since its tests cite feature 039's requirements as bare
  ids (docs/qa-platform.md, "Traceability");
- the notes at the top of the spec file and the fixture file that describe the generation run ("none of these tests
  could be executed here", "the platform's root playwright.config.ts serves the Streamlit app") are replaced by what
  holds now: the suite runs against the offline API behind the built React UI, started by the React callers.

`README.md` is for a person and for an agent that reads the folder before it writes a test:

- the app under test is the React UI over the offline API: recorded answers, no key, no model;
- which inputs have recorded answers: the sample invoice through "Load sample invoice", and the descriptions the
  kept tests type; any other description comes out vague, with no code, and a file must be a packing list the parser
  accepts;
- the three test routes and the fixture's helpers for them, and that the fixture file's automatic cleanup clears the
  password first, then resets the delay and drops the session, after every test of every spec file, which therefore
  imports `test` from the fixture file;
- one worker, tests in order, no retry; no value that changes with the date (the freshness warning's day count) or
  the machine;
- how to run the suite by hand ([quickstart.md](../quickstart.md) §3).

## 3. The rules for the suite's tests

They hold for the kept tests after their check and for every later change by hand. An agent's change is checked by
the platform's anti-cheat script on top.

1. No focused test (`.only`) and no skipped test (`.skip`). `test.fixme` stands on a test only when a defect of the
   React UI blocks it, with a comment that names the issue, as `// blocked by #<n>: <one sentence>`.
2. No fixed sleep (`waitForTimeout`, `setTimeout`), no wait above 60 000 ms, no `try` or `catch` around an
   assertion, no `test.describe.configure` and no `test.slow`.
3. Every test leaves the offline API as it found it: an automatic fixture of `react-fixtures.ts` clears the password
   first, while the module still knows it, then resets the delay and drops the tab's session, after every test, also
   after a failed assertion; every spec file imports `test` from `react-fixtures.ts`, never from `@playwright/test`,
   so that the fixture runs for it (the author's answer of 2026-12-16, code review round 1 of the feature PR).
4. No assertion on a value that changes with the date or the machine.
5. A request the test waits for is awaited before the assertion on its result.
6. No test is run a second time to make it pass: the settings retry nothing (§1), and rule 2 keeps a test file from
   asking for a retry of its own.

**Handling a kept test that fails** (spec FR-033), one of three ways, by hand:

| Way | When | What is written down |
|---|---|---|
| The locator or the wait is corrected | the element is there under another name, or a moment later; not for a wait whose limit is itself the asserted requirement (below) | the old and the new locator or wait |
| The expectation is corrected, or the input the test sends | the expectation contradicts feature 039's spec or the API's contract; the input, only where the test's own purpose is not the refusal of that input | the clause it now follows, as a comment at the corrected line and in the feature PR's list |
| `test.fixme` with the issue's number | the React UI contradicts feature 039's spec | the issue, opened with the test's name, the clause and what the screen shows |

The input a test sends is corrected only where the test's own purpose is not the refusal of that input; a test that
is meant to check a refusal keeps its input (the author's answer of 2026-12-15). The purpose is read from the test's
own text: its title, its steps and what it asserts. Kept test 6 is the first case: it is about the replacement, so
its one-column file becomes a file the parser accepts (research R-10).

A wait whose limit is itself the requirement the test asserts counts as an expectation, not as a wait of the first
way. It changes only to follow its clause, cited at the line, and its limit is never raised because the element
comes a moment later. When the React UI is slower than the clause says, the test gets an issue and `test.fixme`,
the third way. Kept test 4 is the first case: the 2 000 ms of its `toHaveCount(finished, { timeout: 2_000 })` are
feature 039's SC-007 ("a finished step shows on screen within two seconds"), so they stay (research R-10).

No assertion is removed or weakened, and no test is taken out. `specs/038-qa-platform-react-ui/kept-tests.md` holds
one row for each of the 53 tests: its number and title, the outcome (unchanged, corrected, `test.fixme`), for each
corrected expectation and each corrected input the clause it follows, and for a marked test the issue. The titles
carry feature 039's ids in brackets, so each title stands in a code span there, and a clause of feature 039 is
written with its feature ("feature 039's FR-026"): the spec check would read a bare one as this feature's. The
feature PR's description takes its list from there.

**What the unit test pins** (`tests/unit/test_react_suite.py`, offline, with `FEATURE = "038"`, on the files' text):
the numbers of the 53 kept tests are all in the spec file; rules 1, 2 and 4 hold for every `.ts` file of the folder
(no `.only`, no `.skip`, `test.fixme` only under its issue comment, no fixed sleep, no time limit above 60 000 ms,
no `try` or `catch` within five lines of an assertion, no `test.slow`, no `test.describe.configure`, no day count
of the freshness warning); the fixture file's automatic cleanup clears the password first, then resets the delay
and drops the session, and every `*.spec.ts` of the folder imports `test` from the fixture file and not from
`@playwright/test`; and the traceability script scans the folder's `.ts` files and reads feature 039's ids from the
spec file (§4). Each rule is also run on a planted copy that breaks it.

**Ids of another feature.** A Python test file of this feature, marked `FEATURE = "038"`, holds no id of another
feature, in any spelling, comments included. With the marker the traceability script counts every `FR-###` and
`SC-###` of the file for feature 038, also one written with its feature, such as `039/FR-010`: `traced_ids` adds
every token of a marked file (checked on 2026-12-15 with a two-line file). Most of the ids the kept tests cite exist
in this spec too, so a literal of feature 039's would trace this feature's requirement of the same number by
accident, and could hide a missing line of `traceability.md`. Where a test needs feature 039's ids, as the check
that the script reads them from the spec file does, it computes them: from the bracketed ids of the spec file's
titles with a pattern, or from `specs/039-react-frontend/spec.md`. It never writes one out. This holds for
`tests/unit/test_react_suite.py`, `tests/unit/test_qa_callers.py` and `tests/api/test_test_routes.py`. The other
way round, the React suite's `.ts` files carry feature 039's marker, so a comment there names no requirement of this
feature.

## 4. The traceability check reads the folder

`scripts/check_traceability.py`: a constant for `tests/e2e-react` beside `PLAYWRIGHT_DIR`; `scanned_files` adds its
`*.ts` files, as it adds those of `tests/e2e-browser`; the module's description names the folder. Nothing else in
the script changes: `tests/` is among the code paths already.

The script's test comes first: one new function in `tests/unit/test_check_traceability.py`, with a made-up feature
label, as that file's samples must have. It writes a spec file and a fixture file under `tests/e2e-react/` of a
temporary folder, with a marker and a bare id, and a `README.md` beside them; the two `.ts` files are scanned, the
`README.md` is not, and the id is traced for the made-up feature. No existing function of that file changes.

`docs/qa-platform.md`, "Traceability", names the folder beside `tests/e2e-browser/**/*.ts`.

## 5. The guard on the test routes

One new file, `tests/api/test_test_routes.py`, offline, with `FEATURE = "038"`:

| Test | Proves |
|---|---|
| the product application has no test route | `api.app.create_app` on the harness's knowledge base: no path of the application starts with `/__test__` (every route, nested routers included); `POST /__test__/gate`, `POST /__test__/delay` and `GET /__test__/state` are each answered 404; `api/__main__.py` serves `api.app:create_app` (FR-040) |
| the API's package imports nothing from the tests | the parsed import scan of `tests/api/test_guardrails.py`, called for the one module `tests`, finds nothing under `api/` (FR-040) |
| the offline API has the three routes, behind the gate | `tests.web.offline_api.build_app`, in-process: each route answers; with a password set through `/__test__/gate`, each is answered 401 without the password and answers with it; the password is cleared and the environment restored afterwards (FR-041) |

`tests/web/test_offline_api.py` keeps proving that the routes work in the started process; it is not changed.
