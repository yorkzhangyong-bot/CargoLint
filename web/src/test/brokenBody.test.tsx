// An answer whose body breaks off on its way, on the screen (issue #39; data-model.md §5; contracts/ui.md §2, §3.1; the
// author's decisions of 2026-12-14). Nothing fails silently (spec FR-037):
// - from 500 on, /api/health decides: answered, the control shows the request's sentence with the status, a file's
//   upload its own, and a read shows it in the box; not answered, the notice shows alone;
// - a 4xx shows the request's sentence with its status, a file's upload its own, and /api/health is not read;
// - a 2xx, where the API had no error, shows "The answer broke off on its way. The page shows what the API stored." at
//   every control, a file's upload included, and the reads after a failed write run; a read's box says only "The answer
//   broke off on its way."; a check start's 202 also empties the goods box and takes the waiting file, as any 202 does;
// - a download whose bytes break off shows "The download broke off. Try again." at its control, and saves no file;
// - /api/health itself got no answer then: the notice shows, and the first whole answer removes it (spec FR-005).
import { QueryClientProvider } from "@tanstack/react-query"
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { resetClient } from "@/api/client"
import { createQueryClient, resetQueries, useConnection, useHealth, useSession } from "@/api/queries"
import type { LinesView, SessionView } from "@/api/types"
import App from "@/App"
import { Quality } from "@/features/admin/Quality"
import { InputCard } from "@/features/check/InputCard"
import { PageHead } from "@/features/check/PageHead"
import { brokenOff } from "@/test/brokenBody"
import health from "@/test/fixtures/health.json"
import linesEmpty from "@/test/fixtures/lines.empty.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import origins from "@/test/fixtures/origins.json"
import qualityRows from "@/test/fixtures/quality.rows.json"
import refusalReplace from "@/test/fixtures/refusal.replace.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, mockApi, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

export const FEATURE = "039"

const SESSION_KEY = "cargolint.session"
const UPLOAD_FAILED = "The file could not be sent. It may be over the upload limit."
const WRITE_BROKE_OFF = "The answer broke off on its way. The page shows what the API stored."
const READ_BROKE_OFF = "The answer broke off on its way."
const DOWNLOAD_BROKE_OFF = "The download broke off. Try again."
const requestFailed = (status: number) => `The request failed: the API answered ${status}. Its terminal shows the error.`
const csv = { "content-disposition": "attachment; filename=\"lines.csv\"" }
const checked = sessionChecked as SessionView

/** What the app reads at its start, answered: a session with no shipment. */
function table(extra: MockTable = {}): MockTable {
  return {
    "GET /api/health": json(health),
    "POST /api/sessions": json({ session_id: "s".repeat(32) }, 201),
    "GET /api/session": json(sessionEmpty),
    "GET /api/session/lines": json(linesEmpty),
    "GET /api/origins": json(origins),
    ...extra,
  }
}

function renderCard(extra: MockTable, session = sessionEmpty as SessionView) {
  return renderWithApi(<InputCard session={session} snapshotCaption="TARIC snapshot 2026-10-01" />,
    { "GET /api/origins": json(origins), ...extra })
}

/** Makes a file the waiting one in the upload tab. */
async function waitWith(name: string) {
  await userEvent.click(screen.getByTestId("tab-upload"))
  await userEvent.upload(screen.getByTestId("upload-input"), new File(["x".repeat(10)], name))
}

beforeEach(() => {
  sessionStorage.clear()
  resetClient()
  resetQueries()
  window.history.pushState(null, "", "/")
  URL.createObjectURL = vi.fn(() => "blob:csv")
  URL.revokeObjectURL = vi.fn()
})

