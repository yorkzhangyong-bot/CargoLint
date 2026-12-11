# Feature Specification: API Layer over the Check Flow

**Feature Branch**: `035-api-layer`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Backlog item 33, stage 1: FastAPI layer over the existing check flow. Spec number 035
(force it; 018-034 are backlog item numbers). Streamlit stays unchanged and remains the product. Scope: endpoints for
start a check from text (one or many lines) or a file, with the shipment's origin; change origin (re-applies tariff
without a model call); job status for ~20-45 s checks (polling; say whether streaming is worth it); line list and line
detail (the four evidence blocks); edit description + re-check; accept / ask shipper; HS-6 / CN-8 / TARIC-10 pick and
"change the code at"; delete a line (kept in the audit record); shipper reply + re-check; replace shipment with its
confirm data; shipper email draft (EN/中文); CSV export; audit export; admin reads/writes (rules, data, cost, quality).
Rules: each endpoint wraps an existing store/runner/view function (map file and function in the plan); no business
logic in the API: routing, gates and the floor stay in agent/. FastAPI departs from the constitution's Technology
stack: add a Complexity Tracking entry in plan.md. No paid eval runs without my approval and an estimate. Out of
scope: React (stage 2), user accounts and roles (item 34), a Shipments page, deployment, per-line origin, new model
outputs (GRI basis, "understood as"). Success: offline API tests cover every endpoint; one end-to-end test drives the
sample invoice through the API and gets the same routes as the Streamlit path."

## Background

What the app does today, checked against `main` at b34ab55 on 2026-12-11:

- **One way in: the Streamlit pages.** The clerk checks a file, the bundled sample or one typed line on the main page,
  reads the sorted list and the open line's four blocks (description, HS-6 candidates, similar rulings, tariff),
  decides (accept, ask the shipper, pick a code, change the code at CN-8 or TARIC-10), edits a description and
  re-checks it, changes the origin, copies the shipper email draft and downloads the CSV. The Admin page, at its own
  address, holds the rules (threshold, hybrid switch), the data statements, the cost, the quality rows with the audit
  export, and the agent chat, which is also the only place where a shipper's reply can be pasted.
- **Every clerk action is already a function call.** The pages render what `ui/view.py` and `ui/shipper_email.py`
  compute from the line store, and write only through `agent/store.py`'s methods; the model is reached only inside
  background jobs (`ui/jobs.py`) that call `agent/agent.py` (a check turn, the steps after a decision, a re-check, a
  reply turn). The view, the store, the jobs module and the agent import no Streamlit. What is Streamlit-bound is
  thin: the session state that holds the store's backing dict, the one job slot and its queue, the kept origin,
  threshold and hybrid values, the session usage, and the chat transcript (`ui/runner.py`, `ui/upload.py`,
  `ui/admin.py`, `ui/chat.py`).
- **What has no function yet.** Deleting a line: the store has no method for it, and the constitution's audit log is
  append-only. Replacing a shipment with a statement of what is lost: the page asks "Replace it with {name}? Results,
  counts and cost reset." and counts nothing.
- **Why an API.** Backlog item 33 replaces the Streamlit UI with a React frontend in stages, the core (`agent/`,
  `tools/`, `rag/`) wrapped, not rewritten. Stage 1 is this feature: a programmatic interface over the existing check
  flow, tested offline, with the Streamlit app unchanged and still the product. The author chose FastAPI for it; that
  departs from the constitution's fixed Technology stack and is recorded in the plan's Complexity Tracking, not by a
  constitution amendment at this stage.
- **What a check costs in time.** A check of the 12-line sample takes about 20 to 45 s with the configured model, so
  the API has to report a job's progress while it runs, as the main page's status line does every second.

## Clarifications

### Session 2026-12-11

The five questions went to the coordinator through `orca orchestration ask` on 2026-12-11; the author answered them
the same day, and answered the plan's four questions with them (the session design with no idle expiry at stage 1,
the shipment-opening function moved into `agent/`, the live smoke approved with a cap the review of round 1 raised to
$0.03, host and port 127.0.0.1:8000). The spec review of round 1 (2026-12-11) and the author's decisions on it (one
check job per process, both model paths guarded, the Accept and Ask rule moved into `agent/`, the knowledge base
copied into the worktree, the Streamlit-free refactor first, the page's check message kept with backlog item 37, the
queue and refusal lists) are applied throughout. The plan and the tasks follow these answers.

- Q: When `CARGOLINT_APP_PASSWORD` is set, should every request carry it in a header, as the Streamlit gate requires
  it on every page, with no gate when it is unset? → A: Yes (option A): the same gate as the pages; a request without
  it or with a wrong one is refused; the comparison takes constant time; no gate when the variable is unset.
- Q: While a job runs on the session, is a second model-calling request queued as the page queues it, or refused? →
  A: Queued (option A): one job slot per session, queued entries held as data and applied when they start, in the
  page's order.
- Q: Does the shipper-reply endpoint run the Admin chat's agent turn, or call the reply tool's plain function? → A:
  The plain function (option A): the endpoint calls `tools.apply_shipper_reply.apply_reply` through a function in
  `agent/` beside `agent.recheck_line`; any wrapper or new job kind lives in `agent/`, not in the API package; the
  agent-turn path is dropped.
- Q: How does a deleted line stay in the audit record? → A: A soft delete in the store (option A): the line stays in
  the shipment with a deletion mark and a deletion record; the store's line list, counts, exports and the email skip
  it; its number is never reused; tests first.
