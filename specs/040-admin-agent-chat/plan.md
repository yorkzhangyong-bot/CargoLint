# Implementation Plan: The Agent Chat on the React Admin Screen

**Branch**: `040-admin-agent-chat` | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/040-admin-agent-chat/spec.md`, with the author's answers of 2026-12-19 (1A
questions only, 2A the conversation as today, 3A the line the question names, 4a A refused while the session's job runs,
4b A waiting for another session's turn, 5 all items yes with 5e A and 5h A, 6 all A, 7A no live test, 8a A and 8b A,
the backlog line for 1A's gap, and 9A, a message that gets a pointer stored like today's pastes). The facts behind each
decision are in [research.md](research.md); the moved functions, the conversation's entries and the chat's answer in
[data-model.md](data-model.md); the endpoints in [contracts/api-chat.md](contracts/api-chat.md); the React chat's
elements and copy in [contracts/ui.md](contracts/ui.md). The two pre-existing observations of the planning are issues
#48 and #49, outside this feature ("Known issues").

## Summary

The Streamlit Admin chat becomes available to any client of the API, and the React Admin screen gets it as its fifth
section. Two parts, in order, as the requirement asks.

- **Part 1, the rules.** The chat's rules and texts that the API needs move out of the Streamlit modules into two
  Streamlit-free modules (research R-01): `agent/chat.py` for the rules (the sorting of a message, the history a
  question carries, and the new rule of answer 3A, the line a question names) and `ui/conversation.py` for the
  conversation (its entries and records, which parts a record shows and when, the welcome, the quick action, the
  statement, the terms rows, the line cards, the sources, the retrieval steps, the progress of a running job, the
  pointers). `ui/chat.py`, `ui/runner.py`, `ui/replies.py` and `ui/upload.py` keep their names and call the moved
  functions; what the API does not need (the pasted-lines and reply paths, the hint, the Streamlit-only texts) stays
  where it is. A characterization test of the Streamlit chat, written and passing on the unchanged code first, pins
  what the page shows and starts (spec FR-002, answer 8a).
- **Part 1, the endpoints.** Three routes in `api/routes/chat.py` (`GET /session/chat`, `POST /session/chat/message`,
  `POST /session/chat/terms`), a conversation in each API session, entries added at the moments the page adds them
  (the check starts, the reply route, the finishing step), and the process-wide slot of feature 035 held by a question
  as by a check (research R-05). The API's plumbing grows by the conversation list, the slot's two-kind test and one
  label; the dispatch of a message is `ui/conversation.py: take_message`, which the route only maps; no rule enters
  `api/`.
- **Part 2, the React chat.** "Ask the agent" in the Admin side list of `web/`: a card in the design reference's
  layout that shows the API's chat answer as it comes, sends the input's text, polls while the session's slot is
  taken, and holds no rule (research R-09). Its component tests run on fixtures the real API wrote, from a generator of
  their own (answer 6d); the React suite gains a spec file of this feature against the offline API, whose scripted
  agent answers a question with a fixed text (answer 6e).
- **Tests first, nothing paid**: unit tests for the moved functions, API tests for every route and refusal, component
  tests for every part, browser tests in `tests/e2e-react/`; no live test (answer 7A).
- **Housekeeping**: the five allowed test changes, each before the code that needs it; feature 035's contract, the
  README, backlog items 40 and 33 (with the gap of answer 1A) and the new item 44, the React suite's README.

## Technical Context

**Language/Version**: Python 3.11–3.13 for `agent/`, `ui/`, `api/` and the tests; TypeScript 6.0.3 on Node 24.15.0
for `web/` (feature 039's toolchain, unchanged).

**Primary Dependencies**: the existing ones only: FastAPI 0.167.0 and Pydantic for the routes, LangChain v1 for the
agent turn that already answers the Streamlit chat's questions, React 19.3.1 with TanStack Query 5.108.7 and Tailwind
CSS 4.3.5 in `web/`. No package is added on either side.

**Storage**: none new. The conversation lives in the API session's memory, as the Streamlit chat lives in
`st.session_state`; it dies with the session (feature 035's FR-001).

**Testing**: pytest offline (`pytest -q`; `tests/unit/`, `tests/integration/`, `tests/ui/`, `tests/api/`,
`tests/web/`, `tests/adversarial/`); Vitest with jsdom for the components (`npm --prefix web test`); Playwright for the
React suite against the offline API (`TEST_DIR=tests/e2e-react npx playwright test`, tests/e2e-react/README.md) and
feature 039's own browser suite (`npm --prefix web run e2e`), which this feature does not extend. No live test.

**Target Platform**: the author's machine (Windows) and the CI runner (Ubuntu); a desktop Chromium in the browser
tests; the API on 127.0.0.1:8000.

**Project Type**: the existing project: the Python app with its API package, and `web/`.

**Performance Goals**: every chat request returns within 1 s on the sample, offline, with no model call (spec FR-011,
measured as feature 035's response-time test measures); the React chat reads a running job at most once a second,
shows a running check's finished step within two seconds and the result of an action that needs no model within one
second (FR-014, SC-003).

**Constraints**: no rule in `api/` or `web/` (FR-009, FR-015); a message the sorting rule takes for descriptions or for
a reply never becomes the agent's request or history (FR-010); the Streamlit page unchanged, proven by the
characterization test (FR-002); existing tests unchanged but the allowed five (FR-018); no paid run (FR-019); LF line
endings and UTF-8 without a byte-order mark for every new file, and every edited file's own line endings kept (all files
this plan touches are LF, checked with `git ls-files --eol` on 2026-12-19); nothing written under `C:\ai\CargoLint`.

**Scale/Scope**: two new Python modules (`agent/chat.py`, `ui/conversation.py`, about 330 lines together) and four
page modules delegating to them; one route module, five schema models, two session changes and one texts change in
`api/`; one React section of about eight components, its types, one read and two writes; one fixture generator with
its test; one characterization test with its snapshot; six new Python test files, about twelve new component and
client test files and one new React suite spec file; five test changes allowed by the author; four documents.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Checked against constitution 1.13.0.

| Principle | Check | Status |
|---|---|---|
| I. Guardrails live in code | No route, gate, threshold, floor, lock or code check is added or moved; the question's turn is today's `agent.run_turn`, whose tools and routing are unchanged, and every count, badge and code the chat shows is read from the store at read time, as the page reads it. The sorting of a message stays a rule in code (`agent/chat.py`); `api/` and `web/` hold none of the chat's rules (FR-009, FR-015), checked by feature 035's parsed import scan and by component tests fed answers that contradict the usual rules (SC-006). | Pass |
| II. Untrusted input | A message the sorting rule takes for descriptions or for a reply never reaches the agent: no job starts, and the conversation keeps it so that no later question's history carries its text (FR-005, FR-010; stored as today's pastes are, answer 9A). A pasted text the rule takes for a question is the clerk's request, as on the page today, capped at 1,500 characters (spec, Assumptions). The clerk's question reaches the agent as today's request does, capped by the named constant `MAX_QUESTION_CHARS` (answer 5h). Every text the chat returns is a JSON string; the React chat renders it as text (feature 039's static test forbids markup sinks in `web/src`); the scrub middleware covers the new routes; adversarial messages run through the API (SC-005). | Pass |
| III. Grounded, cited | The Sources and Retrieval steps a record shows are the stored ones of that line, retrieved in its run, as on the page; the line cards carry the confidence with "Confidence is a model estimate, not a calibrated probability." (`ui/view.py: ESTIMATE`); the "What I can and cannot do" statement is the page's, one copy, served to both UIs. | Pass |
| IV. Hybrid retrieval | Untouched. | Pass |
| V. Typed tools | No tool added or changed. A question is the existing agent turn; the reply path of the React UI stays feature 035's plain function. | Pass |
| VI. A UI that shows its work | `app.py` and the existing files of `ui/` change only to call the moved functions (the new `ui/conversation.py` and the functions the page never calls are allowed), and the native-UI test keeps its scope and passes; the React chat lives in `web/` and reaches the app only through `api/`; with it the React UI offers the inventory's "Ask the agent": the chat, with the Sources, Retrieval steps and Assistant notes of each check, and the "What I can and cannot do" statement. As constitution 1.13.0 asks, the spec records each element the React chat places or words differently and each one it does not offer (Assumptions), and the parity table below gives the place of every element of the Streamlit chat. | Pass |
| VII. Test-first | Tests first for every moved function (seen failing where a function is new, passing by design where it pins the page's behaviour), for the new selected-line rule, for the API's routes, the slot and the refusals, for each React part; the characterization test committed and passing before anything moves; the five allowed test changes each before the code that needs them. All offline; no live step (answer 7A). | Pass |
| Architecture | Dependencies keep their direction: `web` → HTTP → `api` → `ui` (`conversation`, `jobs`, `view`: Streamlit-free) → `agent` (`chat`) → `tools` → `rag`. `agent/chat.py` imports `tools.apply_shipper_reply` and nothing from `ui/`; `ui/conversation.py` imports `agent`, `ui.jobs` and `ui.view`. The UI calls no model directly; the question's model calls go through the one client factory inside the job. | Pass |
| Technology stack | No package added; feature 035's and 039's Complexity Tracking entries cover FastAPI and the React toolchain. | Pass |
| Out of scope for the MVP | The conversation is memory in the API process, as the Streamlit chat is memory in the session; no account, nothing sent to a shipper or customs. | Pass |

**Post-design re-check** (after Phase 1: data-model.md, contracts/, quickstart.md): unchanged. The design adds two
Streamlit-free modules, one API route module, one session field, one cap constant, one React section and its tests;
no tool, prompt, routing input or setting.

## Part 1: the move (first, in its own commits)

Each row: tests first (the moved function's own unit test, and the characterization test of FR-002, which is written
and committed before any row starts); the Streamlit module then calls the moved function; the named page tests pass
unchanged; the whole suite passes unchanged at the end of the part, before any route of `api/routes/chat.py` exists.
Nothing under `agent/` imports `ui`.

| What the API needs | Today | Moves to | The Streamlit module then | Tests that pin it (pass unchanged) |
|---|---|---|---|---|
| The sorting of a message | `ui/chat.py: classify_message`, `ADD_LINES_RE` | `agent/chat.py: classify_message(text, store)`, `ADD_LINES_RE` | `ui/chat.py` imports both names from `agent.chat` and keeps them | `tests/unit/test_message_classification.py` (imports them from `ui.chat`) |
| The history a question carries | `ui/chat.py: _start`'s list comprehension over the last six entries | `agent/chat.py: history_of(entries)` | `_start` calls it | `tests/adversarial/test_fencing_coverage.py` lines 80-83, changed first (answer 6c, spec FR-021); the characterization test |
| The line a question names (new, answer 3A) | nothing | `agent/chat.py: selected_line_of(text, store)` over `tools.apply_shipper_reply.parse_line_ref` | nothing: the Streamlit chat keeps the main page's selection | its own unit test, seen failing first |
| The question's entry and job | `ui/chat.py: handle_message`'s question branch and `_start` | `ui/conversation.py: question_entry(text, hint=None)`, `question_job(text, entries, selected_line_no)` | the question branch appends `question_entry(text, hint=_not_applied_hint(...))` and starts `jobs.start(question_job(...))` through the module | the characterization test |
| The clerk's entry for a check; the emptying on a file check | `ui/runner.py: start_check`'s two entries; `ui/upload.py: begin`'s `st.session_state["chat"] = []` | `ui/conversation.py: check_entry(job, file_name=None, raw="")`, `open_file_check(entries, job, file_name)` (empties the list in place, then appends) | `start_check` calls them; `begin` no longer empties the chat itself | `tests/ui/test_main_page.py` `test_load_the_sample_then_check_all_lines` (the chat seeded with "old" holds only the check's entry afterwards), the re-check test at lines 925-944 (`record["label"]`, `source_lines`, `trace_from`) |
| The clerk's entries for a reply | `ui/replies.py: handle`'s "[Shipper reply pasted for line {n}]" and "[Shipper reply pasted]" | `ui/conversation.py: reply_entry(line_no, text)`, `reply_pasted_entry(text)` | `handle` appends them; `WHICH_LINE` and the line's resolution stay | `tests/adversarial/test_fencing_coverage.py` `test_reply_hook_passes_a_reference_not_the_text` |
| The record of a finished job | `ui/runner.py: _chat_record` | `ui/conversation.py: record_of(job, store, elapsed=None)`, which also keeps the job's finished steps as plain items for the API | `finish` calls it | the re-check test above; the characterization test |
| The quick action and its answer, the terms rows | `ui/chat.py: QUICK_ACTIONS`, the button label "Go", `render`'s quick-action branch, `terms_table` | `ui/conversation.py: QUICK_ACTIONS` (with the button's label), `terms_entries(kb)`, `terms_answer(kb)`, `terms_rows(kb)` | `render` appends `terms_entries(kb)`; `terms_table(kb)` becomes `pd.DataFrame(terms_rows(kb))` | `tests/ui/test_admin_page.py` `test_ask_the_agent` |
| The welcome and the statement | `ui/chat.py: _welcome`'s texts | `ui/conversation.py: WELCOME`, `WELCOME_LINES`, `STATEMENT_TITLE`, `STATEMENT` (emphasis kept as segments, research R-03), `compact_welcome(store)`, `as_markdown(segments)` | `_welcome` renders them | `test_ask_the_agent` (the statement's "draft the email to the shipper (you copy and send it)") |
| Which parts a record shows, and how | `ui/chat.py: _render_message`, `_render_counts`, `_needs_action_list`, `_render_line_cards`, `_render_sources`, `_render_trace`, `FLAG_BADGE`, `ROUTE_BADGE`, `ROUTE_LABEL`, `SOURCE_GROUP` | `ui/conversation.py: latest_assistant(entries)`, `parts_of(entry, store, kb, latest)`, `COUNTS`, `needs_you(store)`, `line_cards(store, line_nos)`, `source_groups(store, line_nos)`, `retrieval_steps(store, line_no)`, the badges' words and colours, `ROUTE_LABEL`, `SOURCE_GROUP` | the renderers draw the parts; the Streamlit badge markup is composed from the moved words and colours | `tests/ui/test_admin_page.py` `test_feature_014a_the_retrieval_steps_list_the_customs_wording`; the characterization test |
| The dispatch of a message sent through the API (new) | nothing: the page's own `handle_message` stays | `ui/conversation.py: take_message(entries, text, store)`: the sorting, the cap of a question with `QUESTION_TOO_LONG`, the question's entry and job, or the pointer entries | nothing: only the API calls it | its own unit test, seen failing first |
| The progress of a running job in the chat | `ui/chat.py: _live_turn`'s choices (no progress for the steps after a decision or a re-check; "{done} / {n} lines classified" for a check) | `ui/conversation.py: progress_of(job, store)` | `_live_turn` renders it | the characterization test |

**What stays**: `ui/chat.py`'s pasted-lines path (`_zh`, `_en`, `_qty`, `_split`, the 50-line refusal), the hint
(`_not_applied_hint`, `NOT_APPLIED_HINT`), the placeholders, `_turns` and the newest-first order, `_ensure_shipment`,
the Streamlit badge markup; `ui/replies.py: handle`'s resolution of the line and `WHICH_LINE`. The API needs none of
them (answers 1A, 5c, 5d).

**The characterization test** (spec FR-002, answer 8a; research R-12): `tests/ui/test_chat_page.py` with its snapshot
`tests/ui/chat_page_snapshot.json`, both written on the unchanged code and committed before the first row above. Part
one renders the Admin page's "Ask the agent" on the checked sample with a conversation that holds a file check, a typed
check of three lines, a re-check, a reply turn, a question with its hint, a failed job, the terms answer and a record of
the `reply_line` kind, and records what the page shows: every Markdown text, caption, error, status label and its
steps, expander label and content, metric label, value and help, the table's columns and row count, button labels and
states, and the input's placeholder and state, seconds normalized. Part two sends a question, two pasted descriptions,
a reply naming its line and a 51-line paste through the chat input and presses "Go", with `harness.JobRecorder`, and
records the jobs started (kind, message, history, selected line, reply reference, label prefix, note, new lines), the
lines added and the entries added; then a running question's and a running check's live status. The test compares
both parts with the snapshot. It passes unchanged after every row.

## Part 1: the endpoints

**The conversation in a session** (`api/sessions.py`; data-model.md §3): `Session.conversation: list[dict]`, the
page's entry format, in the session's memory. Entries are added through the moved functions at the moments the page
adds them (research R-04):

| Moment | Where in `api/` | The moved function |
|---|---|---|
| A typed check starts (at once or from the queue) | `Registry._start_check`, after a `("check", texts)` entry started | `conversation.typed_check_entry(job, texts)`, which joins the descriptions, one per line, and calls `check_entry` |
| A file or sample check is asked for and its shipment opens | `api/routes/checks.py: _check_file_bytes`, after `register_file` | `conversation.open_file_check(session.conversation, job, file_name)` |
| A reply is sent from Check shipment | `api/routes/lines.py: reply`, after `register_reply` | `conversation.reply_entry(line_no, text)` |
| A question is asked | `api/routes/chat.py: send` | `conversation.take_message(…)`, through `question_entry(text)` |
| A message gets a pointer | `api/routes/chat.py: send` | `conversation.take_message(…)`, through `pointer_entries(kind, text)` (answer 9A) |
| The quick action | `api/routes/chat.py: terms` | `conversation.terms_entries(kb)` |
| A job ends (the finishing step on the next request) | `Registry.finish_if_done`, after `fail_pending`, before `start_next` | `conversation.record_of(job, store, elapsed=elapsed_of(job))` |

**The process-wide slot** (research R-05; data-model.md §4): a question job is an agent turn, so the registry's test
for an entry that needs the slot covers a prepared job of kind `question` as it covers a check; a question that must
wait sits at the head of its session's queue as `("job", job)`, labelled `"Queued: question, waiting for another
session's turn"` (`api/sessions.py: QUEUED_QUESTION`, answer 5g); the check's label stays. The claim, the hand-over,
the lock order and the deletes are feature 035's, unchanged; only the failure branch of a start builds its failed job
from the entry's kind, so a question's failed start reads "That did not finish: {error}" and finalizes no check; such a
question gets no record in the conversation, and its error shows on Check shipment only (accepted for a thread that
cannot start).

