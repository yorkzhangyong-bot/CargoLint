// The one request function of the React UI (feature 039; data-model.md §1, §5; research R-01, R-03, R-14). Every
// request goes to the UI's own address under /api, which the web server forwards to the API. The session reference
// lives in the tab's sessionStorage and travels as X-CargoLint-Session to /api/session and below it, never in an
// address; the demo password lives in this module's memory only and travels as X-CargoLint-Password.
//
// What comes back is one of three: the API's answer; an ApiError for an answer of the API's that is not 2xx (a 500 with
// the API's JSON detail included); or, when no answer of the API's came (the request failed, or a status of 500 or above
// whose body is not the API's JSON detail, as the web server answers for a stopped API), a read of /api/health decides:
// ApiUnreachable when that gets no answer of the API's either, RequestFailed when it is answered. That read only decides
// where a failure is shown; no rule of the product depends on it. A write that gets no answer within its time limit is
// ended and counts as a request that failed.
import type { ConfirmData, SessionOpened } from "./types"

const SESSION_KEY = "cargolint.session"
const SESSION_HEADER = "X-CargoLint-Session"
const PASSWORD_HEADER = "X-CargoLint-Password"
const SESSION_NOT_FOUND = "session not found"

/** How long a request waits for its answer (the author's decisions of 2026-12-13 and 2026-12-14; issue #37). A write
 * that gets none in its time is ended and counts as a request that failed, so nothing waits for it for good; a file's
 * upload gets longer. A read has no limit, except the read of /api/health that decides how a failure shows. */
export const WRITE_TIMEOUT_MS = 30_000
export const UPLOAD_TIMEOUT_MS = 120_000
export const HEALTH_TIMEOUT_MS = 5_000

export class ApiError extends Error {
  status: number
  detail: string
  confirm: ConfirmData | null

  constructor(status: number, detail: string, confirm: ConfirmData | null = null) {
    super(detail)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
    this.confirm = confirm
  }
}

export class ApiUnreachable extends Error {
  constructor() {
    super("The API cannot be reached")
    this.name = "ApiUnreachable"
  }
}

/** A request that got no answer of the API's while the API itself answers: `status` is the answer that came, if any;
 * `timedOut` says that the client ended it at its time limit. */
export class RequestFailed extends Error {
  status: number | null
  timedOut: boolean

  constructor(status: number | null, timedOut = false) {
    super(status === null ? "no answer came back" : `the API answered ${status}`)
    this.name = "RequestFailed"
    this.status = status
    this.timedOut = timedOut
  }
}

export interface RequestOptions {
  method?: string
  json?: unknown
  form?: FormData
  query?: Record<string, string | undefined>
}

let password: string | null = null
let opening: Promise<string> | null = null
let healthRead: Promise<boolean> | null = null
const lostListeners = new Set<() => void>()

/** What the client keeps of a lost reference, for its one report: the session opened in its place, how many writes
 * that found the loss still wait for the answer of their resend, and a promise that settles with the report. */
interface Loss {
  fresh: string
  waiting: number
  sent: boolean
  reported: Promise<void>
  release: () => void
}
// By the lost reference; kept, so that a request that finds the same loss later does not report it again.
const losses = new Map<string, Loss>()
// By the new session's reference, until the loss is reported.
const unreported = new Map<string, Loss>()

export function setPassword(value: string | null): void {
  password = value
}

/** Called once for a lost session: the API answered "session not found" and a new session was opened in its place.
 * The call comes with an answer in the new session, once every write that found the loss has been sent again there
 * and answered; no answer of the new session returns to its caller before it. */
export function onSessionLost(listener: () => void): () => void {
  lostListeners.add(listener)
  return () => lostListeners.delete(listener)
}

/** For the tests: forget the password, the shared reads, the losses and the listeners. */
export function resetClient(): void {
  password = null
  opening = null
  healthRead = null
  losses.clear()
  unreported.clear()
  lostListeners.clear()
}

function isWrite(options: RequestOptions): boolean {
  return (options.method ?? "GET") !== "GET"
}

