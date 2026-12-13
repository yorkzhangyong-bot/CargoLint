// The reads and their polling (tasks T034; data-model.md §2, §3; research R-06): every second while the session's slot
// is taken (a job runs or waits) and never faster, nothing while it is not; a 202 reads the session at once; when a job
// is seen to end, the line list, the open line's detail, the email draft and the cost once more; a tracked job that
// ended is read once; a waiting entry's label; /api/health every 2 s while the API cannot be reached; the pick's
// parameters with a typed code 300 ms after the last keystroke; and after a write whose request failed, the reads of an
// answered write.
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import costChecked from "@/test/fixtures/cost.checked.json"
import covered from "@/test/fixtures/detail.covered.json"
import review from "@/test/fixtures/detail.review.json"
import emailEn from "@/test/fixtures/email.en.json"
import health from "@/test/fixtures/health.json"
import jobDone from "@/test/fixtures/job.done.json"
import jobFailed from "@/test/fixtures/job.failed.json"
import linesStates from "@/test/fixtures/lines.states.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, mockApi, sequence } from "@/test/mockApi"

import { RequestFailed, resetClient } from "./client"
import { useAccept, useCheckText } from "./mutations"
import {
  createQueryClient,
  resetQueries,
  useConnection,
  useCost,
  useDetail,
  useEmail,
  useHealth,
  useJobWatcher,
  useLines,
  usePick,
  useSession,
  useWaitingLabel,
} from "./queries"
import type { SessionView } from "./types"

export const FEATURE = "039"

const SESSION_KEY = "cargolint.session"
const idle = sessionChecked as SessionView
const running = sessionRunning as SessionView
const reviewNo = review.line_no

function wrapperFor() {
  const client = createQueryClient()
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
  resetClient()
  resetQueries()
})

afterEach(() => {
  sessionStorage.clear()
})

describe("polling (FR-012, SC-007)", () => {
  it("reads the session and the list every second while a job runs, never faster, and the covered line's detail", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(running),
      "GET /api/session/lines": json(linesStates),
      [`GET /api/session/lines/${covered.line_no}`]: json(covered),
    })
    renderHook(() => {
      useSession()
      useLines()
      useDetail(covered.line_no, {})
    }, { wrapper: wrapperFor() })
    await tick(10)
    const counts = () => [mock.calls("GET /api/session").length, mock.calls("GET /api/session/lines").length,
      mock.calls(`GET /api/session/lines/${covered.line_no}`).length]
    expect(counts()).toEqual([1, 1, 1])
    await tick(990)
    for (const n of counts()) expect(n).toBeLessThanOrEqual(2)
    await tick(3000)
    for (const n of counts()) {
      expect(n).toBeGreaterThanOrEqual(4)
      expect(n).toBeLessThanOrEqual(5)
    }
  })

  it("reads the session and the list every second while a check waits in the queue and the slot holds no job", async () => {
    const waiting = { ...idle, job: null, queue: [{ job_id: "j7", kind: "check", line_no: null, texts: null }] }
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(waiting),
      "GET /api/session/lines": json(linesStates),
    })
    renderHook(() => {
      useSession()
      useLines()
    }, { wrapper: wrapperFor() })
    await tick(10)
    await tick(3000)
    for (const key of ["GET /api/session", "GET /api/session/lines"]) {
      expect(mock.calls(key).length).toBeGreaterThanOrEqual(4)
      expect(mock.calls(key).length).toBeLessThanOrEqual(5)
    }
  })

  it("repeats no request while no job runs or waits", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(idle),
      "GET /api/session/lines": json(linesStates),
      [`GET /api/session/lines/${reviewNo}`]: json(review),
    })
    renderHook(() => {
      useSession()
      useLines()
      useDetail(reviewNo, {})
    }, { wrapper: wrapperFor() })
    await tick(5000)
    expect(mock.calls("GET /api/session")).toHaveLength(1)
    expect(mock.calls("GET /api/session/lines")).toHaveLength(1)
    expect(mock.calls(`GET /api/session/lines/${reviewNo}`)).toHaveLength(1)
    expect(mock.calls("GET /api/health")).toHaveLength(1)
  })

  it("reads the session at once after a 202", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(idle),
      "POST /api/session/checks/text": json({ job_id: "j2", state: "running", line_nos: [13] }, 202),
    })
    const { result } = renderHook(() => {
      useSession()
      return useCheckText()
    }, { wrapper: wrapperFor() })
    await tick(10)
    expect(mock.calls("GET /api/session")).toHaveLength(1)
    await act(async () => {
      result.current.mutate({ descriptions: ["Wooden chopsticks"] })
    })
    await tick(10)
    expect(mock.calls("GET /api/session")).toHaveLength(2)
  })
})

