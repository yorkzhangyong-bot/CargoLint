// One report per lost session (issue #37; backlog item 41; data-model.md §1, §5; research R-03). The requests that find
// the same loss share one new session and one report. A write holds the report back from the moment it is sent until it
// has ended: one that is on its way in the lost session, which finds the loss and goes again in the new one, and one
// sent in the new session before the report. No answer of the new session returns before the report; a read never holds
// it back; a request whose "session not found" comes later does not report again. A write has a time limit, so that its
// wait ends: one whose answer has not come whole in that time is ended, fails and counts as answered; the read of
// /api/health that then decides how the failure shows has a shorter limit of its own (the author's decisions of
// 2026-12-13 and 2026-12-14). A listener of the report that throws does not keep the waiting answers back, also when
// the new session is lost too and one request has two reports to send.
import { beforeEach, describe, expect, it, vi } from "vitest"

import health from "@/test/fixtures/health.json"
import { json, mockApi, type RecordedRequest, type ReplySpec } from "@/test/mockApi"

import {
  HEALTH_TIMEOUT_MS,
  RequestFailed,
  UPLOAD_TIMEOUT_MS,
  WRITE_TIMEOUT_MS,
  api,
  onSessionLost,
  resetClient,
} from "./client"

export const FEATURE = "039"

const SESSION_KEY = "cargolint.session"
const OLD = "o".repeat(32)
const NEW = "s".repeat(32)
const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
const opened = json({ session_id: NEW }, 201)
const lost = json({ detail: "session not found" }, 404)
const started = json({ job_id: "j2", state: "running", line_nos: [1] }, 202)
const check = { method: "POST", json: { descriptions: ["Wooden spoons"] } }
const never = () => new Promise<never>(() => {})

/** An answer the test holds back until `release` is called. */
function held<T = void>() {
  let release: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    release = done
  })
  return { promise, release: (value: T) => release(value) }
}

/** An answer that starts at once, with its status, and whose body never ends. */
function unending(status = 200): ReplySpec {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("{"))
    },
  })
  return { status, bytes: body as unknown as Uint8Array }             // mockApi gives `bytes` to the answer as they are
}

/** Lets the client take the answers that have arrived. */
const taken = () => new Promise((done) => setTimeout(done, 0))

/** How a request ended: "answered", or the name of its error, with "timed out" when the error is marked so. */
function ending(request: Promise<unknown>): Promise<string> {
  return request.then(() => "answered", (error: unknown) =>
    `${(error as Error).name}${error instanceof RequestFailed && error.timedOut ? ", timed out" : ""}`)
}

beforeEach(() => {
  sessionStorage.clear()
  sessionStorage.setItem(SESSION_KEY, OLD)
  resetClient()
})

