// The keyboard alone (tasks T057; spec FR-038, FR-039): a line typed and checked, a row opened, a candidate selected, a
// subdivision picked, "Accept" pressed, the delete confirm opened and cancelled; every control named; a focus style on
// each; the focus back at the opener when a confirm closes; a chip's state in its text.
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { resetClient } from "@/api/client"
import { resetQueries } from "@/api/queries"
import App from "@/App"
import review from "@/test/fixtures/detail.review.json"
import taricTwo from "@/test/fixtures/detail.taric_two.json"
import health from "@/test/fixtures/health.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import emailEn from "@/test/fixtures/email.en.json"
import origins from "@/test/fixtures/origins.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json, mockApi } from "@/test/mockApi"

export const FEATURE = "039"

const reviewNo = linesSample.lines.find((r) => r.kind === "a_hs6")!.line_no
const taricNo = linesSample.lines.find((r) => r.kind === "b")!.line_no

async function tabTo(target: HTMLElement, limit = 400) {
  for (let i = 0; i < limit && document.activeElement !== target; i++) await userEvent.tab()
  expect(document.activeElement).toBe(target)
}

beforeEach(() => {
  sessionStorage.clear()
  sessionStorage.setItem("cargolint.session", "o".repeat(32))
  resetClient()
  resetQueries()
  window.history.pushState(null, "", "/")
})

function keyboardApi() {
  return mockApi({
    "GET /api/health": json(health),
    "GET /api/session": json(sessionChecked),
    "GET /api/session/lines": json(linesSample),
    "GET /api/origins": json(origins),
    "GET /api/session/email": json(emailEn),
    [`GET /api/session/lines/${reviewNo}`]: json({ ...review, line_no: reviewNo }),
    [`GET /api/session/lines/${taricNo}`]: json({ ...taricTwo, line_no: taricNo }),
    "POST /api/session/checks/text": json({ job_id: "j2", state: "running", line_nos: [13] }, 202),
    [`POST /api/session/lines/${taricNo}/decision`]: json({ line_no: taricNo, level: "taric10", code: "7318155890",
      action: "confirm_taric10", chosen_how: null, job_id: null, job_state: null, status: taricTwo.status }),
  })
}

describe("the keyboard alone (FR-038)", () => {
  it("checks a typed line, opens a row, selects a candidate, picks a subdivision, accepts, opens and cancels the delete confirm", async () => {
    const mock = keyboardApi()
    render(<App />)
    const box = await screen.findByTestId("goods-box")
    await tabTo(box)
    await userEvent.keyboard("Wooden chopsticks")
    await tabTo(screen.getByTestId("check-lines"))
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(mock.calls("POST /api/session/checks/text")).toHaveLength(1))

    const reviewRow = screen.getAllByTestId("line-row").find((r) => r.getAttribute("data-line-no") === String(reviewNo))!
    await tabTo(within(reviewRow).getByRole("button"))
    await userEvent.keyboard("{Enter}")
    const radios = within(await screen.findByTestId("block-2")).getAllByRole("radio")
    await tabTo(radios[0])
    await userEvent.keyboard("{ArrowDown}")
    await waitFor(() => expect(mock.requests.at(-1)?.query).toEqual({ hs6: review.block2.candidates[1].value }))

    const taricRow = screen.getAllByTestId("line-row").find((r) => r.getAttribute("data-line-no") === String(taricNo))!
    await tabTo(within(taricRow).getByRole("button"))
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(screen.getByTestId("detail-head")).toHaveTextContent(`Line ${taricNo} ·`))
    const other = (await screen.findAllByTestId("taric-row")).find((r) => r.getAttribute("data-value") === "7318155890")!
    await tabTo(within(other).getByTestId("pick"))
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(within(other).getByTestId("pick")).toHaveTextContent("Picked"))
    await tabTo(screen.getByTestId("accept"))
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${taricNo}/decision`)).toHaveLength(1))
    expect(mock.calls(`POST /api/session/lines/${taricNo}/decision`)[0].body).toEqual({ level: "taric10", code: "7318155890" })

    const deleteButton = screen.getByTestId("delete-line")
    await tabTo(deleteButton)
    await userEvent.keyboard("{Enter}")
    const confirm = await screen.findByTestId("delete-confirm")
    await waitFor(() => expect(confirm.contains(document.activeElement)).toBe(true))
    await tabTo(within(confirm).getByTestId("delete-cancel"))
    await userEvent.keyboard("{Enter}")
    expect(screen.queryByTestId("delete-confirm")).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId("delete-line"))
    expect(mock.requests.filter((r) => r.method === "DELETE")).toEqual([])
  }, 30_000)                    // the tab loops walk the whole table: about 4.5 s alone, more on a busy machine

  it("names every control, gives each a focus style, and puts a chip's state in its text", async () => {
    keyboardApi()
    render(<App />)
    const reviewRow = (await screen.findAllByTestId("line-row")).find((r) => r.getAttribute("data-line-no") === String(reviewNo))!
    await userEvent.click(within(reviewRow).getByRole("button"))
    await screen.findByTestId("block-2")
    for (const role of ["button", "textbox", "radio", "combobox", "tab", "link"] as const) {
      for (const control of screen.queryAllByRole(role)) {
        expect(control, `${role} ${control.outerHTML.slice(0, 200)}`).toHaveAccessibleName()
        const native = control instanceof HTMLInputElement && control.type === "radio"
        expect(native ? !control.className.includes("outline-none") : /focus-visible:|focus:/.test(control.className),
          `${role} ${control.outerHTML.slice(0, 120)}`).toBe(true)
      }
    }
    for (const chip of screen.getAllByTestId("status-chip")) expect(chip.textContent?.trim()).not.toBe("")
  })

  it("shows the focus of the visually hidden file input on its label, which follows it (FR-038)", async () => {
    keyboardApi()
    render(<App />)
    const file = await screen.findByTestId("upload-input")
    const label = document.querySelector(`label[for="${file.id}"]`)!
    expect(file).toHaveAccessibleName("browse files")
    expect(file.classList.contains("peer")).toBe(true)
    expect(file.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()  // a peer style needs it
    expect(label.className).toMatch(/peer-focus-visible:shadow-focus/)
  })
})