function needsSession(path: string): boolean {
  return path === "/session" || path.startsWith("/session/")
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return password === null ? extra : { ...extra, [PASSWORD_HEADER]: password }
}

/** The JSON body of a response, or undefined when it has none or it is not JSON. */
async function jsonOf(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function detailOf(body: unknown): string | null {
  const detail = body && typeof body === "object" ? (body as { detail?: unknown }).detail : undefined
  if (typeof detail === "string") return detail
  if (Array.isArray(detail)) {                       // FastAPI's own 422: the validation messages, as the API sent them
    const messages = detail.map((d) => (d && typeof d === "object" ? (d as { msg?: unknown }).msg : null))
      .filter((m): m is string => typeof m === "string")
    if (messages.length) return messages.join("; ")
  }
  return null
}

/** Whether a response is an answer of the API's: below 500, or a 5xx that carries the API's JSON detail. */
async function apiAnswer(response: Response): Promise<{ ok: boolean; body: unknown }> {
  const body = await jsonOf(response)
  return { ok: response.status < 500 || detailOf(body) !== null, body }
}

/** One read of /api/health, shared by the requests that fail together: whether the API answers at all. */
function healthAnswers(): Promise<boolean> {
  if (healthRead === null) {
    healthRead = (async () => {
      try {
        const response = await fetchWithin(HEALTH_TIMEOUT_MS, "/api/health", { headers: headers() })
        return (await apiAnswer(response)).ok
      } catch {
        return false
      } finally {
        queueMicrotask(() => {
          healthRead = null
        })
      }
    })()
  }
  return healthRead
}

async function noAnswer(path: string, status: number | null, timedOut = false): Promise<never> {
  if (path === "/health") throw new ApiUnreachable()
  if (await healthAnswers()) throw new RequestFailed(status, timedOut)
  throw new ApiUnreachable()
}

/** Opens a session with the API and keeps its reference in the tab's storage; parallel callers share one request. */
export function openSession(): Promise<string> {
  if (opening === null) {
    opening = (async () => {
      try {
        const opened = await send<SessionOpened>("/sessions", { method: "POST" }, null)
        sessionStorage.setItem(SESSION_KEY, opened.session_id)
        return opened.session_id
      } finally {
        opening = null
      }
    })()
  }
  return opening
}

async function sessionRef(): Promise<string> {
  return sessionStorage.getItem(SESSION_KEY) ?? (await openSession())
}

function urlOf(path: string, query?: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, value)
  }
  const search = params.toString()
  return `/api${path}${search ? `?${search}` : ""}`
}

/** What a request with a time limit fails with when the client ends it. */
class TimedOut extends Error {}

