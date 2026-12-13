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
import rulesSession from "@/test/fixtures/rules.session.json"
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

  it("drops the lost session's alerts of failed jobs and the box of its refused read with the rest of it", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const next = { ...sessionRunning, job: { ...sessionRunning.job, job_id: "j2" } }     // j1 has ended, j2 runs
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    let polls = 0
    const mock = mockApi(table({
      "GET /api/session": (r) => {
        if (!old(r)) return json(sessionEmpty)
        polls += 1
        if (polls === 1) return json(sessionRunning)
        return polls === 2 ? json(next) : json({ detail: "session not found" }, 404)
      },
      "GET /api/session/lines": (r) => json(old(r) ? linesSample : linesEmpty),
      "GET /api/session/email": json(emailEn),
      [`GET /api/session/lines/${reviewNo}`]: json({ detail: "boom inside" }, 500),
      "GET /api/session/jobs/j1": json({ ...jobFailed, line_nos: [1, 2] }),           // no single typed line to open
    }))
    render(<App />)
    await openRow(reviewNo)
    expect(await screen.findByTestId("request-failed")).toHaveTextContent("boom inside")
    expect(await screen.findByTestId("job-error", {}, { timeout: 4000 })).toHaveTextContent(jobFailed.error)
    expect(await screen.findByTestId("session-lost", {}, { timeout: 4000 })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("empty-state")).toBeInTheDocument())
    expect(screen.queryByTestId("job-error")).toBeNull()
    expect(screen.queryByTestId("request-failed")).toBeNull()
    expect(mock.calls("GET /api/session/jobs/j2")).toHaveLength(0)
  })

  it("gives the focus back to the goods box, the caret at the end, when a read finds the session lost while the clerk types", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    let gone = false
    const client = createQueryClient()
    mockApi(table({
      "GET /api/session": (r) => (r.headers["x-cargolint-session"] === OLD && gone
        ? json({ detail: "session not found" }, 404) : json(sessionEmpty)),
    }))
    render(<App client={client} />)
    const box = await screen.findByTestId("goods-box")
    await userEvent.type(box, "Wooden chopsticks")
    expect(document.activeElement).toBe(box)
    gone = true
    await act(() => client.invalidateQueries({ queryKey: ["session"] }))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    const again = (await screen.findByTestId("goods-box")) as HTMLTextAreaElement
    await waitFor(() => expect(document.activeElement).toBe(again))
    expect(again.selectionStart).toBe("Wooden chopsticks".length)
    await userEvent.keyboard(" and spoons")
    expect(again).toHaveValue("Wooden chopsticks and spoons")
  })

  it("shows at the goods box why the API refused a typed check that the client resent in the new session", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    mockApi(table({
      "POST /api/session/checks/text": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ detail: "At most 200 descriptions in one check." }, 422)),
    }))
    render(<App />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    expect(await screen.findByTestId("goods-error")).toHaveTextContent("At most 200 descriptions in one check.")
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    await userEvent.type(screen.getByTestId("goods-box"), "s")                              // the next edit clears it
    expect(screen.queryByTestId("goods-error")).toBeNull()
  })

  it("shows under the upload zone why the API refused a file check that the client resent in the new session", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
    mockApi(table({
      "POST /api/session/checks/file": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ detail: "unsupported file type '.txt'" }, 415)),
    }))
    render(<App />)
    await userEvent.click(await screen.findByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["x"], "packing.txt", { type: "text/plain" }))
    await userEvent.click(screen.getByTestId("check-all"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await userEvent.click(await screen.findByTestId("tab-upload"))                        // the tab started over
    expect(await screen.findByTestId("upload-error")).toHaveTextContent("unsupported file type '.txt'")
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.txt")
    await userEvent.click(screen.getByTestId("load-sample"))                              // the next choice clears it
    expect(screen.queryByTestId("upload-error")).toBeNull()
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

describe("the clerk's unsent input across the shell's notices and screens (FR-004)", () => {
  it("keeps the typed descriptions and the waiting file through the notice that the API cannot be reached", async () => {
    let down = false
    const client = createQueryClient()
    mockApi(table({
      "GET /api/health": () => (down ? { reject: true } : json(health)),
      "GET /api/session": () => (down ? { reject: true } : json(sessionEmpty)),
    }))
    render(<App client={client} />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    down = true
    await act(() => client.invalidateQueries({ queryKey: ["session"] }))
    expect(await screen.findByTestId("api-unreachable")).toBeInTheDocument()
    expect(screen.queryByTestId("goods-box")).toBeNull()
    down = false
    expect(await screen.findByTestId("goods-box", {}, { timeout: 6000 })).toHaveValue("Wooden chopsticks")
    await userEvent.click(screen.getByTestId("tab-upload"))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: sample_packing_list.xlsx")
  }, 20_000)

  it("keeps the typed descriptions through the password field when the API starts to ask for one", async () => {
    let gated = false
    const client = createQueryClient()
    const refused = (r: RecordedRequest) => gated && r.headers["x-cargolint-password"] !== "right pass"
    mockApi(table({
      "GET /api/health": (r) => (refused(r) ? json({ detail: "Enter the demo password." }, 401) : json(health)),
      "GET /api/session": (r) => (refused(r) ? json({ detail: "Enter the demo password." }, 401) : json(sessionEmpty)),
    }))
    render(<App client={client} />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    gated = true
    await act(() => client.invalidateQueries({ queryKey: ["session"] }))
    expect(await screen.findByTestId("gate")).toBeInTheDocument()
    expect(screen.queryByTestId("goods-box")).toBeNull()
    await userEvent.type(screen.getByLabelText("Demo password"), "right pass")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByTestId("goods-box")).toHaveValue("Wooden chopsticks")
  })

  it("keeps the typed descriptions and the waiting file across a visit to Admin", async () => {
    mockApi(table({ "GET /api/session/rules": json(rulesSession) }))
    render(<App />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    act(() => {
      window.history.pushState(null, "", "/admin")
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    expect(await screen.findByTestId("admin-screen")).toBeInTheDocument()
    await userEvent.click(screen.getByTestId("nav-check"))
    expect(await screen.findByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    await userEvent.click(screen.getByTestId("tab-upload"))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: sample_packing_list.xlsx")
  })
})

/** What the origin pickers of the two tabs show (each tab has a picker of its own). */
function pickerValues(): string[] {
  return [...document.querySelectorAll<HTMLInputElement>('[data-testid="origin-picker"] input[aria-label="Origin"]')]
    .map((input) => input.value)
}

describe("the origin of a check that the client resent in the new session (FR-009)", () => {
  const old = (r: RecordedRequest) => r.headers["x-cargolint-session"] === OLD
  const shipped = { ...sessionChecked, shipment: { ...sessionChecked.shipment, origin: "VN" }, origin: "VN" }

  it("sends a typed check after a lost shipment with no origin: the new session's kept origin applies, as the picker shows", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const mock = mockApi(table({
      "GET /api/session": (r) => json(old(r) ? shipped : sessionEmpty),
      "GET /api/session/lines": (r) => json(old(r) ? linesSample : linesEmpty),
      "GET /api/session/email": json(emailEn),
      "POST /api/session/checks/text": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ job_id: "j2", state: "running", line_nos: [1, 2] }, 202)),
      "GET /api/session/jobs/j2": json({ ...jobDone, job_id: "j2", line_nos: [1, 2] }),
    }))
    render(<App />)
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^VN/))
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(mock.calls("POST /api/session/checks/text")).toHaveLength(2))
    expect(mock.calls("POST /api/session/checks/text")[1].body).toEqual({ descriptions: ["Wooden chopsticks", "Ceramic mugs"] })
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^CN/))
  })

  it("sends a file check after a lost shipment with no origin: the new session's kept origin applies, as the picker shows", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const mock = mockApi(table({
      "GET /api/session": (r) => json(old(r) ? shipped : sessionEmpty),
      "GET /api/session/lines": (r) => json(old(r) ? linesSample : linesEmpty),
      "GET /api/session/email": json(emailEn),
      "POST /api/session/checks/file": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ job_id: "j3", state: "running", file_name: "packing.csv" }, 202)),
      "GET /api/session/jobs/j3": json({ ...jobDone, job_id: "j3", line_nos: [1, 2], file_name: "packing.csv" }),
    }))
    render(<App />)
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^VN/))
    await userEvent.click(await screen.findByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }))
    await userEvent.click(screen.getByTestId("check-all"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(mock.calls("POST /api/session/checks/file")).toHaveLength(2))
    expect((mock.calls("POST /api/session/checks/file")[1].body as FormData).get("origin")).toBeNull()
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^CN/))
  })

  it("sends a sample check after a lost shipment with no origin: the new session's kept origin applies, as the picker shows", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const mock = mockApi(table({
      "GET /api/session": (r) => json(old(r) ? shipped : sessionEmpty),
      "GET /api/session/lines": (r) => json(old(r) ? linesSample : linesEmpty),
      "GET /api/session/email": json(emailEn),
      "POST /api/session/checks/sample": (r) => (old(r) ? json({ detail: "session not found" }, 404)
        : json({ job_id: "j4", state: "running", file_name: "sample_packing_list.xlsx" }, 202)),
      "GET /api/session/jobs/j4": json({ ...jobDone, job_id: "j4", line_nos: [1, 2], file_name: "sample_packing_list.xlsx" }),
    }))
    render(<App />)
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^VN/))
    await userEvent.click(await screen.findByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    await userEvent.click(screen.getByTestId("check-all"))
    expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
    await waitFor(() => expect(mock.calls("POST /api/session/checks/sample")).toHaveLength(2))
    expect(mock.calls("POST /api/session/checks/sample").map((r) => r.body)).toEqual([{ confirm: false }, { confirm: false }])
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^CN/))
  })

  it("keeps the clerk's picked origin when the lost session had no shipment: the resend carries it, the picker never shows another", async () => {
    sessionStorage.setItem("cargolint.session", OLD)
    const picked = { ...sessionEmpty, origin: "VN" }                       // the clerk picked VN for the next shipment
    let fresh: unknown = sessionEmpty                                          // the new session starts on CN
    const opened = { ...sessionChecked, shipment: { ...sessionChecked.shipment, origin: "VN" }, origin: "VN" }
    const mock = mockApi(table({
      "GET /api/session": (r) => json(old(r) ? picked : fresh),
      "POST /api/session/checks/text": async (r) => {
        if (old(r)) return json({ detail: "session not found" }, 404)
        await new Promise((done) => setTimeout(done, 150))                     // the API opens the shipment, then answers
        fresh = opened
        return json({ job_id: "j2", state: "running", line_nos: [1, 2] }, 202)
      },
      "GET /api/session/jobs/j2": json({ ...jobDone, job_id: "j2", line_nos: [1, 2] }),
    }))
    render(<App />)
    await waitFor(() => expect(pickerValues()[0]).toMatch(/^VN/))
    const shown: string[] = []
    const record = () => shown.push(...pickerValues())
    const every = setInterval(record, 5)
    const observer = new MutationObserver(record)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
    try {
      await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
      await userEvent.click(screen.getByTestId("check-lines"))                // the click, the loss, the resend
      expect(await screen.findByTestId("session-lost")).toBeInTheDocument()
      await waitFor(() => expect(mock.calls("GET /api/session").filter((r) => !old(r)).length).toBeGreaterThan(0))
      await waitFor(() => expect(pickerValues().length).toBeGreaterThan(0))  // the new session's read
      await new Promise((done) => setTimeout(done, 300))
    } finally {
      clearInterval(every)
      observer.disconnect()
    }
    expect(mock.calls("POST /api/session/checks/text").map((r) => (r.body as { origin?: string }).origin)).toEqual(["VN", "VN"])
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.filter((value) => !value.startsWith("VN"))).toEqual([])
    expect(pickerValues()[0]).toMatch(/^VN/)
  })
})
