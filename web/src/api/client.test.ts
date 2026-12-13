// The one request function (tasks T029; data-model.md §1, §5; research R-01, R-03): the address, the two headers, the
// session reference in the tab's storage, the three errors, the lost session, the two cases of "no answer" that
// /api/health decides between, and the download with its file name.
import { beforeEach, describe, expect, it, vi } from "vitest"

import health from "@/test/fixtures/health.json"
import { json, mockApi, type ReplySpec, sequence } from "@/test/mockApi"

import { ApiError, ApiUnreachable, RequestFailed, api, download, onSessionLost, resetClient, saveFile, setPassword } from "./client"

export const FEATURE = "039"

const SESSION_KEY = "cargolint.session"
// The error a promise rejected with, typed loosely for the assertions.
async function failure(promise: Promise<unknown>): Promise<any> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error("the request did not fail")
}

const opened = json({ session_id: "s".repeat(32) }, 201)
const lost = json({ detail: "session not found" }, 404)

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  resetClient()
})

describe("the address and the two headers (FR-003, FR-004, SC-010)", () => {
  it("sends every request to /api and the session header only to /api/session and under it", async () => {
    const mock = mockApi({
      "POST /api/sessions": opened,
      "GET /api/session": json({}),
      "GET /api/session/lines/2": json({}),
      "GET /api/health": json(health),
      "GET /api/origins": json({ codes: [] }),
      "GET /api/admin/data": json({}),
    })
    await api("/health")
    await api("/session")
    await api("/session/lines/2", { query: { hs6: "8543.70" } })
    await api("/origins")
    await api("/admin/data")
    expect(mock.requests.map((r) => r.url)).toEqual([
      "/api/health", "/api/sessions", "/api/session", "/api/session/lines/2?hs6=8543.70", "/api/origins", "/api/admin/data",
    ])
    const withSession = mock.requests.filter((r) => r.headers["x-cargolint-session"]).map((r) => r.path)
    expect(withSession).toEqual(["/api/session", "/api/session/lines/2"])
    expect(sessionStorage.getItem(SESSION_KEY)).toBe("s".repeat(32))
  })

  it("sends the password on every request after setPassword, keeps it in no storage and no address", async () => {
    const mock = mockApi({ "POST /api/sessions": opened, "GET /api/health": json(health), "GET /api/session": json({}) })
    await api("/health")
    setPassword("pa$$ word")
    await api("/health")
    await api("/session")
    expect(mock.requests.map((r) => r.headers["x-cargolint-password"] ?? null)).toEqual([null, "pa$$ word", "pa$$ word", "pa$$ word"])
    for (const r of mock.requests) {
      expect(r.url).not.toContain("pa$$")
      expect(r.url).not.toContain("s".repeat(32))
    }
    const stored = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage })
    expect(stored).not.toContain("pa$$")
  })

  it("reads an open session's reference from the tab's storage", async () => {
    sessionStorage.setItem(SESSION_KEY, "r".repeat(32))
    const mock = mockApi({ "GET /api/session": json({}) })
    await api("/session")
    expect(mock.requests).toHaveLength(1)
    expect(mock.requests[0].headers["x-cargolint-session"]).toBe("r".repeat(32))
  })
})

