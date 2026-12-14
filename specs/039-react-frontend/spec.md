# Feature Specification: React Frontend over the API

**Feature Branch**: `039-react-frontend`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Backlog item 33, stage 2: React frontend over the stage 1 API (feature 035). Spec number
039 (force it; 018-038 are backlog items or specs). Streamlit stays unchanged and runs in parallel until parity is
confirmed (stage 3 retires it). Before stage 2 (in the spec PR, docs only): amend through /speckit-constitution
Principle VI and the UI Design Contract's styling rule so a React UI may run beside Streamlit, and update CLAUDE.md's
"Native Streamlit only" rule, as backlog item 33 says. Visual reference: docs/design/mockup/ (check-shipment.dc.html,
admin.dc.html, README.md) in the main checkout, untracked. The coordinator copies it into the spec branch under
specs/039-*/design/. It is Design-canvas markup, not React: use it for layout, colours, spacing, copy and states.
Scope: a React + TypeScript app in web/ (Vite, Tailwind, shadcn/ui), two screens. Check shipment: goods-description
box (one or many lines) and file upload with sample invoice, origin picker beside the check button, count cards,
Accept all ready, Download CSV, progress while checking, line table (status, description + needs, HS code + conf.,
origin), detail panel with summary on top (code level boxes: chapter, heading, subheading, EU CN, TARIC; solid =
decided, dashed = to pick; copy button), jump links, then the four evidence blocks (description check + edit + re-check
+ shipper reply box; HS-6 candidates + other code + why; 5 nearest rulings; tariff with CN-8/TARIC-10 pick table, AD
column, auto-completed / confirmed-by-you, change the code at), fixed Accept / Ask shipper / Delete line with confirm,
replace-file confirm with counts and Download CSV first, shipper email EN/中文 with copy, empty state. Admin: rules,
data, cost, quality (+ audit export), agent chat. Every action calls an existing stage 1 endpoint; the frontend holds
no routing, gate, floor, lock or code logic. Decide in the plan: how the browser reaches the API (same origin served by
FastAPI vs. Vite proxy; the API's Host check and session token), and how Streamlit and React run side by side. Out of
scope: user accounts and roles (item 34), Shipments page, deployment (stage 4), per-line origin, language switch (item
6), new model outputs (understood-as, GRI basis, key fact), dark mode, logo. Tests: component/unit tests offline;
Playwright tests for the React UI against the API with the offline sample store (no model calls). No paid runs without
my approval and an estimate (2x rule). Send every clarify question to me and wait; don't settle them yourself.
Success: every function of today's Streamlit check page and Admin page is reachable in the React UI; the sample invoice
gives the same routes and codes in React as in Streamlit; the existing Streamlit tests pass unchanged."

## Background

What exists today, checked against `main` at c4cc120 on 2026-12-11:

- **Two ways in, one of them without a screen.** The Streamlit pages are the product: the clerk's main page and the
  Admin page at `/admin`. Since feature 035 there is also the API: an HTTP interface on 127.0.0.1:8000 over the same
  Streamlit-free functions the pages call. It opens a session, starts a check from text, from a file or from the
  bundled sample, reports a job by polling, returns the list of lines and one line's four evidence blocks, takes the
  decisions (accept, ask the shipper, a pick at the HS-6, CN-8 or TARIC-10, "change the code at"), the updates (edit
  and re-check, the shipper's reply, the deletion), the origin change, the shipper email draft, the two CSV exports
  and the admin reads and writes (rules, data, cost, quality). Every route, count, lock and text it returns is
  computed by the code the pages use. No browser calls it yet.
- **Why a second screen.** Streamlit limits the look and the handling of a commercial product (backlog item 33). The
  item replaces it in stages: stage 1 was the API; stage 2, this feature, is a browser front end over that API, in
  the layout of the author's mockup, beside the Streamlit pages; stage 3 switches over and retires Streamlit; stage 4
  deploys.
- **The visual reference.** `specs/039-react-frontend/design/` holds the mockup's two screens as Design-canvas files
  (`check-shipment.dc.html`, `admin.dc.html`) and a `README.md`. They are markup with sample data and click
  behaviour, not a program: they give the layout, the colours, the spacing, the copy and the states. Four things in
  them are not in today's backend and are left out: "Understood as", the GRI basis tags, "Key fact" and a per-line
  origin.
- **What the API does not serve.** Reading the pages and the mockup against the API's contract
  (`specs/035-api-layer/contracts/api.md`) on 2026-12-11 found these gaps; the Clarifications record what the author
  decided for each:
  1. the agent chat of the Admin page has no endpoint (feature 035 left it out);
  2. the line detail answers for the page's default pick only: on the Streamlit page the rulings' marks, the CN-8
     lines, the row's code and what "Accept" does all follow the candidate the clerk selects, before anything is
     written;
  3. the decided HS-6, CN-8 and TARIC-10 are not returned as values, only inside texts and the row's code cell, and
     the code level boxes need them;
  4. the CN-8's precedent is missing from the detail of a line at the TARIC-10 step, and the text of a queued typed
     line or re-check from the session's queue;
  5. the list of origin codes the Origin box offers;
  6. the confidence floor, which the mockup shows as a slider and the app keeps as a setting;
  7. the "Before you upload" notice of the hosted demo (feature 011).
- **The constitution.** Version 1.13.0, made in this feature's spec pull request, lets a React UI run beside the
  Streamlit UI: it lives in `web/`, reaches the app only through the API, holds no route, gate, threshold, floor,
  lock or code check of its own, and renders untrusted text as text. The Streamlit rules keep binding `app.py` and
  `ui/`.
- **Nothing here needs a model.** The front end adds no model call, and its tests run against an API started with
  recorded outputs, so the feature spends nothing.

## Clarifications

### Session 2026-12-11

Eleven questions went to the author through the coordinator (`orca orchestration ask`) on 2026-12-11, with the
constitution amendment's old and new wording, and the author answered them the same day. They are more than the five
questions `/speckit-clarify` allows: the author's rule is that every open point goes to the author and none is
settled by a guess.

- Q: The agent chat has no stage 1 endpoint. Should "Ask the agent" on the React Admin screen be built in feature
  039? → A: No (option B): it is a feature of its own, after 039 and before stage 3 (backlog item 40). At stage 2 the
  React Admin screen has Rules, Data, Cost and Quality. The chat, with Sources, Retrieval steps and the "What I can
  and cannot do" statement, stays on the Streamlit Admin page, and this spec records the exception.
- Q: May feature 039 extend the API's read responses where the React screen needs data that the backend computes but
  the API does not return? → A: Yes (option A): read-only additions under feature 035's rules. Each wraps an existing
  Streamlit-free function, has its offline API test first and is added to the API contract: optional query
  parameters on the line detail for the clerk's current pick, the decided codes as values in the row and the detail,
  the CN-8's precedent in block 4 and the queued text in the session view. No new write, no new model path, no rule
  in `api/`.
- Q: Where does the origin picker's list come from? → A: From the API (option A): the codes of the Streamlit Origin
  box, served read-only. The picker shows each code with the browser's own English country name, the code alone where
  the browser has none; the session's kept origin is pre-selected; there is no "(last used)".
- Q: Should the confidence floor appear on Admin › Rules? → A: Yes, read-only (option B): beside the threshold, as
  one read-only field added to the rules the API returns. The rules of the second answer apply to it: it wraps an
  existing Streamlit-free function, its offline API test comes first, it goes into the API contract, and it adds no
  write and no rule in `api/`.
- Q: How does the React UI show the "Before you upload" notice? → A: By the permanent line only (option A): under the
  goods-description box, with the privacy note and, as the author added, that the results are suggestions, not
  customs advice. The switchable notice of feature 011 comes with deployment (stage 4) and is a recorded exception
  until then.
- Q: The QA platform's workflows start only Streamlit (backlog item 38). What happens at stage 2? → A: They stay as
  they are (option A), with the root browser-test setup, `tests/e2e-browser` and the `browser-tests` check. The React
  tests are written in this feature, not generated, and run in a new job of `tests.yml` on every push and pull
  request, with no key and no model. Item 38 becomes a precondition of stage 3, and the author adds the new job to
  the required checks once it is green.
- Q: Does the Check shipment header link to Admin? → A: No (option A): Admin keeps its own address, `/admin`, with a
  link back to Check shipment.
- Q: Which words do the status chips and the count cards use? → A: The API's (option A): Ready, Accepted, Review, Ask
  shipper and Checking… on the chips; "Ready to accept", "Needs review" and "Ask shipper" on the cards, plus the
  mockup's "All lines" card with the API's line count; all in the mockup's look and colours, ask shipper blue.
- Q: In fourteen details the mockup differs from today's behaviour or from what the API returns. Does the React UI
  follow the API and today's behaviour in all of them? → A: Yes, in all fourteen (option A):
  1. the table is in the API's order (ask shipper, review, ready, accepted, checking), 50 lines a page;
  2. block 3 shows the vote by code with the rulings' countries, the captions, why the line waits and each
     candidate's precedent; the mockup's five single rulings with their texts are a new output;
  3. the TARIC-10 pick opens on the pre-selected subdivision (the suggestion, else the first) and "Accept" confirms
     it;
  4. status texts, lock reasons, the reasons at the two decision buttons, explanations, the decided line and the
     email are the API's texts; the button reads "Accept" or "Accepted", with the picked code beside it;
  5. the replace confirm shows the API's four counts (lines, accepted, ready to accept, needing action);
  6. "Checked against CN / TARIC 2026" becomes the API's snapshot caption with its dates;
  7. the delete confirm says "The audit trail keeps the deletion and its time." (the record's actor is "clerk" until
     item 34);
  8. the Admin heading says "For the operator. The clerk's work happens on Check shipment.";
  9. Admin › Data shows the API's statements as they read today, one per card, and keeps the disabled "Refresh data
     (later)" button;
  10. Admin › Quality shows today's rows and captions (Run, CN-8 exact, HS-6 top-3);
  11. Admin › Cost shows today's figures in euros, with no footnote on charged prices;
  12. the goods-description box takes one description per line, and its placeholder does not offer "a shipper's
      message";
  13. a file's kind and size are checked by the API when its check starts, not at the drop;
  14. after "Accept" the panel stays on the line and shows its new state.
- Q: Are the "Try:" example chips under the goods-description box included? → A: Yes (option A), as in the mockup.
- Q: Is the constitution amendment's wording approved? → A: Yes (option A): constitution 1.13.0 and the CLAUDE.md
  rule are approved as written.

With the answers the author restated the success criterion: every function of today's Streamlit check page and Admin
page is reachable in the React UI, except the exceptions this spec records, the agent chat and the switchable notice.

The spec review of round 1 (2026-12-11) found that the answers change six assertions of existing tests, in four
files, and that the plan had settled this itself. The question went to the author, who decided it the same day:

- Q: May these existing tests change: the three assertions on the rules that `GET /session/rules` returns
  (`tests/api/test_admin.py`), the assertion on a queue entry (`tests/api/test_checks.py`), the assertion that pins
  the jobs of `tests.yml` (`tests/unit/test_qa_workflows.py`) and the assertion on the message that lists the app
  paths (`tests/unit/test_check_traceability.py`)? → A: Yes, all four changes (option A). The rules assertions gain
  the floor (answer 4), the queue entry gains its texts (answer 2), the job list becomes `offline-suite` and
  `web-tests` (answer 6), with a new assertion that no job of `tests.yml` reads a secret or sets `OPENROUTER_API_KEY`,
  and the message gains `web/`, since `web/` joins the app paths. Each change comes before the code that needs it.

The spec review of round 2 (2026-12-11) passed. Its fix for one finding, a request that fails while the API still
answers, left four points open. They went to the author, who decided them the same day:

- Q: A request that fails while the API still answers is shown at the control that sent it. Where does it show when no
  control sent it, as for a read? → A: In one destructive box under the header with "Dismiss" (option A); the box goes
  with that read's next answer.
- Q: Which sentences does such a failure show? → A: As proposed: "The request failed: the API answered {status}. Its
  terminal shows the error."; "The request failed: no answer came back." when no answer came at all; and for a file's
  upload "The file could not be sent. It may be over the upload limit."
- Q: Does the browser test keep the 25 MB upload when the API's refusal does not reach the page? → A: Yes. It accepts
  either upload sentence, "The file is too large to check." or "The file could not be sent. It may be over the upload
  limit.", and never "The API cannot be reached".
- Q: Does a failed "Accept" show its sentence by itself, not after "Not confirmed:"? → A: Yes, and the author added a
  rule: after any failed write (accept, ask shipper, delete, pick, reply, re-check, origin), the front end re-reads
  the affected line or session, so the screen shows what the API actually stored. One test covers a failed "Accept"
  followed by that read.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The clerk checks goods descriptions or a file and follows the check (Priority: P1)

The clerk opens the Check shipment screen. Before anything is checked it shows the input card and an empty state. The
clerk types one or several goods descriptions, one per line, or drops a packing list or an invoice, or loads the
sample invoice, picks the origin beside the check button and starts the check. While it runs the screen shows the
running step and the time, and the lines fill in; when it ends, the count cards and the table say what each line
needs.

**Why this priority**: nothing else on the screen has data without a check, and it is the path the parity check with
the Streamlit page drives.

**Independent Test**: offline, against the API started with the offline sample store: the sample invoice checked
through the screen's own buttons, the table and the cards compared with the Streamlit path on the same recorded
outputs.

**Acceptance Scenarios**:

1. **Given** the screen with no shipment, **When** it loads, **Then** the empty state reads "No lines checked yet"
   with its one sentence of help, and no count card, table or email card shows.
2. **Given** no shipment, **When** the clerk types two descriptions on two lines, leaves the origin at CN and presses
   "Check lines", **Then** one check starts for two lines, the progress shows, and the table ends with two rows.
3. **Given** the upload tab, **When** the clerk presses "Load sample invoice" and then "Check all lines", **Then** the
   sample's 12 lines are checked and the cards show 1 line ready to accept, 7 to review and 4 to ask the shipper, as
   the Streamlit page shows for the same sample.
4. **Given** a running check, **When** the clerk watches, **Then** the running step and the elapsed seconds show and
   follow the job within two seconds, a line still being checked reads "Checking…" and does not open, "Accept all"
   is hidden, and "Download CSV" is disabled with the reason "Wait for the running check".
5. **Given** a checked shipment, **When** the clerk drops another file and presses "Check all lines", **Then** a
   confirm names the file and says how many lines, accepted lines, ready lines and lines needing action the open
   shipment holds, with "Download CSV first", "Cancel" and "Replace"; nothing changes before "Replace".
6. **Given** a `.docx`, or a file over the 20 MB limit, **When** the clerk starts its check, **Then** the reason shows
   beside the upload and nothing else changes: the API's own sentence; or, for a file so large (25 MB) that the API
   stops reading it and answers with no sentence of its own, "The file is too large to check."; or, when that answer
   does not reach the page, "The file could not be sent. It may be over the upload limit.", unless the front end ended
   the upload at its time limit (data-model.md §5): then "The request failed: no answer came back."
7. **Given** a running check, **When** the clerk types one more description and presses "Check lines", **Then** it is
   shown as waiting and is checked when the running job ends.
8. **Given** a check that ends with an error, **When** the clerk looks at the screen, **Then** the error sentence
   shows ("The check did not finish: …") and each line the check left unchecked reads "Check failed".
9. **Given** the goods-description box, **When** the clerk clicks one of the three examples after "Try:", **Then**
   the box holds that example and nothing is sent before "Check lines".

---

### User Story 2 - The clerk opens a line, reads its evidence and decides (Priority: P1)

The clerk clicks a line. The detail panel beside the table shows the line's summary on top: its code by level in five
boxes (chapter, heading, subheading, EU CN, TARIC), solid where the code is decided and dashed where it is still to
pick, with a button that copies the code. Jump links lead to the four evidence blocks in one scroll: the description
check, the HS-6 candidates, the similar rulings and the tariff. "Accept", "Ask shipper" and "Delete line" stay fixed
at the bottom of the panel. The clerk accepts a line, picks or types another HS-6, picks a CN-8 or a TARIC-10,
changes a decided code, or sends the line to the shipper.

**Why this priority**: deciding is the clerk's job, and the panel is where the product shows its work.

**Independent Test**: offline: each line state of the existing page harness rendered from the API's own answers for
it, and each decision driven through the screen against the offline API, with its effect on the table, the cards and
the panel.

**Acceptance Scenarios**:

1. **Given** a line to review, **When** the clerk clicks it, **Then** the panel shows the line's number and the
   shipment's line count ("Line 2 · 12 lines"), the status chip, the description, the five level boxes with the
   suggested HS-6 dashed, the jump links and the four blocks, with the pre-selected candidate chosen.
2. **Given** a line to review with three candidates, **When** the clerk selects the second candidate, **Then** the
   rulings' marks, the CN-8 lines under that code and the "Accept" button follow the selection, and nothing is
   written; **when** the clerk presses "Accept", **then** the HS-6 is decided as the clerk's choice, the chapter,
   heading and subheading boxes turn solid, and the CN-8 and TARIC steps run in the background.
3. **Given** a line whose CN-8 has several subdivisions, some of them under anti-dumping, **When** the clerk opens it,
   **Then** the pick table lists each subdivision with its description, its duty and its anti-dumping, a suggested
   one marked as a model estimate with its confidence, and the pre-selected one picked; **when** the clerk picks one
   and presses "Accept", **then** the TARIC-10 reads "confirmed by you" and all five boxes are solid.
4. **Given** a Ready line whose TARIC-10 was completed by rule, **When** the clerk opens it, **Then** the decided
   line says how each code was decided ("auto-completed" for the TARIC-10); **when** the clerk presses "Accept",
   **then** the line reads "Accepted".
5. **Given** a line flagged by an ICS2 term, **When** the clerk opens it, **Then** "Accept" is disabled with the lock
   reason the API gives, "Ask shipper" is disabled with its reason, and the question for the shipper shows in the
   description block.
6. **Given** a decided line whose HS-6 has several CN-8 lines, **When** the clerk chooses "Change the code at" CN-8,
   picks another line and presses "Accept", **Then** the CN-8 is the clerk's and the TARIC step runs again.
7. **Given** three Ready lines, **When** the clerk presses "Accept all 3 ready", **Then** the three lines read
   "Accepted" and the cards follow.
8. **Given** a line to review, **When** the clerk presses "Ask shipper", **Then** the line's chip reads "Ask shipper",
   its question shows, and the email card counts one more question.
9. **Given** a typed HS-6 that is malformed or not in the nomenclature, **When** the clerk presses "Accept", **Then**
   the reason the API gives shows as "Not confirmed: …" and nothing changes.
10. **Given** a line with a decided code, **When** the clerk presses the copy button, **Then** the clipboard holds
    that code's digits.

---

### User Story 3 - The clerk updates a line: edit, reply, delete (Priority: P2)

The clerk corrects a description and has the line re-checked; pastes the shipper's reply into the reply box of a line
that asks the shipper and has it re-checked; or deletes a line after a confirm.

**Why this priority**: the ask-shipper loop and the clean-up of a wrongly read line are daily work, but the screen is
useful without them.

**Independent Test**: offline, against the offline API: the edit, the reply and the deletion on the sample's lines,
with the other lines unchanged.

**Acceptance Scenarios**:

1. **Given** a line flagged as vague, **When** the clerk writes a clear description and presses "Re-check this line",
   **Then** the line reads "Checking…" with its step, then ends in review, never auto-accepted.
2. **Given** an emptied description field, **When** the clerk presses "Re-check this line", **Then** "Write the goods
   description first." shows and nothing is sent to a model.
3. **Given** a line that asks the shipper, **When** the clerk pastes the reply and presses "Apply reply and re-check",
   **Then** that line only is re-checked, and the panel shows what was read from the reply (material, part, use) and
   the contradiction note when the reply moves the goods to another chapter.
4. **Given** a checked shipment of 12 lines, **When** the clerk presses "Delete line" on line 3 and confirms, **Then**
   line 3 leaves the table, the cards, the CSV and the email, the panel moves on, and the confirm has said that the
   audit trail keeps the deletion.
5. **Given** a line a job is working on, **When** the clerk opens it, **Then** the edit, the reply, the deletion and
   both decision buttons are disabled with "a job is running on this line".
6. **Given** a job that runs on another line, **When** the clerk opens a line that asks the shipper, **Then** "Apply
   reply and re-check" is disabled with "Wait for the running check".

---

### User Story 4 - The clerk finishes the shipment: origin, email, CSV (Priority: P2)

The clerk changes the shipment's origin and the tariff follows with no model call; reads the email to the shipper in
English or Chinese and copies it; downloads the CSV.

**Why this priority**: these close the clerk's work on a shipment; they need the check and the decisions first.

**Independent Test**: offline, against the offline API on the checked sample: the origin change with its message, the
email in both languages against the API's draft, the CSV against the Streamlit page's bytes.

**Acceptance Scenarios**:

1. **Given** a checked shipment with origin CN, **When** the clerk picks US, **Then** a message reads "Origin US —
   TARIC rules re-applied to n lines, no model call", and the table's origin column and the tariff block show US.
2. **Given** no shipment, **When** the clerk picks US, **Then** a message reads "Origin US kept for the next shipment"
   and the next check opens its shipment with US.
3. **Given** two lines that ask the shipper, **When** the clerk looks under the table, **Then** the email card reads
   "2 questions ready for the shipper" with the draft in English; **when** the clerk switches to 中文, **then** the
   Chinese draft shows; **when** the clerk presses "Copy email", **then** the clipboard holds the subject and the
   body.
4. **Given** a checked shipment, **When** the clerk presses "Download CSV", **Then** the file has the name and the
   bytes of the Streamlit page's download.
5. **Given** a shipment with no line that asks the shipper, **When** the clerk looks under the table, **Then** no
   email card shows.

---

### User Story 5 - The operator uses the Admin screen (Priority: P3)

The operator opens the Admin screen at its own address and reads and sets the rules, reads the data statements, the
cost and the quality rows, and exports the audit trail.

**Why this priority**: the Admin screen is for the operator; the clerk's screen comes first.

**Independent Test**: offline, against the offline API: each section's values against the API's answers, the
threshold change against the lines it re-routes.

**Acceptance Scenarios**:

1. **Given** the Admin screen, **When** it loads, **Then** its sections are Rules, Data, Cost and Quality, and Rules
   shows the threshold at 85, the confidence floor beside it as a value that cannot be changed, and the hybrid search
   switched on.
2. **Given** a checked shipment, **When** the operator sets the threshold to 90, **Then** the value is kept, and the
   Check shipment screen shows the lines as the API routes them now.
3. **Given** the Data section, **When** the operator opens it, **Then** the rulings statement, the TARIC statement,
   the releases in use when there are any, the model and the knowledge-base statement read as on the Streamlit Admin
   page, with the freshness warning when a part is old.
4. **Given** a session whose first shipment was replaced, **When** the operator opens Cost, **Then** this shipment's
   tokens, cost in euros, lines and check time and the session's tokens and cost show.
5. **Given** a checked shipment, **When** the operator opens Quality and presses "Export audit trail", **Then** the
   audit CSV downloads under the Streamlit page's file name; with no shipment the button is disabled.
6. **Given** the Check shipment screen, **When** the clerk looks at its header, **Then** it holds no link to Admin;
   **given** the Admin screen, **when** the operator presses "Check shipment" in its header, **then** the Check
   shipment screen shows with its shipment as it was.

---

### User Story 6 - The front end adds no rule of its own, and Streamlit stays as it is (Priority: P1)

The author keeps the guardrails in the tested Python code: the front end shows what the API returns and decides
nothing. The Streamlit app is unchanged and runs beside the React UI, each with its own shipment, until parity is
confirmed.

**Why this priority**: a second screen must not become a second copy of the routing, and the product must not regress
while its replacement is built.

**Independent Test**: offline: the front end fed answers that contradict the usual rules shows exactly those answers;
hostile text shows as text; the Streamlit tests pass unchanged; the feature's whole test run makes no model call.

**Acceptance Scenarios**:

1. **Given** the feature's branch, **When** the offline suite runs without a key, **Then** every Streamlit page test
   passes unchanged and no file under `app.py` or `ui/` differs from `main`.
2. **Given** an answer in which a line flagged by a stop word may be accepted, or a Ready line may not, **When** the
   front end shows that line, **Then** its chip, its buttons and its reasons are the answer's, not a rule's.
3. **Given** a description, a file name, a reply or an error text that holds markup or a script, **When** it shows
   anywhere on the two screens, **Then** it shows as text and nothing runs.
4. **Given** one machine, **When** the Streamlit app, the API and the React UI are started as the quickstart says,
   **Then** both screens work at the same time, each on its own shipment.
5. **Given** the demo password set for the API, **When** the React UI loads, **Then** it asks for the password, shows
   "Wrong password." for a wrong one, and works after the right one, which it keeps out of the address bar and the
   browser's storage.
6. **Given** a shipment on screen, **When** the API process is restarted, **Then** the screen says that the session
   was lost and starts empty with a new session.
7. **Given** the two screens in use, **When** the browser's requests are recorded, **Then** every request goes to
   the UI's own address, none to another host.

---

### Edge Cases

- **The API does not answer.** The API is stopped or is still loading its knowledge base: a request fails, or the web
  server in front of the API answers with an error of its own, and a read of the API's health, made at once, gets no
  answer either. The screen says that the API cannot be reached and how to start it, keeps trying, and recovers by
  itself when the API answers. When only one request fails and the API still answers (an unexpected error inside the
  API, an upload that breaks off), the failure shows at the control that made the request, or in a notice of its own,
  and the rest of the screen keeps working. After a failed write the screen reads the affected line or session again
  and shows what the API stored.
- **The session is gone.** The API keeps sessions in memory, so a restart loses them: the next answer is "session not
  found", and the screen opens a new session and says the earlier shipment is gone. Reloading the page keeps the
  tab's session and its shipment; the password, when one is set, is asked again (the plan's decision).
- **A job runs.** One job runs at a time per session. A typed check, a re-check and the steps after a decision wait
  in the queue and are shown as waiting; a file or sample check and a shipper's reply are refused with "Wait for the
  running check", so their controls are disabled with that reason. A line whose own step the job runs or holds reads
  grey; every line the job covers has its controls disabled with "a job is running on this line", and a check covers
  every line of the shipment, so a line whose own steps are done keeps its chip then.
- **Another session's check runs.** The API runs one check at a time for all sessions; a check that waits reads
  "Queued: check, waiting for another session's check" and starts by itself.
- **The API refuses an action.** Every refusal comes with its reason, which the screen shows beside the control:
  a locked line, "Accepted; pick another code to change it", "This line asks the shipper already", a code that does
  not exist, an origin that is not two letters, a description over 300 characters, more than 200 lines.
- **A long shipment.** The table shows 50 lines a page in the API's order. Turning to another page of the table
  leaves the open line in the panel; a line that opens by itself turns the table to its page.
- **A line with no candidate, or no relevant ruling.** The panel says so with the API's caption and offers the typed
  code.
- **TARIC not loaded or not available for the code.** The code stops at 8 digits with the note; the TARIC box stays
  dashed and no TARIC-10 can be picked.
- **Hostile or odd text.** Markup, scripts, very long words, Chinese, mixed Chinese and English, emoji and control
  characters in descriptions, file names, replies and model texts show as text, wrap inside their cell and never
  break the layout.
- **The clipboard is not available.** The copy buttons say that copying failed and leave the text selectable.
- **A narrow window.** Below the width at which the table and the panel fit side by side, the panel goes under the
  table; nothing is cut off.
- **Two tabs.** A new tab opens a session of its own. A duplicated tab copies the first tab's session reference and
  so shares its session; one session in two tabs is not supported (accounts are item 34), and each tab then sees the
  other's changes only at its next read.
- **A download while a check runs.** The CSV is refused by the API then, so the button is disabled with the reason.
- **Deleting the open line, or the last line.** The panel moves to the next line, or closes when no line is left;
  the empty state does not return while the shipment is open with no line.

## Requirements *(mandatory)*

### Functional Requirements

**The two screens, the gate and the session**

- **FR-001**: The front end MUST offer two screens at their own addresses: Check shipment at `/` and Admin at
  `/admin`, each with the header of the design reference. The Check shipment header holds no link to Admin; the
  Admin header links back to Check shipment, and going there keeps the session and its shipment.
- **FR-002**: Both screens MUST follow the design reference (`specs/039-react-frontend/design/`) in layout, colours,
  spacing, fonts and states: the page background `#F6F7FB`; white cards with 16 px corners and the border each
  reference draws (`#ECEDF3` on the main cards of Check shipment, `#E4E4E7` on its count cards and on the Admin
  screen); controls with 8 px corners; the accent `#4F46E5`; the text colours `#09090B`, `#52525B` and `#71717A`;
  Inter for Latin text and a Chinese font (Noto Sans SC) for Chinese, at a base size of 14 px; a content width of at
  most 1440 px; the table on the left and the detail panel on the right. The four things the reference's README leaves
  out ("Understood as", the GRI basis tags, "Key fact", a per-line origin) and the footer "Mockup · sample lines and
  figures" MUST NOT appear. Each other difference from the reference is listed in `contracts/ui.md` §6 with its
  reason.
- **FR-003**: When the API asks for the demo password, the front end MUST show one password field before anything
  else, send the entered password with every request, and show the API's text for a wrong one. The password MUST be
  kept in the page's memory only: never in the address, in the browser's storage or in a log line. When the API asks
  for none, no field shows.
- **FR-004**: The front end MUST open a session with the API when it starts without one and send the session's reference
  with every session request in the request header, never in an address. A reload of the tab keeps the session. When the
  API answers that the session is not found, the front end MUST open a new session and tell the clerk that the earlier
  shipment is gone. The Check shipment screen then starts over for the new session: the lines, the open line, the open
  tab, any open confirm, the lost session's job alerts and the box of a read of it are reset, while the clerk's unsent
  input, the typed descriptions and the file waiting to be checked (the sample included), stays, and the goods box keeps
  the focus if it had it. That input also stays through the notice that the API cannot be reached, the password field
  and a visit to Admin.
- **FR-005**: When the API does not answer, because it is stopped or still starting, the front end MUST say that the
  API cannot be reached, name the command that starts it, keep trying and recover by itself. The API counts as not
  answering only when a request gets no answer, or only an error that is not the API's own, and a read of the API's
  health, made at once, gets none either; when that read is answered, the failure is the one request's and is shown as
  FR-037 says, not as this notice. The front end MUST also show the knowledge base's state the API reports: the
  snapshot caption (the TARIC snapshot's date and the rulings' date) near the origin picker, the freshness warning
  when a part is old, and each release that could not be fetched as an error.
- **FR-006**: The front end MUST send requests to its own address only. Fonts, styles and scripts are served with the
  front end itself; no request goes to another host, and nothing is sent to a shipper or to customs.

**Starting a check**

- **FR-007**: The input card MUST have two tabs, "Goods description" and "Upload file". The goods-description box
  takes one description per line, in Chinese, English or both, and its placeholder says so; "Check lines" sends each
  non-empty line as one description. The check joins the open shipment or opens one; it never replaces a shipment. An
  empty box is not sent. The API's refusals (a description over 300 characters, more than 200 lines, a shipment over
  200 lines) show with their reason, and the box keeps its text. Under the box, three fixed examples after "Try:"
  fill the box when clicked and send nothing. Under the box, in the Goods description tab, stands the line "Describe
  the goods only: no names, prices or customer details. The text is sent to an AI model. The results are suggestions,
  not customs advice."
