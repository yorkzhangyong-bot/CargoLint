// The gate and the shell's notices (tasks T036; contracts/ui.md §2): the password field, the API that cannot be reached,
// the box of a read that failed while the API answers, the lost session, the knowledge base's notices.
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { resetClient } from "@/api/client"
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
import refusalReplace from "@/test/fixtures/refusal.replace.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, mockApi, type MockTable, type RecordedRequest, sequence } from "@/test/mockApi"

export const FEATURE = "039"

const opened = json({ session_id: "s".repeat(32) }, 201)
const OLD = "o".repeat(32)
const reviewNo = linesSample.lines.find((r) => r.kind === "a_hs6")!.line_no

/** The checked sample in the tab's session OLD; a session the API opens later has no shipment. */
function checkedTable(extra: MockTable = {}): MockTable {
  const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
  return table({
    "GET /api/session": (r) => json(old(r) ? sessionChecked : sessionEmpty),
    "GET /api/session/lines": (r) => json(old(r) ? linesSample : linesEmpty),
    "GET /api/session/email": json(emailEn),
    ...extra,
  })
}

async function openRow(lineNo: number) {
  const row = (await screen.findAllByTestId("line-row")).find((r) => r.getAttribute("data-line-no") === String(lineNo))!
  await userEvent.click(within(row).getByRole("button"))
  return row
}

function table(extra: MockTable = {}): MockTable {
  return {
    "GET /api/health": json(health),
    "POST /api/sessions": opened,
    "GET /api/session": json(sessionEmpty),
    "GET /api/session/lines": json(linesEmpty),
    "GET /api/origins": json(origins),
    ...extra,
  }
}

beforeEach(() => {
  sessionStorage.clear()
  resetClient()
  resetQueries()
  window.history.pushState(null, "", "/")
})

describe("the password gate (FR-003)", () => {
  it("shows the field alone on a 401, the API's text on a second 401, and the app on a 200", async () => {
    const mock = mockApi(table({
      "GET /api/health": (r) => (r.headers["x-cargolint-password"] === "right pass" ? json(health)
        : json({ detail: "Wrong password." }, 401)),
    }))
    render(<App />)
    const gate = await screen.findByTestId("gate")
    expect(screen.queryByTestId("check-screen")).toBeNull()
    expect(screen.queryByTestId("nav-check")).toBeNull()
    expect(within(gate).queryByTestId("gate-error")).toBeNull()
    await userEvent.type(screen.getByLabelText("Demo password"), "wrong")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByTestId("gate-error")).toHaveTextContent("Wrong password.")
    await userEvent.clear(screen.getByLabelText("Demo password"))
    await userEvent.type(screen.getByLabelText("Demo password"), "right pass")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByTestId("check-screen")).toBeInTheDocument()
    expect(mock.requests.filter((r) => r.path !== "/api/health").every((r) => r.headers["x-cargolint-password"] === "right pass"))
      .toBe(true)
  })
})

describe("the API cannot be reached (FR-005)", () => {
  for (const [name, reply] of [["a request that fails", { reject: true }], ["a 502 without the API's JSON",
    { status: 502, text: "<html>Bad gateway</html>", headers: { "content-type": "text/html" } }]] as const) {
    it(`${name} at the start shows the notice alone, and a later answer of /api/health removes it`, async () => {
      mockApi(table({ "GET /api/health": sequence(reply, json(health)) }))
      render(<App />)
      const notice = await screen.findByTestId("api-unreachable")
      expect(notice).toHaveTextContent("The API cannot be reached. Start it with python -m api")
      expect(screen.queryByTestId("check-screen")).toBeNull()
      expect(await screen.findByTestId("check-screen", {}, { timeout: 4000 })).toBeInTheDocument()
      expect(screen.queryByTestId("api-unreachable")).toBeNull()
    })

    it(`${name} on another request shows the notice when /api/health gets no answer either`, async () => {
      mockApi(table({ "GET /api/health": sequence(json(health), reply, json(health)), "GET /api/session": reply }))
      render(<App />)
      expect(await screen.findByTestId("api-unreachable")).toBeInTheDocument()
      expect(screen.queryByTestId("request-failed")).toBeNull()
    })
  }
})

