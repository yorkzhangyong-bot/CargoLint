# Contract: the two screens

What each element of the React UI shows, the front end's own copy, the states of each control and the names the tests
use. The layout, colours and spacing are the design reference's (`../design/check-shipment.dc.html`,
`../design/admin.dc.html`); where this file and the reference differ, this file holds (the author's answers of
2026-12-11, spec Clarifications). Which endpoint and field feeds an element is in plan.md ("Action-to-endpoint map").
"API" in a cell means the text is the API's own string, shown as it comes; everything quoted is the front end's static
copy. Untrusted and API texts are always rendered as text (spec FR-036).

## 1. Tokens

| Token | Value |
|---|---|
| Page background | `#F6F7FB` |
| Card | `#FFFFFF`, corners 16 px; the border and the shadow as each reference draws its cards. Check shipment, whose shadow is `0 1px 3px rgba(17,24,39,.06), 0 1px 2px rgba(17,24,39,.03)`: the input card, the table, the email card and the panel `#ECEDF3` with the shadow; the count cards `#E4E4E7` with the shadow; the empty state `#ECEDF3` without it. Admin: every card `#E4E4E7`; the Rules cards with a shadow of their own, `0 1px 2px rgba(0,0,0,0.04)`; the cards of Data, Cost and Quality without one |
| Control | corners 8 px, border `#E4E4E7` (inputs `#D4D4D8`), minimum height 36 to 42 px as in the reference |
| Accent | `#4F46E5`; focus ring `0 0 0 3px #E0E7FF` with border `#818CF8` |
| Text | `#09090B` (main), `#52525B` (secondary), `#71717A` (muted), `#A1A1AA` (faint) |
| Destructive | `#B91C1C`, soft `#FEF2F2` with border `#FECACA` |
| Warning box | `#FFFBEB` with border `#FDE68A`, strong `#B45309` |
| Fonts | `"Inter Variable", "Noto Sans SC Variable", system-ui, sans-serif`; the root 16 px and the body text 14 px (the base size), so that the text sizes and the spacing named by class (12, 14, 16, 20 and 24 px; 4 px a step) come out as the reference draws them; numbers tabular |
| Width | content at most 1440 px, centred, 32 px side padding; table and panel side by side, the panel under the table when they no longer fit (`flex-wrap`, panel basis 380 px, table basis 460 px) |

**Status chips** (a pill with a dot, 12 px, medium weight). The word is the API's `badge`; the look follows the API's
`colour` and `accepted`:

| API `colour`, `accepted` | Look | Background / text / border |
|---|---|---|
| `green`, not accepted | ready | `#F0FDF4` / `#15803D` / `#BBF7D0` |
| `green`, accepted | accepted | `#F0FDF4` / `#166534` / `#86EFAC` |
| `orange` | review | `#FFFBEB` / `#B45309` / `#FDE68A` |
| `red` | ask shipper | `#EFF6FF` / `#1D4ED8` / `#BFDBFE` |
| `gray` | checking | `#FAFAFA` / `#71717A` / `#E4E4E7` |
| any other value | neutral, as checking | the word is still shown |

## 2. The shell