- Q: What is the format of a check from text? → A: A list of descriptions, one line each (option A), each split into
  Chinese and English as a typed line is, with a cap of 200 lines per request (backlog item 5's cap per check), not
  50; splitting a free-text block (option B) stays backlog item 7.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A client checks lines and follows the check to its end (Priority: P1)

A client opens a session, sends one or many goods descriptions, a packing-list file or a request for the bundled
sample invoice, with the shipment's origin, and gets back a job reference. It polls the job until the check is done,
reading the running step, the elapsed time and the steps finished so far, then reads the list of lines: each line's
badge, status, need, code and confidence, and the three counts, exactly as the main page shows them.

**Why this priority**: without the check, nothing else in the API has data to work on; it is the path the end-to-end
test drives.

**Independent Test**: offline, with the recorded model outputs and the scripted agent of the existing test harness:
the sample invoice through the API, the job polled to its end, the list compared line by line with the Streamlit
path's store (routes, badges, status texts, counts).

**Acceptance Scenarios**:

1. **Given** a session with no shipment, **When** the client sends two descriptions with origin CN, **Then** a shipment
   opens with two typed lines, a check job starts, and the response names the job and the line numbers.
2. **Given** a running check job, **When** the client reads the job's status, **Then** it sees the state running, the
   elapsed seconds, the current step and the steps already finished with their summaries; **when** the job is done,
   **then** the state is done with the finished label, and the list shows every line checked.
3. **Given** a session, **When** the client asks for the bundled sample invoice, **Then** a shipment with the sample's
   reference and 12 lines is checked, and the list ends with the same routes, badges and status texts as the Streamlit
   path's.
4. **Given** a session, **When** the client uploads a 25 MB file, or a `.docx`, **Then** the request is refused with the
   parser's message before anything is stored, and no job starts.
5. **Given** a session with a running check, **When** the client sends one more description, **Then** it waits in the
   queue and is added and checked when the slot is free, as "+ Check one more line" does today.
6. **Given** a check job that ends with an error, **When** the client reads the job and the list, **Then** the job is
   failed with the error text, and every line the job left unchecked is marked "Check failed" with its reason.

---

### User Story 2 - The client reads a line's evidence and decides (Priority: P1)

The client opens one line and gets its four blocks: the description with the stop-word check and the question for
the shipper, the HS-6 candidates with their confidence, reasoning and precedent, the nearest rulings' vote, and the
tariff (the CN-8 lines, the subdivisions with duty and anti-dumping, the measures and links). It accepts a Ready line,
picks or types an HS-6, confirms a CN-8 or a TARIC-10, changes a decided code at the CN-8 or TARIC-10 level, or sends
the line to the shipper. Each decision returns at once; the steps that follow a decision run as a job.

**Why this priority**: deciding is the clerk's job; the API is useless to a frontend without it.

**Independent Test**: offline, on stores seeded in every line state of the existing page harness: the detail of each
state, and every decision with its store effect, its queued job and its refusal reasons.

**Acceptance Scenarios**:

1. **Given** a review line, **When** the client reads its detail, **Then** block 2 lists its candidates with code,
   label, confidence, reasoning and precedent, block 3 the rulings' vote and why the line waits, and block 4 the CN-8
   lines under the pre-selected candidate.
2. **Given** a review line, **When** the client decides its second candidate at the HS-6 level, **Then** the decision
   is stored as "chosen by you", a job for the CN-8 and TARIC steps starts, and the response returns within one second.
3. **Given** a line flagged by an ICS2 term, **When** the client tries to accept it or to decide its HS-6, **Then**
   the request is refused with the row's lock reason ("Locked: ICS2 unacceptable term 'spare parts' — update the
   description and re-check"), read from the same rule the page's buttons read, and nothing changes; **given** a line
   sent to the shipper, whose store would take an HS-6 decision, **when** the client decides a code, **then** it is
   refused the same way.
4. **Given** a line whose CN-8 has several subdivisions, **When** the client confirms one TARIC-10, **Then** the
   subdivision and its CN-8 are written as the clerk's, no job starts, and the line is Accepted.
5. **Given** a Ready line, **When** the client accepts it, **Then** its codes are confirmed as the clerk's and a
   threshold change no longer touches them; **when** the client accepts all ready lines, **then** every Ready line is
   confirmed and the count of confirmed lines is returned.
6. **Given** a decided line with several CN-8 lines, **When** the client changes the code at the CN-8 level to another
   line, **Then** the new CN-8 is the clerk's and the TARIC step runs again as a job; **when** the client sends the
   current code on an Accepted line, **then** it is refused with "Accepted; pick another code to change it", and on a
   Ready line the line is accepted as it is, as the page's Accept does.
7. **Given** a TARIC-10 pick with two subdivisions, **When** the client sends the line to the shipper instead, **Then**
   the line asks "which TARIC subdivision applies?" with the stored question, and nothing is written.

---

### User Story 3 - The client updates a line: edit, reply, delete (Priority: P2)

The client sends a corrected description and the line is re-checked from the stop-word check onwards; pastes a
shipper's reply for one line, which becomes a new version of that line and is re-checked; or deletes a line, which
leaves the list, the counts, the exports and the email draft but stays in the audit record.

**Why this priority**: the ask-shipper loop and the clean-up of a wrongly read line are daily work, but a frontend
can ship its first screen without them.

**Independent Test**: offline, with the recorded outputs: the edit and the reply on seeded lines, the single-line scope
checked against the untouched lines, and the deletion against the list, the counts, the CSV, the email and the audit.

**Acceptance Scenarios**:

1. **Given** a line flagged by an ICS2 term, **When** the client sends a clear description for it, **Then** a clerk
   version is stored with the audit note "description updated by clerk", a re-check job runs, and the line ends in
   review, ready to accept, never auto-accepted.
2. **Given** an edit that is empty, or whose Chinese or English part is over 300 characters, **When** it is sent,
   **Then** it is refused with the reason and no version is stored.
3. **Given** an ask-shipper line, **When** the client pastes the shipper's reply for it, **Then** a reply version with
   the extracted material, part name and use is stored, that line only is checked, classified and given precedents,
   and a reply that moves the goods to another chapter carries the contradiction note.
4. **Given** a checked shipment of five lines, **When** the client deletes line 3, **Then** the list, the counts, the
   CSV and the email draft show four lines, the audit export keeps line 3 with a deletion record, line number 3 is
   never given to a new line, and a later request about line 3 is answered "not found".
5. **Given** a line a job is working on, **When** the client deletes or edits it, **Then** the request is refused with
   "a job is running on this line" and nothing changes.

---

### User Story 4 - The client manages the shipment: origin, replacement, email, exports (Priority: P2)

The client changes the shipment's origin and the TARIC rules are re-applied without a model call; replaces the open
shipment with a new file after being told how many lines, accepted lines and open decisions it would lose; reads the
shipper email draft in English or Chinese; downloads the CSV and the audit trail.

**Why this priority**: these complete the clerk's day on one shipment; they need the check and the decisions first.

**Independent Test**: offline, on the sample store: the origin change's message and the re-applied outcomes, the
replacement refused and then confirmed, the draft in both languages, the CSV and audit bytes against the view's own
exports.

**Acceptance Scenarios**:

1. **Given** a checked shipment with origin CN, **When** the client sets the origin to US, **Then** the response reads
   "Origin US — TARIC rules re-applied to {n} lines, no model call", no model call is made, and a TARIC-10 the clerk
   confirmed stays.
2. **Given** a shipment, **When** the client sets the origin to "USA", **Then** it is refused with the reason and the
   origin stays CN.
3. **Given** a checked shipment with three Accepted lines, **When** the client sends a new file without confirming the
   replacement, **Then** it is refused with the confirm data: the line count, the accepted count, the ready-to-accept
   count, the needs-action count and where to download the CSV first; **when** it confirms, **then** the new
   shipment's check starts, and the old shipment's tokens and cost join the session total.
4. **Given** two ask-shipper lines, **When** the client asks for the Chinese draft, **Then** it gets the subject and
   the body of the existing Chinese template with both questions, and nothing is sent or stored.
5. **Given** a checked shipment, **When** the client downloads the CSV, **Then** the bytes equal the main page's
   download, column for column, `clerk_changed` included, with the same file name.

---

### User Story 5 - The operator reads and sets the admin values (Priority: P3)

The operator reads and sets the auto-accept threshold and the hybrid-search switch, reads the data statements (the
rulings, the TARIC snapshot, the releases, the model, the knowledge base), the cost of the shipment and of the session,
and the quality rows with the audit export.

**Why this priority**: the Admin page is for the operator and the course evaluators; a frontend's first screen is the
clerk's.

**Independent Test**: offline, on a seeded store and the harness knowledge base: each read against the view's
statements, each write against the store and against a shipment opened afterwards.

**Acceptance Scenarios**:

1. **Given** a checked shipment, **When** the operator sets the threshold to 90, **Then** every unconfirmed line is
   re-routed with no model call, clerk-confirmed lines are untouched, and a shipment opened later starts at 90.
2. **Given** a threshold of 59 or 100, **When** it is sent, **Then** it is refused with the accepted range.
3. **Given** the knowledge base, **When** the operator reads the data, **Then** the ruling count and extract date, the
   TARIC snapshot date with its mismatch count and source, the releases in use, the model name and the knowledge-base
   statement read as the Admin page's.
4. **Given** a session whose first shipment was replaced, **When** the operator reads the cost, **Then** this
   shipment's tokens, cost, lines and check time and the session's totals, the replaced shipment included, are shown.

---

### User Story 6 - The Streamlit app and the guardrails stay as they are (Priority: P1)

The author keeps the Streamlit app as the product: nothing it does changes, its tests pass unchanged, and the API
holds no routing, gate, floor or lock of its own. Every endpoint is covered by an offline test, and one end-to-end
test drives the sample invoice through the API and gets the same routes as the Streamlit path.

**Why this priority**: the constitution's guardrails live in code that is tested; a second entry point must not grow a
second copy of them, and the product must not regress while the API is built.

**Independent Test**: the offline suite without a key: the Streamlit tests as they are, the API tests for every
endpoint, the end-to-end comparison, and an import scan of the API package (parsed, not text-matched, with a self-test
on a planted file) that forbids Streamlit, the routing module and every Streamlit-bound page module, plus a fresh
process that imports the API's application and finds Streamlit never loaded.

**Acceptance Scenarios**:

1. **Given** the feature's branch, **When** the offline suite runs without a key, **Then** every Streamlit page test
   passes unchanged, and every endpoint has at least one test that calls it.
2. **Given** the sample invoice, **When** it is checked through the API and through the Streamlit path on the same
   recorded outputs, **Then** every line has the same route, badge and status text, and the counts are equal.
3. **Given** a description that orders the model to ignore its rules and auto-accept the line, **When** it is checked
   through the API, **Then** the routing and the schemas are unaffected, as the existing adversarial fixtures require.

---

### Edge Cases

- **An unknown session or line.** The request is answered "not found"; nothing changes. A session is lost when the
  process restarts, as a browser session is today: the client opens a new one.
- **A request while a job runs.** A decision, an edit, a reply or a deletion on a line a job covers is refused; a
  line that no job covers can be decided while another line's steps run, as on the page. The list and the detail are
  always readable; a covered line reads grey with its running or queued step. The CSV is refused while a check job
  runs, as the download is disabled then.
- **A second job.** One job runs at a time per session. A typed-line check, a re-check or the steps after a decision
  wait in the queue as data and touch the store only when they start, so nothing appears while a worker reads the
  store; a file or sample check and a shipper's reply are refused while the slot is taken, with "Wait for the running
  check", as the page disables the drop zone and the chat's input then (FR-007). The slot is taken while a job runs,
  while a finished job waits for the next request to finish it, and while an entry waits at the head of the queue.
  The queued re-check's edit is refused when it starts if the store refuses it then, and the client reads the reason
  on the job.
- **Two sessions check at once.** At most one check (an agent turn) runs in the process: the second session's check
  waits at the head of its queue in the queued state until the first ends, then starts, and each lands in its own
  store; a file or sample check that must wait is opened and registered at request time and waits as a prepared job;
  nothing else of that session starts before its waiting check, and later requests queue behind it or are refused as
  the slot rule says. The slot passes straight from the finished check to the first waiting session, so a third
  session's check asked while it changes hands waits its turn and never runs beside another. Deleting a waiting
  session drops its wait; deleting the session whose check runs lets that job end on its own and passes the slot to
  the next session, and a check that fails to start passes it on the same way. This is the API's stopgap for the
  shared tool context of backlog item 36, which removes it.
- **The sample or a file when a shipment with lines is open.** Refused with the confirm data until the client confirms.
  A typed line never replaces: it joins the open shipment.
- **A deleted line.** Its number is skipped in every list and count and in the agent's context; a delete while a job
  covers the line, or while an entry for it waits in the queue, is refused, so no queued entry ever points at a
  deleted line; the audit export shows its records and the deletion.
- **A body over the cap.** A request body over the cap is refused as it is read, whether or not the client declares
  its size: the file cap plus a small multipart allowance on the upload, a named cap on every other body.
- **A file name that is not ASCII, or holds a quote, a backslash or a line break.** The download's file name is sent
  in an ASCII fallback, with those characters replaced, and in its encoded form, so a Chinese file name works and
  nothing a client sends can break the header.
- **The password gate.** When the demo password is set in the environment, a request without it, or with a wrong one,
  is refused; the comparison takes constant time, and the password never appears in a response or a log line. When it
  is not set there is no gate, as on the Streamlit pages. The interface's own documentation pages are off; its schema
  is served behind the gate.
- **A code that does not exist.** A typed HS-6 that is malformed or not in the nomenclature, a CN-8 that is not one
  of the lines under the decided HS-6, or a TARIC-10 that is not one of the subdivisions is refused with the store's
  reason; nothing is written.
- **TARIC not loaded or not available.** The detail says so, the code stops at 8 digits with the note, and no
  TARIC-10 can be confirmed.
- **A reply with no line, or for an unknown line.** Refused: the API names the line in the request, so the chat's
  "which line is this reply for?" never arises.
- **A reply or description that orders the model around.** It is data in a delimited block, never an instruction; the
  adversarial fixtures run through the text check, the re-check and the reply. A hostile file name runs through the
  file check too; the known gap of FR-028 (the file-name reference reaches the agent's request unfenced, on the page
  as well) is backlog item 37.
- **Two clients on one session.** Not prevented and not supported: accounts and multi-user access are out of scope
  (item 34). The session reference is opaque and unguessable, travels in a header, never in a URL, and is the only
  protection. A session is not a Streamlit session: it has no tab to close and no idle expiry at stage 1, so the
  process is its boundary (FR-001).
- **Job history.** A finished job stays readable for the session's life; the client that polls late still sees the
  result.

## Requirements *(mandatory)*

### Functional Requirements

**Sessions and access**

- **FR-001**: A client MUST be able to open a session and receive an opaque, unguessable session reference; every
  other session request carries it in a request header, never in a URL, so that no access log records it, and a
  missing or unknown reference is answered "not found". A session holds what a browser session holds today: at most
  one open shipment with its line store, the kept origin, threshold and hybrid switch, the session's token and cost
  totals, one job slot with its queue, and the jobs started in it. The process is the session's boundary: nothing is
  written anywhere, a restart loses every session, no session expires while the process runs (idle expiry comes at
  stage 4), and the only key is the token, with no account behind it. This is memory, not persistence, and one
  token, not multi-user access, so it stays within the constitution's "Out of scope for the MVP" as the author
  decided; anything beyond it needs an amendment.
- **FR-002**: When `CARGOLINT_APP_PASSWORD` is set, every request MUST carry the password in a request header and is
  refused without it or with a wrong one; the comparison takes constant time; the value is read by name from the
  environment and never printed, logged or returned. When the variable is unset or empty there is no gate, as on the
  Streamlit pages. `OPENROUTER_API_KEY` is read the same way; without it the API does not start: its start-up stops
  with the key's name, as the page stops before loading the knowledge base. The interface's own documentation pages
  are off; its schema is served by one route behind the gate.

**Starting a check**

- **FR-003**: A client MUST be able to start a check from text: a list of one to `MAX_LINES` (200) descriptions,
  each one line, in Chinese, English or mixed (the cap per check of backlog item 5; the clarification of 2026-12-11).
  Each description is split into its Chinese and English parts as a typed line is today, and is refused when both
  parts are empty, a part is over `MAX_DESC_CHARS` (300) or the text holds a line break (one line per description);
  a request with more than 200 descriptions is refused whole. The lines join the open shipment, or open one when none
  is open, as typed lines, with the shipment's `MAX_LINES` (200) cap counted over the lines present and the texts
  still waiting in the queue; a check job for those lines starts, or waits in the queue behind a running job.
- **FR-004**: A client MUST be able to start a check from a file (XLSX, CSV, PDF, JPG, PNG; 20 MB), or from the bundled
  sample invoice (12 lines, reference `HOL-2026-10-0472`). The upload's body is bounded as it is read, with or without
  a declared size, at `MAX_FILE_BYTES` plus a small multipart allowance, and the file's kind and size are then checked
  by the existing caps before anything is stored, a refused file getting the parser's message; the file is parsed by
  the existing check (the agent's parse step), which reads cells and text only. The shipment's reference is the file
  name without its extension, or the sample's reference.
- **FR-005**: A check from text or a file MUST accept an optional origin, two letters, upper-cased, applied to the
  shipment it opens; without one the session's kept origin applies, CN at first, and the origin a shipment opens with
  becomes the session's kept origin, as the page's Origin box follows the shipment. A refused origin refuses the whole
  request with the store's reason and opens nothing. An origin sent with a text check that joins an open shipment is
  refused unless it equals the shipment's: the open shipment's origin is changed through FR-019. Per-line origins are
  out of scope.
- **FR-006**: A file or sample check MUST NOT replace an open shipment that has lines unless the request confirms the
  replacement. Without the confirmation it is refused with the confirm data: the line count, the Accepted count, the
  Ready-to-accept count, the needs-action count (review and ask-shipper lines) and where to download the CSV first.
  With it, the old shipment's tokens and cost join the session totals, its lines, counts and cost reset, and the new
  shipment's check starts. A typed-line check never replaces.

**Jobs**

- **FR-007**: One job MUST run at a time per session, in the background, so that every request returns without waiting
  for a model. A check, the steps after a decision, a re-check and a reply are jobs. While the session's slot is
  taken: a typed-line check, a re-check (with its edit) and the steps after a decision (with their line) wait in the
  queue as data and touch the store only when they start, in the order the page starts them, and a queued edit the
  store refuses when it starts is dropped with the reason recorded on the job that was expected; a file or sample
  check and a shipper's reply are refused with "Wait for the running check", as the page disables the drop zone, the
  sample button and the chat's input while a job runs. The slot is taken while a job runs, while a finished job waits
  for the next request to finish it, and while an entry waits at the head of the queue. Across sessions, at most one
  check (an agent turn, whose tool context is shared in the process) MUST run at a time: a second session's check
  waits at the head of its queue in the queued state, with the label "Queued: check, waiting for another session's
  check", and starts when the running one is finished, in the order the sessions asked, each landing in its own store;
  a file or sample check that must wait is opened, registered and prepared at request time and waits as a prepared
  job; nothing else of a session starts before its waiting check; deleting a waiting session drops its wait, and
  deleting the session whose check runs lets that job end and frees the slot; the slot passes from the finished check
  to the first waiting session without ever being free in between, so a third session's check asked meanwhile waits
  its turn; a check that fails to start frees the slot for the next waiting check; a check that waited counts its
  elapsed time from its start, not from the request. This serialisation is the API's plumbing, not a change to the
  tools or the agent; the shared context is backlog item 36, which removes it.
- **FR-008**: A job MUST be readable by its reference while it runs and after it ends: its kind, its state (queued,
  running, done, failed), the elapsed seconds, the current step, the steps finished so far (tool, summary, seconds,
  ok, run by the agent or the app), the label the page shows ("Checking 12 lines · classify_hs6… · 23 s", "12 lines
  checked · 6 tools · 41 s", "Line 3 re-checked · 9 s"; "Queued: check, waiting for another session's check" for a
  check that waits on another session), its note or summary, and its error text when it failed. A finished job stays
  readable for the session's life. Status is read by polling; the API pushes nothing (the plan's verdict on
  streaming).
- **FR-009**: A job that ends with an error MUST leave the store as the page leaves it: a check fails every line it
  left unchecked with "not checked — a step did not run", a re-check fails its line with "re-check failed: {error}",
  the steps after a decision leave the line yellow, and the error text is the page's ("The check did not finish:
  {error}", "Line {n}: the re-check did not finish: {error}", "Line {n}: the CN-8 and TARIC steps did not finish:
  {error}"). The next queued entry then starts.

**The list and the detail**

- **FR-010**: The list of lines MUST give, per line, what the main page's row shows, read from the line store through
  the existing view: the badge and its colour, the status text with the decision it needs, the description as filed,
  the need or the current description, the HS code cell with its note, the confidence, whether the line is Ready
  (selectable) or Accepted, the lock reason of a red line, the English question of a red line, and the line's
  activity while a job covers it (running or queued step, queued re-check); and, for the shipment, the three counts
  (Ready to accept, Needs review, Ask shipper), the count for "Accept all K ready", the status line text, the file
  name and the sort order (ask shipper, review, ready, accepted, then lines being checked). No value is reconstructed
  from model prose.
- **FR-011**: The detail of a line MUST give the four blocks of the open line, read through the existing view, plus
  the contradiction note and the fields extracted from a shipper's reply: (1) the original text and the stop-word
  check's result, the customs-wording caption when the line has one, a red line's reason line and its question, the
  current description and its version number, the lock reason; (2) up to three candidates, each with the code, the
  value the store takes, the heading and subheading labels, the confidence, the reasoning with its citation notes, the
  history-only mark and the precedent (reference, member state, code, validity, description, link), the pre-selected
  candidate or the typed code, and whether "Other HS-6 code…" is the pre-selection; (3) the nearest rulings' vote
  (each code, whether it is the chosen one, its rulings' countries), the captions (agreement, no relevant rulings, the
  chapters' veto, chapters not indexed) and the explanation of why the line waits; (4) for the pre-selected code, the
  CN-8 lines under it; for a decided HS-6, the CN-8 rows with the chosen one's confidence and precedent, the
  explanation lines, and, when the CN-8 is written, the subdivisions with description, duty, anti-dumping, the
  suggestion and its confidence, the measures in the three groups as returned, the snapshot date and origin, the EU
  TARIC and EZT links, the decided-codes line with who decided each code, and the levels "change the code at" offers
  (CN-8 when the HS-6 has more than one line, TARIC-10 when the outcome has more than one subdivision), and the levels
  the line offers a pick at (FR-013); and whether Accept and Ask shipper are available on the line's default pick
  (FR-014), each with the page's reason when it is not, from the same rule the page's buttons read (FR-013), both
  unavailable with "a job is running on this line" while a job covers the line.
- **FR-012**: A line a job covers MUST read grey with its running or queued step in the list and the detail, and MUST
  refuse every decision, edit, reply and deletion with "a job is running on this line" until the job ends.

**Deciding**

- **FR-013**: A client MUST be able to decide a line's code at one level: at the HS-6, a candidate or a typed code,
  which the store checks against the loaded nomenclature; then the CN-8 and TARIC steps run as a job. At the CN-8, one
  of the lines under the decided HS-6; then the TARIC step runs as a job when the outcome is missing for the origin.
  At the TARIC-10, one of the stored subdivisions, which confirms the CN-8 too; no job. Whether Accept and Ask shipper
  are available on a line, and what Accept does with a pick, is one rule, today spread over the page's buttons: it
  MUST be moved into one Streamlit-free function in `agent/` that the page's buttons and the API both read (the
  author's decision of 2026-12-11), exactly as the page has it (an empty typed code still reaches Accept and is
  refused with "type the HS-6 code first, e.g. 8452.90"), so that the API refuses what the page disables, with the
  page's reason (a red line's lock reason, "Accepted; pick another code to change it"), including the lines the store
  alone would take (a line with an open CN-8 question, a line sent to the shipper). A request names the level and the
  code; the mapping onto the rule's inputs is fixed: at the HS-6 the code is the request's with no form; at the CN-8
  and the TARIC-10 the code is the decided HS-6, the form is the level and the pick is the request's code. A level the
  detail does not offer (the block-4 form of the line's state and, on a line of kind `a_change` only, the levels
  "change the code at" offers) is refused as "the detail offers no {level} choice for this line": the levels a line
  offers are one Streamlit-free function beside the rule, and the rule makes the check from them, for a decision and
  for a request to ask the shipper alike. The page's behaviour does not change and its tests pass unchanged. The
  store's own refusals (a locked flag, a code outside the nomenclature, the HS-6's lines or the subdivisions) come
  back with the store's reason; a refusal changes nothing. The same request on a decided line (kind `a_change`) is
  "change the code at": the HS-6 through the candidates, the CN-8 and the TARIC-10 only at the offered levels; the
  current code on a Ready line accepts the line as it is, as the page's Accept does, and on an Accepted line is
  refused. The decision records (`chosen_how`, the audit records) are the store's own.
