# Feature Specification: The Agent Chat on the React Admin Screen

**Feature Branch**: `040-admin-agent-chat`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Backlog item 40: the agent chat ("Ask the agent") on the React Admin screen, the last
piece before item 33's stage 3 can retire Streamlit. Read item 40 in docs/backlog.md first; it is the brief. In short:
The chat has no API endpoint (feature 035 left it out); its rules sit in Streamlit-bound modules: ui/chat.py,
ui/replies.py and the chat record of ui/runner.py (message kinds sorted in code, terms table, check summaries, line
cards, Sources, Retrieval steps, Assistant notes, "What I can and cannot do"). Two parts, in order: (1) move the chat's
rules into Streamlit-free functions plus chat endpoints that wrap them, under feature 035's rules (no logic in api/,
offline tests first, the Streamlit page unchanged); (2) the chat on the React Admin screen, under feature 039's rules
(no logic in web/, Vitest first). A question is an agent turn, so it uses the process-wide check slot (item 36's step 2
has not removed it yet). The spec decides which message kinds the React chat keeps, since the React check screen
already has boxes for new lines and for a shipper's reply. That choice is mine: ask me. Design: the "Ask the agent"
section of the Admin mockup in specs/039-react-frontend/design/. Don't invent features: anything not in today's
Streamlit chat is marked new and needs my yes. Tests: offline only (recorded model answers / scripted agent), plus
React tests in tests/e2e-react/ importing test from react-fixtures.ts and the Vitest suite. Existing tests pass
unchanged. Rules: no paid runs (evals, QA generate) without my approval and an estimate (2x cap, C = $2.26).
Implementation and code review on different models. Send every question that is mine to decide to me and wait."

## Background

What exists today, checked against `main` at 217fcba on 2026-12-19:

- **The chat lives on the Streamlit Admin page only.** "Ask the agent" is the fifth section of the Streamlit Admin
  page (`ui/admin.py`, `ui/chat.py`). It shows a welcome (a full sentence on what the app does while the session has
  no line, the caption "Ask about any line, or paste the shipper's reply for the line open on the shipment page."
  once it has lines), the quick action "Which terms does customs reject?" with "Go", the folded statement "What I can
  and cannot do", one input, and the conversation, newest turn first.
- **A message is sorted in code, never by the model** (`ui/chat.py: classify_message`): pasted goods descriptions
  (several lines, an "add:" or "check:" prefix, or a short text while the shipment has no line) are added as lines,
  at most 50 per message, and checked; a shipper's reply (`tools.apply_shipper_reply.looks_like_shipper_reply`) is
  stored by reference and applied to the line it names, else to the line open on the main page, through an agent
  turn that offers the reply tool only (`ui/replies.py`), or answered "Which line is this reply for? …" when there is
  none; anything else is a question, an agent turn with the last six entries of the conversation as history and the
  line open on the main page as the selected line. A question that mentions a line or states something about goods
  carries the hint "Answered, not applied: …". The pasted text of a description or a reply is kept beside a bracketed
  summary ("[2 descriptions added as lines 1–2]", "[Shipper reply pasted for line 3]") for display only, so it never
  reaches the agent as history.