**Endpoint map** (contracts/api-chat.md):

| Method and path | Purpose | Wraps (file: function) | Job |
|---|---|---|---|
| `GET /session/chat` | the chat: welcome, quick action, statement, conversation, progress, whether a message can be sent | `ui/conversation.py: compact_welcome`, `WELCOME`, `WELCOME_ASK`, `QUICK_ACTIONS`, `STATEMENT_TITLE`, `STATEMENT`, `latest_assistant`, `parts_of`, `progress_of`; `ui/view.py: WAIT`; `api/sessions.py: Registry.job_label` for a question that waits | none |
| `POST /session/chat/message` | send a message | `ui/view.py: WAIT` for the session's slot; then `ui/conversation.py: take_message(entries, text, store)` (over `agent/chat.py: classify_message`, `selected_line_of`, `agent/config.py: MAX_QUESTION_CHARS` and the entries), whose answer the route maps | `question` through `Registry.start_or_queue(session, ("job", job))`, which claims the process-wide slot or waits |
| `POST /session/chat/terms` | the quick action | `ui/conversation.py: terms_entries`; `ui/view.py: WAIT` | none |
| `GET /session/jobs/{jid}` (feature 035) | a question's job | unchanged: `kind` `question`, the label of `ui.jobs.running_label` and `finish_label`, `text` the answer, `error` `jobs.error_text` ("That did not finish: …") | none |

