// A lost session is handled once, whatever number of requests find it (issue #37; backlog item 41; contracts/ui.md §2,
// §3.1; data-model.md §2, §4). In each case two requests find the loss: a read of the session that was on its way, and
// the check the clerk starts. Both go again in the one new session, and the screen starts over once, when the resent
// check is answered: the origin picker shows no other origin in between, a check that waits for its answer cannot be
// sent a second time, and the resent check's job is still read when it ends. A resent check that gets no answer is
// ended at its time limit, and the screen starts over then (the author's decision of 2026-12-13). In the first cases
// the two find the loss at once. In the last ones the check finds it later, as a file check does, since the API reads a
// whole upload before it looks for the session: the screen still starts over only when that check was sent again and
// answered (the author's decision of 2026-12-14).
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { WRITE_TIMEOUT_MS, resetClient } from "@/api/client"
import { createQueryClient, resetQueries } from "@/api/queries"
import App from "@/App"
import review from "@/test/fixtures/detail.review.json"
import emailEn from "@/test/fixtures/email.en.json"
import health from "@/test/fixtures/health.json"
import jobDone from "@/test/fixtures/job.done.json"
import jobFailed from "@/test/fixtures/job.failed.json"
import linesEmpty from "@/test/fixtures/lines.empty.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import origins from "@/test/fixtures/origins.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import { json, mockApi, type MockTable, type RecordedRequest, type ReplySpec } from "@/test/mockApi"

export const FEATURE = "039"

const OLD = "o".repeat(32)
const SESSION_KEY = "cargolint.session"
const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
const lost = json({ detail: "session not found" }, 404)
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** Once the test has taken the clock (vi.useFakeTimers): lets `ms` of it pass, with what the screen makes of it. */
async function pass(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

/** Lets the test's clock pass a millisecond at a time, 50 at most, until `done` holds: the answers that have arrived
 * are taken, and what the query client then tells the screen, which it does a moment later, reaches it. */
async function until(done: () => boolean) {
  for (let turn = 0; turn < 50 && !done(); turn++) await pass(1)
}

/** An answer the test holds back until `release` is called. */
function held() {
  let release: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    release = done
  })
  return { promise, release: () => release() }
}

/** What the origin pickers of the two tabs show (each tab has a picker of its own). */
function pickerValues(): string[] {
  return [...document.querySelectorAll<HTMLInputElement>('[data-testid="origin-picker"] input[aria-label="Origin"]')]
    .map((input) => input.value)
}

function table(extra: MockTable): MockTable {
  return {
    "GET /api/health": json(health),
    "POST /api/sessions": json({ session_id: "s".repeat(32) }, 201),
    "GET /api/session/lines": json(linesEmpty),
    "GET /api/origins": json(origins),
    ...extra,
  }
}

/** The app on the session OLD, which the API loses at `restart`: a read of the session is then on its way, and its
 * "session not found" comes with that of the check the clerk starts next, so both requests find the loss at once. The
 * read goes again in the new session and is answered at once; the check's answer there waits for `answer`. */
function twoFinders(check: string, before: unknown, started: () => ReplySpec, extra: MockTable = {}) {
  sessionStorage.setItem(SESSION_KEY, OLD)
  let gone = false
  let after: unknown = sessionEmpty                                    // the new session starts with no shipment, on CN
  const found = held()
  const answer = held()
  const mock = mockApi(table({
    "GET /api/session": async (r) => {
      if (!old(r)) return json(after)
      if (!gone) return json(before)
      await found.promise
      return lost
    },
    [`POST /api/session/checks/${check}`]: async (r) => {
      if (old(r)) {
        found.release()
        return lost
      }
      await answer.promise
      return started()
    },
    ...extra,
  }))
  const client = createQueryClient()
  render(<App client={client} />)
  return {
    mock,
    restart() {
      gone = true
      act(() => {
        void client.invalidateQueries({ queryKey: ["session"] })
      })
    },
    /** Waits until the read's resend is answered, and then for what the screen makes of it. */
    async readResent() {
      await waitFor(() => expect(mock.calls("GET /api/session").filter((r) => !old(r)).length).toBeGreaterThan(0))
      await pause(300)
    },
    /** The check's resend is answered; from then on the new session reads as `session`. */
    answer(session: unknown = sessionEmpty) {
      after = session
      answer.release()
    },
  }
}

