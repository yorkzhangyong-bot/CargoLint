// The table of lines and the empty state (tasks T040; contracts/ui.md §3.2): the API's order, 50 a page; per row the
// chip's word and look with the status text as its tooltip, the description or "(no readable text)", the need, the code
// with its note and the confidence, the shipment's origin, the line's number and route; no button on a checking row;
// the open row marked; the foot; a shipment without lines; the empty state.
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { LineRow, LinesView } from "@/api/types"
import linesStates from "@/test/fixtures/lines.states.json"

import { EmptyState } from "./EmptyState"
import { LineTable } from "./LineTable"

export const FEATURE = "039"

const rows = (linesStates as LinesView).lines

function many(n: number): LineRow[] {
  return Array.from({ length: n }, (_, i) => ({ ...rows[i % rows.length], line_no: i + 1 }))
}

describe("the table (FR-014)", () => {
  it("lists the rows in the API's order with every cell from the answer", () => {
    render(<LineTable rows={rows} origin="CN" openLine={null} onOpen={() => {}} />)
    const shown = screen.getAllByTestId("line-row")
    expect(shown.map((r) => Number(r.getAttribute("data-line-no")))).toEqual(rows.map((r) => r.line_no))
    rows.forEach((row, i) => {
      const tr = shown[i]
      expect(tr).toHaveAttribute("data-route", row.route)
      const chip = within(tr).getByTestId("status-chip")
      expect(chip).toHaveTextContent(row.badge)
      expect(chip).toHaveAttribute("title", row.status_text)
      expect(tr).toHaveTextContent(row.filed || "(no readable text)")
      expect(tr).toHaveTextContent(row.need)
      expect(tr).toHaveTextContent(row.code)
      if (row.code_note) expect(tr).toHaveTextContent(row.code_note)
      expect(tr).toHaveTextContent(row.confidence)
      expect(tr).toHaveTextContent("CN")
      expect(within(tr).queryByRole("button") === null).toBe(row.colour === "gray")
    })
    const looks = Object.fromEntries(shown.map((r) => [r.getAttribute("data-line-no"), within(r).getByTestId("status-chip").getAttribute("data-look")]))
    for (const row of rows) {
      const expected = { green: row.accepted ? "accepted" : "ready", orange: "review", red: "ask", gray: "checking" }[row.colour]
      expect(looks[String(row.line_no)]).toBe(expected)
    }
    expect(screen.getByTestId("table-foot")).toHaveTextContent(
      "Click a line to open it · Confidence is a model estimate, not a calibrated probability")
    expect(screen.queryByTestId("page-control")).toBeNull()
  })

  it("opens a line on a click and marks the open row", async () => {
    const onOpen = vi.fn()
    const target = rows.find((r) => r.colour !== "gray")!
    const { rerender } = render(<LineTable rows={rows} origin="US" openLine={null} onOpen={onOpen} />)
    await userEvent.click(within(screen.getAllByTestId("line-row").find((r) => r.getAttribute("data-line-no") === String(target.line_no))!)
      .getByRole("button"))
    expect(onOpen).toHaveBeenCalledWith(target.line_no)
    rerender(<LineTable rows={rows} origin="US" openLine={target.line_no} onOpen={onOpen} />)
    const open = screen.getAllByTestId("line-row").filter((r) => r.getAttribute("aria-selected") === "true")
    expect(open.map((r) => r.getAttribute("data-line-no"))).toEqual([String(target.line_no)])
    expect(open[0]).toHaveTextContent("US")
  })

  it("shows 50 lines a page with the page control, and turns to the page of a line that opens by itself", async () => {
    const all = many(120)
    const { rerender } = render(<LineTable rows={all} origin="CN" openLine={null} onOpen={() => {}} />)
    expect(screen.getAllByTestId("line-row")).toHaveLength(50)
    const control = screen.getByTestId("page-control")
    expect(control).toHaveTextContent("Page 1 of 3")
    await userEvent.click(within(control).getByRole("button", { name: "Next" }))
    expect(control).toHaveTextContent("Page 2 of 3")
    expect(screen.getAllByTestId("line-row")[0]).toHaveAttribute("data-line-no", "51")
    rerender(<LineTable rows={all} origin="CN" openLine={115} onOpen={() => {}} />)
    expect(screen.getByTestId("page-control")).toHaveTextContent("Page 3 of 3")
    expect(screen.getAllByTestId("line-row")).toHaveLength(20)
  })

  it("says that a shipment has no lines, and shows the empty state before any shipment", () => {
    const { unmount } = render(<LineTable rows={[]} origin="CN" openLine={null} onOpen={() => {}} />)
    expect(screen.getByTestId("no-lines")).toHaveTextContent("This shipment has no lines.")
    unmount()
    render(<EmptyState />)
    const empty = screen.getByTestId("empty-state")
    expect(empty).toHaveTextContent("No lines checked yet")
    expect(empty).toHaveTextContent("Type a goods description or upload an invoice above. Each line gets an HS code with its evidence, and a status that tells you what to do next.")
  })
})