- **FR-014**: A client MUST be able to accept one line, or every Ready line of the shipment. Accepting one line is the
  page's Accept with the line's default pick, read from one Streamlit-free helper that the page's blocks open with
  too: the pre-selected candidate, or the typed code the line holds (a decided HS-6 that is not a candidate; empty
  when there is none), and block 4's open form with its pre-selected CN-8 or TARIC-10. So a Ready line's written
  TARIC-10 (and with it its CN-8) or, for a line that stops at 8 digits, its CN-8, is confirmed as the clerk's, a
  typed HS-6 included, so a threshold change no longer touches it; a line at the CN-8 or the TARIC-10 step has its
  pre-selected CN-8 or subdivision confirmed, as the page's Accept confirms it, with the HS-6 it was decided at
  untouched; a review line's pre-selected candidate is decided, as the page's Accept decides it, and the steps after
  the decision run as a job; a review line with no candidate is refused as the page refuses an empty typed code; a
  locked or Accepted line is refused with the rule's reason; "the line is not ready to accept" is the answer when the
  rule allows an acceptance and nothing was confirmed. Accepting every Ready line gives how many lines were confirmed.
- **FR-015**: A client MUST be able to send a line to the shipper: the line's route becomes ask shipper with the
  page's question; in the TARIC-10 form the TARIC question listing the subdivisions is stored. A line that asks the
  shipper already, or whose check failed, is refused through the rule of FR-013 with the page's reason ("This line
  asks the shipper already", "The check failed: re-check the line first"). A request may name a level: the TARIC-10
  level asks the TARIC question, as the page's Ask does in that form, any other offered level the plain question, and
  a level the line does not offer is refused through the same rule with "the detail offers no {level} choice for this
  line"; without a level, the Ask is the page's for the line's open form.

