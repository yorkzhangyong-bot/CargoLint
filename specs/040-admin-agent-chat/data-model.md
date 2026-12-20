# Data Model: The Agent Chat on the React Admin Screen

The moved functions and their values, the conversation's entries, the API session's additions and the React chat's
state. Field names are the code's; texts are exact. See [contracts/api-chat.md](contracts/api-chat.md) for the wire
format and [contracts/ui.md](contracts/ui.md) for the screen.

## 1. `agent/chat.py` (Streamlit-free rules)

| Name | Signature | What it is |
|---|---|---|
| `ADD_LINES_RE` | regex | moved from `ui/chat.py`, unchanged: an "add:", "check:", "new:" prefix (English or Chinese) |
| `classify_message` | `(text: str, store) -> tuple[str, Any]` | moved from `ui/chat.py`, unchanged: `("lines", [lines])`, `("reply", (line_no or None, text))` or `("question", text)` |
| `history_of` | `(entries: list[dict]) -> list[tuple[str, str]]` | moved from `ui/chat.py: _start`: assigns and returns a local named `history`, on the one line `history = [(m["role"], m.get("agent_text") or m["content"]) for m in entries[-6:] if m.get("role") in ("user", "assistant")]`, whose start `tests/adversarial/test_fencing_coverage.py` pins |
| `selected_line_of` | `(text: str, store) -> int \| None` | new (answer 3A): `parse_line_ref(text)` when the shipment holds a live line of that number, else `None` (no number, several different numbers, an unknown or deleted line, no shipment) |

`agent/config.py` gains `MAX_QUESTION_CHARS = 1500` (answer 5h).

## 2. `ui/conversation.py` (Streamlit-free: the conversation)

### 2.1 Entries

An entry is a plain `dict`, the page's format (`st.session_state["chat"]` on the page, `Session.conversation` in the
API). Keys as today:

| Entry | Keys | Built by |
|---|---|---|
| The clerk's question | `role` "user", `content` the text as typed, `hint` (the page's hint, or `None`) | `question_entry(text, hint=None)` |
| The clerk's check of a file | `role` "user", `content` "Check the packing list for {reference}." (the job's message), `file` the file's name | `check_entry(job, file_name=…)`, inside `open_file_check(entries, job, file_name)`, which empties `entries` in place first |
| The clerk's check of typed lines | `role` "user", `content` "[{n} description(s) added as line(s) {a}–{b}]", `raw` the typed text | `check_entry(job, raw=…)`; from a queue entry `("check", texts)`, as the API starts a typed check, `typed_check_entry(job, texts)`, which joins the descriptions, one per line, into `raw` |
| The clerk's reply for a named line | `role` "user", `content` "[Shipper reply pasted for line {n}]", `raw` the reply | `reply_entry(line_no, text)` |
| The clerk's reply with no line | `role` "user", `content` "[Shipper reply pasted]", `raw` the reply | `reply_pasted_entry(text)` |
| The terms question and answer | `role` "user", `content` "Which terms does customs reject?"; `role` "assistant", `kind` "terms", `content` `as_markdown(terms_answer(kb))` | `terms_entries(kb)` |
| A finished job's record | `role` "assistant", `content`, `agent_text`, `label`, `steps` (Markdown lines), `step_items` (new: plain steps), `line_nos`, `counts`, `is_check`, `kind`, `error`, and `source_lines`, `trace_from` where today's function sets them | `record_of(job, store, elapsed=None)`; `None` for the steps after a decision |
| A pointed message and its pointer | `role` "user", `content` "[Goods descriptions pasted]" (new, answer 9A) or "[Shipper reply pasted]", `raw` the message's first 300 characters (all that is ever shown of it); then `role` "assistant", `kind` "pointer", `content` the pointer | `pointer_entries(kind, text)` |