describe("a read that failed while the API answers (FR-037)", () => {
  it("shows the box with the status, which goes with Dismiss, and no notice", async () => {
    mockApi(table({ "GET /api/session": { status: 500, text: "Internal Server Error" } }))
    render(<App />)
    const box = await screen.findByTestId("request-failed")
    expect(box).toHaveTextContent("The request failed: the API answered 500. Its terminal shows the error.")
    expect(screen.queryByTestId("api-unreachable")).toBeNull()
    await userEvent.click(within(box).getByRole("button", { name: "Dismiss" }))
    expect(screen.queryByTestId("request-failed")).toBeNull()
  })

  it("says that no answer came back when the read's request failed, and goes with that read's next answer", async () => {
    mockApi(table({ "GET /api/session": sequence({ reject: true }, json(sessionEmpty)) }))
    const client = createQueryClient()
    render(<App client={client} />)
    expect(await screen.findByTestId("request-failed")).toHaveTextContent("The request failed: no answer came back.")
    expect(screen.queryByTestId("api-unreachable")).toBeNull()
    await act(() => client.invalidateQueries({ queryKey: ["session"] }))
    await waitFor(() => expect(screen.queryByTestId("request-failed")).toBeNull())
  })

  it("shows a read the API refused with the API's reason in the box, and closes the panel the read was for", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    mockApi(checkedTable({ [`GET /api/session/lines/${reviewNo}`]: json({ detail: "boom inside" }, 500) }))
    render(<App />)
    const row = await openRow(reviewNo)
    expect(await screen.findByTestId("request-failed")).toHaveTextContent("boom inside")
    await waitFor(() => expect(screen.queryByTestId("detail-panel")).toBeNull())
    expect(row).toHaveAttribute("aria-selected", "false")
    expect(screen.queryByTestId("api-unreachable")).toBeNull()
  })

  it("never says that the shipment has no lines while its list is unread", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    mockApi(checkedTable({ "GET /api/session/lines": () => new Promise<never>(() => {}) }))
    render(<App />)
    expect(await screen.findByTestId("page-lead")).toHaveTextContent("Shipment ·")
    expect(screen.queryByTestId("no-lines")).toBeNull()
    expect(screen.queryByTestId("card-all")).toBeNull()
  })

  it("never says that the shipment has no lines when its list's read failed", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    mockApi(checkedTable({ "GET /api/session/lines": { status: 500, text: "Internal Server Error" } }))
    render(<App />)
    expect(await screen.findByTestId("request-failed")).toHaveTextContent("The request failed: the API answered 500.")
    expect(screen.getByTestId("page-lead")).toHaveTextContent("Shipment ·")
    expect(screen.queryByTestId("no-lines")).toBeNull()
  })
})