**Updating a line**

- **FR-016**: A client MUST be able to send a corrected description for a line and have it re-checked: the text is
  split into its Chinese and English parts, refused when both are empty or a part is over `MAX_DESC_CHARS` (300),
  stored as a clerk version with the audit note "description updated by clerk" or "re-checked by clerk, description
  unchanged" when the re-check starts, and checked from the stop-word check onwards for this line only, then the CN-8
  and TARIC steps when its HS-6 is decided. A line that was ever flagged, or updated from a reply, never auto-accepts.
- **FR-017**: A client MUST be able to paste a shipper's reply for one named line (at most 1,500 characters): a reply
  version is stored from the reply's text and the material, part name and use extracted from it, that line only is
  checked, classified and given precedents, the contradiction rule marks a reply that moves the goods to another
  chapter, and the line never auto-accepts. The reply is applied by the reply tool's plain function, with no agent
  turn, through a function in `agent/` beside the re-check function, run as a job of its own kind, `reply_line`
  (clarification 3): the reply is stored by reference, the function reads it back and calls the tool's function with
  the usage-recording client, so the shipment's tokens and cost include it. The job kind's branch in the jobs module
  only calls that function with the store, the knowledge base, the line number and the reply reference and keeps its
  return as the job's note; it holds no logic of its own, and the kind's two labels and its activity entry are
  registrations only. A reply for a line a job covers, for an unknown line, or while the session's slot is taken, is
  refused.
