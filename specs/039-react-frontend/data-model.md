# Data model: React Frontend over the API

Phase 1 of [plan.md](plan.md). The front end owns no business data: the shipment, its lines, the jobs and the rules
live in the API's memory (feature 035's data model), and the store's entities are unchanged. This file names what the
browser keeps, what it reads, the picks it holds until "Accept", and the test data.

## 1. What the browser keeps

| Value | Where | Lifetime | Rule |
|---|---|---|---|
| Session reference | `sessionStorage["cargolint.session"]` | the tab; a reload keeps it | written from `POST /sessions`; sent as `X-CargoLint-Session`; dropped on a 404 "session not found" only while it is still the lost one, so that the requests that find the same loss share one new session; never in an address (research R-03) |
| Password | a variable of the request module | the page; a reload asks again | set from the password field; sent as `X-CargoLint-Password`; never stored, logged or put in an address |
| Server state | TanStack Query's cache | the page | the reads of §2; nothing of it is written to storage |
| View state | React state | the page | §3 and §4 |

The API key is never in the browser: no endpoint returns it.

## 2. What the browser reads (query keys)

| Key | Request | Read again |
|---|---|---|
| `health` | `GET /health` | at start; once, at once, when another request got no answer of the API's (§5); every 2 s while the API cannot be reached |
| `session` | `GET /session` | after every action, also one whose request failed (§5); every second while it shows a job or a queue entry |
| `lines` | `GET /session/lines` | with `session` |
| `line`, n, pick | `GET /session/lines/{n}` with the pick's parameters (§3) | when the pick changes; after an action on the line, also one whose request failed (§5); every second while a job covers the line |
| `job`, jid | `GET /session/jobs/{jid}` | once, when a tracked job has left the slot and the queue; for a queue entry that waits for another session's check, with `session` |
| `origins` | `GET /origins` | once |
| `email`, lang | `GET /session/email?lang=` | when `lines` changes and `summary.ask` is above zero |
| `rules` | `GET /session/rules` | on the Admin screen; after a write, also one whose request failed (§5) |
| `cost` | `GET /session/cost` | when Cost opens |
| `data` | `GET /admin/data` | when Data opens |
| `quality` | `GET /admin/quality` | when Quality opens |

**Polling state** (spec FR-012): `idle` (no job in `session.job`, `session.queue` empty: nothing polled) ⇄ `active`
(a job or a queue entry: `session`, `lines` and a covered open line every 1000 ms). The switch is read from the
answer, never guessed: an action that starts a job (a 202) invalidates `session` at once. When a read of `session`
shows that a job has ended, the line list, the open line's detail, the email draft and the cost are read once more
at once, so that the final list is not stale.

**Tracked jobs**: the references from every 202 the client received and the reference in `session.job`. A tracked
job that is in neither `session.job` nor `session.queue` is read once: `state` `failed` → its `error` becomes a
dismissible alert; `kind` `check` with one entry in `line_nos` and no `file_name` → that line opens (spec FR-015).
The reference is then forgotten.

## 3. The pick (the clerk's unsent choice)

One per open line, dropped when another line opens, when the line's `version_no` changes or after a decision.

| Field | Type | Meaning | Sent as |
|---|---|---|---|
| `hs6` | text or unset | the candidate selected in block 2, or the typed code ("" for "Other HS-6 code" with an empty field); unset: the API's pre-selection | `hs6` |
| `level` | `cn8`, `taric10` or unset | the level of "Change the code at" the clerk opened | `level` |
| `picked` | text or unset | the CN-8 or TARIC-10 picked in the open form; unset: the API's pre-selection | `picked` |

Rules: selecting another HS-6 clears `level` and `picked`; opening or closing a level clears `picked`; a typed code
is sent 300 ms after the last keystroke. The pick is only ever sent as the parameters of the detail request and, with
"Accept" or "Ask shipper", as the request the API's answer names (contracts/ui.md §4). It is not written anywhere
else.