describe("a status of 500 or above whose body breaks off (data-model §5; FR-005, FR-008, FR-037)", () => {
  it("a file's upload answered 502 while /api/health answers: one read of /api/health, the upload's own sentence, and the file stays waiting", async () => {
    const { mock } = renderCard({ "POST /api/session/checks/file": () => brokenOff(502) })
    await waitWith("huge.pdf")
    await waitFor(() => expect(mock.calls("GET /api/health")).toHaveLength(1))        // the read at the start
    await userEvent.click(screen.getByTestId("check-all"))
    await waitFor(() => expect(screen.getByTestId("upload-error").textContent).toBe(UPLOAD_FAILED))
    expect(mock.calls("GET /api/health")).toHaveLength(2)                             // and the one that decides
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: huge.pdf")
    await waitFor(() => expect(screen.getByTestId("check-all")).toBeEnabled())
  })

  it("'Check lines' with the same answer: the request's sentence with the status under the box, which keeps its text", async () => {
    renderCard({ "POST /api/session/checks/text": () => brokenOff(502) })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    await waitFor(() => expect(screen.getByTestId("goods-error").textContent).toBe(requestFailed(502)))
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
  })

  it("a 502 while /api/health gets no answer either: the notice alone, and no sentence at the control when the API answers again", async () => {
    let down = false                                     // only the check and /api/health fail: no read brings the notice
    mockApi(table({
      "GET /api/health": () => (down ? { reject: true } : json(health)),
      "POST /api/session/checks/text": () => {
        down = true
        return brokenOff(502)
      },
    }))
    render(<App />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("api-unreachable")).toBeInTheDocument()
    expect(screen.queryByTestId("check-screen")).toBeNull()
    down = false
    expect(await screen.findByTestId("goods-box", {}, { timeout: 6000 })).toHaveValue("Wooden chopsticks")
    expect(screen.queryByTestId("goods-error")).toBeNull()
    expect(screen.queryByTestId("request-failed")).toBeNull()
  }, 20_000)
})

describe("a status under 500 that is not 2xx, whose body breaks off (data-model §5; FR-008, FR-037)", () => {
  it("'Check lines' answered 413: the request's sentence with the status, not the sentence of a whole 413, and /api/health is not read", async () => {
    const { mock } = renderCard({ "POST /api/session/checks/text": () => brokenOff(413) })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    await waitFor(() => expect(mock.calls("GET /api/health")).toHaveLength(1))        // the read at the start
    await userEvent.click(screen.getByTestId("check-lines"))
    await waitFor(() => expect(screen.getByTestId("goods-error").textContent).toBe(requestFailed(413)))
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    expect(mock.calls("GET /api/health")).toHaveLength(1)
  })

  it("a file's upload answered 413: the upload's own sentence, the file stays waiting, and /api/health is not read", async () => {
    const { mock } = renderCard({ "POST /api/session/checks/file": () => brokenOff(413) })
    await waitWith("huge.pdf")
    await waitFor(() => expect(mock.calls("GET /api/health")).toHaveLength(1))        // the read at the start
    await userEvent.click(screen.getByTestId("check-all"))
    await waitFor(() => expect(screen.getByTestId("upload-error").textContent).toBe(UPLOAD_FAILED))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: huge.pdf")
    expect(mock.calls("GET /api/health")).toHaveLength(1)
  })
})

