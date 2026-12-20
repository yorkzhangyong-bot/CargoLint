# The React suite

The browser tests of CargoLint's React UI (feature 039) that the QA platform runs, heals and adds to (feature 038).
The root `playwright.config.ts` runs this folder when `TEST_DIR` is `tests/e2e-react`, and the Streamlit suite of
`tests/e2e-browser/` otherwise. The React callers, `.github/workflows/test-and-heal-react.yml` and
`generate-tests-react.yml`, start the app and set `TEST_DIR` to this folder. Read this page before you write or
change a test here.

## The app under test

The built React UI, served by `vite preview` on `http://127.0.0.1:4173`. It forwards every request under `/api/` to
the offline API, `python -m tests.web.offline_api --port 8010`, so the page talks to one origin. The offline API is
the real API (`api/`) on recorded answers. It runs behind a guard that removes the key and refuses every model call:
no key, no model, nothing spent by the app.

The tests open `BASE_URL` or `APP_URL`, else `http://127.0.0.1:4173`; the React callers set
`http://127.0.0.1:4173`. The helpers reach the offline API directly at `CARGOLINT_API_URL`, else
`http://127.0.0.1:8010`.

## The inputs that have recorded answers

- The sample invoice, through "Load sample invoice" and "Check all lines": 12 lines, 1 ready to accept, 7 to review
  and 4 that ask the shipper.
- The descriptions that the kept tests type: "Ceramic coffee mugs" and "Wooden chopsticks" in the goods box, the
  re-checks "Brake pads for bicycles, steel" and "Ceramic dinner plates", and the reply "steel bobbin cases for
  industrial sewing machines".
- Any other description comes out vague, with no code: that is the recorded client's answer when it has no
  recording.
- A question in the chat of the Admin screen ("Ask the agent", feature 040), whatever its words: the scripted
  answer `QUESTION_ANSWER` of `tests/web/offline_api.py`, "This is the offline API's scripted answer; no model was
  called.", with no tool call. Pasted descriptions and a pasted reply get a pointer to Check shipment in the chat,
  with no job.
- An uploaded file must be a packing list that the parser accepts. A row is the header only when at least two
  known column names match, such as `description` and `quantity`. A file with the one column `description` gives no
  line.

## The test routes and the helpers

The offline API has three test routes, on that app instance only: the product's API has none
(`tests/api/test_test_routes.py`). They sit behind the password like every path, and the helpers send it once a
test has set one.

| Route | What it does | Helper in `react-fixtures.ts` |
|---|---|---|
| `POST /__test__/gate`, `{"password": "…"}` or `{"password": null}` | sets or clears the demo password | `setGate(password)` |
| `POST /__test__/delay`, `{"step": s, "call": s}` | sets the delay in seconds before each step of the scripted agent and before each answer of the recorded client | `setDelay({ step, call })` |
| `GET /__test__/state` | says whether a key is in the environment and how many real clients were reached | none |

The other helpers:

- `sessionRef(page)` reads the tab's session reference from `sessionStorage`.
- `deleteSession(ref)` drops a session, as a restart of the API does.
- `checkSample(page)` checks the sample through the screen's own buttons and waits for the 12 lines.
- `checkLines(page, ...descriptions)` types descriptions into the goods box and presses "Check lines".
- `row(page, n)` is the row of line `n`; `openLine(page, n)` opens it in the panel.
- `test` adds two automatic fixtures: the request guard, which fails a test whose browser sent a request to another
  origin than the page's, and the cleanup of rule 3.

Every spec file imports `test` (and `expect`) from `react-fixtures.ts`, never from `@playwright/test`, so that both
fixtures run for its tests. The cleanup runs after every test, also after a failed assertion: it clears the password
first, while it still knows it, then resets the delay and drops the tab's session, so a failing test cannot affect the
next one.

## The rules

These hold for every test here, written by hand or by an agent. The platform's anti-cheat script checks an agent's
change on top, and `tests/unit/test_react_suite.py` pins rules 1 to 4. Rule 3 is pinned by the cleanup fixture:
automatic, its first statement after the test `await setGate(null);` (before the page is read), then the delay reset
and the session dropped; and by the import of `test` from `react-fixtures.ts` in every file Playwright runs as tests
(`*.spec.ts`, `*.test.ts` and their `.js`, `.tsx` and similar forms).

1. No focused test (`.only`) and no skipped test (`.skip`). `test.fixme` stands on a test only when a defect of the
   React UI blocks it, under a comment that names the issue: `// blocked by #<n>: <one sentence>`.
2. No fixed sleep (`waitForTimeout`, `setTimeout`), no wait above 60 000 ms, no `try` or `catch` around an
   assertion, no `test.describe.configure` and no `test.slow`. The test limit stays 30 s, so a wait above 30 s inside
   a test is cut by it; 60 s is the anti-cheat ceiling, not the allowance.
3. Every test leaves the offline API as it found it: the automatic cleanup fixture of `react-fixtures.ts` clears the
   password first, then resets the delay and drops the session, after every test, also after a failed assertion. So
   every spec file imports `test` from `react-fixtures.ts`, never from `@playwright/test`.
4. No assertion on a value that changes with the date or the machine, such as the day count of the knowledge base's
   freshness warning.
5. A request that the test waits for is awaited before the assertion on its result.
6. No test runs a second time to pass: the settings retry nothing, and rule 2 keeps a test file from asking for a
   retry of its own.

The suite runs in one worker, its tests in order. The offline API runs one agent turn, a check or a question of the
chat, at a time for all sessions, and its delay and its password are shared by every session.

A kept test that fails is handled by hand in one of three ways:

- its locator or its wait is corrected, when the element is there under another name or a moment later;
- its expectation is corrected, or the input it sends, when the expectation contradicts feature 039's spec or the
  API's contract. The clause it now follows is written in a comment at the corrected line. An input is corrected only
  where the test's purpose is not the refusal of that input;
- it is marked `test.fixme` under the comment of rule 1, when the React UI contradicts feature 039's spec. The issue
  names the test, the clause and what the screen shows.

A wait whose limit is itself the requirement the test asserts, such as the two seconds of feature 039's SC-007 in
kept test 4, counts as an expectation: its limit is never raised. No assertion is removed or weakened, except kept
test 4's exact count, which follows feature 039's SC-007's wording as "at least", by the author's answer of
2026-12-16, and no test is taken out. Kept test 41's line 695 asserts one "Ask the agent" button since feature 040,
where it asserted none (the author's answer 6b of 2026-12-19). `specs/038-qa-platform-react-ui/kept-tests.md` lists
the 53 kept tests with their outcome.

## Running the suite by hand

Three shells, from the project root, with the project's Python environment (`.venv`) and `npm --prefix web ci` done
([quickstart.md](../../specs/038-qa-platform-react-ui/quickstart.md) §3):

```bash
# 1: the offline API on 127.0.0.1:8010 (on Windows: .venv/Scripts/python)
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD PYTHONDONTWRITEBYTECODE=1 \
  .venv/bin/python -m tests.web.offline_api --port 8010

# 2: the built React UI on 127.0.0.1:4173
npm --prefix web run build
CI=true CARGOLINT_API_URL=http://127.0.0.1:8010 npm --prefix web run preview

# 3: the ready address, then the suite
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4173/api/health   # 200 only when both run
TEST_DIR=tests/e2e-react npx playwright test
```

Unset `BASE_URL` and `APP_URL` in the third shell unless they name the React UI. A run takes two to four minutes.
After a run that was stopped, look for a program still listening on 8010 or 4173 before the next start. After a run
that was stopped in the middle, restart the offline API before the next run: it may still hold the demo password.
