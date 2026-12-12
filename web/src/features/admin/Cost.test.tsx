// Admin › Cost (tasks T067; contracts/ui.md §5; spec FR-032): this shipment's tokens, cost, lines and check time and the
// session's tokens and cost in the formats of the contract; "—" for the shipment's four while none is open.
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import costChecked from "@/test/fixtures/cost.checked.json"
import costEmpty from "@/test/fixtures/cost.empty.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { Cost } from "./Cost"

export const FEATURE = "039"

describe("the cost (FR-032)", () => {
  it("shows the six figures in their formats", async () => {
    const figures = { shipment: { ...costChecked.shipment, total_tokens: 123456, cost_eur: 0.0042, lines: 12, seconds: 41.6 },
      session: { ...costChecked.session, total_tokens: 2345678, cost_eur: 1.2 } }
    renderWithApi(<Cost />, { "GET /api/session/cost": json(figures) })
    const shipment = await screen.findByTestId("cost-shipment")
    expect(shipment.textContent).toBe("This shipmentTokens123,456Cost€0.004Lines12Check time42 s")
    expect(screen.getByTestId("cost-session").textContent).toBe("This sessionTokens2,345,678Cost€1.20")
  })

  it("shows '—' for the shipment while none is open", async () => {
    renderWithApi(<Cost />, { "GET /api/session/cost": json(costEmpty) })
    const shipment = await screen.findByTestId("cost-shipment")
    expect(shipment.textContent).toBe("This shipmentTokens—Cost—Lines—Check time—")
    expect(screen.getByTestId("cost-session")).toHaveTextContent("€0.00")
  })
})
