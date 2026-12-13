// The input card (tasks T038; contracts/ui.md §3.1): the two tabs, the goods box with "Check lines", the "Try:" chips and
// the notice line, the upload with the sample and "Check all lines", the refusals and failures at their controls, the
// controls a taken slot disables, and the replace confirm.
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useConnection } from "@/api/queries"
import type { SessionView } from "@/api/types"
import origins from "@/test/fixtures/origins.json"
import refusalReplace from "@/test/fixtures/refusal.replace.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import sessionQueued from "@/test/fixtures/session.queued.json"
import { json, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { InputCard } from "./InputCard"

export const FEATURE = "039"

const empty = sessionEmpty as SessionView
const checked = sessionChecked as SessionView
const started = json({ job_id: "j1", state: "running", line_nos: [1, 2] }, 202)
const fileStarted = json({ job_id: "j1", state: "running", file_name: "sample_packing_list.xlsx" }, 202)
const plain500 = { status: 500, text: "Internal Server Error" }

function Unreachable() {
  return <div data-testid="probe">{useConnection().unreachable ? "unreachable" : "reachable"}</div>
}

function renderCard(session: SessionView, table: MockTable = {}) {
  return renderWithApi(<><InputCard session={session} snapshotCaption="TARIC snapshot 2026-10-01" /><Unreachable /></>,
    { "GET /api/origins": json(origins), ...table })
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:csv")
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  expect(screen.queryByTestId("probe")?.textContent ?? "reachable").toBe("reachable")
})

describe("the goods description tab (FR-007)", () => {
  it("opens first and sends each non-empty line as one description, the origin only while no shipment is open", async () => {
    const { mock } = renderCard(empty, { "POST /api/session/checks/text": started })
    expect(screen.getByTestId("tab-goods")).toHaveAttribute("aria-selected", "true")
    expect(screen.getByTestId("tab-upload")).toHaveAttribute("aria-selected", "false")
    const button = screen.getByTestId("check-lines")
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks{Enter}{Enter}  {Enter}Ceramic mugs")
    expect(button).toBeEnabled()
    await userEvent.click(button)
    await waitFor(() => expect(mock.calls("POST /api/session/checks/text")).toHaveLength(1))
    expect(mock.calls("POST /api/session/checks/text")[0].body).toEqual({ descriptions: ["Wooden chopsticks", "Ceramic mugs"], origin: "CN" })
    await waitFor(() => expect(screen.getByTestId("goods-box")).toHaveValue(""))
  })

  it("sends no origin while a shipment is open, keeps the text on a refusal and shows the API's reason", async () => {
    const { mock } = renderCard(checked, {
      "POST /api/session/checks/text": json({ detail: "line 1: the English text is over 300 characters" }, 400),
    })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("goods-error")).toHaveTextContent("line 1: the English text is over 300 characters")
    expect(mock.calls("POST /api/session/checks/text")[0].body).toEqual({ descriptions: ["Wooden chopsticks"] })
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
  })

  it("fills the box from a 'Try:' chip, sends nothing, and shows the notice line in this tab only", async () => {
    const { mock } = renderCard(empty)
    const chips = screen.getAllByTestId("try-chip")
    expect(chips.map((c) => c.textContent)).toEqual(["不锈钢真空保温杯，750毫升", "Cotton T-shirt…", "金属加工冷却液，不含矿物油"])
    await userEvent.click(chips[1])
    expect(screen.getByTestId("goods-box")).toHaveValue("Cotton T-shirt, knitted, men's")
    expect(mock.requests.filter((r) => r.method !== "GET")).toEqual([])
    expect(screen.getByTestId("notice-line")).toHaveTextContent(
      "Describe the goods only: no names, prices or customer details. The text is sent to an AI model. The results are suggestions, not customs advice.")
    await userEvent.click(screen.getByTestId("tab-upload"))
    expect(screen.getByTestId("notice-line")).not.toBeVisible()
  })

  it("empties the box after a 202 only while it holds the text it sent: what was typed meanwhile stays", async () => {
    let release: () => void = () => {}
    renderCard(empty, {
      "POST /api/session/checks/text": () => new Promise((done) => { release = () => done(started) }),
    })
    const box = screen.getByTestId("goods-box")
    await userEvent.type(box, "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    await userEvent.type(box, "{Enter}Ceramic mugs")
    release()
    await waitFor(() => expect(screen.getByTestId("check-lines")).toBeEnabled())
    expect(box).toHaveValue("Wooden chopsticks\nCeramic mugs")
  })

  it("shows the front end's sentences for a 413 and for a request that failed, and keeps the text", async () => {
    const { mock } = renderCard(empty, { "POST /api/session/checks/text": { status: 413, body: { detail: "Request Entity Too Large" } } })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("goods-error")).toHaveTextContent("The text is too long to check.")
    mock.set("POST /api/session/checks/text", plain500)
    await userEvent.click(screen.getByTestId("check-lines"))
    await waitFor(() => expect(screen.getByTestId("goods-error")).toHaveTextContent(
      "The request failed: the API answered 500. Its terminal shows the error."))
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
  })
})