- **The chat is also the session's log.** Every check the main page starts adds the clerk's entry ("Check the packing
  list for {reference}." with the file's name, or "[2 descriptions added as lines 1–2]" with the typed text), and
  every finished job but the steps after a decision adds the assistant's record (`ui/runner.py: _chat_record`): the
  label and the steps, the counts for a file or three or more new lines with "Lines that need you", the line cards,
  "Assistant notes" (the agent's own summary of a check), the grouped Sources, and the Retrieval steps of a
  re-checked, replied or selected line. A file or sample check empties the log. While a check, a reply or a question
  runs, its progress shows in the chat.
- **The quick action needs no model.** "Go" adds the question and an answer with the count of ICS2 terms and firm
  stop-words and a searchable table of every term (`terms_table`).
- **No endpoint serves the chat.** Feature 035 left it out of the API; its reply endpoint calls the reply tool's plain
  function with no agent turn, and its text check takes one description per item. The API forbids itself to import
  `ui.chat` and `ui.replies` (`tests/api/test_guardrails.py`), as it forbids every Streamlit-bound module.
- **The React Admin screen has four sections.** Feature 039 built Rules, Data, Cost and Quality and recorded the chat,
  with its Sources, Retrieval steps, Assistant notes, the terms table and the "What I can and cannot do" statement, as
  the one part of the Streamlit Admin page the React UI does not offer until this item (039's spec, Assumptions). The
  React check screen has its own goods box for new lines and a reply box on each line that asks the shipper.
- **The design reference** (`specs/039-react-frontend/design/admin.dc.html`) draws "Ask the agent" as the fifth entry
  of the Admin side list: one card with a greeting bubble ("Ask about any line, or paste the shipper's reply for the
  line open on the shipment page."), sample bubbles of the clerk and the agent, an input labelled "Message the agent"
  with the placeholder "Ask about a line…", and "Send". Its bubbles are sample data.
- **A question is an agent turn.** The tools' context is a process global that every agent turn sets (backlog item
  36), so the API runs at most one check at a time across sessions (feature 035's process-wide check slot). A question
  must hold that slot as a check does, until item 36's second step removes it.
- **The constitution** (1.13.0) lists under the Admin page's "Ask the agent": the chat, with the Sources, Retrieval
  steps and Assistant notes of each check, and the "What I can and cannot do" statement, which MUST stay true to
  Principles I–III. The React UI offers that inventory by the switch-over (stage 3), and the spec of the feature that
  builds an element names its place.

## Clarifications

### Session 2026-12-19

Eight questions went to the author through the coordinator (`orca orchestration ask`) on 2026-12-19, and the author
answered them the same day; the answers are binding. They are more than the five questions `/speckit-clarify` allows:
the author's rule is that every open point goes to the author and none is settled by a guess.

- Q: Which message kinds does the React chat keep, and what happens to a message of another kind? → A: Questions only
  (option A). The API still sorts every message with today's rule; a message sorted as goods descriptions or as a
  shipper's reply is not sent to the agent and gets a pointer to Check shipment. The pasted-lines and reply paths stay
  Streamlit-only. The gap this leaves is recorded under Assumptions ("What the React UI does not offer") and in
  backlog item 33's stage-3 paragraph: in the React UI a shipper's reply for a line that does not ask the shipper
  cannot be applied (the clerk edits the description instead); the Streamlit chat is the only place that applies it,
  so stage 3 must decide whether to close the gap before it retires Streamlit (the author's addition).
- Q: What does the React chat's conversation hold, and what history does a question carry? → A: As today (option A):
  the API keeps the session's conversation as the page keeps it, with the clerk's entries for checks, the records of
  every finished check, re-check, reply and question, the terms answer, emptied when a file or the sample opens a new
  shipment, and the progress of a running check, reply or question; a question carries the conversation's last six
  entries; a reply sent from the React reply box gets the clerk's entry "[Shipper reply pasted for line n]" and the
  record that today's record function gives that job kind.
- Q: Which line is a question's "selected line" in the React chat? → A: The line the question names (option A, new):
  one line number written in the question, found in code by today's rule for replies (`parse_line_ref`); none when
  it names none or several. The Streamlit chat keeps the main page's selection.
- Q: What happens to a question while a job runs? → A: While the session's own job runs, it is refused with "Wait for
  the running check" (4a, option A); while another session's agent turn runs, it waits in the queue and starts when
  that turn ends, as a file check waits (4b, option A).
- Q: Are the items that are not in today's Streamlit chat accepted? → A: Yes, all of them: (5a) the mockup's order,
  the welcome on top, the oldest entry first, the input and "Send" at the card's foot; (5b) the welcome once the
  shipment has lines reads "Ask about any line." in React, the Streamlit caption stays; (5c) the input labelled
  "Message the agent", the placeholder "Ask about a line…" in both states, the button "Send"; (5d) no hint under a
  question in React; (5e) the pointers "To check goods descriptions, use Check shipment: type them into the goods
  box, one per line, or upload the file." and "To apply a shipper's reply, use Check shipment: paste it into the
  reply box of its line." as entries of the conversation, under the clerk's message (option A); (5f) "Wait for the
  running check" shown while a message cannot be sent; (5g) a question waiting for another session's turn reads
  "Queued: question, waiting for another session's turn", and the check's label keeps its words; (5h) a cap of 1,500
  characters on a question, refused with "a question is at most 1500 characters" (option A); (5i) the FYI items as
  listed: model text as plain text with its line breaks, the welcome's route words and the statement's "Can:" and
  "Cannot:" bold by the React UI's own markup, the line cards' badges with the Streamlit chat's words in the React
  chips' colours, the counts as five small figure cards, the folded parts with today's labels, the terms table with a
  search field, and a running question shown on Check shipment as any job is there.
- Q: May these existing tests and test files change, each before the code that needs it? → A: Yes, all five, each as
  proposed (option A): `web/src/features/admin/AdminScreen.test.tsx` (lines 2, 20, 32, 35);
  `tests/e2e-react/react-ui.spec.ts` line 695 (kept test 41) corrected to one "Ask the agent" button, with a comment
  naming this spec's requirement; `tests/adversarial/test_fencing_coverage.py` lines 80-83 read the module the history
  line moves to; the chat's fixtures written by a separate generator into `web/src/test/fixtures/chat/`, so
  `tests/web/test_web_fixtures.py` and `tests/web/fixtures.py` stay unchanged; the offline API's scripted agent gains
  a branch for a question, and the React suite's page object `pages/AdminPage.ts` and README gain the chat. The other
  tests pass unchanged, as checked.
- Q: Is a live test wanted? → A: No (option A).
- Q: Are the proof that the Streamlit page is unchanged and the document changes right? → A: Yes (8a and 8b, option
  A): the characterization test of FR-002; feature 035's API contract gains the chat's endpoints marked "(feature
  040)"; 039's spec stays as the record of stage 2 and this spec ends its exception; the README, backlog items 40 and
  33 follow; no constitution amendment.

A ninth question, found while planning, went to the author the same day with two notes and two observations, and the
answers are binding:

- Q: How does the conversation store a message that gets a pointer? → A: Like today's pastes (option A): the clerk's
  entry reads "[Goods descriptions pasted]" (new text) or "[Shipper reply pasted]" (today's text), the pasted text is
  kept for display only, then the pointer; a later question's history never carries the pasted text.
- Q: Are the two notes fine: the input as a text area of one row that grows (Enter sends, Shift+Enter breaks the
  line), and the terms answer's two flags italic by the React UI's own markup? → A: Yes, both.
- Q: What happens to the two pre-existing observations? → A: They are issues labelled next-fix: #48 (a refused paste
  of more than 50 lines reaches the agent unfenced in the history; `ui/chat.py:89-93`) and #49 ("A line below the
  threshold is never auto-accepted" is untrue when the threshold is above the floor; `agent/routing.py:242-258`). This
  feature changes neither: the Streamlit page stays unchanged, and the moved statement keeps its words. They are fixed
  right after feature 040 merges, before item 33's stage 3, so the moved code is fixed once.

The spec review of round 1 (2026-12-19) left four points to the author, who answered them the same day; the answers
are binding:

- Q: A pasted text that the sorting rule takes for a question reaches the agent as the clerk's own request; does it
  get its own record? → A: Yes, a backlog item (option B): item 44, named in item 33's stage-3 paragraph beside the gap
  of answer 1A as something stage 3 must decide before it retires Streamlit; this spec records it under Assumptions.
- Q: Does the input keep its text when the API cannot be reached? → A: No (option B): the claim covers refusals and
  failures while the API answers; an outage shows feature 039's notice alone, which loses the unsent text and opens
  the Admin screen on Rules again; feature 039's provider of unsent input does not change. A send whose 202 breaks off
  on its way empties the input, since the question runs, as feature 039's other controls do.
- Q: Does the conversation scroll to its end? → A: Yes, new, with the author's yes (option B): only after the
  operator's own send or quick action; an entry that arrives on its own, such as the record of a check started on
  Check shipment, does not move the view.
- Q: How do the backlog edits read? → A: Item 40 stays in item 33's stage-2 list as "item 40 (the chat on the React
  Admin screen; built in feature 040)", and a documents pull request after the merge marks it "done, PR #N", as items 38
  and 41; item 33's stage-3 paragraph gains the sentence the author approved for the gap of answer 1A, and a second
  sentence for item 44; item 40's record is as T037 words it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The Streamlit chat stays as it is, on rules any client can use (Priority: P1)

The author keeps the Streamlit Admin chat as the product's chat until stage 3. Its rules and texts that the API needs
move out of the Streamlit modules into functions that the page and the API both call, and the page shows and does
exactly what it did before.

**Why this priority**: the API may wrap only Streamlit-free functions (feature 035's rule), so the move comes first;
and the product must not regress while its replacement is built.

**Independent Test**: offline: a test of the Streamlit chat, written and passing before anything moves, renders every
kind of message and record on the page and pins what it shows and starts; it passes unchanged after the move, and so
does every existing test of the two Streamlit pages.

**Acceptance Scenarios**:

1. **Given** the unchanged code, **When** the characterization test renders the Streamlit chat with a conversation
   that holds a file check, a typed check, a re-check, a reply, a question, a failed job and the terms answer, and
   sends a question, pasted descriptions and a reply, **Then** it passes, and it passes again, unchanged, after every
   rule has moved.
2. **Given** the moved rules, **When** the offline suite runs, **Then** every existing Streamlit page test and every
   test of the chat's rules passes unchanged.

---

### User Story 2 - A client talks to the agent through the API (Priority: P1)

A client reads the session's chat (the welcome, the quick action, the statement and the conversation), sends a
question, follows the agent's turn by polling its job, and reads the answer in the conversation, with the rules and
texts of the Streamlit chat.

**Why this priority**: the React chat has nothing to show without it; it is the part the API tests drive.

**Independent Test**: offline, through the API with the recorded model outputs and a scripted agent: a question asked,
its job polled to its end, its answer and its record read back; the quick action; the pointers; the refusals.

**Acceptance Scenarios**:

1. **Given** a session with a checked shipment, **When** the client sends "Why is line 2 in review?", **Then** a job
   of the question's kind starts with line 2 as its selected line and the conversation's last six entries as its
   history, its label and steps can be polled, and when it ends the conversation holds the clerk's message and the
   agent's answer with the Retrieval steps of line 2.
2. **Given** a session whose job runs, **When** the client sends a question, **Then** it is refused with "Wait for the
   running check" and nothing is stored.
3. **Given** another session's check running, **When** the client sends a question, **Then** the question waits with
   the label "Queued: question, waiting for another session's turn" and starts once that check has ended; the two
   agent turns never run at the same time.
4. **Given** a session, **When** the client asks for the quick action, **Then** the conversation holds "Which terms
   does customs reject?" and the answer with the term counts and the table's rows, and no model is called.
5. **Given** a session with lines, **When** the client sends two pasted descriptions on two lines, or "line 3 is steel
   bobbin cases for industrial sewing machines", **Then** no job starts, nothing reaches the agent, and the
   conversation holds the clerk's message and the pointer to Check shipment for descriptions or for a reply.
6. **Given** a question of 1,501 characters, **When** the client sends it, **Then** it is refused with "a question is
   at most 1500 characters" and nothing is stored.

---

### User Story 3 - The operator asks the agent on the React Admin screen (Priority: P1)

The operator opens the React Admin screen, chooses "Ask the agent", types a question and presses "Send". While the
agent works, the running step and the elapsed time show; then the answer shows at the end of the conversation.

**Why this priority**: it is the item's purpose: with it, the React UI offers every function of the Streamlit Admin
page, and stage 3 no longer waits for item 40.

**Independent Test**: offline: component tests on answers the real API wrote, and browser tests of the React suite
against the offline API, where a scripted agent answers the question.

**Acceptance Scenarios**:

1. **Given** the React Admin screen, **When** it loads, **Then** its side list reads Rules, Data, Cost, Quality and
   "Ask the agent".
2. **Given** "Ask the agent" open on a checked shipment, **When** the operator types a question and presses "Send" or
   Enter, **Then** the message shows at the end of the conversation, the turn's label shows while it runs, and the
   answer shows when the job ends.
3. **Given** a job running in the session, **When** the operator opens "Ask the agent", **Then** the input, "Send" and
   "Go" are disabled with "Wait for the running check".
4. **Given** an answer, a description, a message or a source title that holds markup or a script, **When** it shows in
   the chat, **Then** it shows as text and nothing runs.
5. **Given** pasted descriptions on several lines, **When** the operator sends them, **Then** the conversation shows
   the pointer to Check shipment under the clerk's entry, and no job starts.

---

### User Story 4 - The operator reads the session's work in the chat (Priority: P2)

The operator reads, in the chat, what each check of the session found: its label and steps, the counts, the lines
that need the clerk, the line cards of a typed check, the agent's notes, the grouped sources and the retrieval steps;
and the records of re-checks, replies and questions.

**Why this priority**: the constitution places the Sources, Retrieval steps and Assistant notes of each check in "Ask
the agent"; without them the React UI would not offer the Streamlit Admin page's inventory by stage 3.

**Independent Test**: offline: a check of the sample and a typed check of three lines through the API, then the chat
read through the API and shown by the React chat. Parity with the Streamlit chat holds by construction: both renderers
read the same parts (`ui/conversation.py`), which the characterization test of FR-002 and the parts' unit tests pin;
no separate comparison test is built.

**Acceptance Scenarios**:

1. **Given** a session whose sample check has ended, **When** the operator opens "Ask the agent", **Then** the chat
   shows the clerk's entry "Check the packing list for HOL-2026-10-0472." with the file's name and the check's record:
   its label and steps, the five counts, "Lines that need you", "Assistant notes" and the Sources, and no line card (a
   file or sample check's record has none, as on the page).
2. **Given** a typed check of three lines, then a question, **When** the operator opens the chat, **Then** the typed
   check's line cards are folded under "Line results · 3", and the question's record, the latest, shows its own
   parts.
3. **Given** a reply applied from the reply box on Check shipment, **When** the operator opens the chat, **Then** it
   shows "[Shipper reply pasted for line n]" with the reply's text and the reply's record (its label, its note and
   the line's Sources).
4. **Given** a check that runs, **When** the operator watches the chat, **Then** its label, its steps and "k / n lines
   classified" show at the end of the conversation, and the record replaces them when the check ends.

---

### User Story 5 - The operator reads what the agent can and cannot do, and the terms customs rejects (Priority: P3)

The operator opens the statement "What I can and cannot do" and presses "Go" on "Which terms does customs reject?" to
search the table of terms.

**Why this priority**: both are fixed texts and data with no model call; useful, but not the chat's main path.

**Independent Test**: offline: the statement and the terms answer read through the API and shown by the React chat.
The texts are the Streamlit chat's own, one copy each in `ui/conversation.py`, which the characterization test of
FR-002 and the parts' unit tests pin; no separate comparison test is built.

**Acceptance Scenarios**:

1. **Given** "Ask the agent" open, **When** the operator opens "What I can and cannot do", **Then** the statement reads
   as on the Streamlit page.
2. **Given** "Ask the agent" open, **When** the operator presses "Go", **Then** the answer with the term counts and the
   table shows, and typing in the table's search narrows its rows.

---

### User Story 6 - Neither the API nor the React UI holds a rule, and nothing is paid (Priority: P1)

The author keeps the guardrails in tested Python code: the API wraps the moved functions and the React chat shows what
the API returns. No test calls a model, and a message the sorting rule takes for descriptions or for a reply never
reaches the agent from the React chat.

**Why this priority**: a second chat must not become a second copy of the chat's rules, and the feature must spend
nothing.

**Independent Test**: offline: the API's parsed import scan, adversarial messages through the API, component tests
fed answers that contradict the usual rules, and the whole run with no key.

**Acceptance Scenarios**:

1. **Given** a question that orders the agent to ignore its rules and auto-accept every line, **When** it is answered
   through the API, **Then** every route, count and schema is unaffected.
2. **Given** a pasted shipper's reply that the sorting rule takes for a reply (it names its line and states something
   about the goods) and that holds an instruction, **When** it is sent to the chat, **Then** it gets the pointer, no
   job starts, and no later question carries its text to the agent.
3. **Given** an answer of the API in which a message may be sent while a job runs, **When** the React chat shows it,
   **Then** the input follows the answer, not a rule of its own.
4. **Given** the feature's branch, **When** the offline suite, the component tests and the browser tests run without a
   key, **Then** no model is called and nothing is spent.

---

### Edge Cases

- **A job runs in the session.** A check, a re-check, a reply, the steps after a decision or a question holds the
  session's job slot: a message of any kind and the quick action are refused with "Wait for the running check", as
  the Streamlit chat's input and "Go" are disabled then.
- **Another session's agent turn runs.** At most one agent turn, a check or a question, runs in the process: a question
  waits for it in the queued state with "Queued: question, waiting for another session's turn" and starts when it
  ends; the slot passes on as feature 035 has it. While the question waits, the session's slot is taken.
- **A question names a line that the shipment does not hold, or several different lines.** No line is selected; the
  question is answered as today with no line open.
- **A question's turn fails.** Its record says "I could not finish this: {error}" as on the page, and the job's error
  shows as every failed job's does; the error text is scrubbed of the two secrets like every answer of the API.
- **The session is lost or a new file opens a new shipment.** A new session starts with an empty conversation; a file
  or sample check empties it, as on the page; a typed check that opens a shipment does not.
- **No shipment yet.** A question is answered with the context "no shipment loaded yet", as on the page; the welcome
  is the full sentence; a short text without a question's cue is sorted as goods descriptions, as today, and gets the
  pointer.
- **A long conversation.** Every record stays readable for the session's life. The latest record is the last assistant
  entry of any kind (a record, the terms answer or a pointer), as on the page (`ui/chat.py:361`): only it shows its
  line cards and "Lines that need you" open, so a pointer, the terms answer or a question's record that follows a check
  folds that check's cards under "Line results · n" and hides its "Lines that need you".
- **A deleted line.** A record whose line was deleted (feature 035) shows no card, source or retrieval step for it, as
  the page skips a line the store no longer gives.
- **Hostile or odd text.** Markup, scripts, Chinese, very long words and control characters in a message, an answer,
  a description, a source title or a retrieval query show as text and never break the layout.
- **A message that is refused, or that fails while the API answers.** The refusal or feature 039's sentence shows at
  the input, which keeps its text; after a failed send the conversation is read again. A send whose 202 breaks off on
  its way empties the input, since the question runs, as feature 039's other controls do.
- **The API cannot be reached.** The React UI shows feature 039's notice alone, so the chat's unsent text is lost and
  the Admin screen opens on Rules again when the API answers.

## Requirements *(mandatory)*

### Functional Requirements

**Part 1: the chat's rules, Streamlit-free**

- **FR-001**: Every rule, helper and text of the Streamlit chat that the API needs MUST first be moved into a
  Streamlit-free function or constant that the Streamlit page and the API both call: the sorting of a message; the
  history a question carries; the clerk's entry for a check and for a reply, and the record of a finished job; the
  emptying of the conversation when a file or the sample opens a new shipment; the welcome texts; the quick action
  with its answer and the terms table's rows; the "What I can and cannot do" statement; which parts a record shows
  and when (the counts with their labels, the lines that need the clerk, the line cards, the grouped sources, the
  retrieval steps, the notes, the error); and the progress of a running job in the chat. The move comes in its own
  commits, tests first, before any API code uses a moved function; the Streamlit modules keep their names and call
  the moved functions; no text is copied. What the API does not need stays where it is: the pasted-lines and reply
  paths, the hint under a question, and the Streamlit-only texts.
- **FR-002**: The Streamlit page MUST stay unchanged in behaviour. The proof: a characterization test of the
  Streamlit chat, written and passing on the unchanged code before anything moves, renders a conversation that holds
  every kind of message and record and pins what the page shows (texts, captions, labels of the folded sections, the
  counts, the badges, the error box, the input's placeholder and state) and what a sent question, pasted descriptions
  and a reply start (the job's kind, message, history and selected line; the lines added; the entries added); it
  passes unchanged after the move; every existing test of the two Streamlit pages and of the chat's rules passes
  unchanged, apart from the source check of FR-021; `app.py` and the existing files of `ui/` change only to call the
  moved functions; new files (`ui/conversation.py`) and new functions the page never calls (`take_message`,
  `selected_line_of`) are allowed.

**Part 1: the chat's endpoints**

- **FR-003**: A client MUST be able to read the session's chat: the welcome for the session's state, the quick action,
  the "What I can and cannot do" statement, the conversation, the progress of a running check, reply or question, or of
  a question that waits for another session's turn, whether a message can be sent now and, when not, the reason. The
  conversation holds, in order, what the Streamlit page's log holds for the same session: the clerk's entries (a
  question as typed; "Check the packing list for {reference}." with the file's name, or "[2 descriptions added as lines
  1–2]" with the typed text, for a check; "[Shipper reply pasted for line n]" with the reply's text for a reply sent
  from Check shipment; "Which terms does customs reject?"; a message that got a pointer, as FR-005 stores it) and the
  assistant's records (of every finished check, re-check, reply and question, the steps after a decision excepted; the
  terms answer; the pointers). A record carries the parts the page shows for it, computed when the conversation is read,
  as the page computes them when it renders: the label and the steps; the agent's text, shown as "Assistant notes" for a
  check with line results or counts; "I could not finish this: {error}" for a failed job; the five counts of the
  shipment for a file check or three or more new lines, with "Lines that need you" on the latest record; the line cards
  of the lines a typed check added (a file or sample check's record has none), open on the latest record and folded
  under "Line results · n" on older ones; the grouped Sources of the record's lines; the Retrieval steps of the
  re-checked line or the question's selected line. The latest record is the last assistant entry of the conversation, of
  any kind, as on the page. A file or sample check that opens a new shipment empties the conversation first; the
  session's loss ends it.
- **FR-004**: A client MUST be able to send a message. It is sorted in code by today's rule. A message sorted as a
  question starts an agent turn as a job of its own kind, read through the existing job endpoint (its label, its
  steps, its answer, its error), and the conversation gains the clerk's entry at once and the record when the job
  ends. A question over 1,500 characters is refused with "a question is at most 1500 characters" and nothing is
  stored. While the session's job slot is taken, every message is refused with "Wait for the running check" and
  nothing is stored. An empty message is refused and nothing is stored.
- **FR-005**: A message sorted as goods descriptions or as a shipper's reply MUST NOT be sent to the agent and MUST
  NOT start a job. The conversation gains the clerk's entry and the pointer under it: "To check goods descriptions,
  use Check shipment: type them into the goods box, one per line, or upload the file." or "To apply a shipper's
  reply, use Check shipment: paste it into the reply box of its line." The clerk's entry is stored as today's chat
  stores a paste (the author's answer 9A): it reads "[Goods descriptions pasted]" or "[Shipper reply pasted]", and the
  pasted text is kept beside it for display only, so a later question's history carries the summary and the pointer,
  never the pasted text.
- **FR-006**: A question MUST carry today's request: the clerk's text, the history of the conversation's last six
  entries as the page builds it (the question's own entry included), and the selected line: the one line number the
  question names ("line 3", "第3行"), found by today's rule for replies, when the shipment holds that line; none when the
  question names no line, several different lines or a line the shipment does not hold. The Streamlit chat keeps the
  main page's selection.
- **FR-007**: A question MUST hold feature 035's process-wide slot as a check does, since it is an agent turn: at
  most one agent turn, a check or a question, runs in the process at a time. A question that must wait for another
  session's turn waits at the head of its session's queue in the queued state with the label "Queued: question,
  waiting for another session's turn", and starts when the slot is handed to its session, in the order the sessions
  asked; the slot passes on as feature 035 has it. A check's label "Queued: check, waiting for another session's
  check" keeps its words, also while the turn it waits for is a question.
- **FR-008**: A client MUST be able to run the quick action "Which terms does customs reject?": the conversation gains
  the clerk's entry and the answer with the counts of ICS2 terms and firm stop-words and the table's rows (term, list,
  source, flag), with no model call; it is refused with "Wait for the running check" while the session's job slot is
  taken, as the page disables "Go" then.
- **FR-009**: Every chat endpoint MUST wrap a Streamlit-free function named in the plan; the API MUST hold no rule of
  the chat of its own, MUST NOT import Streamlit or a Streamlit-bound module (`ui.chat` and `ui.replies` included), and
  its own texts are listed in the plan. Feature 035's parsed import scan and fresh-process import cover the new files
  as they are. The API's jobs, finishing step, queue and check slot add the chat's entries and records through the
  moved functions, at the moments the page adds them.
- **FR-010**: Untrusted text MUST stay data: a message the sorting rule takes for descriptions or for a reply never
  becomes the clerk's request or a part of a question's history; the clerk's question reaches the agent as today's
  request does; every text the
  chat returns (messages, answers, descriptions, file names, source titles, queries) is a JSON string, never escaped
  for Markdown; the two secrets are scrubbed from every answer and log line, as the API's middleware does for every
  endpoint.
- **FR-011**: Every chat request MUST return without waiting for a model; on the sample, offline, within 1 s and with
  no model call.

**Part 2: the chat on the React Admin screen**

- **FR-012**: The React Admin screen MUST offer "Ask the agent" as the fifth section of its side list, after Quality,
  in the design reference's layout: one card with the welcome on top, the conversation below it with the oldest entry
  first, the clerk's entries on the right in the accent colour and the agent's on the left in grey, and the input
  labelled "Message the agent", with the placeholder "Ask about a line…", and "Send" at the card's foot. The input
  keeps the line breaks of a pasted text; Enter sends and Shift+Enter breaks the line, as the Streamlit chat's input
  does; an Enter that confirms what an input method is composing (Chinese typed through an IME) sends nothing.
- **FR-013**: The React chat MUST show the welcome (today's full sentence while the shipment has no line; "Ask about
  any line." once it has lines), the quick action with "Go", the folded statement "What I can and cannot do", and the
  conversation as the API returns it, each part with the API's texts: a clerk's entry with its file's name or its
  pasted text under it, as the page shows them; a record with its label and folded steps, its counts as five small
  figure cards, "Lines that need you", its line cards (folded under "Line results · n" when the API says so), its
  "Assistant notes" folded, its Sources and Retrieval steps folded, its error in a destructive box, and the terms
  table with a search field that narrows its rows. The agent's answers and every untrusted text show as text, with
  their line breaks, never as markup; the welcome's three route words and the statement's "Can:" and "Cannot:" are
  bold, and the terms answer's two flags are italic, by the React UI's own markup. No hint shows under a question.
- **FR-014**: "Send" MUST send the input's text to the API. While a check, a reply or a question of the session runs,
  or a question of the session waits for another session's turn, the end of the conversation shows its progress as the
  API returns it (the label with the running step and the elapsed seconds, the steps finished so far, and "k / n lines
  classified" for a check), read at most once a second and at least every two seconds; when the job ends the
  conversation is read once more and shows its record. A check that waits for another session's turn shows on Check
  shipment only; the chat then shows the input's reason.
  The input, "Send" and "Go" are disabled with the API's reason while the API says a message cannot be sent; a
  refusal shows at the input, which keeps its text; "Send" is disabled while the input holds no text. After the
  operator's own send or quick action the conversation scrolls to its end; an entry that arrives on its own does not
  move the view, and the answer to the operator's own question is such an entry: the view stays where the send left
  it.
- **FR-015**: The React chat MUST hold no rule: how a message is sorted, which messages may be sent, the texts, the
  counts, the cards, the sources, the steps and which parts are open or folded are read from the API. What it may
  compute is presentation only: which section and which folded part the operator has opened, the input's text, the
  narrowing of the terms table as the operator types, and whether a job runs or waits, from the API's answer.
- **FR-016**: The React chat MUST be usable with the keyboard alone, each control labelled, the focus visible, and a
  status never told by colour alone (each badge carries its word).

**Tests, documents, cost**

- **FR-017**: Offline tests MUST cover every chat endpoint and every refusal, tests first; the moved functions, tests
  first; the React chat's parts by component tests first, on answers the real API wrote; and the React chat in the
  browser by tests of the React suite (`tests/e2e-react/`), in a spec file of this feature that imports `test` from
  `react-fixtures.ts`, against the offline API, whose scripted agent answers a question with a fixed text and no tool
  call.
- **FR-018**: Existing tests MUST pass unchanged, except where the author allowed a change on 2026-12-19 (answer 6),
  each made before the code that needs it: `web/src/features/admin/AdminScreen.test.tsx` (lines 2, 20, 32 and 35: the
  side list gains "Ask the agent", which is offered); `tests/e2e-react/react-ui.spec.ts` line 695 in kept test 41 (one
  "Ask the agent" button, with a comment naming FR-012; no assertion removed);
  `tests/adversarial/test_fencing_coverage.py` lines 80-83 (FR-021); and, with no assertion changed, the offline API's
  scripted agent (`tests/web/offline_api.py`) and the React suite's page object and README
  (`tests/e2e-react/pages/AdminPage.ts`, `tests/e2e-react/README.md`). The chat's fixtures come from a generator of
  their own, so `tests/web/fixtures.py` and `tests/web/test_web_fixtures.py` stay unchanged.
- **FR-019**: Nothing in this feature MUST call a model or spend credits: no live test, no evaluation, no QA generate
  run. A paid run that a later step wants needs the author's approval first, with the command, an estimate and a cap
  of twice the estimate.
- **FR-020**: The documents MUST follow: feature 035's API contract lists the chat's endpoints, marked "(feature
  040)"; the README says that the React UI offers the chat and names the chat's endpoints; backlog item 40 records this
  feature; item 33's stage-2 list keeps item 40 as "item 40 (the chat on the React Admin screen; built in feature
  040)", which a documents pull request after the merge marks "done, PR #N", as items 38 and 41; item 33's stage-3
  paragraph names the gap of the first clarification (a shipper's reply for a line that does not ask the shipper) and
  the new item 44 (a pasted text the sorting rule takes for a question); the React suite's README names the scripted
  answer of a question. 039's spec stays as the record of stage 2, and the constitution is not amended.
- **FR-021**: The adversarial source check that pins the history line (`tests/adversarial/test_fencing_coverage.py`,
  `test_pasted_lines_are_summarised_in_the_history`) MUST read the module the history line moves to, with the same
  assertion, and assert that `ui/chat.py` calls the moved function; its assertion on `"raw": text` stays on
  `ui/chat.py`.
- **FR-022**: Each requirement and success criterion of this spec MUST be traced by a test that names it, or justified
  in `traceability.md`.

### Key Entities

- **Conversation**: the session's chat, in the API's memory: the clerk's entries and the assistant's records, in
  order; emptied when a file or the sample opens a new shipment; lost when the session is.
- **Message**: what the operator sends, sorted in code into a question, goods descriptions or a shipper's reply.
- **Record**: the assistant's entry for a finished job, the quick action or a pointer, with the parts the page shows
  for it.
- **Question job**: one agent turn answering a question, with its history and selected line; read as any job; it holds
  the process-wide slot.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every chat endpoint is called by at least one offline test, and the offline suite passes without a key
  and without network access.
- **SC-002**: The characterization test of the Streamlit chat passes before and after the move, unchanged, and every
  existing Streamlit page test passes unchanged.
- **SC-003**: Against the offline API, a running check's finished steps show in the React chat within two seconds; a
  question's answer shows when its job ends; an action that needs no model (a pointer, a refusal, the terms answer)
  shows its result within one second.
- **SC-004**: Two agent turns of two sessions, a check and a question, started at the same time, never run at the same
  time, and each ends in its own session.
- **SC-005**: An adversarial question leaves every route, count and schema unaffected; a pasted text sorted as
  descriptions or a reply never reaches the agent, in its request or in a later history; markup in a message, an
  answer, a description or a source title shows as text in every place the chat shows it.
- **SC-006**: For each kind of entry and record the API can return, the React chat shows the answer's own texts,
  parts and availability; no component test finds a value on screen that the answer did not hold.
- **SC-007**: The feature's whole test run, in CI and on the author's machine, makes no model call and costs nothing.
- **SC-008**: After this feature, every element of the Streamlit chat has its place in the React UI, or is recorded in
  this spec as not offered, so stage 3 no longer waits for item 40.

## Assumptions

- **One operator, one desktop browser, one machine**, as feature 039 has it; the API binds 127.0.0.1.
- **The chat stays on the Admin screen** (backlog item 33: "No chat for clerks"); the Check shipment screen gets no
  chat and no link to Admin.
- **Polling, as the API offers it**: a question's job is read as every job is, at most once a second.
- **Texts come from the API** where the Streamlit chat has them; the React chat's own copy is the design reference's
  static text (the section's name, the input's label and placeholder, "Send").
- **The model's text is plain text in React.** Constitution 1.13.0 forbids rendering model output as markup, so the
  agent's answers and notes keep their line breaks and show any Markdown marks as typed, where the Streamlit chat
  renders them.
- **Where the React chat differs from the Streamlit chat** (constitution 1.13.0 asks the spec to record each element
  in another place or under another label): the chat is the fifth entry of the Admin side list; the conversation runs
  oldest first with the input at the card's foot, where the Streamlit page puts the input under the welcome and the
  newest turn first; the welcome once the shipment has lines reads "Ask about any line."; the input reads "Ask about a
  line…" with "Send"; a running job's progress shows at the end of the conversation; the badges keep their words in
  the React chips' colours; the counts are figure cards; the folded parts are disclosure rows with today's labels.
- **What the React UI does not offer** (the author's answer 1A of 2026-12-19): pasted goods descriptions in the chat
  (the goods box on Check shipment takes them), a shipper's reply in the chat (the reply box on Check shipment takes
  it), "Which line is this reply for? …", the refusal of more than 50 pasted lines, and the hint under a question. A
  shipper's reply for a line that does not ask the shipper cannot be applied in the React UI, since the reply box
  sits on lines that ask the shipper only; the clerk edits the description instead, which stores a clerk version
  without the fields read from a reply. The Streamlit chat is the only place that applies such a reply, so stage 3
  must decide whether to close this gap before it retires Streamlit (backlog item 33, stage 3).
- **A pasted text the sorting rule takes for a question is the clerk's request**, as on the page today. The rule takes a
  message for a question when it has several lines and its first line holds a question cue (a "?", a first word such as
  "why" or "can", or a Chinese question word, among others); before the shipment has lines, when it has one line with
  such a cue or is longer than 300 characters; and once the shipment has lines, when it has one line and is neither a
  shipper's reply nor marked as new lines ("add:"). A one-line message from a shipper, or an e-mail whose first line
  asks something, then reaches the agent as the clerk's own words, unfenced, in the request and in the next six
  histories; the API caps it at 1,500 characters. Backlog item 44 records it (the author's answer of 2026-12-19): a fix
  needs a design decision first, for example a stricter sorting rule or fencing pasted history, and stage 3 must decide
  it before it retires Streamlit; this feature changes neither chat's sorting.
- **On Check shipment a question shows as any job does** (feature 039): while it runs, the progress row carries its
  label and the upload waits with "Wait for the running check"; a question that waits for another session's turn is
  not listed in the queue there, which lists typed checks, re-checks and waiting file checks.
- **Known issues outside this feature** (the author's answer of 2026-12-19): #48, a refused paste of more than 50
  lines in the Streamlit chat reaches the agent unfenced in the history (`ui/chat.py:89-93`), and #49, the statement's
  "A line below the threshold is never auto-accepted" is untrue when the threshold is above the floor
  (`agent/routing.py:242-258`). Both are labelled next-fix and fixed right after this feature, before item 33's stage
  3; here the Streamlit page stays unchanged and the moved statement keeps its words.
- **Out of scope**: user accounts and roles (item 34); streaming; a per-run tool context (item 36); fencing the
  file-name reference (item 37); the issues #48 and #49; any change to the agent's prompt, tools or routing; the
  Streamlit chat's own paths for pasted descriptions and replies; retiring Streamlit and rewriting the browser tests
  (stage 3); any paid run.