describe("one report per lost session (FR-004, FR-009)", () => {
  it("reports the loss once for a read and a check that find it together: when the resent check is answered, before either returns", async () => {
    const readAnswered = held()
    const answer = held<ReplySpec>()
    const mock = mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => {
        if (old(r)) return lost
        readAnswered.release()
        return json({ ok: true })
      },
      "POST /api/session/checks/text": (r) => (old(r) ? lost : answer.promise),
    })
    let losses = 0
    onSessionLost(() => losses++)
    const returned: string[] = []
    const read = api("/session").then(() => returned.push("read"))
    const checked = api("/session/checks/text", check).then(() => returned.push("check"))
    await readAnswered.promise
    await taken()                                         // the read's resend is answered; the check's is not
    expect({ losses, returned }).toEqual({ losses: 0, returned: [] })
    answer.release(started)
    await Promise.all([read, checked])
    expect(losses).toBe(1)
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
    expect(sessionStorage.getItem(SESSION_KEY)).toBe(NEW)
  })

  it("does not report again for a request whose 'session not found' comes after the report", async () => {
    const late = held()
    const mock = mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => (old(r) ? lost : json({ ok: true })),
      "GET /api/session/lines": async (r) => {
        if (!old(r)) return json({ lines: [] })
        await late.promise
        return lost
      },
    })
    let losses = 0
    onSessionLost(() => losses++)
    const lines = api("/session/lines")
    await api("/session")
    expect(losses).toBe(1)
    late.release()
    await lines
    expect(losses).toBe(1)
    expect(mock.calls("GET /api/session/lines").map((r) => r.headers["x-cargolint-session"])).toEqual([OLD, NEW])
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
  })

  it("returns no answer of the new session before the report: a read sent in it while the resent check waits returns after it", async () => {
    const resent = held()
    const answer = held<ReplySpec>()
    mockApi({
      "POST /api/sessions": opened,
      "GET /api/session/lines": json({ lines: [] }),
      "POST /api/session/checks/text": (r) => {
        if (old(r)) return lost
        resent.release()
        return answer.promise
      },
    })
    const order: string[] = []
    onSessionLost(() => order.push("report"))
    const checked = api("/session/checks/text", check).then(() => order.push("check"))
    await resent.promise                                  // the new session is stored, and the check waits in it
    const lines = api("/session/lines").then(() => order.push("lines"))
    await taken()
    expect(order).toEqual([])
    answer.release(started)
    await Promise.all([checked, lines])
    expect(order[0]).toBe("report")
    expect(order).toHaveLength(3)
  })

  it("does not hold the report back for a resent read that never gets an answer: the resent check reports and returns", async () => {
    mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => (old(r) ? lost : never()),
      "POST /api/session/checks/text": (r) => (old(r) ? lost : started),
    })
    let losses = 0
    onSessionLost(() => losses++)
    void api("/session")
    expect(await api("/session/checks/text", check)).toEqual(started.body)
    expect(losses).toBe(1)
  })

  it("reports the loss with the first answer in the new session when no resent write waits, though a resent read has no answer", async () => {
    const resent = held()
    mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => {
        if (old(r)) return lost
        resent.release()
        return never()
      },
      "GET /api/session/lines": json({ lines: [] }),
    })
    let losses = 0
    onSessionLost(() => losses++)
    void api("/session")
    await resent.promise
    expect(await api("/session/lines")).toEqual({ lines: [] })
    expect(losses).toBe(1)
  })

  it("lets go of the held report when a resent write gets no answer within its time limit: the write fails, the read returns", async () => {
    vi.useFakeTimers()
    mockApi({
      "GET /api/health": json(health),
      "POST /api/sessions": opened,
      "GET /api/session": (r) => (old(r) ? lost : json({ ok: true })),
      "POST /api/session/checks/text": (r) => (old(r) ? lost : never()),
    })
    let losses = 0
    onSessionLost(() => losses++)
    const read = ending(api("/session"))
    const checked = api("/session/checks/text", check).then(() => null, (error: unknown) => error)
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1)
    expect(losses).toBe(0)                                // the read's resend is answered, and waits with the report
    await vi.advanceTimersByTimeAsync(1)
    const failed = await checked
    expect(failed).toBeInstanceOf(RequestFailed)
    expect((failed as RequestFailed).status).toBeNull()
    expect(await read).toBe("answered")
    expect(losses).toBe(1)
  })

  it("holds the report back for a write that is on its way in the lost session: it comes when that write was sent again and answered", async () => {
    const readAnswered = held()
    const late = held()
    const answer = held<ReplySpec>()
    const mock = mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => {
        if (old(r)) return lost
        readAnswered.release()
        return json({ ok: true })
      },
      "POST /api/session/checks/text": async (r) => {
        if (!old(r)) return answer.promise
        await late.promise                                // late, as for a file's upload, which the API reads whole first
        return lost
      },
    })
    let losses = 0
    onSessionLost(() => losses++)
    const returned: string[] = []
    const checked = api("/session/checks/text", check).then(() => returned.push("check"))
    const read = api("/session").then(() => returned.push("read"))
    await readAnswered.promise
    await taken()                                         // the read's resend is answered; the check is still on its way
    expect({ losses, returned }).toEqual({ losses: 0, returned: [] })
    late.release()                                        // the check finds the loss, and goes again in the new session
    await taken()
    expect({ losses, returned }).toEqual({ losses: 0, returned: [] })
    answer.release(started)
    await Promise.all([read, checked])
    expect(losses).toBe(1)
    expect(mock.calls("POST /api/session/checks/text").map((r) => r.headers["x-cargolint-session"])).toEqual([OLD, NEW])
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
  })

  it("holds the report back for a write sent in the new session before it: it comes when that write is answered", async () => {
    const resent = held()
    const readAnswer = held<ReplySpec>()
    const answer = held<ReplySpec>()
    mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => {
        if (old(r)) return lost
        resent.release()
        return readAnswer.promise
      },
      "POST /api/session/checks/text": () => answer.promise,
    })
    const order: string[] = []
    onSessionLost(() => order.push("report"))
    const read = api("/session").then(() => order.push("read"))
    await resent.promise                                  // the new session is stored, and the read waits in it
    const checked = api("/session/checks/text", check).then(() => order.push("check"))
    await taken()                                         // the check is on its way in the new session
    readAnswer.release(json({ ok: true }))
    await taken()                                         // the read's resend is answered; the check is not
    expect(order).toEqual([])
    answer.release(started)
    await Promise.all([read, checked])
    expect(order[0]).toBe("report")
    expect(order).toHaveLength(3)
  })

  it("lets go of the held report when a write on its way in the lost session gets no answer within its time limit: the write fails, the read returns", async () => {
    vi.useFakeTimers()
    mockApi({
      "GET /api/health": json(health),
      "POST /api/sessions": opened,
      "GET /api/session": (r) => (old(r) ? lost : json({ ok: true })),
      "POST /api/session/checks/text": never,
    })
    let losses = 0
    onSessionLost(() => losses++)
    const checked = ending(api("/session/checks/text", check))
    const read = ending(api("/session"))
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1)
    expect(losses).toBe(0)                                // the read's resend is answered, and waits with the report
    await vi.advanceTimersByTimeAsync(1)
    expect(await checked).toBe("RequestFailed, timed out")
    expect(await read).toBe("answered")
    expect(losses).toBe(1)
  })

  it("returns the answers that wait for the report though a listener of it throws", async () => {
    const readAnswered = held()
    const answer = held<ReplySpec>()
    mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": (r) => {
        if (old(r)) return lost
        readAnswered.release()
        return json({ ok: true })
      },
      "POST /api/session/checks/text": (r) => (old(r) ? lost : answer.promise),
    })
    onSessionLost(() => {
      throw new Error("a listener failed")
    })
    const returned: string[] = []
    void api("/session").then(() => returned.push("read"))
    const checked = ending(api("/session/checks/text", check))
    await readAnswered.promise
    await taken()                                         // the read's resend is answered, and waits with the report
    answer.release(started)
    expect(await checked).toBe("Error")                   // the request that sent the report fails with the listener's error
    await taken()
    expect(returned).toEqual(["read"])
  })

  it("reports both losses and returns the read that waits for the first, though the new session is lost too and a listener throws", async () => {
    const third = "t".repeat(32)
    const resent = held()
    const readAnswer = held<ReplySpec>()
    const sent = held()
    const lostToo = held()
    let opens = 0
    mockApi({
      "POST /api/sessions": () => json({ session_id: opens++ === 0 ? NEW : third }, 201),
      "GET /api/session": (r) => {
        if (old(r)) return lost
        resent.release()
        return readAnswer.promise
      },
      "POST /api/session/checks/text": async (r) => {
        if (r.headers["x-cargolint-session"] !== NEW) return started
        sent.release()
        await lostToo.promise
        return lost
      },
    })
    let losses = 0
    onSessionLost(() => {
      losses++
      throw new Error("a listener failed")
    })
    const returned: string[] = []
    void api("/session").then(() => returned.push("read"))
    await resent.promise                                  // the new session is stored, and the read waits in it
    const checked = ending(api("/session/checks/text", check))
    await sent.promise                                    // the check is on its way in the new session
    readAnswer.release(json({ ok: true }))
    await taken()                                         // the read's resend is answered, and waits with the first report
    expect({ losses, returned }).toEqual({ losses: 0, returned: [] })
    lostToo.release()                                     // the new session is lost too: the check goes again in a third
    expect(await checked).toBe("Error")                   // the check had both reports to send, and fails with the listener's error
    await taken()
    expect({ losses, returned }).toEqual({ losses: 2, returned: ["read"] })
    expect(sessionStorage.getItem(SESSION_KEY)).toBe(third)
  })
})