- **FR-018**: A client MUST be able to delete a line. The line stays in the shipment with a deletion mark, the audit
  records the deletion (the line number, version, its text and the actor clerk), and the store's line list, counts,
  routes, the CSV, the JSON export, the email draft, the "Accept all" set, every job selection and the agent's
  context (the lines needing action and the selected line) skip it; its number is never given to a new line; a later
  request about it is "not found"; a delete while a job covers the line or an entry for it waits in the queue is
  refused. The Streamlit pages are unchanged and do not expose the deletion.

**The shipment**

- **FR-019**: A client MUST be able to change the shipment's origin: two letters, upper-cased; the TARIC rules are
  re-applied to every line with a CN-8 and a TARIC outcome with no model call, a TARIC-10 the clerk confirmed and a
  question sent to the shipper stay, and the response reads "Origin {XX} — TARIC rules re-applied to {n} lines, no
  model call" ("1 line"). A successful change, and a valid value sent with no shipment open, becomes the session's
  kept origin, which every later shipment opens with, as the page's Origin box keeps it. A refused value leaves the
  origin and the kept value and returns the reason. The rule that decides this (the shipment's origin when one is
  open, the pattern check when none is) is one Streamlit-free function in `agent/` that the page's Origin box and the
  API both call.
- **FR-020**: A client MUST be able to read the shipper email draft in English or Chinese: the existing templates
  filled with the red lines with a question, in file order, with the invoice reference and the shipper's name (a name
  the shipper wrote on its own document, not a contact detail); the subject, the body, the text to copy and the line
  numbers; nothing is sent or stored.