- **FR-008**: The upload tab MUST take one file, dropped or browsed (PDF, Excel, CSV, JPG, PNG), show "Ready to check:
  {name}" and the hint "about 1 minute for 30 lines", and start its check with "Check all lines", which is disabled
  until a file or the sample waits. "Load sample invoice" makes the bundled sample the waiting file. The file's kind
  and size are checked by the API when the check starts, and its message shows beside the upload. A file over the
  upload limit, which the API stops reading and refuses with no sentence of its own, reads "The file is too large to
  check." there; when that refusal does not reach the page, it reads "The file could not be sent. It may be over the
  upload limit.", unless the front end ended the upload at its time limit (data-model.md §5): it then reads "The
  request failed: no answer came back."
- **FR-009**: An origin picker MUST sit beside the check button in both tabs, pre-selected with the origin the session
  keeps (CN at first). A check that opens a shipment takes the picked origin; a check carries the origin only while no
  shipment is open, since with one open the API keeps the open shipment's. A check that the front end sends again in a
  new session, after the API answered that the session is not found, carries the origin the picker shows: none when the
  lost session had a shipment, so that the new session's kept origin applies and never the lost shipment's; the clerk's
  picked origin when it had none, and the picker keeps showing that origin throughout. Picking another origin while a
  shipment is open re-applies the tariff rules with no model call and shows the API's message; with no shipment the
  origin is kept for the next one, with the API's message. A refused origin shows the API's reason and the picker
  returns to the kept origin. A running job does not block the change. The picker lists the origin codes the API serves,
  the codes of the Streamlit Origin box, each with the browser's English name of the country and the code alone where
  the browser has none, and narrows as the clerk types.