| Element | Content | Test name |
|---|---|---|
| Header | "CargoLint" in the accent colour; the entry "Check shipment". On the Admin screen also "Admin", marked current; "Check shipment" is then the link back. The Check shipment screen shows no "Admin" entry | `header`, `nav-check`, `nav-admin` |
| Password field | shown alone, before anything else, when the API answers 401: label "Demo password", button "Continue"; after a refused entry the API's `detail` ("Wrong password.") under the field | `gate`, `gate-password`, `gate-error` |
| API not reachable | "The API cannot be reached. Start it with `python -m api` and wait until it has loaded the knowledge base. This page keeps trying." Shown when `/api/health` gets no answer of the API's, at the start or read once, at once, after another request got none. No answer of the API's means that the request fails, or that the web server in front answers with an error of its own (a status of 500 or above whose body is not the API's JSON `detail`), as it does while the API is stopped or still loading; which status the web server uses does not matter. An `/api/health` answer whose body breaks off on its way also counts as no answer, whatever its status (data-model.md §5). The page then reads `/api/health` every 2 s, and the notice goes with the first whole answer | `api-unreachable` |
| A request that failed | when a request other than `/api/health` gets no answer of the API's while `/api/health`, read at once, is answered (data-model.md §5): the API is there, and the failure is that request's. Its sentence: "The request failed: the API answered {status}. Its terminal shows the error." when an answer came (an unexpected error inside the API is a plain-text 500), "The request failed: no answer came back." when none did, or when one did not come whole within the request's time limit (data-model.md §5); a file's upload has a sentence of its own, unless the front end ended it at its time limit (§3.1; data-model.md §5). An answer under 500 whose body breaks off on its way is that request's failure too, with no read of `/api/health` (data-model.md §5): a 4xx shows the first sentence, with its status, and a file's upload its own (§3.1); a 2xx, for which the API had no error, shows "The answer broke off on its way. The page shows what the API stored." at a control, a file's upload included, and "The answer broke off on its way." in the box of a read; and a download whose bytes break off shows "The download broke off. Try again." at its control, with no file saved. An action shows it at its control, where its refusals show, by itself and without a refusal's lead-in such as "Not confirmed:", since the front end cannot know what the API did before it failed. After a write that failed (a check start, "Accept", "Accept all", the decision of a pick, "Ask shipper", a re-check, a reply, a deletion, a change of the origin or of the rules) the front end reads the affected line or session again, as after an answered write (data-model.md §2), so the screen shows what the API actually stored. A read, which no control sent, shows it in a destructive box under the header, with "Dismiss"; the box goes with that read's next answer. A read the API refuses shows the API's reason in the same box; when it was the open line's first read, the panel closes, and since a closed panel is not read again, the box stays until "Dismiss" or until the line is opened again. "The API cannot be reached" does not show | `request-failed` (the box of a read) |
| Session lost | "The session was lost because the API was restarted. The earlier shipment is gone; this is a new session." with "Dismiss". The Check shipment screen starts over for the new session: the lines, the open line, the open tab, any open confirm, the lost session's job alerts and the box of a read of it go; the clerk's unsent input, the typed descriptions and the file waiting to be checked (the sample included), stays, and the goods box gets the focus back, the caret at the end, when it had it. That input also stays through "The API cannot be reached", the password field and a visit to Admin. A check whose own request found the session lost runs in the new session: its input does not stay, a refusal of it shows at its control, and it carries the origin the picker shows (§3.1). The notice shows once that resent request is answered, so the new session is first read with what it did. Requests that find the same loss share one new session: the client drops only the lost reference, and a request whose "session not found" comes after the new session was stored goes again in that one | `session-lost` |
| Knowledge-base notices | the freshness warning (API) as a warning box; each fetch failure as "Knowledge base release: {kind}: {reason}" (the page's sentence) in a destructive box | `kb-warning`, `kb-failure` |
| Short messages | bottom right, gone after a few seconds: the origin's message (API), "Copied", "Copying failed. Select the text and copy it by hand." | `toast` |

## 3. Check shipment

### 3.1 Page head and input card

| Element | Content and states | Test name |
|---|---|---|
| Lead line | no shipment: "Check invoice and packing-list lines before customs declaration"; with one: "Shipment · {file name, else reference} · {n} lines" ("1 line") | `page-lead` |
| Heading | "Check goods descriptions" | |
| "Accept all K ready" | the API's label; shown when `to_accept` is at least 1 and no check runs | `accept-all` |
| "Download CSV" | shown once a shipment is open; disabled with "Wait for the running check" while a check runs | `download-csv` |
| Tabs | "Goods description" (first, open at the start), "Upload file" | `tab-goods`, `tab-upload` |
| Goods box | a text area of three rows, label "Goods description", placeholder "Material, use, how it works: one to three sentences in your own words. One goods description per line." | `goods-box` |
| "Try:" | three chips that put their text into the box: "不锈钢真空保温杯，750毫升", "Cotton T-shirt, knitted, men's", "金属加工冷却液，不含矿物油"; a chip's label is cut after 14 characters with "…" | `try-chip` |
| Notice line | in the Goods description tab only, under the box and the "Try:" chips: "Describe the goods only: no names, prices or customer details. The text is sent to an AI model. The results are suggestions, not customs advice." | `notice-line` |
| Origin picker | label "Origin"; a combobox over the API's codes, each as "{code} · {English name}" or the code alone; opens on the session's origin; narrows as the clerk types; description "Duty and measures follow this country. Changing it re-applies them without a new model call."; under it the snapshot caption (API); the description and the caption wrap at about the width of the label and the select, so that the check button stays beside the picker at 1280 px and more. A check carries the picked origin only while no shipment is open (with one open, the API keeps the open shipment's). A check that the front end sends again in a new session after a lost one carries the origin the picker shows: none when the lost session had a shipment, so the new session's kept origin applies, never the lost shipment's; the clerk's picked origin when it had none, which the picker keeps showing throughout, with no other origin in between | `origin-picker`, `snapshot-caption` |
| "Check lines" | primary; disabled while the box holds no text; a refusal's `detail` shows under the box, which keeps its text; for a 413 (a text the API stops reading) "The text is too long to check."; a request that failed shows its sentence there too, the box keeps its text, and the session is read again (§2); but after a 202 whose body broke off on its way the box is emptied as after any 202, since the check started (data-model.md §4) | `check-lines`, `goods-error` |
| Drop zone | "Drop a PDF, Excel, CSV or photo (jpg/png), or browse files"; under it "Ready to check: {name}" once a file or the sample waits, and "about 1 minute for 30 lines" | `upload-zone`, `ready-to-check` |
| "Load sample invoice" | makes the bundled sample the waiting file | `load-sample` |
| "Check all lines" | primary; disabled with "Drop a file or load the sample invoice first" while nothing waits; a refusal's `detail` shows under the zone (a `.docx`, or a file just over 20 MB: the parser's sentence); for a 413 (a file over the upload limit of about 21 MB, which the API stops reading and refuses with FastAPI's own body) "The file is too large to check."; when a file's upload gets no answer of the API's while `/api/health` is answered (§2), as when that refusal does not reach the page, "The file could not be sent. It may be over the upload limit."; or, when the front end ended the upload at its time limit (data-model.md §5), "The request failed: no answer came back." instead; after either the session is read again (§2); an answer to a file's upload whose body breaks off on its way (data-model.md §5) shows there as well, a 4xx as "The file could not be sent. It may be over the upload limit." and a 2xx as "The answer broke off on its way. The page shows what the API stored." (§2), and the session is read again; all there, and none as "The API cannot be reached". The file stays waiting after any refusal or failure, but not after a 202 whose body broke off on its way: its check started, so the file, or the sample, no longer waits, as after any 202, while the sentence shows (data-model.md §4). | `check-all`, `upload-error` |
| While the job slot is taken | the drop zone, "Load sample invoice" and "Check all lines" are disabled with "Wait for the running check"; "Check lines" stays available | |
| Replace confirm | an inline warning box in the upload tab, focus moved into it: the API's question as its title; "{lines} lines: {accepted} accepted, {ready_to_accept} ready to accept, {needs_action} needing action." from the API's four counts; "Download CSV first", "Cancel", "Replace" (warning colour) | `replace-confirm`, `replace-csv`, `replace-cancel`, `replace-yes` |

### 3.2 Progress, cards, table, email

| Element | Content and states | Test name |
|---|---|---|
| Progress row | while the session's slot holds a job: the moving bar, a pulsing dot and the job's label (API), which carries the running step and the elapsed seconds; under it one row per finished step, from the job's `steps` (plain fields, not the Markdown of `step_lines`): "✓", or "✗" when `ok` is false, the tool, " (app)" when `run_by` is `app`, the summary and the seconds with one decimal; then "Duty and measures for origin {code} · {name}". While the slot is empty, the status line (API) stands in the label's place and no step shows; an entry that still waits then shows in the queue, below | `progress`, `progress-step`, `status-line` |
| Queue | one row per waiting entry that carries `texts`: a typed check with its descriptions joined by " / ", a re-check as "Re-check line {n}: " and the edit's non-empty parts joined by " / " (an empty part is left out, as on the Streamlit page); an entry of kind `check` with no `texts` (a file or sample check that waits for another session's check) with its job's label (API); the steps that wait after a decision (kind `finer_codes`) are not listed here: they show on their line of the table. Under a listed entry "Waits for the running check" while the session's own job holds the slot, else the entry's job label (API), which says that it waits for another session's check | `queue-entry` |
| Job error | a destructive box with the job's error sentence (API) and "Dismiss" | `job-error` |
| Cards | "All lines", "Ready to accept", "Needs review", "Ask shipper", each a dot and a 32 px count from the API | `card-all`, `card-ready`, `card-review`, `card-ask` |
| Table | head "#", "Status", "Description", "HS code · conf.", "Origin"; a row: the number; the chip, its tooltip the status text (API); the description as filed as the row's button, "(no readable text)" when it is empty, and under it the need (API); the code (API) with its note and the confidence; the shipment's origin. The open row has the grey background and the accent bar. A row whose chip is "checking" has no button. Each row carries `data-line-no` and `data-route` (API) | `lines-table`, `line-row` |
| Table foot | "Click a line to open it · Confidence is a model estimate, not a calibrated probability"; "Page {p} of {P}" with previous and next when there is more than one page of 50 | `table-foot`, `page-control` |
| A shipment with no line left | the cards at zero and, in the table's place, "This shipment has no lines." | `no-lines` |
| Email card | while `summary.ask` is above zero: "Email to the shipper"; "{n} question(s) ready for the shipper" from the draft's `line_nos`; the switch "EN" / "中文"; the draft's `text` (API) with its line breaks; "Copy email" | `email-card`, `email-lang`, `email-text`, `email-copy` |
| Empty state | before any shipment: the drawing, "No lines checked yet", "Type a goods description or upload an invoice above. Each line gets an HS code with its evidence, and a status that tells you what to do next." | `empty-state` |

## 4. The detail panel

A card of fixed height beside the table: a head that stays, a body that scrolls, a foot that stays.

| Element | Content and states | Test name |
|---|---|---|
| Head | "Line {n} · {N} lines" ("1 line"): n is the line's number (`line_no`) and N the shipment's line count (`summary.lines`), two facts, since a line keeps its number when another is deleted ("Line 12 · 11 lines"); the chip, the current description (16 px, semibold), the status text (API); the contradiction note (API) in a warning box; "From the shipper's reply — material: {m} · part: {p} · use: {u}", "—" for an empty part | `detail-panel`, `detail-head`, `detail-description`, `detail-status`, `contradiction`, `reply-fields` |
| Summary | not for a line that asks the shipper or is being checked. Title "Code by level" when the HS-6 is decided, else "Suggested code by level, waiting for review"; the snapshot caption (API); five boxes "Chapter", "Heading", "Subheading", "EU CN", "TARIC", two digits each: solid (accent) where `decided` holds that level, dashed otherwise, with the selected candidate's digits in the first three and "··" where there is no code; "Solid: decided · dashed: still to pick"; "confidence {c} · {first caption of block 3}"; "Copy {code in groups}" | `summary`, `level-box` (with `data-level`, `data-decided`), `copy-code` |
| Jump links | "1 Description", "2 HS-6 candidates", "3 Similar rulings", "4 Tariff" | `jump-1` … `jump-4` |
| Being checked | a line whose chip is "checking" (API `colour` `gray`): three shimmer bars and the status text (API) in place of the blocks | `detail-checking` |
| 1 Description | "Original" with the first version's text; "Description check" with the stop-word result (API), or the reason line (API) alone when `reason_is_stop_word` is true on a line that asks the shipper; the customs wording caption (API); the reason line (API); "Edit description" with a text area holding the current description, "Re-check this line" and "runs the model again"; a refusal's `detail` under the field | `block-1`, `description-check`, `edit-description`, `recheck`, `recheck-error` |
| … on a line that asks the shipper | "Question for the shipper" with the question (API) and "Copy question"; "Shipper's reply" with a text area (placeholder "Paste the shipper's answer, e.g. 金属加工用，矿物油含量约80%") and "Apply reply and re-check", which is disabled with "Wait for the running check" while the session's job slot is taken (the API takes no reply then, as it takes no file), and with the reason of the last row instead on a line a job covers; a refusal's `detail` (an empty reply, a reply over 1,500 characters) under the box | `question`, `copy-question`, `reply-box`, `apply-reply`, `reply-error` |
| 2 HS-6 candidates | one choice over the candidates: code, confidence, label (API), "history only" where marked; "Other HS-6 code" with a field (placeholder "e.g. 8452.90", seven characters) that holds `held_code`; "Why (AI)" with the selected candidate's reasoning text (API); the estimate caption (API). Opens on `preselected`, or on "Other HS-6 code" when `other_preselected` | `block-2`, `candidate`, `other-code`, `why` |
| 3 Similar rulings | "5 nearest EBTI rulings"; per code among them a row "✓" or "✗" (API `chosen`), the code and the countries; the captions (API); the explanation (API); per candidate with a precedent a card "BTI {member state} {reference} · {code}", "valid {from, else ?} – {to, else open}", the description, "Open ruling ↗" to the API's `url` | `block-3`, `vote-line`, `precedent` |
| 4 Tariff | "Origin {origin} · " and the tariff caption (API) when there is one; then what the plan shows: | `block-4` |
| … no code chosen | the plan's caption (API) | `tariff-caption` |
| … a code not decided yet | the CN-8 lines (code and label, API), or the plan's caption when there is none; the follow sentence (API) | `cn8-line`, `follow` |
| … the CN-8 pick | the two explanation lines (API); a table "CN-8", "Description", "Confidence" with "model estimate" under it, "Pick": the code, the label with "history only", the rationale, the precedent as in block 3 or "no close precedent" on the row that carries a confidence, the confidence, and "Pick" or "Picked"; opens on `preselected_cn8` | `cn8-table`, `cn8-row`, `pick` |
| … the TARIC-10 pick | the two explanation lines (API); the CN-8's precedent; "Suggestion unavailable: {reason}" when the API gives one; a table "TARIC-10", "Description", "Duty", "Anti-dumping", "Pick": the description with "suggested · {confidence} %" on the suggested row, the anti-dumping text in the destructive colour unless it is "none", and "Pick" or "Picked"; opens on `preselected_taric10`; the suggested caption (API) | `taric-table`, `taric-row`, `suggested` |
| … a decided line | a green box "Decided" with the decided line (API); the tariff box "CN-8: {groups} · TARIC: {groups}" from `decided`, the duty line (API) or the 8-digit note (API), the tariff caption (API); "Change the code at" with one button per offered level ("CN-8", "TARIC-10"), the change note (API) and that level's pick table | `decided`, `tariff-box`, `change-level` |
| … for the shown subdivision | "Requirements: {text}" (API); "All measures", folded: "Duties", "Trade defence", "Requirements", each with its count and a table "Type", "Area", "Additional code" (trade defence only), "Duty", "Regulation" from the API's measures in their order, or "none"; "Open in EU TARIC ↗" (API link); "EZT-online ↗" (API link) with the code to copy (API) | `requirements`, `measures`, `eu-taric`, `ezt` |
| Foot | "{accept label} {code the pick would write}" (primary), "Ask shipper", "Delete line" (destructive text button); under them the API's reason when a button is unavailable; after a refused click "Not confirmed: {reason}" in a destructive box; after a click whose request failed, the sentence of §2 by itself in its place, and the line is read again | `accept`, `ask-shipper`, `delete-line`, `action-reason`, `not-confirmed` |
| Delete confirm | an inline destructive box in the foot, focus moved into it: "Delete line {n}? It leaves the table and the CSV export. The audit trail keeps the deletion and its time."; "Cancel", "Delete" | `delete-confirm`, `delete-cancel`, `delete-yes` |
| A line a job covers | `status.activity` set, the chip not "checking" (a check covers every line, and a line whose own steps are done keeps its chip): the chip and the status text (API), and the edit, the reply, the picks, "Accept", "Ask shipper" and "Delete line" disabled with the API's reason (`actions.accept_reason`, "a job is running on this line") | |

**"Accept" sends what the API names** (`actions.accept_action`): `decide_hs6` → the decision at level `hs6` with the
selected or typed code; `confirm_cn8` → the decision at level `cn8` with the picked CN-8; `confirm_taric10` → the
decision at level `taric10` with the picked TARIC-10; `accept_ready` → the plain acceptance; no action → the button is
disabled. An action name the front end does not know disables the button and shows the name.

**"Ask shipper" sends the level the pick stands at**, so that the API asks what its answer for the pick named
(`actions.ask_action`): `level` `hs6` whenever that answer's `accept_action` is `decide_hs6`, which means the chosen
HS-6 is not the line's decided one (the front end reads this from the answer and compares no codes); else the level
of "Change the code at" when the clerk has opened one; else no level. With another HS-6 selected the API then asks
the plain question, as the Streamlit page does, also on a line at the TARIC-10 pick, where a request with no level
would ask for the subdivision (contracts/api-additions.md §1). No `ask_action` → the button is disabled with the
API's reason.

## 5. Admin

| Element | Content and states | Test name |
|---|---|---|
| Heading | "Admin"; "For the operator. The clerk's work happens on Check shipment." | `admin-heading` |
| Side list | "Rules", "Data", "Cost", "Quality"; the open one marked; Rules at the start | `admin-nav` |
| Rules | card "Auto-accept floor" with the API's `floor` as a value, no control, and "Every auto-accept of an HS-6, by the ruling vote or the override, needs at least this confidence; below it the line goes to review. It is a setting of the installation and cannot be changed here."; card "Threshold when no ruling can vote" with its value, a slider from 60 to 99 and "At the HS-6, the higher of this and the floor applies. Changing it re-routes every unconfirmed line with no model call; clerk-confirmed lines are never touched."; card "Hybrid search" with a switch and "BM25 keyword search plus vectors when finding similar rulings."; a refusal's `detail` under the control | `rules-floor`, `rules-threshold`, `rules-hybrid`, `rules-error` |
| Data | one card per statement, the statement as the API gives it: "EBTI rulings", "TARIC snapshot", "Releases" (only when the API returns them), "Model", "Knowledge base"; the freshness warning and the fetch failures as in §2; the disabled button "Refresh data (later)" with "A later feature refreshes the data from here" | `data-card`, `refresh-later` |
| Cost | "This shipment": "Tokens", "Cost", "Lines", "Check time"; "This session": "Tokens", "Cost". Tokens with thousands separators; a cost as "€0.10", or with three decimals when it is above zero and under one cent; the time as whole seconds with " s"; "—" for the shipment's four while none is open | `cost-shipment`, `cost-session` |
| Quality | the API's rows in a table whose columns are the rows' keys ("Run", "CN-8 exact", "HS-6 top-3"); the captions (API); the API's `empty` sentence in the table's place when there is no row; the history sentence (API); "Export audit trail", disabled while no shipment is open | `quality-table`, `quality-empty`, `export-audit` |

Not on the screen at stage 2: "Ask the agent" (backlog item 40).

## 6. What differs from the design reference

| Reference | The React UI | Why |
|---|---|---|
| "Admin" in the Check shipment header | not shown | answer 7 |
| Chip and card "Auto-accepted"; four cards with "Auto-accepted" counting ready and accepted lines | the API's words and counts; "All lines" kept | answer 8 |
| Rows in file order | the API's order | answer 9.1 |
| Block 3 as five single rulings with texts | the vote by code, the captions, the candidates' precedents | answer 9.2 |
| The TARIC-10 pick starts empty; "Pick a TARIC-10 first" | opens on the API's pre-selection | answer 9.3 |
| The sample sentences under the description, at the buttons and in the email | the API's texts | answer 9.4 |
| Replace confirm with accepted, in review, waiting for the shipper | the API's four counts | answer 9.5 |
| "Checked against CN / TARIC 2026" | the snapshot caption | answer 9.6 |
| "The audit trail keeps who deleted it and when." | "The audit trail keeps the deletion and its time." | answer 9.7 |
| "Clerks never see this page" | "For the operator. The clerk's work happens on Check shipment." | answer 9.8 |
| Data as big numbers; "reasoning low" | the API's statements, one per card | answer 9.9 |
| Quality with "Chapter right" and "Wrong auto-accepts" | today's rows and captions | answer 9.10 |
| Cost with the footnote on charged prices | no footnote | answer 9.11 |
| Placeholder "… or a shipper's message" | "One goods description per line." | answer 9.12 |
| A floor slider from 0 to 100 | the floor as a value with no control | answer 4 |
| A threshold slider from 0 to 100 | a slider from 60 to 99 | the API's bounds (`THRESHOLD_MIN`, `THRESHOLD_MAX`): it refuses a value outside them with 422, and the Streamlit slider has the same range |
| "Line 2 of 7" in the panel's head | "Line 2 · 7 lines": the line's number and the shipment's line count as two facts | a line keeps its number when another is deleted, so "Line 12 of 11" could show (spec FR-016) |
| The origin as "CN · China (last used)" with four countries | every code the API serves; no "(last used)" | answer 3 |
| The notice line without the advice sentence | "… The results are suggestions, not customs advice." | answer 5 |
| "Understood as", "Basis:" tags, "Key fact", "Mockup · sample lines and figures", the language switch, "Ask the agent" | not shown | the requirement; answer 1 |
| The fonts from Google Fonts | the fonts served with the app | spec FR-006 |
| Nothing between the header and the page head | on Check shipment, under the header and above the page head: the freshness warning (API) in a warning box while a part of the knowledge base is old, and each release that could not be fetched in a destructive box (§2) | spec FR-005; plan parity rows C4 and C6 |
| "Origin" with its select and nothing under it | under the origin picker, in both tabs: the description "Duty and measures follow this country. Changing it re-applies them without a new model call." and the snapshot caption (API), both wrapping at about the width of the label and the select | plan parity row C6; spec FR-009 (the check button beside the picker) |
| "Check all lines" with nothing under it | under the button while it is disabled, its reason: "Drop a file or load the sample invoice first" while nothing waits, "Wait for the running check" while the job slot is taken | §3.1 |
| Data: "Refresh data (later)" in the "Knowledge base releases" card, under its sentence | "Refresh data (later)" in a card of its own after the API's statements, under "A later feature refreshes the data from here" | answer 9.9 |
| Quality: "Export audit trail" beside the heading "Last evaluation · Gemini 3.8 Flash, floor 95" and its line | no heading: "Export audit trail" alone at the right, above the table | answer 9.10 |
| "Question for the shipper" with the question only | the same box with "Copy question" under the question, and "Copying failed. Select the text and copy it by hand." when the copy fails | spec FR-019 |
| The summary's title and the pill "Checked against CN / TARIC 2026" on one row, the pill on one line | at 1440 px, in the panel's 380 px, the pill with the API's snapshot caption ("TARIC snapshot 2026-10-01 · EBTI rulings built 2026-10-15" on the offline API) takes a row of its own under the title and wraps to two lines | the API's longer caption (answer 9.6) |
| The browser's normal line height (about 1.2 for Inter), except where an element names one | Tailwind's line heights: 1.5 on the page and each text utility's own (16 px for 12 px text, 20 px for 14 px, 24 px for 16 px), so one-line rows are a few pixels taller | Tailwind's base styles and utilities; not measured screen by screen, since the reference's `.dc.html` files cannot be rendered without `support.js`, which is not in the repository (the author's answer of 2026-12-12) |
| The pick tables' column shares: TARIC-10 27, Description 31, Duty 12, Anti-dumping 16, Pick 14 %; CN-8 22, Description 46, Confidence 17, Pick 15 %; 10 px beside each Pick button | TARIC-10 18, Description 30, Duty 12, Anti-dumping 18, Pick 22 %; CN-8 20, Description 42, Confidence 16, Pick 22 %; 6 px beside each Pick button | "Pick" and "Picked" whole in the panel's 340 px: at the reference's shares "Picked" reached past the table's edge (code review round 3) |
| The page head's "Accept all K ready" and "Download CSV" 38 px high with 8 px and 14 px of padding; the replace confirm's three buttons 36 px high with 7 px and 12 px of padding | both page-head buttons 40 px high, "Download CSV" with 18 px of side padding; the confirm's three buttons 36 px high with 6 px of vertical padding | the shared button styles (`styles.ts`): PRIMARY and SECONDARY in the page head, which equal the reference's input-card buttons ("Check lines" and "Load sample", 40 px high), and SMALL in the confirm, whose "Replace" button has the same padding; spacing is not adjusted one class at a time (the author's answer of 2026-12-12) |
| The lines table's columns at 6, 22, 42, 22 and 8 % in an automatic layout, where a column grows with its content, so "Origin" always shows whole | fixed shares of 6, 22, 41, 22 and 9 % (`table-fixed`); with the panel open, the "Origin" header ends in "…" in a window narrower than about 1120 px | at 9 % the Origin header stays whole with the panel open down to about 1120 px, under the supported 1280 px (spec Assumptions); below that, the ellipsis takes the place of a table that scrolls sideways (code review round 3b; the author's answer of 2026-12-12) |