"Ask shipper" names the level the pick stands at, read from the answer for the pick: `hs6` when
`actions.accept_action` is `decide_hs6` (the chosen HS-6 is not the decided one), else `level` when one is open,
else none. The API then asks what `actions.ask_action` named (contracts/api-additions.md §1).

## 4. View state

| State | Values | Notes |
|---|---|---|
| Screen | `check`, `admin` | from the address (`/`, `/admin`), switched with the browser's history |
| Input tab | `goods`, `upload` | |
| Goods text | text | kept after a refusal or a failed request, cleared after a 202, also after a 202 whose body broke off on its way (§5), since its check started; kept when the session is lost, through "The API cannot be reached", the password field and a visit to Admin |
| Waiting file | none, an uploaded file (name, bytes), the sample | cleared when its check starts, also when the 202 of that start broke off on its way (§5), or when the file is removed; kept as the goods text is |
| Refusal of the last check | none, or the sentence under the box or under the zone | from the check's answer, also when the check was sent again in a new session; cleared by the next edit, the next file or the next check; kept as the goods text is |
| Replace confirm | closed, or open with the API's question and counts | from a 409 that carries `confirm` |
| Open line | a line number or none | closed when the line is deleted or gone from `lines` |
| Table page | 1 … | follows the open line when it opens by itself |
| Email language | `en`, `zh` | |
| Admin section | `rules`, `data`, `cost`, `quality` | |
| Notices | session lost; job errors; a read that failed; refusals and failed actions at their controls | each dismissible or replaced by the next answer |

