# CLAUDE.md — CargoLint

CargoLint is a Streamlit + LangChain v1 + OpenRouter app for a Hamburg customs clerk: it flags vague or
stop-word packing-list descriptions, suggests top-3 HS-6 codes with confidence, reasoning and BTI
precedent, chooses the CN-8 under a decided HS-6 and completes the TARIC-10 by fixed rules from a local TARIC
snapshot, routes each line (auto-accept / human review / ask the shipper) and re-checks a line when the
shipper replies. It advises; the clerk decides. Nothing is ever sent to shippers or customs.

## Sources of truth

1. `.specify/memory/constitution.md` — binding principles (guardrails in code, untrusted input, grounded
   answers, hybrid retrieval, seven typed tools, native Streamlit UI, test-first). Read it before changing
   routing, tools, retrieval or the UI.
2. `specs/001-packing-list-check/` — spec, plan, data model, contracts (`contracts/ui.md`,
   `contracts/tools.md`), research decisions and tasks. The project is built with GitHub Spec Kit: new
   work goes through `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`.
3. `CargoLint_Project_Intro.md` and `CargoLint — MVP screens.html` — background, requirements and the
   design canvas.

The deleted `c:\ai\CargoLint1` project is unrelated; never refer to it.

## Commands

```bash
pip install -e ".[dev]"        # Python 3.11–3.13, .venv at the project root
python -m rag.loader --demo    # builds the local knowledge base (Chroma + BM25), about 10 minutes
python -m rag.loader           # full EBTI rulings index for precedent-driven retrieval, every chapter: about 124k rulings, about 2.5 hours, $0.5, 3.5 GB
python -m rag.loader --taric   # one-time TARIC snapshot (digits 9-10 and measures) from data/raw/taric/, about a minute, needs gpg
pytest -q                      # offline suite, no key needed; live tests are deselected by default
pytest -m live                 # OpenRouter smoke and budget tests: spends credits, run only when asked
streamlit run app.py           # http://localhost:8501
npm --prefix web ci            # the React UI's packages (feature 039), from web/package-lock.json
npm --prefix web run dev       # the React UI: http://127.0.0.1:5173, beside `python -m api` (http://127.0.0.1:8000)
npm --prefix web test          # the React UI's component tests (Vitest), offline
npm --prefix web run e2e       # build + Playwright against the offline API; on Windows set PYTHON=.venv/Scripts/python
TEST_DIR=tests/e2e-react npx playwright test  # the QA platform's React suite (feature 038): start the offline API and the preview first (tests/e2e-react/README.md)
```

The browser tests start the offline API, `python -m tests.web.offline_api`: the real API on recorded answers, behind a
guard that removes the key and refuses every model call, so they need no key and spend nothing.

## Project rules

- Guardrails live in code, never in prompts or the UI: routing, the auto-accept threshold, the
  flagged-line lock, HS-6 code-existence validation and Pydantic schema validation. Every route, count
  and code the UI shows is read from the line store, not reconstructed from model prose.
- Packing lists, OCR output, pasted text and shipper replies are untrusted data. They reach the model
  only inside delimited data blocks and are never used as instructions, file paths or tool hints.
- `OPENROUTER_API_KEY` is an OS environment variable. Never print, log or commit it. There is no `.env`.
- Native Streamlit only in `app.py` and `ui/`: no custom components, HTML or JavaScript. One exception (constitution
  1.10.0): `ui/theme.py` injects a single `<style>` block that only adjusts spacing, padding, margins, font sizes,
  widths and card heights; `tests/unit/test_native_ui.py` fails on CSS anywhere else. Theme changes go in
  `.streamlit/config.toml`.
- A React UI may run beside Streamlit (constitution 1.13.0; backlog item 33, stage 2; feature 039). It lives in `web/`
  only and reaches the app only through the API (`api/`): no route, gate, threshold, floor, lock or code check in
  `web/`; every route, count, code, lock reason and offered choice it shows is read from the API; untrusted text is
  rendered as text, never as markup. Streamlit stays the product until the switch-over (stage 3): do not change
  `app.py` or `ui/` for the React UI.
- Tests first for guardrail code; unit tests must run offline. Keep `pytest -q` green after every change.
- Commit and push only when asked.
- Dev loop: the running Streamlit server does not reload edits to `ui/*.py`; restart it before verifying
  in the browser. Most files use LF line endings. Among the source files only `tools/parse_packing_list.py` uses
  CRLF; so do `tests/integration/test_classify_hs6.py`, `.streamlit/config.toml`, the recorded outputs
  `tests/fixtures/recorded/ExtractOut.json`, `JudgementOut.json` and `RankOut.json`, `tests/eval/retrieval_results.json`,
  six data files (`data/bti_demo.jsonl`, `data/nomenclature_2026.jsonl`, `data/rules/ics2_stop_words.json`,
  `data/rules/ics2_unacceptable_terms.json`, `data/samples/retrieval_language_test_20_1.csv`,
  `data/samples/sample_invoice_ningbo.csv`), five Spec Kit JSON files under `.specify/` and
  `specs/001-packing-list-check/contracts/ui.md` and `research.md`; `tests/fixtures/sample_packing_list.csv` mixes CRLF
  and LF (working tree checked byte by byte on 2026-10-27). The repository itself stores LF, and `git checkout` or
  `git merge` writes LF to every file it touches (`.gitattributes`: `* text=auto eol=lf`), so a working copy can
  change; check a file's line endings before editing it and keep them.

## Working guidelines

Adapted from [andrej-karpathy-skills/CLAUDE.md](https://github.com/multica-ai/andrej-karpathy-skills/blob/main/CLAUDE.md):
behavioral guidelines to reduce common LLM coding mistakes.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