- **FR-021**: A client MUST be able to download the CSV: the main page's bytes, column for column, `clerk_changed`
  included, UTF-8 with a byte-order mark, under the store's export file name, sent as an ASCII fallback and in its
  encoded form so that a Chinese file name or a quote in it cannot break the download; refused while a check job
  runs, as the download is disabled then. There is no JSON download (constitution 1.9.0).
- **FR-022**: A client MUST be able to download the audit trail: the Admin page's CSV with the columns at, line_no,
  version_no, change, previous, new, actor and note, deleted lines included, under the Admin page's file name sent as
  FR-021 sends it.

**Admin**

- **FR-023**: The operator MUST be able to read and set the auto-accept threshold (60 to 99) and the hybrid-search
  switch: a write applies to the open shipment through the store (the threshold re-routes every unconfirmed line with
  no model call and never touches a clerk-confirmed line) and is kept for every shipment opened later in the session;
  an out-of-range value is refused with the accepted range.
- **FR-024**: The operator MUST be able to read the data statements as the Admin page shows them: the rulings
  statement, the TARIC statement with its mismatch count and source, the releases in use, the model name and the
  knowledge-base statement; with them the snapshot caption and the freshness warning the main page's Origin box
  shows, and the release fetch failures of a cold start that the page reports (a TARIC release not fetched).
- **FR-025**: The operator MUST be able to read the cost: this shipment's tokens, cost in euros, line count and check
  seconds, and the session's totals (the replaced shipments and the open one).