- **FR-010**: When the API refuses a file or sample check because a checked shipment is open, the front end MUST show
  a confirm with the API's question, the open shipment's counts as the API returns them (lines, accepted, ready to
  accept, needing action), and three buttons: "Download CSV first", "Cancel" and "Replace". Only "Replace" repeats
  the request with the confirmation; "Cancel" leaves everything as it is.
- **FR-011**: While the session's job slot is taken, the upload, "Load sample invoice" and "Check all lines" MUST be
  disabled with the reason "Wait for the running check"; "Check lines" stays available, and its lines wait in the
  queue.

**Progress, the cards and the table**

- **FR-012**: While a job runs or waits, the front end MUST show its progress, read from the API at most once a
  second and at least every two seconds: the job's label, which carries the running step and the elapsed seconds,
  and under it the steps finished so far, each with its tool, its summary and its seconds; the table and the cards
  refresh in the same rhythm, so lines fill in as they are checked. While no job runs, the status line stands in the
  label's place. A typed check or a re-check that waits in the queue is listed with its text (of an edit, its
  non-empty parts) and with what it waits for; a check that waits for another session's check is listed with the
  API's label; the steps that wait after a decision show on their line of the table, not in this list. When a job
  ends with an error, its error sentence shows until the clerk dismisses it. The front end never polls faster than
  once a second; when a poll shows that a job has ended, it reads the line list, the open line's detail, the email
  draft and the cost once more at once, so that the final list is not stale; polling stops when no job runs or waits.