describe("the lost session and the knowledge base's notices (FR-004, FR-005)", () => {
  it("shows the lost session until it is dismissed", async () => {
    sessionStorage.setItem("cargolint.session", "o".repeat(32))
    mockApi(table({
      "GET /api/session": (r) => (r.headers["x-cargolint-session"] === "o".repeat(32)
        ? json({ detail: "session not found" }, 404) : json(sessionEmpty)),
    }))
    render(<App />)
    const lost = await screen.findByTestId("session-lost")
    expect(lost).toHaveTextContent("The session was lost because the API was restarted.")
    await userEvent.click(within(lost).getByRole("button", { name: "Dismiss" }))
    expect(screen.queryByTestId("session-lost")).toBeNull()
  })

  it("starts empty with the new session when a read finds the session lost, the open line closed, with no reload", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const mock = mockApi(checkedTable({
      [`GET /api/session/lines/${reviewNo}`]: (r) => (r.headers["x-cargolint-session"] === OLD
        ? json({ detail: "session not found" }, 404) : json({ detail: `line ${reviewNo} not found` }, 404)),
    }))
    render(<App />)
    await openRow(reviewNo)
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    expect(await screen.findByTestId("empty-state")).toBeInTheDocument()
    expect(screen.queryAllByTestId("line-row")).toHaveLength(0)
    expect(screen.queryByTestId("detail-panel")).toBeNull()
    expect(screen.queryByTestId("request-failed")).toBeNull()
    expect(sessionStorage.getItem("cargolint.session")).toBe("s".repeat(32))
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
  })

  it("reads no job of the lost session and shows no box when the session is lost while a job runs", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    let polls = 0
    const mock = mockApi(table({
      "GET /api/session": (r) => {
        if (r.headers["x-cargolint-session"] !== OLD) return json(sessionEmpty)
        polls += 1
        return polls === 1 ? json(sessionRunning) : json({ detail: "session not found" }, 404)
      },
      "GET /api/session/jobs/j1": json({ detail: "job not found" }, 404),
    }))
    render(<App />)
    expect(await screen.findByTestId("progress")).toBeInTheDocument()                // job j1 runs in the old session
    expect(await screen.findByTestId("session-lost", {}, { timeout: 4000 })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("empty-state")).toBeInTheDocument())
    await new Promise((done) => setTimeout(done, 300))
    expect(mock.calls("GET /api/session/jobs/j1")).toHaveLength(0)
    expect(screen.queryByTestId("request-failed")).toBeNull()
  })

  it("drops the lost session's alerts of failed jobs with the rest of it", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const next = { ...sessionRunning, job: { ...sessionRunning.job, job_id: "j2" } }     // j1 has ended, j2 runs
    let polls = 0
    const mock = mockApi(table({
      "GET /api/session": (r) => {
        if (r.headers["x-cargolint-session"] !== OLD) return json(sessionEmpty)
        polls += 1
        if (polls === 1) return json(sessionRunning)
        return polls === 2 ? json(next) : json({ detail: "session not found" }, 404)
      },
      "GET /api/session/jobs/j1": json(jobFailed),
    }))
    render(<App />)
    expect(await screen.findByTestId("job-error", {}, { timeout: 4000 })).toHaveTextContent(jobFailed.error)
    expect(await screen.findByTestId("session-lost", {}, { timeout: 4000 })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("empty-state")).toBeInTheDocument())
    expect(screen.queryByTestId("job-error")).toBeNull()
    expect(mock.calls("GET /api/session/jobs/j2")).toHaveLength(0)
  })

  it("keeps the typed descriptions and the waiting file when the session is lost; the open line, the tab and a confirm start over", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    let gone = false
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    const lost = json({ detail: "session not found" }, 404)
    const client = createQueryClient()
    mockApi(table({
      "GET /api/session": (r) => (!old(r) ? json(sessionEmpty) : gone ? lost : json(sessionChecked)),
      "GET /api/session/lines": (r) => (!old(r) ? json(linesEmpty) : gone ? lost : json(linesSample)),
      "GET /api/session/email": json(emailEn),
      [`GET /api/session/lines/${reviewNo}`]: json({ ...review, line_no: reviewNo }),
      "POST /api/session/checks/file": json(refusalReplace, 409),
    }))
    render(<App client={client} />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }))
    await userEvent.click(screen.getByTestId("check-all"))
    expect(await screen.findByTestId("replace-confirm")).toBeInTheDocument()
    await openRow(reviewNo)
    expect(await screen.findByTestId("detail-panel")).toBeInTheDocument()
    gone = true
    await act(() => client.invalidateQueries({ queryKey: ["session"] }))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("empty-state")).toBeInTheDocument())
    expect(screen.queryByTestId("detail-panel")).toBeNull()
    expect(screen.getByTestId("tab-goods")).toHaveAttribute("aria-selected", "true")
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    await userEvent.click(screen.getByTestId("tab-upload"))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.csv")
    expect(screen.queryByTestId("replace-confirm")).toBeNull()
  })

  it("opens no line of the new session in place of the line that was open in the lost one", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    const twoLines = { ...linesSample, lines: linesSample.lines.filter((r) => r.line_no <= 2),
      summary: { ...linesSample.summary, lines: 2 } }                       // the new session's lines 1 and 2
    const mock = mockApi(table({
      "GET /api/session": json(sessionChecked),
      "GET /api/session/lines": (r) => json(old(r) ? linesSample : twoLines),
      "GET /api/session/email": json(emailEn),
      [`GET /api/session/lines/${reviewNo}`]: json({ ...review, line_no: reviewNo }),
      "POST /api/session/checks/text": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ job_id: "j2", state: "running", line_nos: [1, 2] }, 202)),
      "GET /api/session/jobs/j2": json({ ...jobDone, job_id: "j2", line_nos: [1, 2] }),
    }))
    render(<App />)
    await openRow(reviewNo)
    expect(await screen.findByTestId("detail-panel")).toBeInTheDocument()
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByTestId("line-row")).toHaveLength(2))
    await new Promise((done) => setTimeout(done, 300))
    expect(screen.queryByTestId("detail-panel")).toBeNull()
    expect(mock.calls(`GET /api/session/lines/${reviewNo}`).filter((r) => !old(r))).toEqual([])
  })

  it("keeps no descriptions whose check started: a check whose request found the session lost ran in the new one", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    const mock = mockApi(table({
      "POST /api/session/checks/text": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ job_id: "j2", state: "running", line_nos: [1, 2] }, 202)),
      "GET /api/session/jobs/j2": json({ ...jobDone, job_id: "j2", line_nos: [1, 2] }),
    }))
    render(<App />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(mock.calls("POST /api/session/checks/text")).toHaveLength(2))
    await waitFor(() => expect(screen.getByTestId("goods-box")).toHaveValue(""))
  })

  it("keeps no file whose check started: a check whose request found the session lost ran in the new one", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    const mock = mockApi(table({
      "POST /api/session/checks/file": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ job_id: "j3", state: "running", file_name: "packing.csv" }, 202)),
      "GET /api/session/jobs/j3": json({ ...jobDone, job_id: "j3", line_nos: [1, 2], file_name: "packing.csv" }),
    }))
    render(<App />)
    await userEvent.click(await screen.findByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }))
    await userEvent.click(screen.getByTestId("check-all"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(mock.calls("POST /api/session/checks/file")).toHaveLength(2))
    await userEvent.click(screen.getByTestId("tab-upload"))
    await waitFor(() => expect(screen.queryByTestId("ready-to-check")).toBeNull())
  })

  it("shows the freshness warning and each release that could not be fetched", async () => {
    mockApi(table({
      "GET /api/health": json({ ...health, freshness_warning: "TARIC snapshot is 100 days old (limit 40 days).",
        fetch_failures: { taric: "the release could not be downloaded" } }),
    }))
    render(<App />)
    expect(await screen.findByTestId("kb-warning")).toHaveTextContent("TARIC snapshot is 100 days old (limit 40 days).")
    expect(screen.getByTestId("kb-failure")).toHaveTextContent(
      "Knowledge base release: taric: the release could not be downloaded")
  })
})