/** The app on the session OLD, in which the clerk picked VN for the next shipment and which the API loses at `start`.
 * A read of the session is then on its way, and so is the file check the clerk starts. The read's "session not found"
 * comes first: the read goes again in the new session and is answered at once. The file check's comes only at `find`,
 * since the API reads a whole upload before it looks for the session; its answer in the new session waits for
 * `answer`. */
function lateFinder() {
  sessionStorage.setItem(SESSION_KEY, OLD)
  let gone = false
  let after: unknown = sessionEmpty                                    // the new session starts with no shipment, on CN
  const sent = held()
  const found = held()
  const answer = held()
  const mock = mockApi(table({
    "GET /api/session": async (r) => {
      if (!old(r)) return json(after)
      if (!gone) return json({ ...sessionEmpty, origin: "VN" })
      await sent.promise
      return lost
    },
    "POST /api/session/checks/file": async (r) => {
      if (old(r)) {
        sent.release()
        await found.promise
        return lost
      }
      await answer.promise
      return json({ job_id: "j3", state: "running", file_name: "packing.csv" }, 202)
    },
    "GET /api/session/jobs/j3": json({ ...jobDone, job_id: "j3", line_nos: [1, 2], file_name: "packing.csv" }),
  }))
  const client = createQueryClient()
  render(<App client={client} />)
  const resent = () => mock.calls("POST /api/session/checks/file").filter((r) => !old(r))
  return {
    mock,
    /** The origin of each file check sent in the new session. */
    resentOrigins: () => resent().map((r) => (r.body instanceof FormData ? r.body.get("origin") : null)),
    /** The upload tab, with the clerk's origin in the picker and a file waiting. */
    async ready() {
      await userEvent.click(await screen.findByTestId("tab-upload"))
      await waitFor(() => expect(pickerValues()[0]).toMatch(/^VN/))
      await userEvent.upload(screen.getByTestId("upload-input"), new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }))
    },
    /** The API loses the session, and the clerk starts the file's check; waits until the read's resend is answered,
     * and then for what the screen makes of it. */
    async start() {
      gone = true
      act(() => {
        void client.invalidateQueries({ queryKey: ["session"] })
      })
      await userEvent.click(screen.getByTestId("check-all"))
      await waitFor(() => expect(mock.calls("GET /api/session").filter((r) => !old(r)).length).toBeGreaterThan(0))
      await pause(300)
    },
    /** The file check's "session not found" comes; waits until the check has gone again in the new session, and then
     * for what the screen makes of it. */
    async find() {
      found.release()
      await waitFor(() => expect(resent()).toHaveLength(1))
      await pause(100)
    },
    /** The check's resend is answered; from then on the new session reads as `session`. */
    answer(session: unknown = sessionEmpty) {
      after = session
      answer.release()
    },
  }
}

beforeEach(() => {
  sessionStorage.clear()
  resetClient()
  resetQueries()
  window.history.pushState(null, "", "/")
})