- **FR-013**: After the first line exists, the screen MUST show four count cards with the API's counts, "All lines",
  "Ready to accept", "Needs review" and "Ask shipper"; "Accept all K ready" with the API's label when K is at least 1
  and no check runs; and "Download CSV", disabled with the reason while a check runs. The page head names the
  shipment: its file or reference and its line count. A status chip carries the API's word for the line (Ready,
  Accepted, Review, Ask shipper, Checking…) in the design reference's colours: ready green, accepted dark green,
  review amber, ask shipper blue, checking grey.
- **FR-014**: The table MUST list the lines in the API's order, 50 a page with a page control, in five columns: the
  line number; the status chip, with the line's status text as its tooltip; the description as filed, with what the
  line needs, or its current description, beneath; the HS code with its note and the confidence; the shipment's
  origin. The open line's row shows the code and the confidence the API returns for the candidate the clerk has
  selected, before anything is written. A line still being checked does not open. Clicking a line opens it in the
  detail panel and marks its row; the table's foot reads "Click a line to open it · Confidence is a model estimate,
  not a calibrated probability".
- **FR-015**: Before any line exists, the screen MUST show the empty state of the design reference in place of the
  cards, the table and the panel. When the check of a single typed line ends, that line opens by itself.

**The detail panel**

- **FR-016**: The panel's head MUST show the line's number and the shipment's line count as two facts ("Line 12 · 11
  lines": a line keeps its number when another is deleted, so the number can be higher than the count), the status
  chip, the line's current description and its status text; the contradiction note when the line has one; and what
  was read from a shipper's reply (material, part, use) when the line has it.
