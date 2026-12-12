// Admin › Quality (tasks T067; contracts/ui.md §5; spec FR-033): the API's rows under their keys, the captions, the empty
// sentence with no row, the history sentence, and "Export audit trail", disabled while no shipment is open.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import qualityEmpty from "@/test/fixtures/quality.empty.json"
import qualityRows from "@/test/fixtures/quality.rows.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { Quality } from "./Quality"

export const FEATURE = "039"

describe("the quality (FR-033)", () => {
  it("shows the rows under their keys, the captions and the history, and exports the audit trail", async () => {
    URL.createObjectURL = vi.fn(() => "blob:audit")
    URL.revokeObjectURL = vi.fn()
    const { mock } = renderWithApi(<Quality />, {
      "GET /api/admin/quality": json(qualityRows),
      "GET /api/session": json(sessionChecked),
      "GET /api/session/audit.csv": { bytes: new TextEncoder().encode("at,line\n"),
        headers: { "content-disposition": "attachment; filename=\"cargolint_audit_x.csv\"" } },
    })
    const table = await screen.findByTestId("quality-table")
    const keys = Object.keys(qualityRows.rows[0])
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(keys)
    expect(within(table).getAllByRole("row")).toHaveLength(qualityRows.rows.length + 1)
    for (const caption of qualityRows.captions) expect(screen.getByText(caption)).toBeInTheDocument()
    expect(screen.getByText(qualityRows.history)).toBeInTheDocument()
    const exportButton = screen.getByTestId("export-audit")
    await waitFor(() => expect(exportButton).toBeEnabled())
    await userEvent.click(exportButton)
    await waitFor(() => expect(mock.calls("GET /api/session/audit.csv")).toHaveLength(1))
  })

  it("shows the API's empty sentence with no row, and disables the export while no shipment is open", async () => {
    renderWithApi(<Quality />, { "GET /api/admin/quality": json(qualityEmpty), "GET /api/session": json(sessionEmpty) })
    expect(await screen.findByTestId("quality-empty")).toHaveTextContent("No evaluation run yet.")
    expect(screen.queryByTestId("quality-table")).toBeNull()
    await waitFor(() => expect(screen.getByTestId("export-audit")).toBeDisabled())
  })
})
