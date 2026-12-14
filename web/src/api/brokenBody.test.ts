// An answer whose body breaks off on its way, in the request function (issue #39; data-model.md §5; the author's
// decisions of 2026-12-14). The status came, and the reading of the body fails. From 500 on that is no answer of the
// API's, so /api/health decides how the failure shows, as it does for the web server's own error. Under 500 the API
// answered: the request failed by itself, with its status, and /api/health is not read; a 2xx among them, though the
// API had no error. /api/health itself got no answer then, whatever its status, at the start and when it decides. A
// download whose bytes break off fails with a sentence of its own. A 404 whose body breaks off is no lost session.
import { beforeEach, describe, expect, it } from "vitest"

import { sentenceOf } from "@/lib/errors"
import { brokenOff } from "@/test/brokenBody"
import health from "@/test/fixtures/health.json"
import { json, mockApi, type Reply } from "@/test/mockApi"

import { ApiUnreachable, RequestFailed, type RequestOptions, api, download, onSessionLost, resetClient } from "./client"

export const FEATURE = "039"

const SESSION_KEY = "cargolint.session"
const OLD = "o".repeat(32)
const upload = { method: "POST", form: new FormData() }

// The error a promise rejected with, typed loosely for the assertions.
async function failure(promise: Promise<unknown>): Promise<any> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error("the request did not fail")
}

beforeEach(() => {
  sessionStorage.clear()
  sessionStorage.setItem(SESSION_KEY, OLD)
  resetClient()
})

describe("the answer these tests build", () => {
  it("gives its status and some bytes, and then the reading of its body fails (a guard of the tests' own tool)", async () => {
    mockApi({ "GET /api/origins": () => brokenOff(502) })
    for (const read of ["text", "blob"] as const) {
      const response = await fetch("/api/origins")
      expect(response.status).toBe(502)
      await expect(response[read]()).rejects.toBeInstanceOf(TypeError)
    }
  })
})

describe("a status of 500 or above whose body breaks off: /api/health decides (data-model §5, FR-005, FR-037)", () => {
  for (const status of [500, 502, 503]) {
    it(`a ${status}: RequestFailed with the status when /api/health answers, after one read of it, and not timed out`, async () => {
      for (const answer of [json(health), json({ detail: "Wrong password." }, 401)]) {
        resetClient()
        const mock = mockApi({ "GET /api/health": answer, "POST /api/session/checks/file": () => brokenOff(status) })
        const failed = await failure(api("/session/checks/file", upload))
        expect(failed).toBeInstanceOf(RequestFailed)
        expect([failed.status, failed.timedOut]).toEqual([status, false])
        expect(mock.calls("GET /api/health")).toHaveLength(1)
      }
    })
  }

  it("two such answers that come together lead to one read of /api/health", async () => {
    const mock = mockApi({ "GET /api/health": json(health), "GET /api/origins": () => brokenOff(502),
      "GET /api/admin/data": () => brokenOff(503) })
    const both = await Promise.all([failure(api("/origins")), failure(api("/admin/data"))])
    expect(both.map((e) => e instanceof RequestFailed && e.status)).toEqual([502, 503])
    expect(mock.calls("GET /api/health")).toHaveLength(1)
  })

  const none: Array<[string, Reply]> = [
    ["its request fails", { reject: true }],
    ["the web server answers it with an error of its own", { status: 502, text: "<html><body>Bad gateway</body></html>" }],
    ["its own body breaks off", () => brokenOff(200, '{"status": "o')],
  ]
  for (const [name, reply] of none) {
    it(`ApiUnreachable when /api/health gets no answer either: ${name}`, async () => {
      mockApi({ "GET /api/health": reply, "POST /api/session/checks/file": () => brokenOff(502) })
      await expect(api("/session/checks/file", upload)).rejects.toBeInstanceOf(ApiUnreachable)
    })
  }
})

