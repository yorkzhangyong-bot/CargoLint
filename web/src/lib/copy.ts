// The front end's own copy (contracts/ui.md): headings, button names, help lines and the sentences of its notices.
// Every reason, caption, label, explanation, question and email the API returns is shown from the answer instead.
// Three values are the Streamlit page's and are kept equal to them by tests/web/test_web_static.py: the reason
// "Wait for the running check" (ui.view.WAIT) and the three card labels (ui.view.count_cards).

export const WAIT = "Wait for the running check"
export const CARD_READY = "Ready to accept"
export const CARD_REVIEW = "Needs review"
export const CARD_ASK = "Ask shipper"
export const CARD_ALL = "All lines"

// --------------------------------------------------------------------------- the shell (§2)
export const BRAND = "CargoLint"
export const NAV_CHECK = "Check shipment"
export const NAV_ADMIN = "Admin"
export const GATE_LABEL = "Demo password"
export const GATE_CONTINUE = "Continue"
export const UNREACHABLE_BEFORE = "The API cannot be reached. Start it with "
export const UNREACHABLE_COMMAND = "python -m api"
export const UNREACHABLE_AFTER = " and wait until it has loaded the knowledge base. This page keeps trying."
export const NO_ANSWER = "The request failed: no answer came back."
export const UPLOAD_FAILED = "The file could not be sent. It may be over the upload limit."
export const ANSWER_BROKE_OFF = "The answer broke off on its way. The page shows what the API stored."
export const READ_BROKE_OFF = "The answer broke off on its way."
export const DOWNLOAD_BROKE_OFF = "The download broke off. Try again."
export const SESSION_LOST =
  "The session was lost because the API was restarted. The earlier shipment is gone; this is a new session."
export const DISMISS = "Dismiss"
export const COPIED = "Copied"
export const COPY_FAILED = "Copying failed. Select the text and copy it by hand."

export function requestFailed(status: number | null): string {
  return status === null ? NO_ANSWER : `The request failed: the API answered ${status}. Its terminal shows the error.`
}

export function releaseFailure(kind: string, reason: string): string {
  return `Knowledge base release: ${kind}: ${reason}`
}

// --------------------------------------------------------------------------- Check shipment: head and input (§3.1)
export const LEAD_EMPTY = "Check invoice and packing-list lines before customs declaration"
export const HEADING = "Check goods descriptions"
export const DOWNLOAD_CSV = "Download CSV"
export const TAB_GOODS = "Goods description"
export const TAB_UPLOAD = "Upload file"
export const GOODS_LABEL = "Goods description"
export const GOODS_PLACEHOLDER =
  "Material, use, how it works: one to three sentences in your own words. One goods description per line."
export const TRY = "Try:"
export const TRY_EXAMPLES = ["不锈钢真空保温杯，750毫升", "Cotton T-shirt, knitted, men's", "金属加工冷却液，不含矿物油"]
export const NOTICE_LINE =
  "Describe the goods only: no names, prices or customer details. The text is sent to an AI model. The results are suggestions, not customs advice."
export const ORIGIN_LABEL = "Origin"
export const ORIGIN_OPTIONS = "Show the countries"
export const ORIGIN_HELP = "Duty and measures follow this country. Changing it re-applies them without a new model call."
export const CHECK_LINES = "Check lines"
export const TEXT_TOO_LONG = "The text is too long to check."
export const DROP_ZONE = "Drop a PDF, Excel, CSV or photo (jpg/png), or browse files"
export const BROWSE = "browse files"
export const CHECK_HINT = "about 1 minute for 30 lines"
export const LOAD_SAMPLE = "Load sample invoice"
export const CHECK_ALL = "Check all lines"
export const NOTHING_WAITS = "Drop a file or load the sample invoice first"
export const FILE_TOO_LARGE = "The file is too large to check."
export const REPLACE_CSV = "Download CSV first"
export const CANCEL = "Cancel"
export const REPLACE = "Replace"

export function tryLabel(example: string): string {
  return [...example].length > 14 ? `${[...example].slice(0, 14).join("")}…` : example
}

