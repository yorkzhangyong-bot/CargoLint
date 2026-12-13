// "Delete line" (tasks T061; contracts/ui.md §4; spec FR-024, FR-037): the confirm with its sentence, "Cancel" sending
// nothing, "Delete" calling the endpoint, the panel moving to the next row of the list or closing, a refusal's reason.
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { resetClient } from "@/api/client"
import { resetQueries } from "@/api/queries"
import App from "@/App"
import review from "@/test/fixtures/detail.review.json"
import health from "@/test/fixtures/health.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import emailEn from "@/test/fixtures/email.en.json"
import origins from "@/test/fixtures/origins.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json, mockApi } from "@/test/mockApi"

export const FEATURE = "039"

const order = linesSample.lines.map((r) => r.line_no)

function detailOf(n: number) {
  const row = linesSample.lines.find((r) => r.line_no === n)!
  return { ...review, line_no: n, status: row, block1: { ...review.block1, description: row.filed } }
}

beforeEach(() => {
  sessionStorage.clear()
  sessionStorage.setItem("cargolint.session", "o".repeat(32))
  resetClient()
  resetQueries()
  window.history.pushState(null, "", "/")
})

function deletionApi(deleted: number[]) {
  const table: Parameters<typeof mockApi>[0] = {
    "GET /api/health": json(health),
    "GET /api/session": json(sessionChecked),
    "GET /api/session/lines": () => json({ ...linesSample, lines: linesSample.lines.filter((r) => !deleted.includes(r.line_no)) }),
    "GET /api/origins": json(origins),
    "GET /api/session/email": json(emailEn),
  }
  for (const n of order) {
    table[`GET /api/session/lines/${n}`] = () => (deleted.includes(n) ? json({ detail: `line ${n} not found` }, 404) : json(detailOf(n)))
    table[`DELETE /api/session/lines/${n}`] = () => {
      deleted.push(n)
      return json({ line_no: n, deleted_at: "2026-12-01T09:00:00+00:00" })
    }
  }
  return mockApi(table)
}

async function openRow(n: number) {
  const row = (await screen.findAllByTestId("line-row")).find((r) => r.getAttribute("data-line-no") === String(n))!
  await userEvent.click(within(row).getByRole("button"))
  await waitFor(() => expect(screen.getByTestId("detail-head")).toHaveTextContent(`Line ${n} ·`))
}

describe("deleting a line (FR-024)", () => {
  it("asks first with the sentence; Cancel sends nothing; Delete calls the endpoint and the panel moves to the next row", async () => {
    const deleted: number[] = []
    const mock = deletionApi(deleted)
    render(<App />)
    const target = order[4]
    await openRow(target)
    await userEvent.click(screen.getByTestId("delete-line"))
    const confirm = screen.getByTestId("delete-confirm")
    expect(confirm).toHaveTextContent(`Delete line ${target}? It leaves the table and the CSV export. The audit trail keeps the deletion and its time.`)
    await userEvent.click(within(confirm).getByTestId("delete-cancel"))
    expect(mock.requests.filter((r) => r.method === "DELETE")).toEqual([])
    await userEvent.click(screen.getByTestId("delete-line"))
    const readsBefore = mock.calls(`GET /api/session/lines/${target}`).length
    await userEvent.click(within(screen.getByTestId("delete-confirm")).getByTestId("delete-yes"))
    await waitFor(() => expect(deleted).toEqual([target]))
    await waitFor(() => expect(screen.getByTestId("detail-head")).toHaveTextContent(`Line ${order[5]} ·`))
    await waitFor(() => expect(screen.getAllByTestId("line-row")).toHaveLength(order.length - 1))
    // the deleted line is not read again, so no box says that it was not found (FR-037)
    expect(mock.calls(`GET /api/session/lines/${target}`)).toHaveLength(readsBefore)
    expect(screen.queryByTestId("request-failed")).toBeNull()
  })

  it("shows a refusal's reason, and moves to the row before when the last row of the list is deleted", async () => {
    const deleted: number[] = []
    const mock = deletionApi(deleted)
    render(<App />)
    const last = order[order.length - 1]
    mock.set(`DELETE /api/session/lines/${last}`, json({ detail: "a job is running on this line" }, 409))
    await openRow(last)
    await userEvent.click(screen.getByTestId("delete-line"))
    await userEvent.click(within(screen.getByTestId("delete-confirm")).getByTestId("delete-yes"))
    expect(await within(screen.getByTestId("delete-confirm")).findByText("a job is running on this line")).toBeInTheDocument()
    mock.set(`DELETE /api/session/lines/${last}`, () => {
      deleted.push(last)
      return json({ line_no: last, deleted_at: "2026-12-01T09:00:00+00:00" })
    })
    await userEvent.click(within(screen.getByTestId("delete-confirm")).getByTestId("delete-yes"))
    await waitFor(() => expect(deleted).toEqual([last]))
    await waitFor(() => expect(screen.getByTestId("detail-head")).toHaveTextContent(`Line ${order[order.length - 2]} ·`))
  })
})