**What the API carries of its own** (plumbing only): the conversation list and the calls at the moments above; the
slot test's second kind; the request model of a message (a string that is not only white space, else FastAPI's own
422); the session's slot checked before `take_message`; the mapping between the moved parts and the response models;
and one text the author approved: `"Queued: question, waiting for another session's turn"`. The cap's text "a question
is at most 1500 characters" (`QUESTION_TOO_LONG`, built from `MAX_QUESTION_CHARS`, as the reply's text is built from
`MAX_REPLY_CHARS`), the pointer texts, the welcome "Ask about any line." and every other chat text live in
`ui/conversation.py`, one copy each, beside the rule that uses them.

## Part 2: the React chat

**Where**: `web/src/features/admin/chat/` (data-model.md §6; contracts/ui.md): `AgentChat.tsx` (the card: welcome,
quick action, statement, conversation, progress, input), `QuickAction.tsx` (the quick-action row and its "Go"),
`ChatProgress.tsx` (the progress bubble, its steps and its bar), `StepsList.tsx` (the rows of finished steps, shared by
the progress and a record), `ChatEntry.tsx` (a clerk's bubble or an agent's bubble), `RecordParts.tsx` (steps, counts,
"Lines that need you", notes, error), `LineCards.tsx`, `SourcesList.tsx`, `RetrievalSteps.tsx`, `TermsTable.tsx`,
`ChatInput.tsx`, `Segments.tsx`; `AdminScreen.tsx` shows it as the fifth
section; `web/src/lib/copy.ts` gains the section's name and the design reference's copy ("Message the agent", "Ask
about a line…", "Send"); `web/src/api/types.ts` the chat's types; `queries.ts` `useChat`; `mutations.ts`
`useSendMessage` and `useTermsAction`.

**Reads and writes** (research R-09):

| Element | Endpoint | When |
|---|---|---|
| The whole chat | `GET /api/session/chat` | when the section opens; every second while the answer says no message can be sent (the session's slot is taken); once more after a send or the quick action settles, answered or failed. Its `progress` shows a running check, reply or question, or a question that waits for another session's turn; a check that waits for another session shows on Check shipment only, and the chat shows the input's reason |
| "Send" (or Enter) | `POST /api/session/chat/message` with the input's text | the input empties on a 200 or 202; a refusal's `detail` shows under the input, which keeps its text |
| "Go" | `POST /api/session/chat/terms` | as the API answers |
| A question's job | through the chat's `progress` while it runs or waits; the job is tracked as feature 039 tracks every 202, so a failed one's error alert shows as any job's does | |

**What the front end computes** (spec FR-015): which section and which folded part is open, the input's text, the
terms table's narrowing as the operator types, the poll's on and off from the answer's `can_send`, and the order of the
entries as the API returns them (oldest first). Nothing else: the welcome's form, the texts, the parts and whether they
are folded are the answer's.

## Parity table (spec SC-008)

| # | The Streamlit chat | The React chat | Same, new or not offered |
|---|---|---|---|
| 1 | "Ask the agent", fifth section of the Admin switch | fifth entry of the Admin side list | same |
| 2 | The welcome with no line (full sentence, route words bold) | the card's top, the same text, the route words bold | same |
| 3 | The caption once the shipment has lines | "Ask about any line." | new (answer 5b) |
| 4 | "Which terms does customs reject?" with its hint and "Go" | the same, under the welcome | same |
| 5 | "What I can and cannot do", folded | the same, folded | same |
| 6 | The input under the welcome; its two placeholders | the input at the card's foot, "Message the agent", "Ask about a line…", "Send"; Enter sends, Shift+Enter breaks the line, Enter during an IME composition sends nothing | new (answers 5a, 5c) |
| 7 | The input and "Go" disabled while a job runs | disabled with "Wait for the running check" | new reason shown (answer 5f) |
| 8 | A question: an agent turn with history and the main page's selected line | an agent turn with history and the line the question names | new selection (answer 3A) |
| 9 | Pasted descriptions added and checked | the pointer to Check shipment; the goods box there takes them | not offered in the chat (answer 1A) |
| 10 | A shipper's reply applied to its line by an agent turn; "Which line is this reply for? …" | the pointer to Check shipment; the reply box there takes it, on lines that ask the shipper only | not offered in the chat (answer 1A); the gap for other lines goes to stage 3 |
| 11 | The 50-line refusal | none (a paste gets the pointer) | not offered |
| 12 | The hint under a question | none | not offered (answer 5d) |
| 13 | The conversation, newest turn first | oldest entry first | new order (answer 5a) |
| 14 | The clerk's entries with the file's name or the pasted text under them | the same | same |
| 15 | A record's label and steps, folded | the same | same |
| 16 | The five counts and "Lines that need you" on the latest record | five figure cards and the list | same (cards instead of metrics) |
| 17 | The line cards of a typed check (a file or sample check has none): open on the latest record, the last assistant entry of any kind, else under "Line results · n" | the same, badges in the React chips' colours | same |
| 18 | "Assistant notes", folded; the agent's text | the same; plain text with its line breaks | same (plain text, constitution 1.13.0) |
| 19 | Sources, grouped, folded | the same | same |
| 20 | Retrieval steps of a line, folded | the same | same |
| 21 | "I could not finish this: …" in an error box | a destructive box | same |
| 22 | The terms answer and its searchable table | the same, with a search field | same |
| 23 | A running check's, reply's or question's progress, with "k / n lines classified" | at the end of the conversation | same (another place, answer 5a) |
| 24 | none | a question that waits for another session's turn shows its label there | new (answers 4b, 5g) |
| 25 | none (the newest turn is on top, under the input) | the conversation scrolls to its end after the operator's own send or quick action, and never on its own (the answer to the operator's own question arrives on its own: the view stays where the send left it) | new (the author's yes to finding 10 of the spec review, 2026-12-19) |

## Tests

**New** (each first, before its code; research R-12 to R-16):

- `tests/ui/test_chat_page.py` and `tests/ui/chat_page_snapshot.json`: the characterization test (above).
- `tests/unit/test_agent_chat.py`: `classify_message` (the existing cases still hold through `agent.chat`),
  `history_of`, `selected_line_of` (one named line, the same line twice, none, several different lines, a line the
  shipment does not hold, a deleted line, "第3行").
- `tests/unit/test_conversation.py`: every function of `ui/conversation.py`: the entries, `record_of` with the plain
  steps and the passed time, `parts_of` for each entry kind and the `latest` rule, the counts, the needs-you list (more
  than 12 lines, none), the line cards (a flag, a failed line, no candidate, a history-only candidate, a precedent),
  the sources (more than 40 in a group), the retrieval steps (expansion, filter, history and precedent chunks, the
  customs wording), the progress (none for the steps after a decision and a re-check), the welcome's choice, the
  segments and `as_markdown` (equal to today's strings), the terms, the pointers and `pointer_entries`, and
  `take_message` (a question with its job, a question over the cap, descriptions, a reply).
- `tests/api/test_chat.py`: every route with its happy path and refusals (409 while the slot is taken, 400 for a
  question over 1,500 characters, 422 for an empty message, 404 for an unknown session); the conversation's entries
  after a typed check, a file check (emptied first), a sample check, a re-check, a reply from Check shipment, a
  question and the quick action; the records after the finishing step; the question's job (kind, message, history with
  the question's own entry, selected line); the pointers with no job and no model call; the process-wide slot (a
  question waits behind another session's check with its label, starts after it, and never runs beside it: SC-004);
  the secrets (a failed question whose error quotes both secrets, scrubbed in the chat and the job); the response time
  (1 s, no model call); adversarial messages (an injection question leaves every route unchanged; a pasted reply that
  the sorting rule takes for a reply and that holds an instruction gets the pointer, and a later question's history
  never carries its text: SC-005); a question whose start fails.
- `tests/web/test_offline_question.py`: the offline API's scripted agent answers a question turn with its fixed text
  and no tool call, and keeps its two check scripts.
- `tests/web/chat_fixtures.py` and `tests/web/test_chat_fixtures.py`: the chat's fixtures under
  `web/src/test/fixtures/chat/`, written by the real API (answer 6d; research R-10), kept current like feature 039's.
- `web/src/api/chatTypes.test.ts` (every chat fixture assigned to its wire type) and `web/src/api/chatQueries.test.tsx`
  (the poll on and off with `can_send`, a 202's job tracked, the reads after a refusal and a failure).
- `web/src/features/admin/chat/*.test.tsx` (`AgentChat`, `ChatProgress`, `QuickAction`, `ChatInput`, `Segments`,
  `RecordParts`, `LineCards`, `SourcesList`, `RetrievalSteps`, `TermsTable`): each part on the fixtures (the welcome
  both ways, the quick action, the statement, each entry kind, the latest rule, the counts, the needs-you list, the
  line cards of a typed check, the sources, the retrieval steps, the terms table and its search, the error, the
  progress with "k / n lines classified" and the waiting label, the input disabled with the reason, a refusal kept at
  the input, Enter, Shift+Enter and Enter during an IME composition); answers that
  contradict the usual rules (a message allowed while a job runs, a record folded although it is the latest); hostile
  text in every text field; the keyboard.
- `tests/e2e-react/agent-chat.spec.ts` (`export const FEATURE = "040"`, `test` and `expect` from
  `./react-fixtures`): the section; a question on the checked sample with its scripted answer and the Retrieval steps
  of the named line; the sample check's record without cards and a typed check's record with its cards; the input,
  "Send" and "Go" disabled with the reason while a check runs (`setDelay`); the two pointers; the question over 1,500
  characters; "Go" with the search; a reply applied on Check shipment shown in the chat; a running question on Check
  shipment's progress row; hostile text; the limits of SC-003 as explicit timeouts (`{ timeout: 2_000 }` for a check's
  finished step, `{ timeout: 1_000 }` for an action that needs no model); and, last, the offline API's
  `GET /__test__/state` with no key and no real client call (SC-007). The suite's rules (README) hold: no fixed sleep, no
  wait above 60 s, no `try` around an assertion.

**Existing tests that change** (the author's answer 6, 2026-12-19), each before the code that needs it:

| File, lines | Today | The change | Before |
|---|---|---|---|
| `web/src/features/admin/AdminScreen.test.tsx` 2, 20, 32, 35 | the comment and the test's name say four sections and no chat; line 32 pins `["Rules", "Data", "Cost", "Quality"]`; line 35 asserts no "Ask the agent" | the list gains "Ask the agent"; line 35 asserts that the side list offers it and that the chat shows only once it is chosen; the comment and the name follow; the test cites `040/FR-012` | `AdminScreen.tsx`'s fifth section |
| `tests/e2e-react/react-ui.spec.ts` 695 (kept test 41) | `toHaveCount(0)` for an "Ask the agent" button | `toHaveCount(1)`, with the comment `// 040/FR-012: the side list offers "Ask the agent" (the author's answer 6b of 2026-12-19)`; no assertion removed; the suite's README names the change beside its rule on assertions | the fifth section |
| `tests/adversarial/test_fencing_coverage.py` 80-83 | `ui/chat.py`'s source holds `"raw": text` and the history line | the history line is read in `agent/chat.py`, and `ui/chat.py` must call `history_of(`; the `"raw": text` assertion stays on `ui/chat.py` (spec FR-021) | the move of `history_of` |
| `tests/web/offline_api.py` (no assertion) | every turn without a file runs the five check steps | a turn whose request names no file and no pending line is a question, answered with `QUESTION_ANSWER` and no tool call | the React suite's chat tests |
| `tests/e2e-react/pages/AdminPage.ts`, `tests/e2e-react/README.md` (no assertion) | four sections; the recorded inputs | `section()` takes "Ask the agent", the chat's locators; the README names the question's scripted answer | the React suite's chat tests |

**Unchanged, as checked** (answer 6f): `web/e2e/guard.spec.ts:45`, `web/e2e/admin.spec.ts:58`,
`tests/e2e-react/react-ui.spec.ts:747`, `tests/unit/test_message_classification.py`, `tests/ui/test_admin_page.py`,
the chat records asserted in `tests/ui/test_main_page.py`, `tests/api/test_guardrails.py`, `tests/api/test_jobs.py`
and the other files of `tests/api/`, `tests/web/fixtures.py` and `tests/web/test_web_fixtures.py`,
`tests/web/test_offline_api.py`, `tests/unit/test_react_suite.py` (the new spec file follows its rules and imports
`test` from the fixture file), `web/src/features/check/Progress.test.tsx`. CI's workflows are unchanged: `tests.yml`
runs the offline suite and the component tests, and `test-and-heal-react.yml` runs the React suite with the new file.

## Traceability

The tests name this feature's requirements as `040/FR-###` or in files marked `FEATURE = "040"`. The three files
that must carry no real label (`tests/unit/test_check_spec.py`, `test_check_traceability.py`, `test_qa_workflows.py`)
are not touched. SC-007 is traced by the last test of `tests/e2e-react/agent-chat.spec.ts`, which asserts that the
offline API holds no key and reached no real client. `traceability.md`, written with the documents, justifies what no
test reads: FR-019 (nothing paid: the run's own record), FR-020 (the documents), FR-022 (the check itself) and SC-008
(the parity table above), each on a line of its own as `040/FR-019: <reason>`, the form
`scripts/check_traceability.py: justified_ids` reads.

## Project Structure

### Documentation (this feature)

```text
specs/040-admin-agent-chat/
├── spec.md                 # the specification, with the author's answers of 2026-12-19
├── plan.md                 # this file
├── research.md             # Phase 0: R-01 to R-16
├── data-model.md           # Phase 1: the moved functions, the entries, the parts, the session, the React types
├── contracts/api-chat.md   # Phase 1: the three routes, their answers, codes and texts
├── contracts/ui.md         # Phase 1: the React chat's elements, copy, states and test names
├── quickstart.md           # Phase 1: the checks to run, the offline API and the React suite, a manual look
├── checklists/requirements.md
├── traceability.md         # with the documents (tasks)
└── tasks.md                # /speckit-tasks
```

### Source Code (repository root)

```text
agent/chat.py                # new: classify_message, ADD_LINES_RE, history_of (moved); selected_line_of (new, 3A)
agent/config.py              # MAX_QUESTION_CHARS = 1500 (answer 5h)
ui/conversation.py           # new, Streamlit-free: entries, record_of, take_message, parts_of, texts (data-model.md §2)
ui/chat.py                   # imports the moved names, renders the parts; pasted lines, hint and placeholders stay
ui/runner.py                 # start_check and finish call the moved entries and record_of
ui/replies.py                # the two reply entries from ui/conversation.py
ui/upload.py                 # begin leaves the emptying of the chat to open_file_check
api/routes/chat.py           # new: GET /session/chat, POST /session/chat/message, POST /session/chat/terms
api/routes/__init__.py       # ROUTERS gains chat.router
api/routes/checks.py         # the file check's entries; api/routes/lines.py: the reply's entry
api/sessions.py              # Session.conversation; the finishing step's record; the slot's two kinds; QUEUED_QUESTION
api/schemas.py               # the chat's response and request models
api/views.py                 # chat_view: the parts mapped onto the models

web/src/features/admin/AdminScreen.tsx        # the fifth section
web/src/features/admin/chat/                  # new: the chat's components and their tests
web/src/api/types.ts, queries.ts, mutations.ts   # the chat's types, useChat, useSendMessage, useTermsAction
web/src/lib/copy.ts                           # "Ask the agent", "Message the agent", "Ask about a line…", "Send"
web/src/test/fixtures/chat/*.json             # new, written by tests/web/chat_fixtures.py

tests/ui/test_chat_page.py, tests/ui/chat_page_snapshot.json     # the characterization test
tests/unit/test_agent_chat.py, tests/unit/test_conversation.py
tests/api/test_chat.py
tests/web/chat_fixtures.py, tests/web/test_chat_fixtures.py, tests/web/test_offline_question.py
web/src/api/chatTypes.test.ts, web/src/api/chatQueries.test.tsx
tests/web/offline_api.py                      # the question's scripted answer (answer 6e)
tests/e2e-react/agent-chat.spec.ts            # new; pages/AdminPage.ts and README.md follow (answer 6e)
tests/e2e-react/react-ui.spec.ts              # line 695 (answer 6b)
tests/adversarial/test_fencing_coverage.py    # lines 80-83 (answer 6c)
web/src/features/admin/AdminScreen.test.tsx   # lines 2, 20, 32, 35 (answer 6a)

specs/035-api-layer/contracts/api.md          # the chat's endpoints, marked "(feature 040)"
README.md, docs/backlog.md                    # the React UI's chat, the API's endpoints; items 40, 33 and new 44
```

**Structure Decision**: the existing layout. Rules go to `agent/`, the conversation's Streamlit-free code to a new
`ui/conversation.py` beside `ui/jobs.py` and `ui/view.py` (research R-01), the routes to a new `api/routes/chat.py`, and
the React chat to `web/src/features/admin/chat/`, beside the Admin screen's other sections.

## Order of the work

1. Environment: the worktree's own `.venv` (uv), `npm --prefix web ci`, Playwright's Chromium; the offline suite, the
   component tests and both browser suites green on the unchanged branch.
2. The characterization test and its snapshot on the unchanged code, committed.
3. Part 1, the move: `agent/chat.py` (`classify_message`, `history_of` with the change of
   `test_fencing_coverage.py` first, `selected_line_of`), then `ui/conversation.py` row by row; each page module
   delegating; the characterization test and the whole suite unchanged at the end.
4. Part 1, the endpoints: the cap, the session's conversation and the moments, the slot's two kinds, the routes, the
   schemas, the views; `tests/api/test_chat.py` first, row by row.
5. Part 2: the fixture generator and its fixtures; the React types, read and writes; the offline API's question
   branch and the page object; `AdminScreen.test.tsx` and `react-ui.spec.ts:695` changed first, then the section; each
   component after its test; the React suite's spec file.
6. The documents and `traceability.md`; the backlog edits with the gap of answer 1A and the new item 44.
7. The whole run: `pytest -q`, `npm --prefix web test`, `npm --prefix web run typecheck`, `npm --prefix web run e2e`,
   the React suite, `scripts/check_spec.py`, `scripts/check_traceability.py`. Implementation and code review run on
   different models (the requirement).

## Complexity Tracking

No violation: no package, project or pattern beyond the existing ones. The API's plumbing for the chat is listed under
"What the API carries of its own".

## Known issues outside this feature

Two pre-existing defects found while planning are issues labelled next-fix (the author's answer of 2026-12-19): #48, a
refused paste of more than 50 lines in the Streamlit chat reaches the agent unfenced in the history
(`ui/chat.py:89-93`), and #49, the statement's "A line below the threshold is never auto-accepted" is untrue when the
threshold is above the floor (`agent/routing.py:242-258`). This feature changes neither: the 50-line refusal stays in
`ui/chat.py` as it is, and the statement moves into `ui/conversation.py` with its words. Both are fixed right after
feature 040 merges, before item 33's stage 3, so the moved code is fixed once. Backlog item 44, added by this feature
(T037), records a third point the spec review found: a pasted text that the sorting rule takes for a question reaches
the agent as the clerk's own request, unfenced, on both chats; a fix needs a design decision first, and stage 3 must
decide it before it retires Streamlit.
