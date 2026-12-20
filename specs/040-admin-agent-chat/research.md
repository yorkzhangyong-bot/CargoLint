# Research: The Agent Chat on the React Admin Screen

Facts checked against `main` at 217fcba on 2026-12-19, in the 040 worktree. Each entry: the decision, the rationale,
the alternatives considered. The author's answers of 2026-12-19 are in the spec's Clarifications; this file decides
only what they leave to the plan.

## R-01: Where the moved rules go

**Decision**: two new Streamlit-free modules. `agent/chat.py` holds the rules: `classify_message` and `ADD_LINES_RE`
(moved from `ui/chat.py`), `history_of` (moved from `ui/chat.py: _start`) and `selected_line_of` (new, answer 3A).
`ui/conversation.py` holds the conversation: its entries and records, the dispatch of a message the API takes
(`take_message`), which parts a record shows and when, the welcome, the quick action, the statement, the terms rows, the
line cards, the sources, the retrieval steps, the progress of a running job, the pointers. The Streamlit modules keep
their names and import or call the moved ones.

**Rationale**: feature 035's rule puts a rule under `agent/` and display helpers beside the view, and forbids `api/` to
import `ui.chat` and `ui.replies` (`tests/api/test_guardrails.py`, whose list stays as it is). Sorting a message and the
history are decisions about what reaches the agent, so they sit in `agent/`; `classify_message` already depends only on
`tools.apply_shipper_reply` and the store. The conversation's entries are the page's dictionaries and its display parts
use `ui.jobs` (`finish_label`, `running_label`) and `ui.view` (`ESTIMATE`, `wording_queries_text`), which `agent/` may
not import, so they sit under `ui/` in a module of their own: `ui/view.py` holds 1,209 lines already, and the chat's
parts are one cohesive set that both renderers read.

**Alternatives considered**: everything into `ui/view.py` (one more large section in a large file, with the chat's
record builder pulling `ui.jobs` into the view); everything into `agent/` (the record builder needs `ui.jobs`, which
`agent/` must not import); keeping the rules in `ui/chat.py` and letting the API import it (forbidden: it imports
Streamlit at module level).

## R-02: A record keeps its steps as plain items too

