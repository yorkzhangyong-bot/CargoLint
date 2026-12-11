// The fetch of the component tests (tasks T016; research R-07): a table of "METHOD /api/path" → a reply. Every request
// is recorded (method, path, query, headers, body); a request the table does not know, or one that does not start
// with /api/, fails the test (src/test/setup.ts throws after it), so no request can leave the test process.
import { vi } from "vitest"

export interface RecordedRequest {
  method: string
  path: string
  url: string
  query: Record<string, string>
  headers: Record<string, string>
  body: unknown
}

export interface ReplySpec {
  status?: number
  body?: unknown // sent as JSON
  text?: string // sent as text/plain, or with the content type of `headers`
  bytes?: Uint8Array // a download
  headers?: Record<string, string>
  reject?: boolean // the request fails: nothing listens, or the connection broke
}

export type Reply = ReplySpec | ((request: RecordedRequest) => ReplySpec | Promise<ReplySpec>)

export type MockTable = Record<string, Reply>

export interface MockApi {
  requests: RecordedRequest[]
  set(key: string, reply: Reply): void
  calls(key: string): RecordedRequest[]
}

let active: { unknown: string[] } | null = null

/** Replies in turn, the last one repeated: `sequence({ status: 401 }, { body: health })`. */
export function sequence(...replies: ReplySpec[]): Reply {
  let at = 0
  return () => replies[Math.min(at++, replies.length - 1)]
}

/** A JSON reply with a status. */
export function json(body: unknown, status = 200): ReplySpec {
  return { status, body }
}

function headersOf(init?: RequestInit): Record<string, string> {
  const out: Record<string, string> = {}
  new Headers(init?.headers ?? {}).forEach((value, key) => {
    out[key.toLowerCase()] = value
  })
  return out
}

function bodyOf(init: RequestInit | undefined, headers: Record<string, string>): unknown {
  const body = init?.body
  if (typeof body === "string" && (headers["content-type"] ?? "").includes("application/json")) {
    return JSON.parse(body)
  }
  return body ?? null
}

function responseOf(spec: ReplySpec): Response {
  const status = spec.status ?? 200
  const headers = new Headers(spec.headers ?? {})
  let body: BodyInit | null = null
  if (spec.bytes !== undefined) {
    body = spec.bytes as BodyInit // the bytes themselves: jsdom's Blob would reach Node's Response as text
  } else if (spec.text !== undefined) {
    body = spec.text
    if (!headers.has("content-type")) headers.set("content-type", "text/plain; charset=utf-8")
  } else if (spec.body !== undefined) {
    body = JSON.stringify(spec.body)
    headers.set("content-type", "application/json")
  }
  return new Response(status === 204 || status === 304 ? null : body, { status, headers })
}

/** Replaces fetch for the rest of the test by the table; returns the recorded requests. */
export function mockApi(table: MockTable): MockApi {
  const entries = new Map(Object.entries(table))
  const requests: RecordedRequest[] = []
  const state = { unknown: [] as string[] }
  active = state
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
    const url = new URL(raw, "http://127.0.0.1:4173")
    const method = (init?.method ?? "GET").toUpperCase()
    const headers = headersOf(init)
    const request: RecordedRequest = {
      method,
      path: url.pathname,
      url: raw,
      query: Object.fromEntries(url.searchParams.entries()),
      headers,
      body: bodyOf(init, headers),
    }
    requests.push(request)
    const key = `${method} ${url.pathname}`
    const reply = entries.get(`${key}${url.search}`) ?? entries.get(key)
    if (!raw.startsWith("/api/") || reply === undefined) {
      state.unknown.push(`${method} ${raw}`)
      throw new TypeError(`mockApi: no reply for ${method} ${raw}`)
    }
    const spec = typeof reply === "function" ? await reply(request) : reply
    if (spec.reject) throw new TypeError("Failed to fetch")
    return responseOf(spec)
  })
  vi.stubGlobal("fetch", fetchMock)
  return {
    requests,
    set(key, reply) {
      entries.set(key, reply)
    },
    calls(key) {
      const [method, path] = key.split(" ")
      return requests.filter((r) => r.method === method && r.path === path)
    },
  }
}

/** Called after each test: the requests no table knew; the mock is gone afterwards. */
export function resetMockApi(): string[] {
  const unknown = active?.unknown ?? []
  active = null
  return unknown
}
