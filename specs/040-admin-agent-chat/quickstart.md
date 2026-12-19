# Quickstart: checking the agent chat on the React Admin screen

Everything here runs offline: no key, no model, nothing spent (spec FR-019). Commands from the repository root of the
worktree, in Git Bash on Windows (use `.venv/Scripts/python`) or a shell on Linux (`.venv/bin/python`).

## 1. Set up once

```bash
uv venv .venv --python 3.13                                        # CI's version; pyproject.toml allows 3.11 to 3.13
uv pip install --python .venv/Scripts/python.exe -e ".[dev]"
npm ci                                                             # the root's Playwright, which runs the React suite
PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install chromium       # its browser
npm --prefix web ci                                                # the React UI's packages
PLAYWRIGHT_SKIP_BROWSER_GC=1 npm --prefix web exec playwright install chromium   # the browser of web/e2e
```

The shell may hold `OPENROUTER_API_KEY` and `CARGOLINT_APP_PASSWORD`; every command below removes both first, so no
test can reach the model and the gate is off unless a test sets it.

## 2. The Python side

```bash
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD .venv/Scripts/python -m pytest -q
```

Expected: everything passes. In particular:

- `tests/ui/test_chat_page.py`: the Streamlit chat shows and starts what its snapshot holds, taken before the move
  (spec FR-002, SC-002);
- `tests/unit/test_agent_chat.py`, `tests/unit/test_conversation.py`: the moved rules and the conversation's parts;
- `tests/api/test_chat.py`: the three routes, the refusals, the conversation's entries, the slot (SC-004), the
  pointers and the adversarial messages (SC-005), the secrets, the response time (FR-011);
- `tests/web/test_chat_fixtures.py`: the chat's fixtures equal what the API answers today;
- the existing suite unchanged, but the source check of `tests/adversarial/test_fencing_coverage.py` (FR-021).

## 3. The React side

```bash
npm --prefix web run typecheck
npm --prefix web test                      # the component tests, the chat's among them
npm --prefix web run e2e                   # feature 039's browser suite, unchanged (PYTHON=.venv/Scripts/python on Windows)
```

The React suite, with the offline API and the built React UI in two other shells (tests/e2e-react/README.md):

```bash
env -u OPENROUTER_API_KEY -u CARGOLINT_APP_PASSWORD PYTHONDONTWRITEBYTECODE=1 .venv/Scripts/python -m tests.web.offline_api --port 8010
npm --prefix web run build && CI=true CARGOLINT_API_URL=http://127.0.0.1:8010 npm --prefix web run preview
TEST_DIR=tests/e2e-react npx playwright test
```

Expected: the 53 kept tests (kept test 41 with its corrected line) and the chat's tests in `agent-chat.spec.ts` pass.
Run each browser suite alone: anything run beside it makes tests fail on this machine.

## 4. A look by hand (optional, offline)

With the offline API and the built React UI running as above, open `http://127.0.0.1:4173/`, press "Load sample
invoice" and "Check all lines", then open `http://127.0.0.1:4173/admin` and choose "Ask the agent":

1. the sample check's record shows its label, the five counts, "Lines that need you", "Assistant notes" and the
   Sources, and no line card (only a typed check's record has cards);
2. "Why is line 2 in review?" and Enter: the question shows on the right, then the offline API's scripted answer with
   the Retrieval steps of line 2;
3. two descriptions on two lines (Shift+Enter between them) and "Send": the pointer to Check shipment, and no job;
4. "Go": the terms answer and the table; typing "parts" in the search narrows it;
5. "What I can and cannot do" opens the statement as on the Streamlit page.

Against the real API (`python -m api`), a question calls the configured model and spends credits, as the Streamlit
chat does; this feature runs no such step (answer 7A).