describe("a status under 500 that is not 2xx, whose body breaks off: the request failed by itself (data-model §5, FR-037)", () => {
  for (const status of [400, 404, 413, 422]) {
    it(`a ${status}: RequestFailed with the status, not timed out, and /api/health is not read`, async () => {
      const mock = mockApi({ "GET /api/health": json(health), "POST /api/session/checks/file": () => brokenOff(status) })
      const failed = await failure(api("/session/checks/file", upload))
      expect(failed).toBeInstanceOf(RequestFailed)
      expect([failed.status, failed.timedOut]).toEqual([status, false])
      expect(mock.calls("GET /api/health")).toHaveLength(0)
    })
  }

  it("a 404 \"session not found\" is no lost session: no new session opens, the reference stays, nothing is reported (FR-004)", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "POST /api/sessions": json({ session_id: "s".repeat(32) }, 201),
      "GET /api/session": () => brokenOff(404, '{"detail": "session not f'),
    })
    let losses = 0
    onSessionLost(() => losses++)
    const failed = await failure(api("/session"))
    expect(failed).toBeInstanceOf(RequestFailed)
    expect(failed.status).toBe(404)
    expect(mock.requests.map((r) => `${r.method} ${r.path}`)).toEqual(["GET /api/session"])
    expect(sessionStorage.getItem(SESSION_KEY)).toBe(OLD)
    expect(losses).toBe(0)
  })
})

describe("a 2xx whose body breaks off: the request failed, though the API had no error (data-model §5, FR-037)", () => {
  const cases: Array<[string, string, RequestOptions, number]> = [
    ["a read", "/session/lines", {}, 200],
    ["an accept", "/session/lines/3/accept", { method: "POST" }, 200],
    ["a check start", "/session/checks/text", { method: "POST", json: { descriptions: ["Wooden spoons"] } }, 202],
  ]
  for (const [name, path, options, status] of cases) {
    it(`${name} answered ${status}: RequestFailed with the status, not timed out, and /api/health is not read`, async () => {
      const mock = mockApi({ "GET /api/health": json(health), [`${options.method ?? "GET"} /api${path}`]: () => brokenOff(status, '{"job_id": "j') })
      const failed = await failure(api(path, options))
      expect(failed).toBeInstanceOf(RequestFailed)
      expect([failed.status, failed.timedOut]).toEqual([status, false])
      expect(mock.calls("GET /api/health")).toHaveLength(0)
    })
  }

  it("the opening of a session answered 201: the request that needed the session fails so, and no reference is stored (FR-004)", async () => {
    sessionStorage.clear()
    const mock = mockApi({ "GET /api/health": json(health), "POST /api/sessions": () => brokenOff(201, '{"session_id": "ss') })
    const failed = await failure(api("/session"))
    expect(failed).toBeInstanceOf(RequestFailed)
    expect(failed.status).toBe(201)
    expect(mock.requests.map((r) => `${r.method} ${r.path}`)).toEqual(["POST /api/sessions"])
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
  })
})

describe("/api/health itself: a body that breaks off is no answer, whatever the status (data-model §5, FR-005)", () => {
  for (const status of [200, 401, 502]) {
    it(`a ${status}: ApiUnreachable, with no second read of /api/health`, async () => {
      const mock = mockApi({ "GET /api/health": () => brokenOff(status) })
      await expect(api("/health")).rejects.toBeInstanceOf(ApiUnreachable)
      expect(mock.calls("GET /api/health")).toHaveLength(1)
    })
  }

  for (const status of [200, 401]) {
    it(`the read of /api/health that decides, answered ${status}, is no answer either: ApiUnreachable (a guard)`, async () => {
      mockApi({ "GET /api/health": () => brokenOff(status), "GET /api/origins": { reject: true } })
      await expect(api("/origins")).rejects.toBeInstanceOf(ApiUnreachable)
    })
  }
})

describe("a download (FR-028, FR-037)", () => {
  const csv = { "content-disposition": "attachment; filename=\"lines.csv\"" }

  it("whose bytes break off after a 200 fails with the download's own sentence, and /api/health is not read", async () => {
    const mock = mockApi({ "GET /api/health": json(health), "GET /api/session/export.csv": () => brokenOff(200, "line_no,route\n1,", csv) })
    const failed = await failure(download("/session/export.csv"))
    expect(sentenceOf(failed)).toBe("The download broke off. Try again.")
    expect(mock.calls("GET /api/health")).toHaveLength(0)
  })

  it("answered 502 or 409 with a body that breaks off fails as every request does: by /api/health from 500 on, by itself under 500", async () => {
    const mock = mockApi({ "GET /api/health": json(health), "GET /api/session/export.csv": () => brokenOff(502),
      "GET /api/session/audit.csv": () => brokenOff(409) })
    const gone = await failure(download("/session/export.csv"))
    expect(gone).toBeInstanceOf(RequestFailed)
    expect(gone.status).toBe(502)
    expect(mock.calls("GET /api/health")).toHaveLength(1)
    const refused = await failure(download("/session/audit.csv"))
    expect(refused).toBeInstanceOf(RequestFailed)
    expect(refused.status).toBe(409)
    expect(mock.calls("GET /api/health")).toHaveLength(1)
  })
})