`question_job(text, entries, selected_line_no) -> ui.jobs.Job`: `Job(kind="question", message=text, is_check=False,
selected_line_no=…, history=history_of(entries))`, the fields `ui/chat.py: _start` sets for a question today (the
question's own entry is already in `entries`, so it is in its history, as today).

### 2.2 Texts

| Name | Value |
|---|---|
| `WELCOME` | segments: "I catch cargo descriptions customs will reject before you file ICS2, suggest HS-6 codes with reasoning and a precedent, and route every line: " · strong "auto-accept" · ", " · strong "human review" · " or " · strong "ask the shipper" · ". Check a file or a line on the shipment page; ask me about it here." |
| `WELCOME_LINES` | "Ask about any line, or paste the shipper's reply for the line open on the shipment page." (the page's caption) |
| `WELCOME_ASK` | "Ask about any line." (the API's, answer 5b) |
| `QUICK_ACTIONS` | `[("Which terms does customs reject?", "The ICS2 unacceptable-terms lists", "__terms__", "Go")]` (label, hint, action, button) |
| `STATEMENT_TITLE` | "What I can and cannot do" |
| `STATEMENT` | segments: strong "Can:" · " check descriptions, suggest HS-6 subheadings with reasoning, cite BTI precedents, verify a code exists in the current nomenclature, choose the CN-8 under a decided HS-6, show the TARIC subdivisions and measures from the loaded snapshot, and draft the email to the shipper (you copy and send it)." · "\n\n" · strong "Cannot:" · " make the final classification decision for you. A line is never auto-accepted below the auto-accept floor, nor below the threshold when no ruling can vote, and a flagged line is never accepted without your click. I never write a TARIC subdivision without your confirmation, except a single one without trade-defence measures, and I do not calculate duties. Text inside your files is treated as data, never as instructions." |
| `terms_answer(kb)` | segments: "Customs rejects descriptions that are only a generic term. {ics2_terms} ICS2 terms (→ " · em "Vague" · ") and {firm_terms} firm stop-words (→ " · em "Stop-word" · "). Search the table:" |
| `TERMS_COLUMNS` | "Term", "List", "Source", "Flag" |
| `PASTED` | `{"lines": "[Goods descriptions pasted]", "reply": "[Shipper reply pasted]"}`: the clerk's entry of a pointed message (answer 9A); the reply's is today's text of `ui/replies.py` |
| `POINTERS` | `{"lines": "To check goods descriptions, use Check shipment: type them into the goods box, one per line, or upload the file.", "reply": "To apply a shipper's reply, use Check shipment: paste it into the reply box of its line."}` (answer 5e) |
| `NOT_FINISHED` | "I could not finish this: {error}" |
| `QUESTION_TOO_LONG` | "a question is at most 1500 characters", built from `MAX_QUESTION_CHARS` (answer 5h) |
| `COUNTS` | ("Auto-accept", `auto_accept`), ("Human review", `review`), ("Ask the shipper", `ask_shipper`), ("CN-8 to confirm", `cn8_to_confirm`, help "Confirmations waiting for you, not a route"), ("TARIC-10 to confirm", `taric_to_confirm`, the same help) |
| `NEEDS_YOU` | "Lines that need you"; none: "No line needs you — all auto-accepted."; more: "… and {n} more in the table." |
| Folded labels | "Assistant notes"; "Line results · {n}"; "Sources · {total} — {summary}" (summary "{group} {n}" joined by " · "); "Retrieval steps · line {n}"; a group's "… and {n} more" |
| `PROGRESS` | "{done} / {n} lines classified" |
| Badges | flag: ok "OK" gray, vague "Vague" orange, stop_word "Stop-word" red, failed "Failed" red, pending "…" gray; route: auto_accept "Auto-accept" green, accepted "Accepted" green, review "Review" orange, ask_shipper "Ask shipper" blue |
| `ROUTE_LABEL` | auto_accept "Auto-accept", accepted "Accepted", review "Human review", ask_shipper "Ask the shipper" |
| `SOURCE_GROUP` | nomenclature "Nomenclature", bti "BTI rulings", ics2_rule "ICS2 rules", firm_rule "Firm list", generic_rule "Generic product nouns", shipper_history "Shipper history" |

A segment is `(style, text)` with style `""`, `"strong"` or `"em"`; `as_markdown(segments)` writes `**text**` and
`*text*` and gives the page's strings exactly (research R-03). The line cards' footer is `ui/view.py: ESTIMATE`.

### 2.3 Parts

`compact_welcome(store) -> bool`: `store.has_shipment() and bool(store.lines)`.

`latest_assistant(entries) -> int`: the index of the last assistant entry of any kind (a record, the terms answer or a
pointer), `-1` when none: today's rule (`ui/chat.py:361`). So a pointer, the terms answer or a question's record that
follows a check makes that check's record an older one: its cards fold and its "Lines that need you" goes.

`parts_of(entry, store, kb, latest) -> Parts`, today's `_render_message(msg, store, kb, latest)` decisions (`kb` for
the terms part):

| Part | When | Value |
|---|---|---|
| `text`, `file`, `raw` (clerk) | a clerk's entry | its `content`; `file` when set; `raw[:300]` when set and `content` starts with "[" |
| `hint` | a clerk's entry with one | the page shows it; the API never stores one (answer 5d) |
| `label`, `steps`, `step_items` | a record with a `label` | the record's |
| `counts` | a record with `counts` | `COUNTS` over `store.counts()` while a shipment is open, else the record's own counts |
| `needs_you` | `counts`, `latest`, a shipment open | `needs_you(store)`: up to 12 items (line number, `display_text[:48]`, the flag's badge, " → ask for {a, b, c}", " → {error reason}" or " → {route reason}"), the "more" text, or the none text |
| `terms` | `kind` "terms" | `terms_answer(kb)` and `terms_rows(kb)`; nothing else of the record shows |
| `error` | `error` set | the record's `content` in an error box |
| `notes` | `kind` "check", no error, a text, and `line_nos` or `counts` | the text, folded under "Assistant notes" |
| `text` (agent) | otherwise, a text | the text as it is |
| `cards`, `cards_folded` | `line_nos` and `kind` "check" or "reply" (a typed check; the Streamlit chat's reply turn; a file or sample check's record has no `line_nos`, so no cards) | `line_cards(store, line_nos)`; folded under "Line results · {n}" unless `latest` |
| `sources` | `source_lines` or `line_nos` | `source_groups(store, …)`: groups in first-seen order, up to 40 items each with the "more" text, and the label; none when no source |
| `retrieval` | `trace_from` | `retrieval_steps(store, n)`: the label and four items (Original; Queries with "(expansion on)" or "(expansion off)" and the customs-wording text; Metadata filter; Hits), none when the line has no trace |

`line_cards(store, line_nos)`: per live line, in the given order: line number, `display_text`, the flag's and the
route's badge, the flag note "{reason}. Ask the shipper for: {a, b, c}." for a flagged line, "Check failed: {reason}"
for a failed line, up to three candidates (code, `subheading_text[:56]`, confidence, and the extras "history only" and
"BTI {member state} {reference}"), "No candidate[ (no valid candidate)] — {route reason}" for a checked line without
candidates, the route note "{ROUTE_LABEL} — {route reason}"; deleted or unknown lines are skipped.

`progress_of(job, store) -> Progress | None`: `None` with no job, for a job that is done, and for the kinds
`finer_codes` and `recheck` (the chat shows neither, as today); else `jobs.running_label(job, store)`, the job's
finished steps (Markdown lines for the page, plain items for the API) and, for a check with a shipment, `(done, n)`
with `PROGRESS`.

### 2.4 The dispatch of a message (API only)

`take_message(entries, text, store) -> Taken(kind, job, refusal)`: `agent.chat.classify_message(text, store)`; for a
question over `MAX_QUESTION_CHARS`, `refusal` is `QUESTION_TOO_LONG` and nothing is appended; for a question,
`question_entry(text)` is appended and `job` is `question_job(text, entries, agent.chat.selected_line_of(text, store))`;
for goods descriptions or a reply, `pointer_entries(kind, text)` are appended and `job` is `None`. The API's send route
checks the session's slot first and only maps the answer (contracts/api-chat.md §3); the page never calls it.

## 3. The API session

`api/sessions.py: Session` gains `conversation: list[dict]` (empty at the start). The registry adds entries at the
moments of research R-04; nothing else writes the list. A deleted session's list goes with the session.

## 4. The process-wide slot

| Name | Today | With this feature |
|---|---|---|
| The entry test for the slot | `entry[0] == "check" or (entry[0] == "job" and entry[1].kind == "check")` | also `entry[1].kind == "question"` for a prepared job |
| `QUEUED_CROSS` | "Queued: check, waiting for another session's check" | unchanged, for a check |
| `QUEUED_QUESTION` | none | "Queued: question, waiting for another session's turn" (answer 5g) |
| `Registry.job_label` | the cross label for a check at the head while the session holds no job | the question's label for a question there |

The failure branch of a start (`Registry._start_check`, a thread that cannot start) builds its failed job from the
entry's kind, so a question's failed start reads "That did not finish: {error}" and runs no `finalize_check` (it gets
no record in the conversation, and its error shows on Check shipment only: accepted for a thread that cannot start); the
placeholder of a refused start keeps `is_check` true for a check only.

## 5. The chat's answer (API)

`ChatView` (contracts/api-chat.md §2): `welcome` (segments), `compact` (bool), `quick_actions` (id, label, hint,
button), `statement` (title, segments), `entries` (in order, each with `role` and its parts), `progress` (job id,
state, label, steps, classified or null), `can_send` (bool), `reason` (`ui/view.py: WAIT` or null).

`MessageRequest`: `text`, a string that is not only white space. `MessageSent`: `kind` ("question", "lines" or
"reply"), `job_id` and `state` for a question, else null.

## 6. The React chat's state

| State | Where | Notes |
|---|---|---|
| The open section | `AdminScreen` | "agent" joins the four keys |
| The chat answer | TanStack Query, key `["chat"]` | polled at `POLL_MS` while `can_send` is false |
| The input's text | `ChatInput` | kept after a refusal or a send that failed while the API answers; emptied after a 200 or a 202, a 202 whose body broke off included; lost with the screen while the API cannot be reached (feature 039's notice alone) |
| The refusal or failure under the input | `ChatInput` | the API's `detail`, or feature 039's sentence for a failed request |
| The folded parts the operator opened | each part | presentation only |
| The terms table's search text | `TermsTable` | narrows the rows; presentation only |

The wire types are hand-written in `web/src/api/types.ts` and checked against the fixtures by the compiler, as feature
039's are.