describe("two requests find the session lost at once: the loss is handled once (FR-004, FR-009)", () => {
  const started = json({ job_id: "j2", state: "running", line_nos: [1, 2] }, 202)
  const ended = { "GET /api/session/jobs/j2": json({ ...jobDone, job_id: "j2", line_nos: [1, 2] }) }

  it("keeps the clerk's picked origin in the picker throughout: the new session's own origin never shows (FR-009)", async () => {
    const picked = { ...sessionEmpty, origin: "VN" }                   // no shipment: the clerk picked VN for the next one
    const shipped = { ...sessionChecked, shipment: { ...sessionChecked.shipment, origin: "VN" }, origin: "VN" }
    const api = twoFinders("text", picked, () => started, ended)
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^VN/))
    const shown: string[] = []
    const record = () => shown.push(...pickerValues())
    const every = setInterval(record, 5)
    const observer = new MutationObserver(record)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
    try {
      await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
      api.restart()
      await userEvent.click(screen.getByTestId("check-lines"))        // the click, the two losses, the two resends
      await api.readResent()
      api.answer(shipped)                                              // the API opened the shipment on VN
      expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
      await waitFor(() => expect(screen.getByTestId("goods-box")).toHaveValue(""))
      await pause(300)
    } finally {
      clearInterval(every)
      observer.disconnect()
    }
    expect(api.mock.calls("POST /api/session/checks/text").map((r) => (r.body as { origin?: string }).origin)).toEqual(["VN", "VN"])
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.filter((value) => !value.startsWith("VN"))).toEqual([])
    expect(pickerValues()[0]).toMatch(/^VN/)
  })

  it("keeps \"Check lines\" disabled while the resent check waits for its answer: a second click sends nothing (FR-004, FR-007)", async () => {
    const api = twoFinders("text", sessionEmpty, () => started, ended)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
    api.restart()
    await userEvent.click(screen.getByTestId("check-lines"))
    await api.readResent()
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks\nCeramic mugs")
    expect(screen.getByTestId("check-lines")).toBeDisabled()
    await userEvent.click(screen.getByTestId("check-lines"))          // the clerk clicks again
    api.answer()
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("goods-box")).toHaveValue(""))
    expect(api.mock.calls("POST /api/session/checks/text").filter((r) => !old(r))).toHaveLength(1)
  })

  it("keeps \"Check all lines\" disabled while the resent file check waits for its answer: a second click sends nothing (FR-004, FR-008)", async () => {
    const api = twoFinders("file", sessionEmpty, () => json({ job_id: "j3", state: "running", file_name: "packing.csv" }, 202), {
      "GET /api/session/jobs/j3": json({ ...jobDone, job_id: "j3", line_nos: [1, 2], file_name: "packing.csv" }),
    })
    await userEvent.click(await screen.findByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }))
    api.restart()
    await userEvent.click(screen.getByTestId("check-all"))
    await api.readResent()
    await userEvent.click(screen.getByTestId("tab-upload"))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.csv")
    expect(screen.getByTestId("check-all")).toBeDisabled()
    await userEvent.click(screen.getByTestId("check-all"))            // the clerk clicks again
    api.answer()
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId("ready-to-check")).toBeNull())
    expect(api.mock.calls("POST /api/session/checks/file").filter((r) => !old(r))).toHaveLength(1)
  })

  it("still reads the resent check's job when it ends: a failed job's alert shows and the single typed line opens (FR-012, FR-015)", async () => {
    sessionStorage.setItem(SESSION_KEY, OLD)
    // the new session once the check ran: one line, and the job has left the slot and the queue
    const checked = { ...sessionChecked, shipment: { ...sessionChecked.shipment, line_count: 1 } }
    const oneLine = { ...linesSample, lines: linesSample.lines.filter((r) => r.line_no === 1),
      summary: { ...linesSample.summary, lines: 1 } }
    let gone = false
    let readResent = false
    const found = held()
    const checkAnswered = held()
    const mock = mockApi(table({
      "GET /api/session": async (r) => {
        if (old(r)) {
          if (!gone) return json(sessionEmpty)
          await found.promise
          return lost
        }
        if (!readResent) {                                              // the read's resend: answered after the check's
          readResent = true
          await checkAnswered.promise
          await pause(20)
        }
        return json(checked)
      },
      "POST /api/session/checks/text": (r) => {
        if (old(r)) {
          found.release()
          return lost
        }
        checkAnswered.release()
        return json({ job_id: "j2", state: "running", line_nos: [1] }, 202)
      },
      "GET /api/session/lines": (r) => json(old(r) ? linesEmpty : oneLine),
      "GET /api/session/email": json(emailEn),
      "GET /api/session/jobs/j2": json({ ...jobFailed, job_id: "j2" }),  // the failed check of one typed line
      "GET /api/session/lines/1": json({ ...review, line_no: 1 }),
    }))
    const client = createQueryClient()
    render(<App client={client} />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    gone = true
    act(() => {
      void client.invalidateQueries({ queryKey: ["session"] })
    })
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByTestId("line-row")).toHaveLength(1))
    await pause(300)                                                    // both resends are answered, and the job has ended
    expect(await screen.findByTestId("job-error")).toHaveTextContent(jobFailed.error)
    expect(mock.calls("GET /api/session/jobs/j2")).toHaveLength(1)
    expect(await screen.findByTestId("detail-panel")).toBeInTheDocument()
  })

  it("shows the notice when the resent check gets no answer within its time limit: its failure shows under the box, which keeps its text (FR-004, FR-037)", async () => {
    const api = twoFinders("text", sessionEmpty, () => started)       // the test never answers the resent check
    const resent = (key: string) => api.mock.calls(key).filter((r) => !old(r))
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    api.restart()
    vi.useFakeTimers()                                                 // from the click on, the clock is the test's
    fireEvent.click(screen.getByTestId("check-lines"))
    await until(() => resent("POST /api/session/checks/text").length === 1 && resent("GET /api/session").length === 1)
    await pass(WRITE_TIMEOUT_MS - 100)                                 // the read's resend is answered; the check's is not
    expect(screen.queryByTestId("session-lost")).toBeNull()
    expect(screen.getByTestId("check-lines")).toBeDisabled()
    await pass(100)                                                    // the front end ends the resent check
    await until(() => screen.queryByTestId("goods-error") !== null && !screen.getByTestId<HTMLButtonElement>("check-lines").disabled)
    expect(screen.getByTestId("session-lost")).toBeInTheDocument()
    expect(screen.getByTestId("goods-error").textContent).toBe("The request failed: no answer came back.")
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    expect(resent("POST /api/session/checks/text")).toHaveLength(1)
    expect(api.mock.calls("POST /api/sessions")).toHaveLength(1)
  })
})