describe("the end of a job (FR-012)", () => {
  it("reads the list again when a started job is seen to end, even if the list was read while it ran", async () => {
    const runningRows = { ...linesStates, lines: linesStates.lines.map((r) => ({ ...r, activity: "running" })) }
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(idle),
      "GET /api/session/lines": sequence(json(linesStates), json(runningRows), json(linesStates)),
      "POST /api/session/checks/text": json({ job_id: "j2", state: "running", line_nos: [13] }, 202),
      "GET /api/session/jobs/j2": json({ ...jobDone, job_id: "j2" }),
    })
    const { result } = renderHook(() => {
      useSession()
      const lines = useLines()
      useJobWatcher()
      return { check: useCheckText(), lines }
    }, { wrapper: wrapperFor() })
    await tick(10)
    await act(async () => {
      result.current.check.mutate({ descriptions: ["Wooden chopsticks"] })
    })
    await tick(10)
    await tick(10)
    expect(mock.calls("GET /api/session/lines")).toHaveLength(3)
    expect(result.current.lines.data?.lines.every((r) => r.activity === null)).toBe(true)
  })

  it("reads the open line's detail, the email draft and the cost once more when a job is seen to end, and only once", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": sequence(json(running), json(idle)),
      "GET /api/session/lines": json(linesStates),
      [`GET /api/session/lines/${reviewNo}`]: json(review),
      "GET /api/session/email": json(emailEn),
      "GET /api/session/cost": json(costChecked),
    })
    renderHook(() => {
      useSession()
      const lines = useLines().data
      useDetail(reviewNo, {})
      useEmail("en", lines)
      useCost(true)
    }, { wrapper: wrapperFor() })
    await tick(10)
    await tick(10)
    const counts = () => [`GET /api/session/lines/${reviewNo}`, "GET /api/session/email", "GET /api/session/cost"]
      .map((key) => mock.calls(key).length)
    expect(counts()).toEqual([1, 1, 1])
    await tick(1000)                                          // the next poll: the slot is free, the job ended
    await tick(10)
    expect(counts()).toEqual([2, 2, 2])
    await tick(3000)
    expect(counts()).toEqual([2, 2, 2])
  })
})

describe("the jobs the client started (FR-015, FR-012)", () => {
  it("reads a tracked job that left the slot once: a failure becomes an alert, a single typed line opens", async () => {
    const ended = { ...idle, job: null, queue: [] }
    for (const [job, expectation] of [[jobFailed, "error"], [jobDone, "open"]] as const) {
      resetQueries()
      const mock = mockApi({
        "GET /api/health": json(health),
        "GET /api/session": sequence(json({ ...running, job: { ...running.job!, job_id: job.job_id } }), json(ended)),
        [`GET /api/session/jobs/${job.job_id}`]: json(job),
      })
      const { result, unmount } = renderHook(() => {
        useJobWatcher()
        return useConnection()
      }, { wrapper: wrapperFor() })
      await tick(10)
      await tick(1000)
      await tick(10)
      expect(mock.calls(`GET /api/session/jobs/${job.job_id}`)).toHaveLength(1)
      if (expectation === "error") expect(result.current.jobErrors).toEqual([jobFailed.error])
      else expect(result.current.openLine).toBe(1)
      await tick(3000)
      expect(mock.calls(`GET /api/session/jobs/${job.job_id}`)).toHaveLength(1)
      unmount()
    }
  })

  it("reads the label of an entry that waits while the slot holds no job", async () => {
    const waiting = { ...idle, job: null, queue: [{ job_id: "j7", kind: "check", line_no: null, texts: null }] }
    const label = { ...jobDone, job_id: "j7", state: "queued", label: "Queued: check, waiting for another session's check" }
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(waiting),
      "GET /api/session/jobs/j7": json(label),
    })
    const { result } = renderHook(() => {
      const session = useSession().data
      return useWaitingLabel("j7", !!session && session.job === null)
    }, { wrapper: wrapperFor() })
    await tick(10)
    await tick(10)
    expect(result.current.data?.label).toBe("Queued: check, waiting for another session's check")
    await tick(2000)
    expect(mock.calls("GET /api/session/jobs/j7").length).toBeGreaterThanOrEqual(2)
  })
})