- **FR-017**: The summary MUST show the line's code by level in five boxes labelled Chapter, Heading, Subheading,
  EU CN and TARIC, two digits each: solid for a level whose code is decided, dashed for a level still to pick, with
  the suggested digits where the API suggests a code and a placeholder where it gives none; the legend "Solid:
  decided · dashed: still to pick"; the chosen candidate's confidence with the rulings' agreement caption; and a copy
  button that names the code it copies, the most specific decided code or else the suggested HS-6, and puts its
  digits on the clipboard. Which code is decided at which level is read from the API as values; the front end only
  cuts a code into its two-digit groups. The summary carries the API's snapshot caption, and it does not show for a
  line that asks the shipper or is being checked.
- **FR-018**: Under the summary the panel MUST offer jump links to its four blocks, "1 Description", "2 HS-6
  candidates", "3 Similar rulings" and "4 Tariff", which scroll inside the panel; "Accept", "Ask shipper" and "Delete
  line" stay fixed at the panel's foot.
- **FR-019**: Block 1, Description, MUST show the original text; the result of the stop-word check; the customs
  wording caption when the line has one; for a line that asks the shipper, the reason and the question, which can be
  copied; the description field with "Re-check this line"; and, on a line that asks the shipper, the reply box with
  "Apply reply and re-check".
