// The API's answers (data-model.md §5): one interface per response model of api/schemas.py, with the same field names.
// Names from a fixed set (route, colour, kind, state, the two actions, a level) are typed `string`, as the API declares
// them, and every table that maps one has a neutral fallback. src/api/types.test.ts assigns every contract fixture to
// its type, so the type check fails when a type disagrees with what the API answers.

// --------------------------------------------------------------------------- §2 sessions
export interface Health {
  status: string
  model: string
  has_key: boolean
  snapshot_caption: string
  freshness_warning: string | null
  fetch_failures: Record<string, string>
  sessions: number
}

export interface SessionOpened {
  session_id: string
}

export interface ShipmentSummary {
  reference: string
  file_name: string | null
  origin: string
  threshold: number
  hybrid: boolean
  line_count: number
  created_at: string
}

export interface Rules {
  threshold: number
  hybrid: boolean
  source: string
}

/** The answer of GET /session/rules (feature 039, addition 6): the rules with the read-only floor. */
export interface RulesView extends Rules {
  floor: number
}

export interface QueueEntry {
  job_id: string
  kind: string
  line_no: number | null
  texts: string[] | null
}

export interface SessionCost {
  total_tokens: number
  cost_eur: number
}

export interface StepView {
  tool: string
  summary: string
  elapsed_s: number
  ok: boolean
  run_by: string
}

export interface JobView {
  job_id: string
  kind: string
  state: string
  elapsed_s: number
  label: string
  current_tool: string | null
  steps: StepView[]
  step_lines: string[]
  note: string | null
  text: string | null
  error: string | null
  line_nos: number[] | null
  line_no: number | null
  file_name: string | null
}

export interface SessionView {
  session_id: string
  shipment: ShipmentSummary | null
  origin: string
  rules: Rules
  status_line: string
  job: JobView | null
  queue: QueueEntry[]
  cost: SessionCost
}

export interface Detail {
  detail: string
}

// --------------------------------------------------------------------------- §3 starting a check
export interface JobStarted {
  job_id: string
  state: string
  line_nos: number[] | null
}

export interface FileCheckStarted {
  job_id: string
  state: string
  file_name: string
}

export interface ConfirmData {
  lines: number
  accepted: number
  ready_to_accept: number
  needs_action: number
  csv: string
}

export interface ConfirmRefused extends Detail {
  confirm: ConfirmData | null
}

export interface Origins {
  codes: string[]
}

export interface OriginChanged {
  origin: string
  message: string
}

// --------------------------------------------------------------------------- §5 the list
export interface LineRow {
  line_no: number
  version_no: number
  route: string
  badge: string
  colour: string
  status_text: string
  filed: string
  need: string
  code: string
  code_note: string | null
  confidence: string
  kind: string | null
  action: string | null
  selectable: boolean
  accepted: boolean
  lock_reason: string | null
  question: string | null
  activity: string | null
}

export interface Counts {
  ready_to_accept: number
  needs_review: number
  ask_shipper: number
}

export interface SummaryView {
  lines: number
  seconds: number
  ready: number
  pick: number
  ask: number
  failed: number
  running: number
  to_accept: number
}

export interface LinesView {
  lines: LineRow[]
  counts: Counts
  to_accept: number
  accept_all_label: string
  summary: SummaryView
  status_line: string
  file_name: string | null
}

// --------------------------------------------------------------------------- §6 the detail
export interface ExtractedView {
  material: string
  part_name: string
  use: string
}

export interface Top {
  contradiction_note: string | null
  extracted: ExtractedView | null
}

export interface Block1 {
  original: string
  stop_word_check: string
  reason_is_stop_word: boolean
  wording_caption: string | null
  reason_line: string | null
  question: string | null
  description: string
}

export interface PrecedentView {
  reference: string
  member_state: string
  code: string
  valid_from: string | null
  valid_to: string | null
  description: string
  url: string | null
}

export interface CitationNoteView {
  reference: string
  kind: string
  ruling_hs6: string | null
}

export interface CandidateView {
  code: string
  value: string
  description: string
  label: string
  confidence: number | null
  rationale: string | null
  reasoning_text: string | null
  citation_notes: CitationNoteView[]
  history_only: boolean
  precedent: PrecedentView | null
}

export interface Block2 {
  candidates: CandidateView[]
  preselected: string | null
  held_code: string
  other_preselected: boolean
  estimate_caption: string
}

export interface VoteLine {
  chosen: boolean
  code: string
  countries: string
}

export interface Block3 {
  votes: VoteLine[]
  captions: string[]
  explanation: string | null
}

export interface PlanView {
  form: string | null
  show_cn8_lines: boolean
  show_follow: boolean
  show_decided: boolean
  show_tariff: boolean
  caption: string | null
}

export interface Cn8Line {
  code: string
  label: string
}

export interface Cn8RowView {
  code: string
  value: string
  description: string
  confidence: number | null
  rationale: string | null
  history_only: boolean
  precedent: PrecedentView | null
}

export interface SuggestionView {
  code: string
  confidence: number
}

export interface SubdivisionRowView {
  code: string
  value: string
  description: string
  duty: string
  anti_dumping: string
  has_trade_defence: boolean
  suggested: boolean
}

export interface MeasureView {
  sid: number
  measure_type: string
  measure_type_label: string
  geo_area: string
  geo_area_name: string
  additional_code: string | null
  duty: string
  regulation_id: string
  regulation_ref: string
}