**Decision**: `ui/conversation.py: record_of(job, store, elapsed=None)` returns today's record (`ui/runner.py:
_chat_record`'s keys and values, the Markdown step lines included) plus `step_items`, the job's finished steps as plain
items (tool, summary, seconds, ok, run by), the shape of feature 035's `StepView`. With `elapsed` it labels the record
with the job's own time; the page passes none, as today.

**Rationale**: the React UI shows the plain fields, never Markdown (feature 039's progress row reads `steps`, not
`step_lines`), and the conversation is read long after the job object is gone from the slot. The API finishes a job on
the next request, which can come seconds after its end; `finish_label` already takes the job's final time (feature
035), so the record's label does not grow by the wait. The page ignores the extra key, so it renders as before.

**Alternatives considered**: keeping a job reference in the record (the page's record has none, and the API would have
to keep every job's events alive); parsing the Markdown step lines (a second copy of their format).

## R-03: Texts with emphasis as segments

**Decision**: the three chat texts that carry emphasis today, the welcome ("**auto-accept**, **human review** or **ask
the shipper**"), the statement ("**Can:**", "**Cannot:**") and the terms answer ("*Vague*", "*Stop-word*"), are kept
as lists of segments, each a style (none, strong, em) and a text. `as_markdown(segments)` gives the page's exact
strings; the API returns the segments, and the React chat draws strong and em with its own markup (answer 5i).

**Rationale**: one copy of each text, and no Markdown parsing in the browser: constitution 1.13.0 and feature 039's
FR-036 keep every API text as text in React. The characterization test pins that `as_markdown` gives today's strings.
The statement keeps its words: issue #49 records that its "A line below the threshold is never auto-accepted" is
untrue when the threshold is above the floor, and #49 is fixed after this feature, in the one moved constant, so both
chats change together.

**Alternatives considered**: the API returns Markdown and React parses a subset (markup interpretation, which 1.13.0
forbids for model output and 039 for API texts); two copies of each text, one plain and one Markdown (a copy).

## R-04: The conversation in the API session, and when entries are added

**Decision**: `Session.conversation`, a list of the page's entries, in the session's memory. Entries are added by the
moved functions at the moments the page adds them: the clerk's entry for a typed check when the check starts (at once
or from the queue, in `Registry._start_check`, through `conversation.typed_check_entry`), with the descriptions joined
by line breaks as its pasted text (joined in `ui/conversation.py` since the code review of round 1, answer 6B); for a
file or sample check when the request opens its shipment, after the conversation is emptied (`open_file_check`, the
rule that `ui/upload.py: begin` carried); for a reply from Check shipment in the reply route (answer 2A); for a
question in the send route; for the quick action in its route; and each record when the API's finishing step finishes
the job, after `fail_pending` and before the next entry starts, as `ui/runner.py: finish` does.

**Rationale**: answer 2A: the conversation as the page keeps it, so the same check gives the same entries on both
paths. The finishing step is the API's equivalent of the page's rerun after a job ends (feature 035, research R-05),
and it already runs on every request of the session, so a record appears on the first read after the end.

**Alternatives considered**: building the conversation from the jobs at read time (the clerk's entries and their
order are not in the jobs; the page keeps a list); recording entries in `ui/jobs.start` (that is the worker thread's
start, which knows no session).

## R-05: A question holds the process-wide slot

**Decision**: the registry's test for an entry that needs the process-wide slot covers a prepared job of kind
`question` as well as a check (`api/sessions.py`); everything else of feature 035's slot is unchanged: the claim, the
hand-over in four steps, the single lock order, the deletes. A question that must wait sits at the head of its
session's queue as `("job", job)`, labelled "Queued: question, waiting for another session's turn" (answer 5g); the
check's label keeps its words, which `tests/api/test_jobs.py:18`, `:507`, `tests/web/test_web_fixtures.py:89` and
`web/src/features/check/Progress.test.tsx:63` pin. While the session's own slot is taken, the send route refuses every
message with "Wait for the running check" (answer 4a).

**Rationale**: a question is `agent.run_turn`, which sets the tools' process-global context (`tools/common.py`,
backlog item 36); two turns at once could act on each other's store. Feature 035 built the slot for exactly this; a
file check that must wait is already prepared at request time and waits as `("job", job)`, so the question takes the
same path (answer 4b).

**Alternatives considered**: a second slot for questions (two turns could still run at once); refusing a question
while another session's turn runs (answer 4b chose the wait).

## R-06: The line a question names

**Decision**: `agent/chat.py: selected_line_of(text, store)` returns the number `tools.apply_shipper_reply.
parse_line_ref` finds in the question, when the shipment holds a live line of that number; otherwise none (no number,
several different numbers, an unknown or deleted line, no shipment). The same number written twice is one number.

**Rationale**: answer 3A. `parse_line_ref` is today's rule for a reply's line ("line 3", "第3行", one number only). An
unknown number selects nothing, so the request never names a "SELECTED LINE" that the context block does not hold
(`agent/prompts.py: build_context` skips a missing or deleted line).

**Alternatives considered**: passing an unknown number through (the request would name a line the context lacks);
refusing the question (a question about a deleted line is still a question).

## R-07: The question's cap, and the dispatch of a message

**Decision**: `agent/config.py: MAX_QUESTION_CHARS = 1500`. The send route checks the session's slot first (409, "Wait
for the running check"), then hands the message to `ui/conversation.py: take_message(entries, text, store)`, which
sorts it with today's rule and, for a question, applies the cap (the refusal "a question is at most 1500 characters",
`QUESTION_TOO_LONG`, built from the constant, as feature 035's reply route builds its text) before it adds the entry and
builds the job; for descriptions or a reply it adds the pointer entries. The route only maps the answer: a refusal to
400, a job to 202, the rest to 200. A message that holds only white space fails the request model (FastAPI's own 422),
with no text of the API's own. A pasted text sorted as descriptions or a reply is not capped: it never reaches the
model, and only its first 300 characters are kept (R-08).

**Rationale**: answer 5h caps a question, which goes to a paid model and into the next six turns' history. The text
names a question, so it applies after the sorting. The slot comes first because the page disables the whole input
while a job runs (answer 4a). With the dispatch in one Streamlit-free function, the order of sort and cap and the
choice of entries sit under unit tests, and the route holds no rule of the chat (FR-009).

**Alternatives considered**: capping every message before it is sorted (a long paste would read "a question is at
most 1500 characters" instead of its pointer); the dispatch in the route, as feature 035's reply route has it (a rule
of the chat in `api/`, tested only through HTTP); a text of the API's own for an empty message (a new text; FastAPI's
model check needs none, and the React "Send" is disabled while the input holds no text).

## R-08: The pointer path

**Decision**: a message the sorting rule takes for goods descriptions or for a shipper's reply starts no job and adds
two entries: the clerk's entry and the pointer ("To check goods descriptions, use Check shipment: type them into the
goods box, one per line, or upload the file." or "To apply a shipper's reply, use Check shipment: paste it into the
reply box of its line.", answer 5e). The clerk's entry is stored as today's chat keeps a paste (the author's answer 9A):
a bracketed summary, "[Goods descriptions pasted]" (new) or "[Shipper reply pasted]" (today's), with the pasted text
kept for display only: its first 300 characters, all the page and the React chat ever show of it, so the session's
memory holds no more of a paste than is shown.

**Rationale**: `history_of` sends the last six entries' `agent_text` or `content` to the agent. Today the chat never
puts a paste's text into `content` (`ui/chat.py` keeps it as `raw`; `tests/adversarial/test_fencing_coverage.py`
asserts it), so a pasted shipper's text never reaches the agent as history. Storing the pointed message as typed would
carry third-party text, unfenced, into the next question's history (Principle II). The guarantee is the sorting
rule's: a pasted text that the rule takes for a question (a message of several lines whose first line holds a question
cue; before the shipment has lines, a one-line message with such a cue or longer than 300 characters; once it has
lines, a one-line message that is neither a shipper's reply nor marked as new lines with "add:"), such as a one-line
message from a shipper or an e-mail whose first line asks something, is the clerk's request, as on the page today, and
reaches the agent capped at 1,500 characters (spec, Assumptions; backlog item 44).

**Alternatives considered**: no entry at all (answer 5e chose entries); the message as typed (above).

**Known issue, outside this feature**: the Streamlit chat's refusal of more than 50 pasted lines stores the whole
paste as the clerk's entry (`ui/chat.py: handle_message`, `chat.append({"role": "user", "content": text})`), so it
reaches the agent in the history of the next six turns. It is issue #48 (next-fix), fixed right after this feature
merges; here the Streamlit page stays unchanged.

## R-09: The React chat's data flow

**Decision**: one read, `GET /api/session/chat`, through TanStack Query, polled every second (`POLL_MS`) while the
answer's `can_send` is false and not otherwise; two writes, the message and the quick action, through feature 039's
`useAction`, which tracks a 202's job and invalidates the reads it may have changed, answered or failed (the chat and
the session). The input is a text area of one row that grows, styled as the design reference's input: Enter sends,
Shift+Enter breaks the line, and an Enter while an input method composes (`isComposing`, Chinese typed through an IME)
confirms the character and sends nothing; "Send" is disabled while it holds no text or while the answer says no message
can be sent. Entries show in the answer's order, oldest first, the progress after the last entry, the input at the
card's foot (answer 5a).

**Rationale**: the answer carries `can_send` false exactly while the session's slot is taken (a job runs, waits or
waits to be finished), so the poll runs exactly while something can change, and the first read after the job's end
already holds its record, since the API finishes the job on that read. The design reference draws an `input`, which
drops the line breaks of a paste; a paste of several descriptions would then reach the sorting as one line and be taken
for a question. The Streamlit chat's input keeps line breaks and sends on Enter, so the text area keeps today's sorting
(FR-012).

**Alternatives considered**: polling the job endpoint and the chat separately (two reads for one state); server-sent
events (feature 035's verdict: polling); a one-line input (it would send pasted lists to the model as questions).

## R-10: The chat's fixtures

**Decision**: a generator of its own, `tests/web/chat_fixtures.py`, writes the chat's fixtures into
`web/src/test/fixtures/chat/` by asking the API's own application through FastAPI's `TestClient`, as
`tests/web/fixtures.py` does, reusing its helpers (the client, the session, the planted stores, the normalization of
times and references) by import; `tests/web/test_chat_fixtures.py` keeps the files current and free of times, session
references and secrets. A question's answer comes from the harness's `ModelGuard` with a scripted answer, run inline.

**Rationale**: answer 6d: `tests/web/test_web_fixtures.py` pins the exact set of files in the top folder
(`FIXTURES.glob("*.json")`), which a subfolder does not touch, so feature 039's generator and test stay unchanged.

**Alternatives considered**: extending feature 039's generator and its `NAMES` (the author chose the separate one).

## R-11: The offline API answers a question

**Decision**: `tests/web/offline_api.py: turn_script` gains one branch: a turn whose request names no file reference
and no pending line is a question, and the scripted agent answers it with `QUESTION_ANSWER`, a fixed sentence, and no
tool call. A check turn names its file or its pending lines, so the existing two branches keep their behaviour.

**Rationale**: answer 6e. Today every turn without a file runs the five check steps and closes with "All lines
checked.", which is no answer to a question. `tests/web/test_offline_api.py` starts only checks and passes unchanged.

**Alternatives considered**: matching the text after "CLERK REQUEST:" (a question may begin with "Check"); a recorded
answer per question (the suite needs one answer, not a lookup).

## R-12: The characterization test

**Decision**: `tests/ui/test_chat_page.py` with `tests/ui/chat_page_snapshot.json`, written on the unchanged code and
committed before the move: what the Streamlit chat shows for a conversation of every entry and record kind, and what a
question, two pasted descriptions, a reply naming its line, a 51-line paste and "Go" start and add (plan, "The
characterization test"). Seconds in labels are normalized. The snapshot is never rewritten during the feature.

**Rationale**: answer 8a. The existing page tests check a few chat elements (`test_ask_the_agent`, the 014a retrieval
step, the chat records of `tests/ui/test_main_page.py`); the move touches every renderer, so the whole output needs a
pin taken before it.

**Alternatives considered**: a screenshot comparison in a browser (not offline-stable, and not asked for); asserting
each element by hand (long, and easy to leave gaps).

## R-13: API tests

**Decision**: `tests/api/test_chat.py`, on feature 035's `tests/api/conftest.py` fixtures (the app on the harness
knowledge base, the session header, planted stores, `joined_jobs`, `harness.JobRecorder` and `ModelGuard`), one test
per route and refusal, the conversation's entries for every moment of R-04, the slot (R-05), the selected line (R-06),
the cap (R-07), the pointers (R-08), a question whose start fails, the secrets and the response time as feature 035
measures them, and adversarial messages. `take_message` itself is unit-tested in `tests/unit/test_conversation.py`.

**Rationale**: feature 035's pattern; the slot's tests reuse its two-session set-up in `tests/api/test_jobs.py`
without changing it.

## R-14: Component tests

**Decision**: `web/src/features/admin/chat/*.test.tsx` with feature 039's `renderWithApi` and `json` helpers on the
fixtures of R-10, one file per component; answers that contradict the usual rules and hostile text, as 039's tests do.

## R-15: The React suite's tests

**Decision**: `tests/e2e-react/agent-chat.spec.ts`, marked `FEATURE = "040"`, importing `test` and `expect` from
`./react-fixtures`; it uses the existing helpers (`checkSample`, `checkLines`, `setDelay`, `openLine`) and the page
object's new chat locators. A question that waits for another session's turn is tested through the API and the
components, not in the browser: the suite's cleanup drops only the tab's own session, and a second session left behind
could hold the process-wide slot for the next test. The limits of SC-003 are explicit timeouts (`{ timeout: 2_000 }`
for a running check's finished step, `{ timeout: 1_000 }` for an action that needs no model), which the suite's README
treats as expectations, never raised. The file ends with a test that names SC-007 and asserts that the offline API's
`GET /__test__/state` reports no key and no real client call.

**Rationale**: answer 6e and the suite's README (rules 1 to 6); `tests/unit/test_react_suite.py` checks every file of
the folder for the rules and the import.

## R-16: Documents

**Decision**: feature 035's contract gains a section for the chat's three routes and the question's job, each marked
"(feature 040)", as feature 039 marked its additions; the README's React section drops the chat from the two exceptions
and names the chat, and its API section the three routes; backlog item 40 records this feature; item 33's stage-2 list
keeps item 40 as "item 40 (the chat on the React Admin screen; built in feature 040)", which a documents pull request
after the merge marks "done, PR #N", as items 38 and 41; item 33's stage-3 paragraph names the gap of answer 1A and the
new item 44 (a pasted text the sorting rule takes for a question reaches the agent unfenced); the React suite's README
names the question's scripted answer. 039's spec and contracts stay as they are (answer 8b).