When a new session replaces a lost one (spec FR-004), the Check shipment screen starts over: the input tab, the replace
confirm, the open line, the table page and the email language reset, and the lost session's job errors and the box of
a read of it go. The goods text and the waiting file, the clerk's unsent input, with the refusal of their last check,
live above the shell: they stay, and the goods box gets the focus back when it had it; the same holds through "The API
cannot be reached", the password field and a visit to Admin. The input of a check whose own request found the session
lost, which the client then sends in the new session, is cleared as after any 202, and a refusal of it shows at its
control. That check carries the origin the picker shows: none when the lost session had a shipment (the new session's
kept origin applies, never the lost shipment's), the clerk's picked origin when it had none. The client reports the
loss once the resent request is answered, so the new session is first read with what that request did and the picker
never shows another origin in between. It also waits until no other write is on its way: a write sent in the lost
session whose "session not found" comes later is first sent again and answered, and a write sent in the new session
before the report is first answered. The time limits of §5, which apply to each request a write sends, bound that
wait; a read never holds the report back.

## 5. The wire types (`web/src/api/types.ts`)

One interface per response model of `api/schemas.py`, with the same field names: `Health`, `SessionView`
(`ShipmentSummary`, `Rules`, `QueueEntry`, `SessionCost`), `JobView` (`StepView`), `LinesView` (`LineRow`, `Counts`,
`SummaryView`), `LineDetail` (`Top`, `ExtractedView`, `Block1`, `Block2`, `CandidateView`, `PrecedentView`,
`CitationNoteView`, `Block3`, `VoteLine`, `Block4`, `PlanView`, `Cn8Line`, `Cn8RowView`, `TaricBlock`,
`SuggestionView`, `SubdivisionRowView`, `MeasureView`, `Actions`), `JobStarted`, `FileCheckStarted`, `ConfirmRefused`
(`ConfirmData`), `DecisionResult`, `AcceptResult`, `AcceptAllResult`, `AskResult`, `LineJobStarted`, `Deleted`,
`OriginChanged`, `EmailView`, `CostView` (`ShipmentCost`, `SessionTotals`), `DataView`, `QualityView`, `Detail`.

The additions of [contracts/api-additions.md](contracts/api-additions.md):

| Type | Field | Shape |
|---|---|---|
| `LineDetail` | `decided` | `{ hs6: string \| null; cn8: string \| null; taric10: string \| null }` |
| `Block4` | `cn8_precedent` | `PrecedentView \| null` |
| `QueueEntry` | `texts` | `string[] \| null` |
| `RulesView` (the answer of `GET /session/rules`) | `floor` | `number`, with `threshold`, `hybrid`, `source` |
| `Origins` | `codes` | `string[]` |

Names from a fixed set (`route`, `colour`, `kind`, `state`, `accept_action`, `ask_action`, `level`) are `string`, as
the API declares them; each table that maps one has a fallback (research R-05).

**`ApiError`**: what the request function throws for an answer of the API that is not 2xx and whose body came whole
(below: an answer whose body breaks off): `status`, `detail` (the body's `detail` when it is text, else the status
text), and `confirm` when the body carries one. A 413 carries FastAPI's own body, not a sentence of the product, so
the control that sent the request shows the front end's sentence for it (contracts/ui.md §3.1).

**No answer of the API's.** Two cases count, and no other, but for an answer to `/health` whose body breaks off
(below):

| Case | Why |
|---|---|
| the request fails (`fetch` rejects, or the client ends the request at its limit) | nothing listens, or the connection broke, or the client ended a write whose answer did not come whole within its limit (30 s; 120 s for a file's upload) |
| the answer's status is 500 or above and its body is not JSON with a text `detail` | the browser talks to the web server, not to the API (plan, decision 1): while the API is stopped, or still loads the knowledge base before it opens its port, the web server's proxy answers by itself with an error of its own. The rule does not name the proxy's status: any 5xx without the API's body counts |

A status of 500 or above whose body is the API's `{"detail": …}` is an `ApiError`, like every refusal.

Every write the client sends has such a limit, the opening of a session included; a read has none, except the `/health`
read that decides (below), which has its own limit of 5 s (the author's decisions of 2026-12-13 and 2026-12-14).

Neither case says by itself that the API is gone. The API registers no handler for an unexpected error, so one inside
a route is answered by its framework with a plain-text 500 ("Internal Server Error", no `detail`), which reads like
the proxy's own error; and an upload that the API stops reading can break off before the refusal reaches the page. So
`/health` decides (spec FR-005, FR-037). A `/health` read that gets no answer of the API's throws `ApiUnreachable`.
Any other request that gets none makes the request function read `/health` once, at once (requests that fail together
share that read), and throw one of two errors:

| The `/health` read | Thrown | Shown |
|---|---|---|
| gets no answer of the API's either | **`ApiUnreachable`** | the notice of contracts/ui.md §2; `health` is then read every 2 s, and the first whole answer (200 or 401) removes the notice and starts the reads again |
| is answered whole (200 or 401) | **`RequestFailed`**, with the `status` of the answer that came, or none after a request that failed, and `timedOut` when the client ended the request at its limit | the API is there, so the failure is that request's: the front end's sentence for it, at the control of an action and in the shell's box for a read (contracts/ui.md §2, "A request that failed"; §3.1 for a file's upload). No notice shows. After an unexpected error the API's terminal holds the traceback |

The `/health` read only decides where a failure is shown. It is no rule of the product: no route, gate, threshold,
floor, lock or code check depends on it (spec FR-034).

**An answer whose body breaks off** (issue #39; the author's decisions of 2026-12-14). The status came, and the body
broke off on its way, as when the web server's proxy ends an answer before the length it declared. The body cannot be
read, so such an answer is no `ApiError`, whatever its status. Nor is it the answer that did not come whole within a
write's limit: the client ends that request itself (the first case above). What follows depends on the request and on
the status:

| The answer whose body breaks off | Thrown | Shown |
|---|---|---|
| to a `/health` read, whatever its status: at the start, after the password field's "Continue", every 2 s under the notice, and the read that decides | no answer of the API's: **`ApiUnreachable`**, as for every `/health` read that gets none | the notice of contracts/ui.md §2; `health` is read every 2 s, and the first whole answer (200 or 401) removes the notice |
| to another request, with a status of 500 or above | no answer of the API's, as in the second case above: `/health` decides, read once, at once | what the table above says: the notice, or the request's sentence with the status, and for a file's upload its own (contracts/ui.md §3.1) |
| to another request, with a status under 500 that is not 2xx | **`RequestFailed`** with the `status`; `/health` is not read, since the API answered | "The request failed: the API answered {status}. Its terminal shows the error." at the control of an action and in the shell's box for a read; a file's upload shows "The file could not be sent. It may be over the upload limit." (contracts/ui.md §3.1). A 413 shows so too, not the sentence of a whole 413, and a 404 is no lost session, since its `detail` cannot be read |
| to another request, with a status of 2xx (a 202 that starts a check among them) | **`RequestFailed`** with the `status`; `/health` is not read, and the API had no error | at the control of an action, a file's upload and the sample's check included: "The answer broke off on its way. The page shows what the API stored."; in the shell's box for a read: "The answer broke off on its way." |
| the bytes of a download (the CSV, "Download CSV first", the audit trail), after a 2xx | the download fails with an error of its own (`DownloadBrokeOff`); `/health` is not read | "The download broke off. Try again." at the download's control; no file is saved |

After a write whose answer broke off, the reads that follow a failed write run (below), so the page shows what the API
stored.

**After a failed write** (the author's decision of 2026-12-11; spec FR-037). A write is a request of the clerk's that
changes something: a check start, "Accept", "Accept all", the decision of a pick, "Ask shipper", a re-check, a reply,
a deletion, a change of the origin or of the rules. When its request failed, the API may still have stored it. So the
reads that follow an answered write run after a failed one too (§2: the session with the list, the line's detail for a
write on a line, the rules after a change of the rules), and the screen shows what the API actually stored. After
`ApiUnreachable` the same reads run when the API answers again.

## 6. What the front end derives (presentation only, spec FR-034)

| Shown | From | How |
|---|---|---|
| A level box's two digits | `decided.*`, else the selected candidate's `value` | the digits of the code cut at 2, 4, 6, 8, 10 |
| A level box solid or dashed | `decided.hs6` (first three boxes), `decided.cn8`, `decided.taric10` | not null → solid |
| The code on the copy button | `decided.taric10`, else `decided.cn8`, else `decided.hs6`, else the selected candidate | digits in groups of 4-2-2-2 on the label; digits only on the clipboard |
| The chip's look | `colour`, `accepted` | the table of contracts/ui.md §1 |
| Whether a check runs | `session.job.kind` and `state` | `check` and `running` |
| Whether the slot is taken | `session.job`, `session.queue` | one of them present |
| A country's name | the code | the browser's `Intl.DisplayNames` |
| The table's page | the API's ordered rows | 50 a page |
| Money, tokens, seconds | the API's numbers | the formats of contracts/ui.md §5 |

Nothing else is derived: no route, count, lock, availability, offered level or pre-selection.

## 7. Test data

| Data | Made by | Used by |
|---|---|---|
| Contract fixtures, `web/src/test/fixtures/*.json` | `tests/web/fixtures.py`, through the API on the harness's seeded stores; kept current by `tests/web/test_web_fixtures.py` | the component tests; the type check of §5 |
| Contradiction and hostile variants | built in the test from a contract fixture | the tests of spec FR-034 and FR-036 |
| The Streamlit baseline, `web/test-results/streamlit-sample.json` and `.csv` | `tests/web/streamlit_baseline.py`, at the start of a browser test run | the parity check (spec FR-043) |
| The offline API's settings, `web/test-results/offline-api-<port>.json` | `tests/web/offline_api.py`, at its start: a file per port, so that the outage test's second instance (8019) leaves the file of the first (8010) as it is | the parity check, which reads the file of port 8010 |

The fixture names: `health`, `session.empty`, `session.checked`, `session.running`, `session.queued`,
`job.running`, `job.done`, `job.failed`, `job.queued-cross`, `lines.empty`, `lines.states`, `lines.sample`,
`detail.<state>` for every harness state, `detail.<state>.hs6-second`, `detail.<state>.hs6-typed`,
`detail.<state>.hs6-empty`, `detail.<state>.level-cn8`, `detail.<state>.level-taric10`, `detail.<state>.picked`,
`detail.covered`, `rules.session`, `rules.shipment`, `cost.empty`, `cost.checked`, `data`, `quality.rows`,
`quality.empty`, `origins`, `email.en`, `email.zh`, `refusal.replace`, `refusal.wait`, `refusal.locked`,
`refusal.session`, `refusal.password`.

The states behind the names with `<state>`, so that each name is one file:

| Names | States |
|---|---|
| `detail.<state>` | each state of `harness.CN_STATES`; `ready_taric` (on the US store); and `hs6_override`, `hs6_override_cn8`, `hs6_veto`, `edited_ever_flagged` and `edited_never_flagged`, the other states the page tests use |
| `detail.<state>.hs6-second` | `review` and `hs6_veto`: the second candidate selected |
| `detail.<state>.hs6-typed` | `review` with a typed code that has no CN-8 line; `taric_two` with another HS-6 typed, one with CN-8 lines |
| `detail.<state>.hs6-empty` | `review`: "Other HS-6 code" with an empty field |
| `detail.<state>.level-cn8`, `detail.<state>.level-taric10` | `accepted_taric`: "Change the code at" CN-8, and TARIC-10 |
| `detail.<state>.picked` | `cn8_pending` with another CN-8 picked; `taric_two` with its other subdivision picked |
| `detail.covered` | the line of `ics2_term` while a running check covers every line: its chip stays "Ask shipper", and its actions say "a job is running on this line" |

`session.running` and `job.running` hold a job with finished steps and a running one, for the progress row.
`session.queued` holds a typed check, a re-check whose Chinese part is empty and the steps after a decision: the three
`texts` shapes. `job.queued-cross` is the job of a check that waits for another session's check. A 413, the web
server's own errors and the plain-text 500 of an unexpected error inside the API are not the API's sentences and have
no fixture: the tests that need one build it.

**No model behind the helpers.** `tests/web/offline_api.py`, `tests/web/fixtures.py` and
`tests/web/streamlit_baseline.py` are run with `python -m`, outside pytest, where the offline fixture of
`tests/conftest.py` does not apply. The first thing each run does is `tests.web.offline_guard.install()`: it removes
`OPENROUTER_API_KEY` from the process, clears the settings cache and replaces the three real clients
(`agent.llm.OpenRouterRawClient`, `langchain_openai.ChatOpenAI`, `rag.embeddings.OpenRouterEmbeddings`) by functions
that count the attempt and raise. The fixtures' run and the baseline's run report the count when they end and fail
when it is not zero; the offline API reports it through its test control (spec FR-047, SC-005). The modules do nothing
at import, so collecting their tests leaves a live test run as it is.

**No gate behind them either.** The API and Streamlit read the same `CARGOLINT_APP_PASSWORD`, and outside pytest the
fixture of `tests/api/conftest.py` that removes it before every API test does not apply. On a machine where the demo
password is set, the gate would refuse every request of the fixtures' run with 401, and the fixtures would be wrong.
The two helpers that build the API's app, the offline API and the fixtures' generator, therefore remove the variable
from their own process and clear the settings cache right after the guard. The gate is then set on purpose only: by
the offline API's test control, and by the generator for the one request of `refusal.password`, as the `gate` fixture
of `tests/api/conftest.py` does. The Streamlit baseline needs no such step: the harness's `AppTest` renders the two
pages without `app.py`'s password field.