export interface TaricBlock {
  snapshot_date: string | null
  origin: string
  rule: string | null
  suggestion: SuggestionView | null
  suggestion_error: string | null
  taric10: string | null
  explain_b: string[] | null
  rows: SubdivisionRowView[]
  measures: Record<string, Record<string, MeasureView[]>>
  requirements_text: Record<string, string>
  eu_taric_url: Record<string, string>
  ezt_url: string
  ezt_code: string | null
  duty_line: string | null
  caption: string
  suggested_caption: string | null
}

export interface Block4 {
  origin: string
  plan: PlanView
  cn8_lines: Cn8Line[] | null
  follow: string | null
  explain_a: string[] | null
  cn8_rows: Cn8RowView[] | null
  preselected_cn8: string | null
  taric: TaricBlock | null
  preselected_taric10: string | null
  cn8_precedent: PrecedentView | null
  decided_line: string | null
  change_forms: string[]
  change_note: string | null
  offered_levels: string[]
  note_8_digits: string | null
}

export interface Actions {
  accept_action: string | null
  accept_label: string
  accept_reason: string | null
  ask_action: string | null
  ask_reason: string | null
}

/** Feature 039, addition 2: the written codes, null while undecided. */
export interface Decided {
  hs6: string | null
  cn8: string | null
  taric10: string | null
}

export interface LineDetail {
  line_no: number
  version_no: number
  decided: Decided
  status: LineRow
  top: Top
  block1: Block1
  block2: Block2
  block3: Block3
  block4: Block4
  actions: Actions
}

// --------------------------------------------------------------------------- §7 deciding, §8 updating
export interface DecisionResult {
  line_no: number
  level: string
  code: string
  action: string
  chosen_how: string | null
  job_id: string | null
  job_state: string | null
  status: LineRow
}

export interface AcceptResult {
  confirmed: number
  action: string
  job_id: string | null
  job_state: string | null
  status: LineRow
}

export interface AcceptAllResult {
  confirmed: number
}

export interface AskResult {
  line_no: number
  route: string
  question: string | null
  status: LineRow
}

export interface LineJobStarted {
  job_id: string
  state: string
  line_no: number
}

export interface Deleted {
  line_no: number
  deleted_at: string
}

// --------------------------------------------------------------------------- §9 the shipment, §10 admin
export interface EmailView {
  lang: string
  subject: string
  body: string
  text: string
  line_nos: number[]
}

export interface ShipmentCost {
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  cost_usd: number
  cost_eur: number
  calls: number
  lines: number
  seconds: number
}

export interface SessionTotals {
  total_tokens: number
  cost_usd: number
  cost_eur: number
  calls: number
}

export interface CostView {
  shipment: ShipmentCost | null
  session: SessionTotals
}

export interface DataView {
  rulings: string
  taric: string
  releases: string | null
  model: string
  knowledge_base: string
  snapshot_caption: string
  freshness_warning: string | null
  fetch_failures: Record<string, string>
}

export interface QualityView {
  rows: Record<string, string>[]
  captions: string[]
  empty: string | null
  history: string
}

// --------------------------------------------------------------------------- the chat (feature 040, contracts/api-chat.md)
/** A piece of a text the API wrote: plain when `style` is "", else "strong" or "em". */
export interface Segment {
  style: string
  text: string
}

export interface QuickAction {
  id: string
  label: string
  hint: string
  button: string
}

/** A status told by its word; `colour` picks the chip's look and an unknown one looks neutral. */
export interface Badge {
  key: string
  word: string
  colour: string
}

export interface CountPart {
  label: string
  value: number
  help: string | null
}

export interface NeedsYouPart {
  title: string
  items: Array<{ line_no: number; text: string; flag: Badge | null; ask: string }>
  more: string | null
  none: string | null
}

export interface TermsPart {
  segments: Segment[]
  columns: string[]
  rows: string[][]
}

export interface LineCard {
  line_no: number
  text: string
  flag: Badge | null
  route: Badge | null
  flag_note: string | null
  failed_note: string | null
  candidates: Array<{ code: string; label: string; confidence: number; extras: string[] }>
  no_candidate: string | null
  route_note: string
}

export interface CardsPart {
  folded: boolean
  label: string | null
  estimate: string
  items: LineCard[]
}

export interface SourcesPart {
  label: string
  groups: Array<{ name: string; items: Array<{ id: string; title: string }>; more: string | null }>
}

export interface RetrievalPart {
  label: string
  items: Array<{ name: string; qualifier: string | null; text: string }>
}

/** One entry of the conversation. A clerk's entry (`role` "user") carries its text with the file's name or the pasted
 * text; an agent's entry (`role` "assistant") carries the parts the API decided it shows, null where it shows none. */
export interface ChatEntry {
  role: string
  text: string | null
  file?: string | null
  pasted?: string | null
  kind?: string
  latest?: boolean
  label?: string | null
  steps?: StepView[]
  notes?: string | null
  error?: string | null
  counts?: CountPart[] | null
  needs_you?: NeedsYouPart | null
  terms?: TermsPart | null
  cards?: CardsPart | null
  sources?: SourcesPart | null
  retrieval?: RetrievalPart | null
}

export interface ChatProgress {
  job_id: string
  state: string
  label: string
  steps: StepView[]
  classified: { done: number; of: number; text: string } | null
}

export interface ChatView {
  compact: boolean
  welcome: { segments: Segment[] }
  quick_actions: QuickAction[]
  statement: { title: string; segments: Segment[] }
  entries: ChatEntry[]
  progress: ChatProgress | null
  can_send: boolean
  reason: string | null
}

/** The answer of POST /session/chat/message: a question's job, or the kind of a message that got a pointer. */
export interface MessageSent {
  kind: string
  job_id: string | null
  state: string | null
}