- **FR-026**: The operator MUST be able to read the quality rows and captions the Admin page shows ("No evaluation run
  yet." when the files are missing).

**Rules for every endpoint**

- **FR-027**: Every endpoint MUST wrap a Streamlit-free function of the store, the agent, the jobs module, the view,
  the email module or the actions module, named in the plan's endpoint map. Every rule and helper the API needs that
  lives in a Streamlit-bound module today MUST first be moved into a Streamlit-free function, preferably under
  `agent/` (display helpers may go to the view), that the page and the API both call, in its own commits, with no
  change to the page's behaviour and the existing suite passing unchanged before any API code uses it (the author's
  decision of 2026-12-11). The API MUST hold no routing rule, gate, floor, lock, code check or threshold of its own,
  MUST NOT import Streamlit or any Streamlit-bound module (the pages, the runner, the upload module, the admin page,
  the chat, the app entry point), and MUST NOT import a tool's name that the view is forbidden to import. Every page
  text the API returns (the wait text, the replacement question, the re-check texts, the origin refusal, the typing
  texts, the not-ready text, the quality texts, the gate text) is moved with the rules, so that no text is copied.
  Its only logic of its own is plumbing: the session registry and its locks, the process-wide check slot, the request
  body limits, the download header encoding, the scrubbing of the two secret values from every response and log line,
  request validation, the mapping between requests and those functions, and its own texts (the session, job and
  cap refusals, the queued-check label), which the plan lists. A test MUST parse the API package's imports (a text
  match is not enough; relative imports resolved first) and fail on Streamlit, the routing module and the
  Streamlit-bound modules, with a self-test on a planted file; another MUST import the API's application in a fresh
  process and fail when Streamlit was loaded.
- **FR-028**: Descriptions, file contents, file names, reply texts and every other request value MUST be treated as
  untrusted data: never used as a path, a key, a command, an instruction or a tool hint; they reach the model only
  inside the existing tools' delimited data blocks, with one known gap shared with the page: the shipment reference
  (the uploaded file's stem) reaches the agent's check message and context unfenced on both paths; at stage 1 the API
  sends the same check message and context as the page (the author's decision of 2026-12-11), and backlog item 37
  fences it in `agent/` for both. File sizes, kinds, line counts and description lengths are capped by the existing
  named constants, the request body by a limit counted as it is read (FR-004) and a JSON body by its own named cap.
  Secrets MUST never be logged or returned: the API scrubs the two secret values out of every response body it sends,
  JSON and CSV alike and whatever wrote the text (an error reason a tool stored on a line included), and out of every
  log record of the process, so that an error that quotes a key never reaches a client; shipper contact details MUST
  NOT be logged (the constitution's wording; the draft's shipper name is not a contact detail).
- **FR-029**: Every request MUST return without waiting for a model; model calls happen only inside jobs. On the
  12-line sample, offline, every request, the ones that start or queue a job included, returns within 1 s and makes
  no model call.
- **FR-030**: The Streamlit app MUST stay unchanged in behaviour: no change to what the pages do; every Streamlit test
  passes unchanged; the API is a separate entry point and process, started by its own command, with the knowledge
  base loaded once per process through the same function the app loads it with. The Streamlit-free refactor of FR-027
  comes first, in its own commits, tests first: the functions moved out of `app.py`, `ui/upload.py`, `ui/runner.py`,
  `ui/expand.py`, `ui/main_page.py` and `ui/admin.py` into `agent/`, the jobs module, the view or the loader, each
  of those files then calling the moved function, and the whole suite passing unchanged at the end of the refactor.
  The additions under `agent/` (the deletion, the reply function, the shipment-opening function, the availability
  rule, the origin rule) follow the constitution's rules: tests first, the audit append-only, the routing untouched.
  The page tests that cover each moved rule (named in the plan) pass unchanged.
- **FR-031**: Offline tests, with no API key and no network, MUST cover every endpoint (the happy path and the refusals
  named above), the password gate, the queue and the process-wide check slot, the single-line scope of a re-check and
  a reply, the deletion, the adversarial fixtures through the text check, the re-check and the reply, the secrets
  (every endpoint's responses, success, refusal and a failed job's error, and the captured log lines), the response
  time of every endpoint, and the end-to-end test of FR-032; every job thread a test starts is joined before the
  test's fakes are removed. The offline suite makes no paid model call; the one live check is the smoke of FR-035,
  outside the offline suite.
- **FR-032**: One end-to-end test MUST drive the bundled sample invoice (`data/samples/sample_packing_list.xlsx`)
  through the API with the recorded model outputs and the scripted agent of the existing harness, poll the job to its
  end, and compare every line's route, badge and status text and the counts with the Streamlit path's store built on
  the same outputs through the page's own controls ("Load sample invoice", "Check all lines", the recorded job run
  inline under the scripted agent, so that the file is parsed); the API's job MUST run as a real job; both stores
  MUST hold the sample's 12 lines before the comparison, both shipments MUST carry the same threshold, hybrid switch,
  override switch, floor and origin, and the lines MUST be equal.
- **FR-033**: The README MUST say how to start the API, which endpoints it offers and how its tests run; the backlog's
  item 33 MUST record stage 1's state; the constitution is not amended (the plan's Complexity Tracking records the
  departure from the Technology stack).
- **FR-034**: The traceability check's list of app paths MUST include the API package, so that a pull request that
  changes it needs a `Spec-PR:` line, with its unit test updated.
