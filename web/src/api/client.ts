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
//
// An answer whose body breaks off on its way cannot be read (issue #39; the author's decisions of 2026-12-14). From 500
// on it is no answer of the API's, and an answer to /api/health never is one then. Under 500 the API answered, so the
// request failed by itself: RequestFailed with the status, and /api/health is not read.
import type { ConfirmData, SessionOpened } from "./types"

const SESSION_KEY = "cargolint.session"
const SESSION_HEADER = "X-CargoLint-Session"
const PASSWORD_HEADER = "X-CargoLint-Password"
const SESSION_NOT_FOUND = "session not found"

/** How long a request waits for its answer (the author's decisions of 2026-12-13 and 2026-12-14; issue #37). A write
 * that gets none in its time is ended and counts as a request that failed, so nothing waits for it for good; a file's
 * upload gets longer. A read has no limit, except the read of /api/health that decides how a failure shows. The time
 * runs until the answer's body has been read. */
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

/** A request that failed while the API itself answers: it got no answer of the API's, or an answer under 500 whose body
 * broke off on its way. `status` is the answer that came, if any, a 2xx only when its body broke off; `timedOut` says
 * that the client ended it at its time limit. */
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

/** A download whose bytes broke off on their way, after the API had answered with them: no file came. */
export class DownloadBrokeOff extends Error {
  constructor() {
    super("the download broke off")
    this.name = "DownloadBrokeOff"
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

/** What the client keeps of a lost reference, for its one report: that reference, the session opened in its place,
 * and a promise that settles with the report. */
interface Loss {
  lost: string
  fresh: string
  sent: boolean
  reported: Promise<void>
  release: () => void
}
// By the lost reference; kept, so that a request that finds the same loss later does not report it again.
const losses = new Map<string, Loss>()
// By the new session's reference, until the loss is reported.
const unreported = new Map<string, Loss>()
// How many writes are on their way, by the session reference each was first sent with. A write counts from the moment
// it is sent until it has ended: one that finds its session lost and goes again in the new one counts with the lost
// reference until that resend is answered, or ended by its time limit.
const writing = new Map<string, number>()

export function setPassword(value: string | null): void {
  password = value
}

/** Called once for a lost session: the API answered "session not found" and a new session was opened in its place.
 * The call waits for the writes on their way: one sent in the lost session, which finds the loss, goes again in the
 * new session and is answered there, and one sent in the new session, which is answered. It comes when the last of
 * them has ended, or with the first answer in the new session when there is none; no answer of the new session
 * returns to its caller before it. */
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
  writing.clear()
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
        return await within(HEALTH_TIMEOUT_MS, async (signal) =>
          (await apiAnswer(await fetch("/api/health", { headers: headers(), signal }))).ok)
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

/** A request within its time limit, the reading of its answer included, since an answer whose body never ends is no
 * answer either: when `request` has not ended after `limit` ms, the client ends it through `signal` and it fails as
 * timed out. Without a limit the request just runs. */
function within<T>(limit: number | null, request: (signal?: AbortSignal) => Promise<T>): Promise<T> {
  if (limit === null) return request()
  const ending = new AbortController()
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      ending.abort()
      reject(new TimedOut(`no answer within ${limit} ms`))
    }, limit)
    request(ending.signal).then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** What came back to a request, read within the request's time limit: the response and what its body says, the body
 * left unread when the caller takes a download's bytes itself; `broken` when the body broke off as it was read. A
 * request that failed, or that the client ended at its limit, got no answer. */
async function answered(path: string, url: string, init: RequestInit, limit: number | null, raw: boolean) {
  let got: { response: Response; answer: { ok: boolean; body: unknown } | null; broken?: boolean } | null
  try {
    got = await within(limit, async (signal) => {
      let response: Response
      try {
        response = await fetch(url, signal === undefined ? init : { ...init, signal })
      } catch {
        return null                                      // the request failed
      }
      try {
        return { response, answer: raw && response.ok ? null : await apiAnswer(response) }
      } catch {
        return { response, answer: null, broken: true }  // the answer's body broke off on its way
      }
    })
  } catch (error) {
    if (!(error instanceof TimedOut)) throw error
    return noAnswer(path, null, true)                    // ended at its limit: no answer had come, or not all of it
  }
  return got ?? noAnswer(path, null)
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
  const { response, answer, broken } = await answered(path, urlOf(path, options.query), init, limit, raw)
  if (broken) {
    // Nothing of the body can be read. From 500 on that is no answer of the API's, and an answer to /api/health never
    // is one then; under 500 the API answered, so the request failed by itself and /api/health is not read.
    if (response.status >= 500 || path === "/health") return noAnswer(path, response.status)
    throw new RequestFailed(response.status)
  }
  if (answer === null) return response as T
  if (response.ok) return answer.body as T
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
    loss = { lost, fresh, sent: false, reported, release }
    losses.set(lost, loss)
    unreported.set(fresh, loss)
  }
  return loss
}

/** After a request that a loss concerns has ended: the loss is reported to the listeners, once, unless a write is
 * still on its way in the lost session or in the new one; the request returns only after that report. So one lost
 * reference gets one report, and what the listeners then drop (the reads, the tracked jobs, the alerts) is the lost
 * session's only. */
async function afterReport(loss: Loss): Promise<void> {
  if (!loss.sent && !writing.has(loss.lost) && !writing.has(loss.fresh)) {
    loss.sent = true
    unreported.delete(loss.fresh)
    try {
      for (const listener of lostListeners) listener()
    } finally {
      loss.release()                                     // though a listener threw: the requests that wait return
    }
  }
  await loss.reported
}

async function withSession<T>(path: string, options: RequestOptions, raw: boolean): Promise<T> {
  if (!needsSession(path)) return send<T>(path, options, null, raw)
  const used = await sessionRef()
  const write = isWrite(options)
  if (write) writing.set(used, (writing.get(used) ?? 0) + 1)
  let found: Loss | undefined
  try {
    return await send<T>(path, options, used, raw)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404 || error.detail !== SESSION_NOT_FOUND) throw error
    // One new session per lost reference: when another request that found the same loss already stored a new one, the
    // request goes again in it; otherwise the lost reference goes and a new session opens (a pending open is shared).
    const stored = sessionStorage.getItem(SESSION_KEY)
    if (stored === used) sessionStorage.removeItem(SESSION_KEY)
    const fresh = stored !== null && stored !== used ? stored : await openSession()
    // The request goes again in the new session. A write holds the loss's report back from the moment it was sent, in
    // the lost session or in the new one, until it has ended (`writing`): the screen then starts over on a session
    // that already holds what that write did, such as a resent check's shipment with its origin, and not while a
    // control still waits for its write. A read never holds the report back.
    found = lossOf(used, fresh)
    return await send<T>(path, options, fresh, raw)
  } finally {
    if (write) {
      const others = (writing.get(used) ?? 1) - 1
      if (others > 0) writing.set(used, others)
      else writing.delete(used)
      // a write that ended in the lost session without finding the loss held its report back as well
      found ??= losses.get(used)
    }
    try {
      if (found !== undefined) await afterReport(found)
    } finally {
      // though a listener of that report threw: the requests that wait for the other report return as well
      const replaced = unreported.get(used)
      if (replaced !== undefined) await afterReport(replaced)
    }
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
  let blob: Blob
  try {
    blob = await response.blob()
  } catch {
    throw new DownloadBrokeOff()                         // the bytes broke off on their way: no file
  }
  return { name: fileNameOf(response.headers.get("content-disposition")), blob }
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