describe("a 2xx answer of a write whose body breaks off (data-model §5; FR-008, FR-037)", () => {
  it("'Check lines' answered 202: the sentence of an answer that broke off under the box, the box emptied as after any 202, the session read again, and /api/health not read", async () => {
    let started = false
    const mock = mockApi(table({
      "GET /api/session": () => json(started ? sessionRunning : sessionEmpty),
      "POST /api/session/checks/text": () => {
        started = true                                                            // the API started the check
        return brokenOff(202, '{"job_id": "j')
      },
    }))
    render(<App />)
    await userEvent.type(await screen.findByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    await waitFor(() => expect(screen.getByTestId("goods-error").textContent).toBe(WRITE_BROKE_OFF))
    expect(await screen.findByTestId("progress")).toBeInTheDocument()             // what the API stored: the check runs
    await waitFor(() => expect(screen.getByTestId("goods-box")).toHaveValue(""))  // the 202 came: the check started
    expect(screen.getByTestId("goods-error").textContent).toBe(WRITE_BROKE_OFF)
    expect(mock.calls("GET /api/health")).toHaveLength(1)                         // the read at the start
    expect(screen.queryByTestId("request-failed")).toBeNull()
    expect(screen.queryByTestId("api-unreachable")).toBeNull()
  })

  it("'Check lines' answered 202 after the clerk typed on: what was typed meanwhile stays, as after any 202 (a guard)", async () => {
    let release: () => void = () => {}
    renderCard({
      "POST /api/session/checks/text": () => new Promise((done) => {
        release = () => done(brokenOff(202, '{"job_id": "j'))
      }),
    })
    const box = screen.getByTestId("goods-box")
    await userEvent.type(box, "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    await userEvent.type(box, "{Enter}Ceramic mugs")
    release()
    await waitFor(() => expect(screen.getByTestId("goods-error").textContent).toBe(WRITE_BROKE_OFF))
    expect(box).toHaveValue("Wooden chopsticks\nCeramic mugs")
  })

  for (const [what, path] of [["a file's upload", "file"], ["the sample's check", "sample"]] as const) {
    it(`${what} answered 202: the same sentence under the zone, not the upload's own, and the file no longer waits, as after any 202`, async () => {
      renderCard({ [`POST /api/session/checks/${path}`]: () => brokenOff(202, '{"job_id": "j') })
      if (path === "file") await waitWith("packing.csv")
      else {
        await userEvent.click(screen.getByTestId("tab-upload"))
        await userEvent.click(screen.getByTestId("load-sample"))
      }
      expect(screen.getByTestId("ready-to-check")).toBeInTheDocument()
      await userEvent.click(screen.getByTestId("check-all"))
      await waitFor(() => expect(screen.getByTestId("upload-error").textContent).toBe(WRITE_BROKE_OFF))
      await waitFor(() => expect(screen.queryByTestId("ready-to-check")).toBeNull())   // the 202 came: the check started
      expect(screen.getByTestId("check-all-reason")).toHaveTextContent("Drop a file or load the sample invoice first")
      expect(screen.getByTestId("upload-error").textContent).toBe(WRITE_BROKE_OFF)
    })
  }

  it("a check whose session's opening is answered 201 with a body that breaks off was never sent: the text stays and the file still waits (a guard)", async () => {
    const { mock } = renderCard({ "POST /api/sessions": () => brokenOff(201, '{"session_id": "ss') })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    sessionStorage.clear()                               // the tab holds no session: a check opens one first
    await userEvent.click(screen.getByTestId("check-lines"))
    await waitFor(() => expect(screen.getByTestId("goods-error").textContent).toBe(WRITE_BROKE_OFF))
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    await waitWith("packing.csv")
    await userEvent.click(screen.getByTestId("check-all"))
    await waitFor(() => expect(screen.getByTestId("upload-error").textContent).toBe(WRITE_BROKE_OFF))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.csv")
    expect(mock.requests.filter((r) => r.path.startsWith("/api/session/"))).toEqual([])
  })

  it("'Accept all' answered 200: the same sentence at the button", async () => {
    renderWithApi(<PageHead session={checked} lines={linesSample as LinesView} />,
      { "POST /api/session/lines/accept-all": () => brokenOff(200, '{"accepted": 1') })
    await userEvent.click(screen.getByTestId("accept-all"))
    expect((await screen.findByRole("alert")).textContent).toBe(WRITE_BROKE_OFF)
  })
})

describe("a read, which no control sent, whose body breaks off: the box under the header (contracts/ui.md §2; FR-037)", () => {
  const cases: Array<[number, string, number, string]> = [
    [502, requestFailed(502), 1, "after one read of /api/health that decides"],
    [404, requestFailed(404), 0, "with no read of /api/health, and no lost session"],
    [200, READ_BROKE_OFF, 0, "with no read of /api/health"],
  ]
  for (const [status, sentence, deciding, how] of cases) {
    it(`the list's read answered ${status}: "${sentence}" and nothing more, ${how}; no notice`, async () => {
      sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
      const mock = mockApi(table({ "GET /api/session/lines": () => brokenOff(status) }))
      render(<App />)
      expect((await screen.findByTestId("request-failed")).textContent).toBe(`${sentence}Dismiss`)
      expect(screen.queryByTestId("api-unreachable")).toBeNull()
      expect(screen.queryByTestId("session-lost")).toBeNull()
      expect(mock.calls("POST /api/sessions")).toHaveLength(0)
      expect(mock.calls("GET /api/health")).toHaveLength(1 + deciding)            // the read at the start, and the one that decides
    })
  }
})

describe("a download whose bytes break off after a 200 (FR-028, FR-037)", () => {
  it("'Download CSV': the download's sentence at the button, and no file is saved", async () => {
    renderWithApi(<PageHead session={checked} lines={linesSample as LinesView} />,
      { "GET /api/session/export.csv": () => brokenOff(200, "line_no,route\n1,", csv) })
    await userEvent.click(screen.getByTestId("download-csv"))
    expect((await screen.findByRole("alert")).textContent).toBe(DOWNLOAD_BROKE_OFF)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it("'Download CSV first': the same sentence in the replace confirm, and no file is saved", async () => {
    renderCard({
      "POST /api/session/checks/sample": json(refusalReplace, 409),
      "GET /api/session/export.csv": () => brokenOff(200, "line_no,route\n1,", csv),
    }, checked)
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    await userEvent.click(screen.getByTestId("check-all"))
    const confirm = await screen.findByTestId("replace-confirm")
    await userEvent.click(within(confirm).getByTestId("replace-csv"))
    expect((await within(confirm).findByRole("alert")).textContent).toBe(DOWNLOAD_BROKE_OFF)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it("'Export audit trail': the same sentence under the button, and no file is saved", async () => {
    renderWithApi(<Quality />, {
      "GET /api/admin/quality": json(qualityRows),
      "GET /api/session": json(sessionChecked),
      "GET /api/session/audit.csv": () => brokenOff(200, "at,line\n", csv),
    })
    const button = await screen.findByTestId("export-audit")
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect((await screen.findByRole("alert")).textContent).toBe(DOWNLOAD_BROKE_OFF)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })
})

describe("/api/health itself answered with a body that breaks off: no answer (data-model §5; FR-005)", () => {
  for (const status of [200, 401]) {
    it(`a ${status} at the start: the notice alone, and the first whole answer removes it`, async () => {
      let reads = 0
      mockApi(table({ "GET /api/health": () => (reads++ === 0 ? brokenOff(status) : json(health)) }))
      render(<App />)
      expect(await screen.findByTestId("api-unreachable")).toHaveTextContent("The API cannot be reached. Start it with python -m api")
      expect(screen.queryByTestId("check-screen")).toBeNull()
      expect(screen.queryByTestId("gate")).toBeNull()
      expect(await screen.findByTestId("check-screen", {}, { timeout: 4000 })).toBeInTheDocument()
      expect(screen.queryByTestId("api-unreachable")).toBeNull()
    })
  }

  it("the read after the password field's 'Continue': the notice in the field's place, and the first whole answer removes it (FR-003)", async () => {
    let reads = 0
    mockApi(table({
      "GET /api/health": (r) => {
        if (r.headers["x-cargolint-password"] !== "right pass") return json({ detail: "Enter the demo password." }, 401)
        return reads++ === 0 ? brokenOff(200) : json(health)
      },
    }))
    render(<App />)
    await userEvent.type(await screen.findByLabelText("Demo password"), "right pass")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByTestId("api-unreachable")).toBeInTheDocument()
    expect(screen.queryByTestId("gate")).toBeNull()
    expect(await screen.findByTestId("check-screen", {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByTestId("api-unreachable")).toBeNull()
  })

  it("while the notice shows, /api/health is read every 2 s through such answers; the first whole answer removes the notice and starts the reads again", async () => {
    vi.useFakeTimers()
    sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
    const statuses = [200, 401, 502]
    const mock = mockApi({
      "GET /api/health": () => (statuses.length > 0 ? brokenOff(statuses.shift()!) : json(health)),
      "GET /api/session": json(sessionEmpty),
    })
    const client = createQueryClient()
    const tick = (ms: number) => act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })
    const { result } = renderHook(() => {
      useHealth()
      useSession()
      return useConnection()
    }, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })
    await tick(10)
    expect(result.current.unreachable).toBe(true)
    expect(mock.calls("GET /api/health")).toHaveLength(1)
    await tick(1990)
    expect(mock.calls("GET /api/health")).toHaveLength(2)
    await tick(2000)
    expect(mock.calls("GET /api/health")).toHaveLength(3)
    expect(result.current.unreachable).toBe(true)
    expect(mock.calls("GET /api/session")).toHaveLength(0)
    await tick(2000)
    await tick(10)
    expect(mock.calls("GET /api/health")).toHaveLength(4)
    expect(result.current.unreachable).toBe(false)
    expect(mock.calls("GET /api/session")).toHaveLength(1)
    await tick(6000)
    expect(mock.calls("GET /api/health")).toHaveLength(4)
  })
})