- **FR-020**: Block 2, HS-6 candidates, MUST list up to three candidates as one choice, each with its code, its
  label, its confidence and its "history only" mark, opened on the API's pre-selection, and "Other HS-6 code" with a
  typed code, which holds the line's typed code when it has one. Under the choice it shows why the model chose the
  selected candidate, with its citation notes, and the caption that confidence is a model estimate.
- **FR-021**: Block 3, Similar rulings, MUST show the vote of the nearest rulings: each code among them with its
  rulings' countries and a mark for whether it is the selected code; the API's captions (how many agree, no relevant
  ruling, the chapters' veto, chapters not indexed); why the line waits for the clerk, when it does; and each
  candidate's precedent with its reference, member state, code, validity, description and link. The marks and the
  agreement caption follow the candidate the clerk selects, as the API answers for that selection.
- **FR-022**: Block 4, Tariff, MUST show what the API's plan says for the line and the clerk's pick, with the
  shipment's origin and the snapshot date: the caption when no code is chosen; the CN-8 lines under a code that is
  not decided yet, with "CN-8 and TARIC-10 follow when you accept this code."; the CN-8 pick table (code,
  description, precedent, confidence labelled a model estimate, pick) with its two explanation lines; the TARIC-10
  pick table (code, description with the "suggested" mark and its confidence, duty, anti-dumping, pick) with its
  explanation lines, the CN-8's precedent, the note when no suggestion could be made, and the caption that a
  suggestion is never written without confirmation; for a decided
  line, who decided each code ("auto-completed", "confirmed by you" and the other texts of the API), the CN-8 and
  the TARIC-10 with the duty line or the note why the code stops at 8 digits, and "Change the code at" with the
  levels the API offers; the requirements; and, for the shown subdivision, all measures in their three groups as the
  API returns them, the link to EU TARIC and the EZT-online link with the code to copy.
- **FR-023**: "Accept" and "Ask shipper" MUST be available exactly when the API says so for the clerk's pick, with the
  API's label, the code the pick would write beside it, and, when unavailable, the API's reason shown at the buttons.
  When the clerk selects another candidate, types a code, opens "Change the code at" or picks a CN-8 or a TARIC-10,
  the front end asks the API for that pick and shows its answer in blocks 3 and 4 and at the buttons; nothing is
  written before "Accept". "Accept" sends the pick: the selected or typed HS-6, the picked CN-8 or the picked TARIC-10
  at its level, or the plain acceptance. "Ask shipper" asks what the API's answer for the pick names: with another
  HS-6 selected it asks the plain question, as the Streamlit page does, also on a line at the TARIC-10 pick. A form
  opens on the API's pre-selection, the TARIC-10 pick included. After a decision the panel stays on the line and shows
  its new state, and a refusal shows as "Not confirmed: {reason}" with nothing changed. A decision whose request
  failed shows the front end's sentence by itself, not after "Not confirmed:", and the line is read again (FR-037).
- **FR-024**: "Delete line" MUST ask first ("Delete line n? It leaves the table and the CSV export. The audit trail
  keeps the deletion and its time."), with "Cancel" and "Delete"; after the deletion the line leaves the table, the
  cards, the CSV and the email, and the panel moves to the next line or closes.
- **FR-025**: While a job covers the open line, the panel MUST show its running or queued step, and the edit, the
  reply, the deletion, the picks and both decision buttons MUST be disabled with the API's reason.

**Updating a line and finishing the shipment**

- **FR-026**: "Re-check this line" MUST send the description field's text and show the job as it runs; the API's
  refusals ("Write the goods description first.", "Not re-checked: …") show at the field. "Apply reply and re-check"
  MUST send the reply box's text for the open line; its refusals (an empty reply, a reply over 1,500 characters)
  show at the box. While the session's job slot is taken, the button is disabled with the reason "Wait for the
  running check", as the upload is (FR-011), since the API takes no reply then; on a line that a job covers, the
  reason is the API's of FR-025 instead (User Story 3, scenarios 5 and 6).
- **FR-027**: While the shipment has a line that asks the shipper with a question, a card under the table, "Email to
  the shipper", MUST show how many questions are ready, the API's draft in English or, after the switch, in Chinese,
  and "Copy email", which puts the draft's text on the clipboard. Nothing is sent.
- **FR-028**: "Download CSV", on the screen and in the replace confirm, MUST save the API's CSV under the API's file
  name, Chinese file names included.

**The Admin screen**

- **FR-029**: The Admin screen MUST show its heading, the sentence "For the operator. The clerk's work happens on
  Check shipment.", and its sections in the design reference's side list: Rules, Data, Cost and Quality. It offers no
  agent chat at stage 2 (the Clarifications; backlog item 40).
- **FR-030**: Rules MUST show the auto-accept threshold as a slider over the range the API accepts (60 to 99, the
  API's own bounds: it refuses a value outside them), with its value and the sentence on what it does; beside it the
  confidence floor the API returns, as a value that cannot be changed, with one sentence on what it does; and the
  hybrid-search switch. A change of the threshold or the switch is written through the API, and the screen then shows
  the API's values.
- **FR-031**: Data MUST show the API's statements as they read: the rulings, the TARIC snapshot, the releases in use
  when there are any, the model and the knowledge base, with the freshness warning when there is one and each
  release that could not be fetched, and the disabled "Refresh data (later)" button.
- **FR-032**: Cost MUST show this shipment's tokens, cost in euros, lines and check time, and the session's tokens
  and cost in euros, a cost under one cent with three decimals.
- **FR-033**: Quality MUST show the API's evaluation rows and captions, or "No evaluation run yet.", the sentence on
  where the full history is, and "Export audit trail", which saves the API's audit CSV under its file name and is
  disabled while no shipment is open.

**Rules for the whole front end**

- **FR-034**: The front end MUST hold no rule of the product. Every route, count, code, confidence, lock, reason,
  offered level, pre-selection and availability it shows is read from the API's answer, and it MUST show an answer
  that contradicts the usual rule as it is. What it may compute is presentation only: which tab, page, line and block
  are open; the picks the clerk has made and not yet sent; the split of the goods-description box at line breaks; the
  two-digit groups of a code the API returned; the format of a number; whether a job runs, from the job's state.
- **FR-035**: Every action MUST call an endpoint of feature 035, and every value shown MUST come from the API, as the
  plan's action-to-endpoint map lists them: the endpoints of feature 035 and the read-only additions of FR-048. The
  front end calls nothing else.
- **FR-036**: Text that comes from outside the program (descriptions, file names, shipper replies, model texts, the
  API's reasons and error texts) MUST be shown as text, never interpreted as markup, on both screens, in tooltips
  and in file names of downloads.
- **FR-037**: Every refusal and every failure MUST be shown to the clerk: a refusal with the API's reason, at the
  control it belongs to; a request that failed while the API still answers (an unexpected error inside the API, an
  upload that broke off), for which the API gives no reason, with a sentence of the front end that says so, at its
  control or, for a request that no control sent, in a notice of its own. That notice, the box under the header, also
  shows the API's reason for a read the API refuses; when it was the open line's first read, the panel closes, and since
  a closed panel is not read again, the box stays until "Dismiss" or until the line is opened again. After any write
  whose request failed (accept, ask shipper, a deletion, a pick, a reply, a re-check, the origin among them), the front
  end MUST read the affected line or session again, so that the screen shows what the API actually stored. Nothing fails
  silently, and a failed request never leaves a control looking as if it had succeeded.
- **FR-038**: The front end MUST be usable with the keyboard alone: every control reachable and operable, the focus
  visible, each control labelled, a status never told by colour alone, and a confirm that takes the focus and gives
  it back.
- **FR-039**: The UI text MUST be English, with Chinese and English shown together where the data holds both, and
  Chinese glyphs rendered correctly. The email draft may be Chinese.

**Streamlit, the tests and the documents**

- **FR-040**: The Streamlit app MUST stay as it is: no file under `app.py` or `ui/` changes, every existing Streamlit
  test passes unchanged, and the existing browser tests with their setup (`package.json`, `playwright.config.ts`,
  `playwright.global-setup.ts`, `tests/e2e-browser/`) are unchanged. The React UI is a separate program, started by
  its own command, and both run on one machine at the same time, each with its own session and shipment; the plan
  names the ports and the commands.
- **FR-041**: Offline tests of the front end's parts MUST cover each line state the page harness knows, each block
  of the panel, each control's enabled and disabled state with its reason, each refusal's display, the answers that
  contradict the usual rule (FR-034) and hostile text (FR-036). They run with no network, no key and no API process.
- **FR-042**: Browser tests MUST drive the React UI against the API started with the offline sample store and the
  recorded model outputs: the check of typed lines and of the sample, the progress, the decisions at each level, the
  edit, the reply, the deletion, the origin change, the replace confirm, the email, both downloads, the Admin
  sections, the gate and the lost session. They make no model call and need no key.
- **FR-043**: One check MUST compare the sample invoice in the React UI with the Streamlit path on the same recorded
  outputs: for each of the 12 lines the route, the chip, the status text, the code and the confidence; the counts;
  and the route and code columns of the two CSV downloads. Both shipments carry the same threshold, hybrid switch,
  override switch, floor and origin.
- **FR-044**: The feature's tests MUST run in CI on every push and every pull request, with no key and no model, as a
  new job of the existing test workflow (`tests.yml`). The QA platform's two workflows, the root browser-test setup,
  `tests/e2e-browser/` and the `browser-tests` check stay as they are and keep testing the Streamlit pages; the React
  tests are written in this feature, not generated by the platform. The unit test that pins the jobs of `tests.yml`
  (`tests/unit/test_qa_workflows.py`) changes first: it pins the two jobs, `offline-suite` and `web-tests`, and
  asserts that no job of the workflow reads a secret or sets `OPENROUTER_API_KEY` (the author's decision of
  2026-12-11).
- **FR-045**: The traceability check MUST treat `web/` as app code and read the front end's tests, so that a pull
  request that changes `web/` needs its `Spec-PR:` line and each requirement of this spec is traced by a test or
  justified in `traceability.md`. The script's message that lists the app paths names `web/`, and the unit test's
  assertion on that message changes with it, first (the author's decision of 2026-12-11).
- **FR-046**: The README MUST say how to start the React UI beside the Streamlit app and how its tests run; CLAUDE.md
  MUST list the new commands; backlog item 33 MUST record stage 2's state and what is left for stage 3. With this
  spec, backlog item 38 names stage 3 as the stage it is needed before, and the new backlog item 40 holds the React
  Admin chat.
- **FR-047**: Nothing in this feature MUST call a model or spend credits: no live test, no evaluation run. A paid
  run that a later step wants needs the author's approval first, with the command, an estimate and a cap of twice
  the estimate.

**The API's read-only additions**

- **FR-048**: The API MUST gain six read-only additions and nothing else. Each follows feature 035's rules: it wraps
  an existing Streamlit-free function or a value the store already holds, its offline API test is written first, it
  is added to the API contract (`specs/035-api-layer/contracts/api.md`), and it adds no write, no model call and no
  rule, gate, floor, lock, threshold or code check to `api/`:
  1. the line detail answers for the clerk's current pick when the request names it (the selected or typed HS-6, the
     level of "Change the code at", the picked CN-8 or TARIC-10), computed by the functions the Streamlit page calls
     with that pick; a request that names no pick is answered for the page's default pick, as today;
  2. the line detail carries the decided HS-6, CN-8 and TARIC-10 as values, each empty while it is undecided (the
     answer allows them in the row too; the table needs only the code cell the row already has, so the row stays as
     it is);
  3. the detail of a line at the TARIC-10 pick carries the CN-8's precedent;
  4. the session's queue entries carry the typed descriptions or the edit that waits;
  5. the origin codes of the Streamlit Origin box are served as a list;
  6. the rules carry the confidence floor: the open shipment's, else the configured one.

  The first addition is also tested against the Streamlit page itself: for a line of each kind, the page's blocks
  and its two buttons, with a pick made through the page's own widgets, equal the API's answer for that pick.

  Feature 035's tests keep passing: its guardrail tests as they are (the scan for Streamlit and routing imports
  covers the additions by itself), and its other tests unchanged except four assertions that pin a whole object an
  addition extends, three on the rules that `GET /session/rules` returns and one on a queue entry, which gain the
  new field (the author's decision of 2026-12-11). Tests of this feature repeat the secrets scan and the
  response-time check for the additions.

### Key Entities

- **Session (the browser's view)**: the reference the API issued, the kept origin, the rules, the job slot with its
  queue, and the session's cost; in the API's memory, lost when the API restarts.
- **Shipment**: the open shipment's reference, file name, origin and line count, as the API returns them.
- **Line row**: what the table shows for one line: number, chip, status text, description as filed, need, code with
  its note, confidence, route, whether it is ready or accepted, its lock reason, its question and its activity.
- **Line detail**: the four blocks of one line with the summary's values and the two actions' availability, as the
  API returns them for a pick.
- **Pick**: the clerk's choice in the panel that is not sent yet: the selected or typed HS-6, the level of "Change
  the code at", the picked CN-8 or TARIC-10. It lives in the page only and is dropped when the line is left.
- **Job**: one background run of the API (a check, the steps after a decision, a re-check, a reply): its reference,
  kind, state, label, steps, note and error.
- **Confirm data**: what replacing the open shipment loses: the line count and the accepted, ready and needs-action
  counts, and where the CSV is.
- **Email draft**: the subject, the body, the text to copy and the lines it covers, in English or Chinese.
- **Admin values**: the rules, the data statements, the cost of the shipment and the session, the quality rows.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every function of today's Streamlit check page and Admin page has its place in the React UI and a test
  that reaches it, as the plan's parity table lists them, except the two exceptions this spec records: the agent chat
  (with Sources, Retrieval steps and the "What I can and cannot do" statement) and the switchable "Before you upload"
  notice.
- **SC-002**: The sample invoice checked in the React UI gives, on the recorded outputs, the same route, chip, status
  text, code and confidence for each of its 12 lines, the same counts, and the same route and code columns in the
  CSV as the Streamlit path.
- **SC-003**: Every existing Streamlit test and browser test passes unchanged, and no file under `app.py`, `ui/`,
  `tests/e2e-browser/` or the root browser-test setup differs from `main`.
- **SC-004**: For each kind of answer the API can give for a line (each state of the page harness) and for answers
  that contradict the usual rules, the front end shows the answer's own chip, code, reasons and availability: no
  test finds a value on screen that the answer did not hold.
- **SC-005**: The feature's whole test run, in CI and on the author's machine, makes no model call, needs no key and
  costs nothing.
- **SC-006**: Markup or a script in a description, a file name, a reply or an error text shows as text in every place
  the two screens show it, and nothing runs.
- **SC-007**: During a check, a finished step shows on screen within two seconds, and after any action that needs no
  model the screen shows its result within one second on the sample, measured offline.
- **SC-008**: In the browser tests, every request of the two screens goes to the UI's own address; none goes to
  another host.
- **SC-009**: The Streamlit app, the API and the React UI run on one machine at the same time, started with the
  quickstart's commands, and a shipment checked in one screen does not appear in the other.
- **SC-010**: After a full run through both screens with the demo password set, the browser's address, history and
  storage hold neither the password nor the API key, and no address holds the session reference.
- **SC-011**: The traceability check passes for this feature: each requirement and each criterion is traced by a
  test that names it or justified in `traceability.md`.
- **SC-012**: Each of the six additions to the API is called by an offline test; a detail request that names no pick
  gets the answer it got before the feature, plus the two added fields; the detail for a pick equals what the
  Streamlit page shows for the same pick, on a line of each kind; and every test of feature 035 passes, changed only
  in the four assertions the author allowed (three on the rules object, one on a queue entry), and there only by the
  added field.

## Assumptions

- **One clerk, one desktop browser, one machine.** The React UI runs on the machine that runs the API, as the API
  binds 127.0.0.1 (feature 035's FR-036); a current desktop Chromium, Firefox or Safari at a window of 1280 px or
  wider is the target, and the browser tests run on Chromium. Phones and deployment are stage 4.
- **The clerk's unsent picks live in the page.** As on the Streamlit page, a selected candidate or a picked
  subdivision is written only by "Accept"; leaving the line drops it.
- **The copy button copies digits.** The button's label shows the code in its groups ("8708 30 91 10"); the clipboard
  gets the digits without spaces or dots, the form a declaration field takes.
- **The panel stays on the line after a decision.** The Streamlit page folds the row after "Accept"; the design
  reference keeps the panel beside the table, so it shows the line's new state.
- **The origin column repeats the shipment's origin.** A per-line origin is out of scope; the column shows the one
  origin of the shipment in every row.
- **The file is checked when its check starts.** The Streamlit page checks a file's kind and size as it is dropped;
  the React UI sends it with "Check all lines" and shows the API's message then, so the caps stay in one place.
- **Texts come from the API where it has them.** Reasons, captions, explanations, labels of the two decision buttons,
  the replace question and the email are the API's strings; the front end's own copy is the design reference's
  static text (headings, button names, help lines, the empty state).
- **Polling, as the API offers it.** The API pushes nothing (feature 035's verdict), so the front end reads a running
  job once a second.
- **Where the React UI differs from the constitution's inventory.** Constitution 1.13.0 asks the spec to name the
  place of each listed element, each one shown under another label or colour, and each one not offered yet. The
  plan's parity table gives the place of every function of the two pages and is part of this record; against
  Principle VI and the UI Design Contract's inventory the differences are these:
  1. the subtitle is the page's lead line while no shipment is open, not part of the header;
  2. the Origin box is the origin picker beside the check button, in both input tabs, with the country's name; its
     toast is a short message;
  3. the input tabs are "Goods description", first, and "Upload file"; "Check a single line" is the
     goods-description box for one or many lines, with "Check lines"; the two check buttons are primary, not
     full-width;
  4. the status line shares its place with the job's label, which stands there while a job runs;
  5. a fourth count card, "All lines"; "Accept all K ready" and "Download CSV" sit in the page head, not in the
     counts row or beside the cards;
  6. the list shows what a line needs under its description, not in a column of its own, and has a column for the
     shipment's origin; the status chips keep the API's words in the design reference's colours, ask shipper blue
     where the Streamlit badge is red;
  7. a line opens in the detail panel beside the table, not under its row, with the code-by-level summary and the
     jump links above the four blocks; block 2 shows a candidate's confidence as a number, not a bar; a precedent is
     a card, not a popover; "Accept" and "Ask shipper" stay at the panel's foot, with "Delete line";
  8. on the Admin screen the section switch is a side list, "← Back to shipment" is the header's "Check shipment",
     and the model is named in Data, not above the sections;
  9. not offered yet: "Ask the agent" with its Sources and Retrieval steps, and the switchable notice (the next
     entry).
- **Two things are not offered at stage 2.** Constitution 1.13.0 asks the spec to record what the React UI does not
  offer yet. The agent chat of the Admin page, with its Sources, Retrieval steps, Assistant notes, the terms table
  and the "What I can and cannot do" statement, stays on the Streamlit Admin page until backlog item 40, which comes
  after this feature and before stage 3. The switchable "Before you upload" notice of the hosted demo (feature 011)
  comes with deployment (stage 4); the permanent line of FR-007 says what the clerk needs to know until then.
- **The API changes only by the six additions of FR-048.** They read what exists; the routing, the gates, the floor,
  the locks and every text stay where they are. The floor is shown, not set: an adjustable floor would be a new
  behaviour with its own spec.
- **Out of scope**: the agent chat (item 40); user accounts and roles (item 34); a Shipments page; deployment (stage
  4, item 14); a per-line origin; a language switch (item 6); new model outputs ("Understood as", the GRI basis, "Key
  fact", the five nearest rulings one by one); dark mode; a logo; splitting a pasted message into lines (item 7);
  texts of the TARIC subdivisions beyond what the API returns (item 8); several files in one check (item 9); the QA
  platform's workflows (item 38); retiring Streamlit and rewriting the existing browser tests (stage 3); any change
  to `agent/`, `tools/`, `rag/`, `ui/` or `app.py`; any write or model path added to the API; any paid run.
