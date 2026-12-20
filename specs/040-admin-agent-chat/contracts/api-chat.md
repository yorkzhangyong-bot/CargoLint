# Contract: the chat's endpoints (feature 040)

Three routes under feature 035's conventions (`specs/035-api-layer/contracts/api.md` §1: the base, the session header,
the password gate, the host check, the body limits, the scrub, the error shape, the jobs, the slot, the finishing step,
untrusted values as JSON strings). The implementation adds them to that contract as a section marked "(feature 040)".
Texts are exact; `{…}` marks a value. Every route needs the session header: a missing or unknown reference is `404
{"detail": "session not found"}`.

## 1. What changes in feature 035's endpoints

Their requests and answers do not change. Their effect on the session gains the conversation (data-model.md §3):

| Endpoint | Added to the session's conversation |
|---|---|
| `POST /session/checks/text` | when the typed check starts (at once or later from the queue): the clerk's entry "[{n} description(s) added as line(s) {a}–{b}]" with the descriptions, one per line, as its pasted text |
| `POST /session/checks/file`, `POST /session/checks/sample` | when the request opens the shipment: the conversation is emptied, then the clerk's entry "Check the packing list for {reference}." with the file's name (the refused requests, 400 and 409, add nothing) |
| `POST /session/lines/{n}/reply` | the clerk's entry "[Shipper reply pasted for line {n}]" with the reply's text |
| `GET /session/jobs/{jid}` and every other request of the session | the finishing step of a done job adds the job's record (none for the steps after a decision) |

`GET /session` lists a question that waits for another session's turn in `queue` with `"kind": "question"` and
`"texts": null`; its job's label (§4) is "Queued: question, waiting for another session's turn".

## 2. `GET /session/chat`

→ `200`:

```json
{"compact": true,
 "welcome": {"segments": [{"style": "", "text": "Ask about any line."}]},
 "quick_actions": [{"id": "terms", "label": "Which terms does customs reject?", "hint": "The ICS2 unacceptable-terms lists", "button": "Go"}],
 "statement": {"title": "What I can and cannot do",
               "segments": [{"style": "strong", "text": "Can:"}, {"style": "", "text": " check descriptions, …"}, {"style": "", "text": "\n\n"}, {"style": "strong", "text": "Cannot:"}, {"style": "", "text": " make the final …"}]},
 "entries": [ENTRY, …],
 "progress": null,
 "can_send": true, "reason": null}
```

- `compact`: `conversation.compact_welcome(store)`; `welcome`: `WELCOME`'s segments when false, one plain segment
  `WELCOME_ASK` ("Ask about any line.") when true.
- `entries`: the session's conversation in order, oldest first, each through `conversation.parts_of(entry, store, kb,
  latest=index == latest_assistant(conversation))`, computed at read time from the store, as the page renders them.
  The latest record is the last assistant entry of any kind (a record, the terms answer or a pointer), today's rule.
- `progress`: while the session's job shows in the chat (`conversation.progress_of(session.job, store)` is not
  `None`): `{"job_id", "state": "running", "label", "steps": [STEP], "classified": {"done", "of", "text"} or null}`;
  while no job runs and a question waits at the head of the queue for another session's turn: `{"job_id", "state":
  "queued", "label": "Queued: question, waiting for another session's turn", "steps": [], "classified": null}`; else
  `null`. A file or typed check that waits for another session's turn gives `null`: it shows on Check shipment, and the
  chat shows `can_send` false with the reason.
- `can_send`: `not session.slot_taken()`; `reason`: `"Wait for the running check"` (`ui/view.py: WAIT`) when false,
  else `null`. The quick action is refused exactly when a message is (`can_send` false); the answer carries no field of
  its own for it.
- `STEP`: `{"tool", "summary", "elapsed_s", "ok", "run_by"}`, feature 035's `StepView`.

**A clerk's entry**: `{"role": "user", "text": "{content}", "file": "{name}" or null, "pasted": "{raw[:300]}" or
null}`. `pasted` is set when the entry has a pasted text and its `content` starts with "[".

**An agent's entry**, here the record of a typed check of three lines on a shipment of three lines (a file or sample
check's record has the same parts with `"cards": null`, since its job adds no line numbers):

```json
{"role": "assistant", "kind": "check", "latest": true,
 "label": "3 lines checked · 5 tools · 9 s", "steps": [STEP],
 "text": null, "notes": "{the agent's summary}", "error": null,
 "counts": [{"label": "Auto-accept", "value": 1, "help": null}, …, {"label": "TARIC-10 to confirm", "value": 0, "help": "Confirmations waiting for you, not a route"}],
 "needs_you": {"title": "Lines that need you",
               "items": [{"line_no": 3, "text": "礼品 / Gift", "flag": BADGE, "ask": " → ask for material, product name, use"}],
               "more": null, "none": null},
 "terms": null,
 "cards": {"folded": false, "label": null, "estimate": "Confidence is a model estimate, not a calibrated probability.", "items": [CARD]},
 "sources": {"label": "Sources · 14 — Nomenclature 6 · BTI rulings 8", "groups": [{"name": "Nomenclature", "items": [{"id": "…", "title": "…"}], "more": null}]},
 "retrieval": null}