describe("the API's refusals (FR-037)", () => {
  it("throws ApiError with the status, the detail and the confirm data", async () => {
    const confirm = { lines: 12, accepted: 0, ready_to_accept: 1, needs_action: 11, csv: "/session/export.csv" }
    mockApi({
      "POST /api/sessions": opened,
      "POST /api/session/checks/sample": json({ detail: "A checked shipment is open.", confirm }, 409),
      "GET /api/session": json({ detail: "boom inside" }, 500),
      "GET /api/session/rules": { status: 422, text: "Unprocessable" },
    })
    const refused = await failure(api("/session/checks/sample", { method: "POST", json: {} }))
    expect(refused).toBeInstanceOf(ApiError)
    expect([refused.status, refused.detail, refused.confirm]).toEqual([409, "A checked shipment is open.", confirm])
    const inside = await failure(api("/session"))
    expect(inside).toBeInstanceOf(ApiError)
    expect([inside.status, inside.detail]).toEqual([500, "boom inside"])
    const plain = await failure(api("/session/rules"))
    expect(plain).toBeInstanceOf(ApiError)
    expect(plain.status).toBe(422)
    expect(plain.detail).toBe(new Response(null, { status: 422 }).statusText || "422")
  })

  it("opens a new session once on 'session not found', repeats the request and reports the loss", async () => {
    sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
    const mock = mockApi({
      "GET /api/session": (r) => (r.headers["x-cargolint-session"] === "o".repeat(32) ? lost : json({ ok: true })),
      "POST /api/sessions": opened,
    })
    let losses = 0
    onSessionLost(() => losses++)
    expect(await api("/session")).toEqual({ ok: true })
    expect(losses).toBe(1)
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
    expect(sessionStorage.getItem(SESSION_KEY)).toBe("s".repeat(32))
  })

  const seconds: Array<[string, boolean]> = [["while the new session opens", false], ["after the new session was stored", true]]
  for (const [when, later] of seconds) {
    it(`opens one new session for one lost reference: a request that finds the same loss ${when} goes again in it`, async () => {
      const old = "o".repeat(32)
      sessionStorage.setItem(SESSION_KEY, old)
      let opens = 0
      const storedWhileOpening: Array<string | null> = []
      let resent: () => void = () => undefined
      const firstResent = new Promise<void>((done) => {
        resent = done
      })
      const mock = mockApi({
        "POST /api/sessions": async () => {
          opens += 1
          storedWhileOpening.push(sessionStorage.getItem(SESSION_KEY))
          await new Promise((done) => setTimeout(done, 20))
          return json({ session_id: String(opens).repeat(32) }, 201)
        },
        "GET /api/session": (r) => {
          if (r.headers["x-cargolint-session"] === old) return lost
          resent()
          return json({ ok: true })
        },
        "GET /api/session/lines": async (r) => {
          if (r.headers["x-cargolint-session"] !== old) return json({ lines: [] })
          if (later) await firstResent                  // its 404 comes once the first request went again in the new one
          return lost
        },
      })
      await Promise.all([api("/session"), api("/session/lines")])
      expect(mock.calls("POST /api/sessions")).toHaveLength(1)
      // the lost reference is gone while the new session opens, so a request started then joins the open instead
      expect(storedWhileOpening).toEqual([null])
      expect(mock.calls("GET /api/session/lines").map((r) => r.headers["x-cargolint-session"])).toEqual([old, "1".repeat(32)])
      expect(sessionStorage.getItem(SESSION_KEY)).toBe("1".repeat(32))
    })
  }

  it("a download whose 'session not found' comes after the new session was stored goes again in that session", async () => {
    const old = "o".repeat(32)
    sessionStorage.setItem(SESSION_KEY, old)
    let resent: () => void = () => undefined
    const firstResent = new Promise<void>((done) => {
      resent = done
    })
    const bytes = new TextEncoder().encode("line_no,route\n1,review\n")
    const mock = mockApi({
      "POST /api/sessions": sequence(json({ session_id: "1".repeat(32) }, 201), json({ session_id: "2".repeat(32) }, 201)),
      "GET /api/session": (r) => {
        if (r.headers["x-cargolint-session"] === old) return lost
        resent()
        return json({ ok: true })
      },
      "GET /api/session/export.csv": async (r) => {
        if (r.headers["x-cargolint-session"] !== old) {
          return { bytes, headers: { "content-disposition": "attachment; filename=\"lines.csv\"" } }
        }
        await firstResent                                 // its 404 comes once the read went again in the new session
        return lost
      },
    })
    const [, file] = await Promise.all([api("/session"), download("/session/export.csv")])
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
    expect(mock.calls("GET /api/session/export.csv").map((r) => r.headers["x-cargolint-session"])).toEqual([old, "1".repeat(32)])
    expect(file.name).toBe("lines.csv")
    expect(Array.from(new Uint8Array(await file.blob.arrayBuffer()))).toEqual(Array.from(bytes))
    expect(sessionStorage.getItem(SESSION_KEY)).toBe("1".repeat(32))
  })

  const resends: Array<[string, ReplySpec]> = [
    ["answered", json({ job_id: "j2", state: "running", line_nos: [1] }, 202)],
    ["refused", json({ detail: "Line 1 has no description." }, 422)],
  ]
  for (const [outcome, reply] of resends) {
    it(`reports the loss once the resent request is ${outcome}, not while it waits for its answer`, async () => {
      sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
      let resent: () => void = () => undefined
      const arrived = new Promise<void>((done) => {
        resent = done
      })
      let answer: (spec: ReplySpec) => void = () => undefined
      mockApi({
        "POST /api/session/checks/text": (r) => {
          if (r.headers["x-cargolint-session"] === "o".repeat(32)) return lost
          resent()
          return new Promise<ReplySpec>((done) => {
            answer = done
          })
        },
        "POST /api/sessions": opened,
      })
      let losses = 0
      onSessionLost(() => losses++)
      const settled = api("/session/checks/text", { method: "POST", json: { descriptions: ["Wooden spoons"] } })
        .then(() => "answered", (e: unknown) => (e instanceof ApiError && e.status === 422 ? "refused" : e))
      await arrived
      expect(losses).toBe(0)
      answer(reply)
      expect(await settled).toBe(outcome)
      expect(losses).toBe(1)
    })
  }
})