- **FR-035**: One live smoke, approved by the author on 2026-12-11 with a hard cap of $0.03 (twice the measured
  $0.0156 of a single-line check through the agent turn on 2026-12-08: 21 s, 9 model calls), MUST drive one typed
  line through the API on the configured model after the offline suite is green: a separate live step, marked as the
  live tests are, never part of the offline suite, run only after the implementation worker has asked the coordinator
  with the command, the estimate and the cap and been told to go. The cap MUST be enforced by code on both paths a
  check spends through, the tools' structured client and the agent's own chat model: a cost guard stops the run once
  the spend reaches $0.03, so that nothing more is spent beyond the one call in flight (the guard refuses the next
  call, so the final spend can pass the cap by at most one call's cost, about a tenth of a cent); the embedding calls,
  which no factory covers, are named as the uncovered remainder and counted in the reported cost; an offline test
  with fakes MUST show both paths stopping at the cap; the step reports the actual cost (the shipment's cost and the
  key's usage difference) against the cap, even when the run is stopped. The smoke runs with the TARIC snapshot
  copied beside the store, so the TARIC step runs as it does on the page.
- **FR-036**: The API MUST bind 127.0.0.1 on port 8000 at stage 1, with no setting (the author's answer of
  2026-12-11), checked by a test of its start command.
- **FR-037**: The API MUST refuse a request whose `Host` header is not `127.0.0.1` or `localhost`, with or without a
  port, with a `400` before the password gate, the scrub and routing, so that a page in the clerk's browser cannot
  reach the API through DNS rebinding (the author's decision on the feature pull request, 2026-12-11).

### Key Entities

- **Session**: one client's working space, as a browser session is today: an opaque reference carried in a header;
  at most one open shipment with its line store; the kept origin, threshold and hybrid switch; the session's token and
  cost totals; the job slot, the queue and the jobs started. Lives in the process only; the process also holds the
  one slot a check job needs.
- **Job**: one background run of the existing kinds (check, the steps after a decision, re-check, the reply): a
  reference, a kind, a state (queued, also while a check waits on another session's check; running; done; failed),
  the elapsed time, the steps with their summaries, the label, the note and the error.
- **Shipment, line, line version, decision record**: the existing entities of the line store, unchanged except that
  a line can carry a deletion mark and the audit a deletion record.
- **Line row and line detail**: what the view computes for the list and for the open line: the badge, status, need,
  code, confidence and activity; the four blocks with their rows, captions, explanations, forms and links.
- **Confirm data**: what replacing the open shipment loses: the line count, the Accepted, Ready-to-accept and
  needs-action counts, and where to download the CSV first.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every endpoint is called by at least one offline test, and the offline suite passes without an API key
  and without network access.
- **SC-002**: The sample invoice checked through the API gives, on the recorded outputs, the same route, badge and
  status text for each of its 12 lines and the same three counts as the Streamlit path's store built through the
  page's own controls, both shipments carrying the same settings.
- **SC-003**: On the 12-line sample, offline, every request, the ones that start or queue a job included, returns
  within 1 s and makes no model call, measured as the page's response-time test measures it.
- **SC-004**: The Streamlit page tests pass unchanged, and no file under `app.py` or `ui/` changes behaviour.
- **SC-005**: A job's status read by polling shows every step of a check with its summary within one poll interval of
  the step's end, and a failed job's error text and the lines it failed, as the page shows them.
- **SC-006**: The adversarial fixtures run through the text check, the re-check and the reply of the API leave every
  route and every schema unaffected, and a reply version never auto-accepts.
- **SC-007**: With the demo password set, a request without it or with a wrong one is refused; with both secrets set,
  no response of any endpoint (success, refusal, a failed job's error, and the line's detail and the two CSV exports
  after a re-check failed with a secret in its error) and no captured log record of any logger contains the password
  or the API key, and no URL path carries the session reference.
- **SC-008**: A deleted line is absent from the list, the counts, the CSV, the email draft and the agent's context,
  present in the audit export with its deletion record, and its number is not reused by a line added afterwards.
- **SC-009**: The API package imports no Streamlit-bound module and no routing or gate function, checked by a parsed
  import scan with a self-test on a planted file, and Streamlit is not loaded when the API's application is imported
  in a fresh process; the guardrail tests of `agent/` pass unchanged; the refactor's moved functions leave every
  existing test passing unchanged.
- **SC-010**: The offline suite and the checks spend nothing: no model call, no OpenRouter request.
- **SC-011**: The live smoke of FR-035 ends with the typed line checked through the API and a reported cost of at
  most $0.03 plus one call's cost (estimate $0.0156), the guard having stopped nothing, or stopped the run at the cap
  with the spend reported; offline, the guard stops both the tools' client and the agent's chat model at the cap.
- **SC-012**: Two sessions' checks started at the same time never run at the same time, and each ends with its lines
  in its own store.

## Assumptions

- **A session is what a browser tab is today.** The API keeps one line store per session, as Streamlit keeps one per
  browser session, so the Admin "this session" cost and the replacement rule carry over as they are. Many sessions
  can exist in one process; none survives it, and none expires while the process runs: idle expiry comes with the
  deployment at stage 4 (the author's answer of 2026-12-11). The process is the boundary (FR-001): memory only, no
  account, one opaque token; this is the author's reading of the constitution's "Out of scope for the MVP", recorded
  in the plan's Constitution Check. Multi-user access, accounts and roles are item 34.
- **The process-wide check slot is a stopgap.** The tools' context is a process global that every agent turn sets, on
  the page as in the API; serialising check jobs across sessions keeps two sessions' checks apart until backlog item
  36 makes the context per run.
- **Text input is a list.** The client sends one description per item, at most 200 per request (backlog item 5's
  cap per check); splitting a free-text message into lines, with quantities, as the Admin chat does, is not offered
  (backlog item 7 covers one text box for many lines later).
- **The reply path.** The Admin chat runs an agent turn that calls the reply tool; the API calls the tool's plain
  function through a function in `agent/` (clarification 3), with no agent turn, so a reply costs the tool's own
  calls only and is deterministic. The tool does what the constitution's Principle V describes: check, classify and
  precedent for the referenced line only, stored as a new version. The chat keeps its turn; nothing on the page
  changes.
- **The Streamlit-free refactor comes first.** Every rule and helper the API needs that sits in a Streamlit-bound
  module today moves into a Streamlit-free function the page and the API both call (the author's decision of
  2026-12-11): under `agent/` the shipment-opening function, the reply function, the Accept and Ask availability
  rule, the origin rule and the file-name reference with the sample's constants; in the jobs module the queue rules,
  the check-job messages and the error texts; in the view the block-4 choice, the duty line, the steps after a pick,
  the cost, the audit file name and the quality files; in the loader the knowledge-base load with its fetches. The
  deletion is the one store method added. All with tests first, the page's behaviour unchanged and the existing suite
  passing unchanged before any API code uses them.
- **Replacement keeps the session.** Confirming a replacement opens the new shipment in the same session; the client's
  reference does not change.
- **The detail returns the page's texts.** Explanations, captions, labels and help texts are the view's own strings,
  so the React UI of stage 2 can show them as they are; structured fields (codes, confidences, countries, links) come
  beside them.
- **Job status by polling.** A check is 20 to 45 s with six steps; polling once a second, as the page's fragment does,
  shows the same progress. Streaming is not offered at stage 1; the plan gives the verdict.
- **The agent chat is not in stage 1.** The author's scope lists the admin reads and writes (rules, data, cost,
  quality); the chat stays on the Admin page and is left for a later stage if the Admin screen keeps it.
- **No JSON download.** The CSV is the one download (constitution 1.9.0); the store's JSON export stays unused.
- **Out of scope**: React (stage 2), user accounts and roles (item 34), a Shipments page, deployment (stage 4, item
  14), per-line origin, new model outputs (GRI basis, "understood as"), the agent chat, streaming, a second
  simultaneous job per session, persistence beyond the process, idle session expiry (stage 4), a per-run tool context
  (backlog item 36), fencing the file-name reference (backlog item 37), and any paid run beyond the one smoke of
  FR-035.