describe("a file check finds the session lost after a read did: the loss is still handled once (FR-004, FR-009)", () => {
  it("keeps the clerk's picked origin in the picker throughout: the new session's own origin never shows (FR-009)", async () => {
    const shipped = { ...sessionChecked, shipment: { ...sessionChecked.shipment, origin: "VN" }, origin: "VN" }
    const api = lateFinder()
    await api.ready()
    const shown: string[] = []
    const record = () => shown.push(...pickerValues())
    const every = setInterval(record, 5)
    const observer = new MutationObserver(record)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
    try {
      await api.start()                                                // the read's resend is answered, on CN
      await api.find()                                                 // the file check goes again in the new session
      api.answer(shipped)                                              // the API opened the shipment on VN
      expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByTestId("ready-to-check")).toBeNull())
      await pause(300)
    } finally {
      clearInterval(every)
      observer.disconnect()
    }
    expect(api.resentOrigins()).toEqual(["VN"])
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.filter((value) => !value.startsWith("VN"))).toEqual([])
    expect(pickerValues()[0]).toMatch(/^VN/)
  })

  it("keeps \"Check all lines\" disabled while the file check is on its way and while it is sent again: a second click sends nothing (FR-004, FR-008)", async () => {
    const api = lateFinder()
    await api.ready()
    await api.start()
    await api.find()
    await userEvent.click(screen.getByTestId("tab-upload"))
    const button = screen.getByTestId<HTMLButtonElement>("check-all")
    const disabled = button.disabled
    await userEvent.click(button)                                      // the clerk clicks again
    // the button was disabled, and the click sent nothing: one file check in the new session, with the clerk's origin
    expect({ disabled, sent: api.resentOrigins() }).toEqual({ disabled: true, sent: ["VN"] })
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.csv")
    expect(screen.queryByTestId("session-lost")).toBeNull()
    api.answer()
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId("ready-to-check")).toBeNull())
    expect(api.resentOrigins()).toEqual(["VN"])
  })
})