```

- `kind`: the record's kind (`check`, `recheck`, `reply`, `reply_line`, `question`, `terms`, `pointer`).
- `text`, `notes`, `error`: one of them carries the record's `content` as `parts_of` decides ("I could not finish
  this: {error}" in `error`).
- `counts`, `needs_you`, `terms`, `cards`, `sources`, `retrieval`: `null` when `parts_of` shows none. `needs_you` has
  `items` or the `none` text; `more` is "… and {n} more in the table." or null. `cards` is set only for a record with
  line numbers of kind `check` (a typed check; the API has no `reply` record); `cards.folded` is true and `cards.label`
  "Line results · {n}" on every record but the latest. `terms`: `{"segments", "columns": ["Term", "List",
  "Source", "Flag"], "rows": [["{term}", "{list}", "{source}", "{flag}"], …]}`.
- `BADGE`: `{"key": "vague", "word": "Vague", "colour": "orange"}` (data-model.md §2.2).
- `CARD`: `{"line_no", "text", "flag": BADGE, "route": BADGE, "flag_note" or null, "failed_note" or null,
  "candidates": [{"code": "9405.21", "label": "{subheading text, 56 characters}", "confidence": 72, "extras":
  ["history only", "BTI DE {reference}"]}], "no_candidate" or null, "route_note": "Human review — {reason}"}`.
- `retrieval`: `{"label": "Retrieval steps · line {n}", "items": [{"name": "Original", "qualifier": null, "text"},
  {"name": "Queries", "qualifier": "(expansion off)", "text"}, {"name": "Metadata filter", "qualifier": null, "text"},
  {"name": "Hits", "qualifier": null, "text"}]}`.

Every text is a JSON string as stored or computed (descriptions, file names, pasted texts, the agent's answers, source
titles and queries included), never escaped for Markdown; the scrub middleware covers the body.

## 3. `POST /session/chat/message`

- Request: `{"text": "{message}"}`. A text that is empty or only white space fails the request model: FastAPI's own
  `422`, nothing stored.
- `409 {"detail": "Wait for the running check"}` while the session's slot is taken (a job runs, waits to be finished,
  or an entry waits at the head of the queue); nothing stored, nothing sorted (answer 4a).
- Otherwise `conversation.take_message(session.conversation, text, store)` (data-model.md §2.4) sorts the text with
  `agent.chat.classify_message(text, store)` and the route maps its answer:
  - **a question** over `MAX_QUESTION_CHARS` (1,500) characters: `400 {"detail": "a question is at most 1500
    characters"}` (`QUESTION_TOO_LONG`), nothing stored (answer 5h);
  - **a question**: the clerk's entry (`question_entry(text)`) is added and the job `question_job(text, conversation,
    agent.chat.selected_line_of(text, store))` is started or queued through `Registry.start_or_queue(session, ("job",
    job))`, which claims the process-wide slot or makes it wait (§4); `202 {"kind": "question", "job_id": "j{n}",
    "state": "running" | "queued" | "failed"}`. The state is `"failed"` when the question's thread cannot start: the
    answer is still a `202` with the job's reference, and §4 says what the conversation and the job then hold;
  - **goods descriptions** or **a shipper's reply**: no job, no model call; `pointer_entries(kind, text)` adds the
    clerk's entry, "[Goods descriptions pasted]" or "[Shipper reply pasted]" with the message's first 300 characters
    as its pasted text (answer 9A), and the pointer; `200 {"kind": "lines" | "reply", "job_id": null, "state":
    null}`.
- The body is bounded by feature 035's `MAX_JSON_BYTES`.

## 4. A question's job (`GET /session/jobs/{jid}`, feature 035)

`kind` `"question"`; while it runs, `label` is `jobs.running_label` ("Thinking… · 3 s", "Thinking · classify_hs6… · 4
s"); once done, `jobs.finish_label` with the job's final time ("Answered · 0 tools · 3 s"); `text` the agent's
answer; `error` `jobs.error_text` ("That did not finish: {error}", also when its start fails); `line_nos` and
`line_no` null. A question whose start fails (a thread that cannot start) gets no record in the conversation: the
clerk's question stays there without an answer, and the error shows as a job alert on Check shipment only; this is
accepted, with no new behaviour. While it waits for
another session's turn: `state` `"queued"`, `label` "Queued: question, waiting for another session's turn". The
question covers no line: the decisions, the re-check and the deletion of feature 035 refuse nothing on its account,
and its steps after a decision or a typed check queue behind it, as on the page.

## 5. `POST /session/chat/terms`

- `409 {"detail": "Wait for the running check"}` while the session's slot is taken, as the page disables "Go".
- Otherwise `conversation.terms_entries(kb)` adds the clerk's entry "Which terms does customs reject?" and the terms
  answer; no model call; `200 {"kind": "terms"}`.

## 6. Texts of the API's own (feature 040)

"Queued: question, waiting for another session's turn" (approved by the author on 2026-12-19). Every other text of
these routes is `ui/conversation.py`'s (the cap's "a question is at most 1500 characters" among them, beside the rule
that applies it), `ui/view.py`'s or FastAPI's.

## 7. What these routes never do

No rule of the chat in `api/`: the sorting, the selected line, the history, the entries, the parts and the texts are
`agent/chat.py`'s and `ui/conversation.py`'s; no model call outside the question's job; no import of Streamlit,
`ui.chat`, `ui.replies` or another page module (feature 035's parsed scan); a pasted text sorted as descriptions or a
reply never reaches the agent.