export function readyToCheck(name: string): string {
  return `Ready to check: ${name}`
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

export function shipmentLead(name: string, lines: number): string {
  return `Shipment · ${name} · ${plural(lines, "line")}`
}

export function replaceCounts(c: { lines: number; accepted: number; ready_to_accept: number; needs_action: number }): string {
  return `${c.lines} lines: ${c.accepted} accepted, ${c.ready_to_accept} ready to accept, ${c.needs_action} needing action.`
}

// --------------------------------------------------------------------------- progress, cards, table, email (§3.2)
export const WAITS_FOR_RUNNING = "Waits for the running check"
export const BY_APP = " (app)"
export const COL_NO = "#"
export const COL_STATUS = "Status"
export const COL_DESCRIPTION = "Description"
export const COL_CODE = "HS code · conf."
export const COL_ORIGIN = "Origin"
export const NO_TEXT = "(no readable text)"
export const TABLE_FOOT = "Click a line to open it · Confidence is a model estimate, not a calibrated probability"
export const NO_LINES = "This shipment has no lines."
export const PREVIOUS = "Previous"
export const NEXT = "Next"
export const EMAIL_TITLE = "Email to the shipper"
export const EMAIL_EN = "EN"
export const EMAIL_ZH = "中文"
export const COPY_EMAIL = "Copy email"
export const EMPTY_TITLE = "No lines checked yet"
export const EMPTY_TEXT =
  "Type a goods description or upload an invoice above. Each line gets an HS code with its evidence, and a status that tells you what to do next."

export function recheckEntry(lineNo: number): string {
  return `Re-check line ${lineNo}: `
}

export function originLine(code: string, name: string): string {
  return `Duty and measures for origin ${code} · ${name}`
}

export function pageOf(page: number, pages: number): string {
  return `Page ${page} of ${pages}`
}

export function questionsReady(n: number): string {
  return `${plural(n, "question")} ready for the shipper`
}

// --------------------------------------------------------------------------- the detail panel (§4)
export const SUMMARY_DECIDED = "Code by level"
export const SUMMARY_SUGGESTED = "Suggested code by level, waiting for review"
export const LEVELS = ["Chapter", "Heading", "Subheading", "EU CN", "TARIC"]
export const NO_DIGITS = "··"
export const LEGEND = "Solid: decided · dashed: still to pick"
export const JUMPS = ["1 Description", "2 HS-6 candidates", "3 Similar rulings", "4 Tariff"]
export const ORIGINAL = "Original"
export const DESCRIPTION_CHECK = "Description check"
export const EDIT_DESCRIPTION = "Edit description"
export const RECHECK = "Re-check this line"
export const RECHECK_HINT = "runs the model again"
export const QUESTION = "Question for the shipper"
export const COPY_QUESTION = "Copy question"
export const REPLY = "Shipper's reply"
export const REPLY_PLACEHOLDER = "Paste the shipper's answer, e.g. 金属加工用，矿物油含量约80%"
export const APPLY_REPLY = "Apply reply and re-check"
export const OTHER_CODE = "Other HS-6 code"
export const OTHER_PLACEHOLDER = "e.g. 8452.90"
export const HISTORY_ONLY = "history only"
export const WHY = "Why (AI)"
export const RULINGS_TITLE = "5 nearest EBTI rulings"
export const OPEN_RULING = "Open ruling ↗"
export const NO_PRECEDENT = "no close precedent"
export const MODEL_ESTIMATE = "model estimate"
export const PICK = "Pick"
export const PICKED = "Picked"
export const COL_CN8 = "CN-8"
export const COL_TARIC10 = "TARIC-10"
export const COL_CONFIDENCE = "Confidence"
export const COL_DUTY = "Duty"
export const COL_ANTI_DUMPING = "Anti-dumping"
export const DECIDED = "Decided"
export const CHANGE_AT = "Change the code at"
export const ALL_MEASURES = "All measures"
export const MEASURE_GROUPS: Record<string, string> = {
  duties: "Duties",
  trade_defence: "Trade defence",
  requirements: "Requirements",
}
export const MEASURE_COLS = { type: "Type", area: "Area", additional: "Additional code", duty: "Duty", regulation: "Regulation" }
export const NONE = "none"
export const EU_TARIC = "Open in EU TARIC ↗"
export const EZT = "EZT-online ↗"
export const ASK_SHIPPER = "Ask shipper"
export const DELETE_LINE = "Delete line"
export const DELETE = "Delete"

export function lineOf(lineNo: number, lines: number): string {
  return `Line ${lineNo} · ${plural(lines, "line")}`
}

export function replyFields(material: string, part: string, use: string): string {
  return `From the shipper's reply — material: ${material || "—"} · part: ${part || "—"} · use: ${use || "—"}`
}

export function confidenceLine(confidence: number | null, caption: string | null): string {
  const parts = [`confidence ${confidence === null ? "—" : `${confidence} %`}`]
  if (caption) parts.push(caption)
  return parts.join(" · ")
}

export function copyCode(groups: string): string {
  return `Copy ${groups}`
}

export function precedentTitle(memberState: string, reference: string, code: string): string {
  return `BTI ${memberState} ${reference} · ${code}`
}

export function validity(from: string | null, to: string | null): string {
  return `valid ${from ?? "?"} – ${to ?? "open"}`
}

export function suggested(confidence: number): string {
  return `suggested · ${confidence} %`
}

export function suggestionUnavailable(reason: string): string {
  return `Suggestion unavailable: ${reason}`
}

export function tariffBox(cn8: string, taric10: string): string {
  return `CN-8: ${cn8} · TARIC: ${taric10}`
}

export function requirements(text: string): string {
  return `Requirements: ${text}`
}

export function notConfirmed(reason: string): string {
  return `Not confirmed: ${reason}`
}

export function deleteQuestion(lineNo: number): string {
  return `Delete line ${lineNo}? It leaves the table and the CSV export. The audit trail keeps the deletion and its time.`
}

// --------------------------------------------------------------------------- Admin (§5)
export const ADMIN_HEADING = "Admin"
export const ADMIN_LEAD = "For the operator. The clerk's work happens on Check shipment."
export const SECTIONS = { rules: "Rules", data: "Data", cost: "Cost", quality: "Quality", agent: "Ask the agent" } as const
export const FLOOR_TITLE = "Auto-accept floor"
export const FLOOR_TEXT =
  "Every auto-accept of an HS-6, by the ruling vote or the override, needs at least this confidence; below it the line goes to review. It is a setting of the installation and cannot be changed here."
export const THRESHOLD_TITLE = "Threshold when no ruling can vote"
export const THRESHOLD_TEXT =
  "At the HS-6, the higher of this and the floor applies. Changing it re-routes every unconfirmed line with no model call; clerk-confirmed lines are never touched."
export const HYBRID_TITLE = "Hybrid search"
export const HYBRID_TEXT = "BM25 keyword search plus vectors when finding similar rulings."
export const DATA_CARDS = {
  rulings: "EBTI rulings",
  taric: "TARIC snapshot",
  releases: "Releases",
  model: "Model",
  knowledge_base: "Knowledge base",
} as const
export const REFRESH_LATER = "Refresh data (later)"
export const REFRESH_HELP = "A later feature refreshes the data from here"
export const COST_SHIPMENT = "This shipment"
export const COST_SESSION = "This session"
export const COST_TOKENS = "Tokens"
export const COST_COST = "Cost"
export const COST_LINES = "Lines"
export const COST_TIME = "Check time"
export const NOT_OPEN = "—"
export const EXPORT_AUDIT = "Export audit trail"

// --------------------------------------------------------------------------- Admin: "Ask the agent" (feature 040)
// The design reference's copy of the input and the label of the terms table's search field (contracts/ui.md §2).
// Every other text of the chat is the API's, but one: the label of the
// folded notes, which the answer does not carry; tests/web/test_chat_static.py keeps it equal to Python's
// (ui.conversation.NOTES). The three functions only set the API's values side by side.
export const CHAT_INPUT_LABEL = "Message the agent"
export const CHAT_PLACEHOLDER = "Ask about a line…"
export const CHAT_SEND = "Send"
export const CHAT_NOTES = "Assistant notes"
export const CHAT_SEARCH = "Search the table"

export function cardLine(lineNo: number, text: string): string {
  return `Line ${lineNo} · ${text}`
}

export function candidateLine(c: { code: string; label: string; confidence: number; extras: string[] }): string {
  return [`${c.code} ${c.label} · ${c.confidence}%`, ...c.extras].join(" · ")
}

export function sourceLine(id: string, title: string): string {
  return `${id} — ${title}`
}