describe("no answer of the API's: /api/health decides (FR-005, FR-037)", () => {
  const noAnswers: Array<[string, Parameters<typeof mockApi>[0][string]]> = [
    ["a request that fails", { reject: true }],
    ["a 500 with an empty text/plain body", { status: 500, text: "" }],
    ["the plain-text 500 of an unexpected error", { status: 500, text: "Internal Server Error" }],
    ["a 502 with an HTML body", { status: 502, text: "<html><body>Bad gateway</body></html>", headers: { "content-type": "text/html" } }],
    ["a 504 with no body", { status: 504 }],
  ]

  for (const [name, reply] of noAnswers) {
    it(`${name}: ApiUnreachable for /api/health itself and when /api/health gets none either`, async () => {
      mockApi({ "GET /api/health": reply, "GET /api/origins": reply })
      await expect(api("/health")).rejects.toBeInstanceOf(ApiUnreachable)
      await expect(api("/origins")).rejects.toBeInstanceOf(ApiUnreachable)
    })

    it(`${name}: RequestFailed when /api/health answers`, async () => {
      for (const answer of [json(health), json({ detail: "Wrong password." }, 401)]) {
        resetClient()
        mockApi({ "GET /api/health": answer, "GET /api/origins": reply })
        const failed = await failure(api("/origins"))
        expect(failed).toBeInstanceOf(RequestFailed)
        expect(failed.status).toBe("reject" in reply ? null : (reply as ReplySpec).status)
      }
    })
  }

  it("a plain-text 500 from an action while /api/health answers 200 is RequestFailed 500, never ApiUnreachable", async () => {
    sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
    mockApi({ "GET /api/health": json(health), "POST /api/session/lines/3/accept": { status: 500, text: "Internal Server Error" } })
    const failed = await failure(api("/session/lines/3/accept", { method: "POST" }))
    expect(failed).toBeInstanceOf(RequestFailed)
    expect(failed).not.toBeInstanceOf(ApiUnreachable)
    expect(failed.status).toBe(500)
  })

  it("two requests that fail together lead to one read of /api/health", async () => {
    const mock = mockApi({ "GET /api/health": json(health), "GET /api/origins": { reject: true }, "GET /api/admin/data": { status: 502 } })
    const both = await Promise.all([failure(api("/origins")), failure(api("/admin/data"))])
    expect(both.map((e) => e instanceof RequestFailed)).toEqual([true, true])
    expect(mock.calls("GET /api/health")).toHaveLength(1)
  })
})

describe("downloads (FR-028)", () => {
  it("returns the bytes and the name, filename* first, a Chinese name included", async () => {
    sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
    const bytes = new TextEncoder().encode("﻿line_no,route\n1,review\n")
    mockApi({
      "GET /api/session/export.csv": {
        bytes,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"cargolint__.csv\"; filename*=UTF-8''cargolint_%E6%B5%8B%E8%AF%95.csv",
        },
      },
      "GET /api/session/audit.csv": sequence({ bytes, headers: { "content-disposition": "attachment; filename=\"audit.csv\"" } }),
    })
    const csv = await download("/session/export.csv")
    expect(csv.name).toBe("cargolint_测试.csv")
    expect(Array.from(new Uint8Array(await csv.blob.arrayBuffer()))).toEqual(Array.from(bytes))
    expect((await download("/session/audit.csv")).name).toBe("audit.csv")
  })

  it("saves under the name and frees the file's temporary address only after the download had time to start", () => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => "blob:csv")
    const revoke = vi.fn()
    URL.revokeObjectURL = revoke
    const names: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download)
    })
    try {
      saveFile("cargolint_测试.csv", new Blob(["x"]))
      expect(names).toEqual(["cargolint_测试.csv"])
      vi.advanceTimersByTime(1000)
      expect(revoke).not.toHaveBeenCalled()
      vi.advanceTimersByTime(60_000)
      expect(revoke).toHaveBeenCalledWith("blob:csv")
    } finally {
      click.mockRestore()
    }
  })
})