describe("the two tabs (FR-007, FR-008)", () => {
  it("keeps the typed descriptions and the waiting file while the other tab shows", async () => {
    renderCard(empty)
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks{Enter}Ceramic mugs")
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: sample_packing_list.xlsx")
    await userEvent.click(screen.getByTestId("tab-goods"))
    expect(screen.getByTestId("goods-box")).toBeVisible()
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks\nCeramic mugs")
    await userEvent.click(screen.getByTestId("tab-upload"))
    expect(screen.getByTestId("ready-to-check")).toBeVisible()
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: sample_packing_list.xlsx")
  })

  it("gives each element of the two panels an id of its own, so each label names its own control (FR-038)", () => {
    const { container } = renderCard(empty)
    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })
})

describe("the upload tab (FR-008, FR-010, FR-011)", () => {
  it("makes a dropped file or the sample the waiting file and checks it", async () => {
    const { mock } = renderCard(empty, { "POST /api/session/checks/file": fileStarted, "POST /api/session/checks/sample": fileStarted })
    await userEvent.click(screen.getByTestId("tab-upload"))
    const checkAll = screen.getByTestId("check-all")
    expect(checkAll).toBeDisabled()
    expect(screen.getByTestId("check-all-reason")).toHaveTextContent("Drop a file or load the sample invoice first")
    const file = new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" })
    fireEvent.drop(screen.getByTestId("upload-zone"), { dataTransfer: { files: [file], types: ["Files"] } })
    expect(await screen.findByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.csv")
    expect(screen.getByTestId("upload-zone")).toHaveTextContent("about 1 minute for 30 lines")
    await userEvent.click(screen.getByTestId("check-all"))
    await waitFor(() => expect(mock.calls("POST /api/session/checks/file")).toHaveLength(1))
    const form = mock.calls("POST /api/session/checks/file")[0].body as FormData
    expect((form.get("file") as File).name).toBe("packing.csv")
    expect([form.get("origin"), form.get("confirm")]).toEqual(["CN", "false"])
    await userEvent.click(screen.getByTestId("load-sample"))
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: sample_packing_list.xlsx")
    await userEvent.click(screen.getByTestId("check-all"))
    await waitFor(() => expect(mock.calls("POST /api/session/checks/sample")).toHaveLength(1))
    expect(mock.calls("POST /api/session/checks/sample")[0].body).toEqual({ origin: "CN", confirm: false })
  })

  it("shows the parser's message, the 413 sentence and the failed upload's sentence under the zone", async () => {
    const { mock } = renderCard(empty, {
      "POST /api/session/checks/file": json({ detail: "unsupported file type '.docx'" }, 400),
    })
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["x"], "notes.docx"))
    await userEvent.click(screen.getByTestId("check-all"))
    expect(await screen.findByTestId("upload-error")).toHaveTextContent("unsupported file type '.docx'")
    for (const [reply, sentence] of [
      [{ status: 413, body: { detail: "Request Entity Too Large" } }, "The file is too large to check."],
      [{ reject: true }, "The file could not be sent. It may be over the upload limit."],
      [plain500, "The file could not be sent. It may be over the upload limit."],
    ] as const) {
      mock.set("POST /api/session/checks/file", reply)
      await userEvent.upload(screen.getByTestId("upload-input"), new File(["x".repeat(10)], "big.pdf"))
      await userEvent.click(screen.getByTestId("check-all"))
      await waitFor(() => expect(screen.getByTestId("upload-error")).toHaveTextContent(sentence))
    }
  })

  it("disables the upload while the slot is taken, and leaves 'Check lines' available", async () => {
    for (const session of [sessionRunning, sessionQueued] as SessionView[]) {
      const { unmount } = renderCard(session)
      await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
      expect(screen.getByTestId("check-lines")).toBeEnabled()
      await userEvent.click(screen.getByTestId("tab-upload"))
      expect(screen.getByTestId("load-sample")).toBeDisabled()
      expect(screen.getByTestId("check-all")).toBeDisabled()
      expect(screen.getByTestId("upload-input")).toBeDisabled()
      expect(screen.getByTestId("check-all-reason")).toHaveTextContent("Wait for the running check")
      unmount()
    }
  })

  it("opens the replace confirm on a 409 with confirm: download, cancel with no request, replace with the confirmation", async () => {
    const bytes = new TextEncoder().encode("line_no\n1\n")
    const { mock } = renderCard(checked, {
      "POST /api/session/checks/sample": (r) => ((r.body as { confirm: boolean }).confirm ? fileStarted : json(refusalReplace, 409)),
      "GET /api/session/export.csv": { bytes, headers: { "content-disposition": "attachment; filename=\"x.csv\"" } },
    })
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    const checkAll = screen.getByTestId("check-all")
    await userEvent.click(checkAll)
    const confirm = await screen.findByTestId("replace-confirm")
    expect(confirm).toHaveTextContent(refusalReplace.detail)
    const c = refusalReplace.confirm
    expect(confirm).toHaveTextContent(`${c.lines} lines: ${c.accepted} accepted, ${c.ready_to_accept} ready to accept, ${c.needs_action} needing action.`)
    await waitFor(() => expect(confirm.contains(document.activeElement)).toBe(true))
    await userEvent.click(within(confirm).getByTestId("replace-csv"))
    await waitFor(() => expect(mock.calls("GET /api/session/export.csv")).toHaveLength(1))
    await userEvent.click(within(confirm).getByTestId("replace-cancel"))
    expect(screen.queryByTestId("replace-confirm")).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId("check-all"))
    expect(mock.calls("POST /api/session/checks/sample")).toHaveLength(1)
    await userEvent.click(screen.getByTestId("check-all"))
    await userEvent.click(within(await screen.findByTestId("replace-confirm")).getByTestId("replace-yes"))
    await waitFor(() => expect(mock.calls("POST /api/session/checks/sample")).toHaveLength(3))
    expect(mock.calls("POST /api/session/checks/sample").map((r) => (r.body as { confirm: boolean }).confirm)).toEqual([false, false, true])
  })

  it("sends one replacement for a double click on Replace", async () => {
    let release: () => void = () => {}
    const { mock } = renderCard(checked, {
      "POST /api/session/checks/sample": (r) => ((r.body as { confirm: boolean }).confirm
        ? new Promise((done) => { release = () => done(fileStarted) }) : json(refusalReplace, 409)),
    })
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    await userEvent.click(screen.getByTestId("check-all"))
    const replace = within(await screen.findByTestId("replace-confirm")).getByTestId("replace-yes")
    await userEvent.dblClick(replace)
    await waitFor(() => expect(mock.calls("POST /api/session/checks/sample")).toHaveLength(2))
    expect(replace).toBeDisabled()
    release()
    await waitFor(() => expect(screen.queryByTestId("replace-confirm")).toBeNull())
    expect(mock.calls("POST /api/session/checks/sample").map((r) => (r.body as { confirm: boolean }).confirm)).toEqual([false, true])
  })

  it("keeps the confirm while its replacement runs: neither 'Cancel' nor Escape closes it before the answer", async () => {
    let release: () => void = () => {}
    const { mock } = renderCard(checked, {
      "POST /api/session/checks/sample": (r) => ((r.body as { confirm: boolean }).confirm
        ? new Promise((done) => { release = () => done(fileStarted) }) : json(refusalReplace, 409)),
    })
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    await userEvent.click(screen.getByTestId("check-all"))
    const confirm = await screen.findByTestId("replace-confirm")
    await userEvent.click(within(confirm).getByTestId("replace-yes"))
    await waitFor(() => expect(mock.calls("POST /api/session/checks/sample")).toHaveLength(2))
    const cancel = within(confirm).getByTestId("replace-cancel")
    expect(cancel).toBeDisabled()
    await userEvent.click(cancel)
    fireEvent.keyDown(confirm, { key: "Escape" })
    expect(screen.getByTestId("replace-confirm")).toBeInTheDocument()
    release()
    await waitFor(() => expect(screen.queryByTestId("replace-confirm")).toBeNull())
  })

  it("shows in the confirm why 'Download CSV first' did not go through (FR-037)", async () => {
    const { mock } = renderCard(checked, {
      "POST /api/session/checks/sample": json(refusalReplace, 409),
      "GET /api/session/export.csv": plain500,
    })
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.click(screen.getByTestId("load-sample"))
    await userEvent.click(screen.getByTestId("check-all"))
    const confirm = await screen.findByTestId("replace-confirm")
    await userEvent.click(within(confirm).getByTestId("replace-csv"))
    expect(await within(confirm).findByRole("alert")).toHaveTextContent(
      "The request failed: the API answered 500. Its terminal shows the error.")
    mock.set("GET /api/session/export.csv", json({ detail: "Wait for the running check" }, 409))
    await userEvent.click(within(confirm).getByTestId("replace-csv"))
    await waitFor(() => expect(within(confirm).getByRole("alert")).toHaveTextContent("Wait for the running check"))
  })
})