describe("the time limit of a write (FR-037)", () => {
  const origin = { method: "PUT", json: { origin: "VN" } }

  // data-model.md §5 names the limits: 30 s for a write, 120 s for a file's upload, 5 s for the read of /health that
  // decides (the author's decision of 2026-12-14)
  it("has the limits that the data model names: 30 s, 120 s for a file's upload, and 5 s for the read of /api/health that decides", () => {
    expect([WRITE_TIMEOUT_MS, UPLOAD_TIMEOUT_MS, HEALTH_TIMEOUT_MS]).toEqual([30_000, 120_000, 5_000])
  })

  it("ends a write that gets no answer as a request that failed, marked as timed out; a file's upload has longer, and a read has no limit", async () => {
    vi.useFakeTimers()
    sessionStorage.setItem(SESSION_KEY, NEW)
    const mock = mockApi({
      "GET /api/health": json(health),
      "PUT /api/session/origin": never,
      "POST /api/session/checks/file": never,
      "GET /api/session/lines": never,
    })
    const form = new FormData()
    form.append("file", new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }), "packing.csv")
    const ended: string[] = []
    void ending(api("/session/origin", origin)).then((how) => ended.push(`write ${how}`))
    void ending(api("/session/checks/file", { method: "POST", form })).then((how) => ended.push(`upload ${how}`))
    void ending(api("/session/lines")).then((how) => ended.push(`read ${how}`))
    // whether the client has ended its request to a path: the signal it gave the browser's fetch
    const stopped = (path: string) => vi.mocked(fetch).mock.calls.find(([url]) => url === path)?.[1]?.signal?.aborted
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1)
    expect(ended).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(ended).toEqual(["write RequestFailed, timed out"])
    expect([stopped("/api/session/origin"), stopped("/api/session/checks/file")]).toEqual([true, false])
    expect(UPLOAD_TIMEOUT_MS).toBeGreaterThan(WRITE_TIMEOUT_MS)
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS - WRITE_TIMEOUT_MS - 1)
    expect(ended).toEqual(["write RequestFailed, timed out"])
    await vi.advanceTimersByTimeAsync(1)
    expect(ended).toEqual(["write RequestFailed, timed out", "upload RequestFailed, timed out"])
    await vi.advanceTimersByTimeAsync(10 * UPLOAD_TIMEOUT_MS)
    expect(ended).toEqual(["write RequestFailed, timed out", "upload RequestFailed, timed out"])
    expect(mock.calls("GET /api/health")).toHaveLength(2)
  })

  it("does not mark a write as timed out when its request failed before the limit", async () => {
    sessionStorage.setItem(SESSION_KEY, NEW)
    mockApi({ "GET /api/health": json(health), "PUT /api/session/origin": { reject: true } })
    expect(await ending(api("/session/origin", origin))).toBe("RequestFailed")
  })

  it("gives the read of /api/health that decides a shorter limit of its own: with no answer there either, a failure ends as ApiUnreachable", async () => {
    vi.useFakeTimers()
    sessionStorage.setItem(SESSION_KEY, NEW)
    mockApi({ "GET /api/health": never, "GET /api/session/lines": { reject: true }, "PUT /api/session/origin": never })
    const ended: string[] = []
    void ending(api("/session/lines")).then((how) => ended.push(`read ${how}`))
    void ending(api("/session/origin", origin)).then((how) => ended.push(`write ${how}`))
    expect(HEALTH_TIMEOUT_MS).toBeLessThan(WRITE_TIMEOUT_MS)
    await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS - 1)
    expect(ended).toEqual([])
    await vi.advanceTimersByTimeAsync(1)                  // the read failed at once, and /api/health had its time
    expect(ended).toEqual(["read ApiUnreachable"])
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1)
    expect(ended).toEqual(["read ApiUnreachable"])
    await vi.advanceTimersByTimeAsync(1)                  // the write had its time, and then /api/health its own
    expect(ended).toEqual(["read ApiUnreachable", "write ApiUnreachable"])
  })

  it("ends a write whose answer starts but never ends: the limit runs until the answer's body has been read", async () => {
    vi.useFakeTimers()
    sessionStorage.setItem(SESSION_KEY, NEW)
    mockApi({ "GET /api/health": json(health), "PUT /api/session/origin": () => unending() })
    const ended: string[] = []
    void ending(api("/session/origin", origin)).then((how) => ended.push(`write ${how}`))
    // whether the client has ended the request: the signal it gave the browser's fetch
    const stopped = () => vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/session/origin")?.[1]?.signal?.aborted
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1)
    expect({ ended, stopped: stopped() }).toEqual({ ended: [], stopped: false })
    await vi.advanceTimersByTimeAsync(1)
    expect({ ended, stopped: stopped() }).toEqual({ ended: ["write RequestFailed, timed out"], stopped: true })
  })

  it("ends the read of /api/health that decides when its answer starts but never ends: the failure ends as ApiUnreachable", async () => {
    vi.useFakeTimers()
    sessionStorage.setItem(SESSION_KEY, NEW)
    mockApi({ "GET /api/health": () => unending(), "GET /api/session/lines": { reject: true } })
    const ended: string[] = []
    void ending(api("/session/lines")).then((how) => ended.push(`read ${how}`))
    await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS - 1)
    expect(ended).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(ended).toEqual(["read ApiUnreachable"])
  })
})