describe("the API cannot be reached (FR-005)", () => {
  it("reads /api/health every 2 s until its first answer, then reads again", async () => {
    const mock = mockApi({
      "GET /api/health": sequence({ reject: true }, { reject: true }, { status: 502, text: "<html/>" }, json(health)),
      "GET /api/session": json(idle),
    })
    const { result } = renderHook(() => {
      useHealth()
      useSession()
      return useConnection()
    }, { wrapper: wrapperFor() })
    await tick(10)
    expect(result.current.unreachable).toBe(true)
    expect(mock.calls("GET /api/health")).toHaveLength(1)
    await tick(1990)
    expect(mock.calls("GET /api/health")).toHaveLength(2)
    await tick(2000)
    expect(mock.calls("GET /api/health")).toHaveLength(3)
    await tick(2000)
    await tick(10)
    expect(mock.calls("GET /api/health")).toHaveLength(4)
    expect(result.current.unreachable).toBe(false)
    expect(mock.calls("GET /api/session")).toHaveLength(1)
    await tick(6000)
    expect(mock.calls("GET /api/health")).toHaveLength(4)
  })
})

describe("the pick (FR-023)", () => {
  it("sends the pick's parameters, a typed code 300 ms after the last keystroke, and clears level and picked", async () => {
    const mock = mockApi({ "GET /api/health": json(health), [`GET /api/session/lines/${reviewNo}`]: json(review) })
    const { result } = renderHook(() => {
      const p = usePick(reviewNo, 1)
      useDetail(reviewNo, p.pick)
      return p
    }, { wrapper: wrapperFor() })
    await tick(10)
    const queries = () => mock.calls(`GET /api/session/lines/${reviewNo}`).map((r) => r.query)
    expect(queries()).toEqual([{}])
    act(() => result.current.selectHs6("8543.70"))
    await tick(10)
    act(() => result.current.openLevel("cn8"))
    await tick(10)
    act(() => result.current.choose("85437000"))
    await tick(10)
    expect(queries().slice(1)).toEqual([{ hs6: "8543.70" }, { hs6: "8543.70", level: "cn8" },
      { hs6: "8543.70", level: "cn8", picked: "85437000" }])
    act(() => result.current.selectHs6("9405.21"))
    await tick(10)
    expect(queries().at(-1)).toEqual({ hs6: "9405.21" })
    for (const text of ["8", "84", "8452", "8452.9", "8452.90"]) {
      act(() => result.current.typeHs6(text))
      await tick(100)
    }
    expect(queries().some((q) => q.hs6?.startsWith("845"))).toBe(false)
    await tick(300)
    expect(queries().at(-1)).toEqual({ hs6: "8452.90" })
    expect(queries().filter((q) => q.hs6?.startsWith("8"))).toEqual([{ hs6: "8543.70" }, { hs6: "8543.70", level: "cn8" },
      { hs6: "8543.70", level: "cn8", picked: "85437000" }, { hs6: "8452.90" }])
  })
})

describe("after a write whose request failed (FR-037)", () => {
  it("reads the session, the list and the line again, so the detail holds what the API stored", async () => {
    const accepted = { ...review, status: { ...review.status, badge: "Accepted", accepted: true } }
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(idle),
      "GET /api/session/lines": json(linesStates),
      [`GET /api/session/lines/${reviewNo}`]: sequence(json(review), json(accepted)),
      [`POST /api/session/lines/${reviewNo}/accept`]: { status: 500, text: "Internal Server Error" },
    })
    const { result } = renderHook(() => {
      useSession()
      useLines()
      const detail = useDetail(reviewNo, {})
      const accept = useAccept()
      return { detail, accept }
    }, { wrapper: wrapperFor() })
    await tick(10)
    let failure: unknown = null
    await act(async () => {
      failure = await result.current.accept.mutateAsync({ lineNo: reviewNo }).catch((e: unknown) => e)
    })
    await tick(10)
    expect(failure).toBeInstanceOf(RequestFailed)
    expect((failure as RequestFailed).status).toBe(500)
    expect(mock.calls("GET /api/session")).toHaveLength(2)
    expect(mock.calls("GET /api/session/lines")).toHaveLength(2)
    expect(mock.calls(`GET /api/session/lines/${reviewNo}`)).toHaveLength(2)
    expect(result.current.detail.data?.status.badge).toBe("Accepted")
  })
})