/** A request with a time limit: when no answer has come after `limit` ms, the request is ended and fails. */
function fetchWithin(limit: number, url: string, init: RequestInit): Promise<Response> {
  const ending = new AbortController()
  return new Promise<Response>((resolve, reject) => {
    const timer = setTimeout(() => {
      ending.abort()
      reject(new TimedOut(`no answer within ${limit} ms`))
    }, limit)
    fetch(url, { ...init, signal: ending.signal }).then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

async function fetchOrNoAnswer(path: string, url: string, init: RequestInit, limit: number | null): Promise<Response> {
  try {
    return await (limit === null ? fetch(url, init) : fetchWithin(limit, url, init))
  } catch (error) {
    return noAnswer(path, null, error instanceof TimedOut)
  }
}

async function send<T>(path: string, options: RequestOptions, session: string | null, raw = false): Promise<T> {
  const extra: Record<string, string> = session === null ? {} : { [SESSION_HEADER]: session }
  let body: BodyInit | undefined
  if (options.json !== undefined) {
    extra["Content-Type"] = "application/json"
    body = JSON.stringify(options.json)
  } else if (options.form !== undefined) {
    body = options.form
  }
  const init: RequestInit = { method: options.method ?? "GET", headers: headers(extra), body }
  const limit = !isWrite(options) ? null : options.form !== undefined ? UPLOAD_TIMEOUT_MS : WRITE_TIMEOUT_MS
  const response = await fetchOrNoAnswer(path, urlOf(path, options.query), init, limit)
  if (response.ok) {
    if (raw) return response as T
    return (await jsonOf(response)) as T
  }
  const answer = await apiAnswer(response)
  if (!answer.ok) return noAnswer(path, response.status)
  const detail = detailOf(answer.body)
  const confirm = (answer.body as { confirm?: ConfirmData | null } | undefined)?.confirm ?? null
  throw new ApiError(response.status, detail ?? (response.statusText || String(response.status)), confirm)
}

/** The loss of a reference, made when the first request finds it. */
function lossOf(lost: string, fresh: string): Loss {
  let loss = losses.get(lost)
  if (loss === undefined) {
    let release: () => void = () => undefined
    const reported = new Promise<void>((done) => {
      release = done
    })
    loss = { fresh, waiting: 0, sent: false, reported, release }
    losses.set(lost, loss)
    unreported.set(fresh, loss)
  }
  return loss
}

/** After an answer in the new session of a loss: the loss is reported to the listeners, once, unless a write that
 * found it still waits for the answer of its resend; the answer returns only after that report. So one lost reference
 * gets one report, and what the listeners then drop (the reads, the tracked jobs, the alerts) is the lost session's
 * only. */
async function afterReport(loss: Loss): Promise<void> {
  if (loss.waiting === 0 && !loss.sent) {
    loss.sent = true
    unreported.delete(loss.fresh)
    for (const listener of lostListeners) listener()
    loss.release()
  }
  await loss.reported
}

async function withSession<T>(path: string, options: RequestOptions, raw: boolean): Promise<T> {
  if (!needsSession(path)) return send<T>(path, options, null, raw)
  const used = await sessionRef()
  try {
    return await send<T>(path, options, used, raw)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404 || error.detail !== SESSION_NOT_FOUND) throw error
    // One new session per lost reference: when another request that found the same loss already stored a new one, the
    // request goes again in it; otherwise the lost reference goes and a new session opens (a pending open is shared).
    const stored = sessionStorage.getItem(SESSION_KEY)
    if (stored === used) sessionStorage.removeItem(SESSION_KEY)
    const fresh = stored !== null && stored !== used ? stored : await openSession()
    // The request goes again in the new session. A write holds the loss's report back until its resend is answered, or
    // ended by its time limit: the screen then starts over on a session that already holds what that request did, such
    // as a resent check's shipment with its origin. A read never holds the report back.
    const loss = lossOf(used, fresh)
    const write = isWrite(options)
    if (write) loss.waiting += 1
    try {
      return await send<T>(path, options, fresh, raw)
    } finally {
      if (write) loss.waiting -= 1
      await afterReport(loss)
    }
  } finally {
    const replaced = unreported.get(used)
    if (replaced !== undefined) await afterReport(replaced)
  }
}

/** A request to the API at `path` (the API's own path; the browser sends it under /api). */
export function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return withSession<T>(path, options, false)
}

const FILENAME_STAR = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i
const FILENAME = /filename\s*=\s*"?([^";]+)"?/i

/** The file name of a download: `filename*` first (RFC 5987, a Chinese name included), then `filename`. */
export function fileNameOf(disposition: string | null, fallback = "download"): string {
  if (disposition) {
    const star = FILENAME_STAR.exec(disposition)
    if (star) {
      try {
        return decodeURIComponent(star[2].trim())
      } catch {
        // a broken encoding: the plain name below
      }
    }
    const plain = FILENAME.exec(disposition)
    if (plain) return plain[1].trim()
  }
  return fallback
}

/** A download through the request function, so that the session reference stays in a header: its bytes and name. */
export async function download(path: string): Promise<{ name: string; blob: Blob }> {
  const response = await withSession<Response>(path, {}, true)
  return { name: fileNameOf(response.headers.get("content-disposition")), blob: await response.blob() }
}

/** How long a download's temporary address lives after the click: a browser may abort a download whose address is freed
 * at once (Firefox and Safari have done so), and the file is small. */
const REVOKE_AFTER_MS = 40_000

/** Saves a downloaded file under its name through a temporary object address; the name is never markup. */
export function saveFile(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}
