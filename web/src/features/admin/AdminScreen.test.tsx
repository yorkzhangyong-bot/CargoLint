// The Admin screen (tasks T067; contracts/ui.md §5; spec FR-029): its heading and sentence, the side list Rules, Data,
// Cost and Quality, Rules open at the start, and no "Ask the agent" at stage 2.
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import costChecked from "@/test/fixtures/cost.checked.json"
import data from "@/test/fixtures/data.json"
import qualityRows from "@/test/fixtures/quality.rows.json"
import rulesShipment from "@/test/fixtures/rules.shipment.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { AdminScreen } from "./AdminScreen"

export const FEATURE = "039"

describe("the Admin screen (FR-029)", () => {
  it("shows the heading, the sentence and the four sections, Rules first, and no agent chat", async () => {
    renderWithApi(<AdminScreen />, {
      "GET /api/session": json(sessionChecked),
      "GET /api/session/rules": json(rulesShipment),
      "GET /api/admin/data": json(data),
      "GET /api/session/cost": json(costChecked),
      "GET /api/admin/quality": json(qualityRows),
    })
    const heading = screen.getByTestId("admin-heading")
    expect(heading).toHaveTextContent("Admin")
    expect(heading).toHaveTextContent("For the operator. The clerk's work happens on Check shipment.")
    const nav = screen.getByTestId("admin-nav")
    expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual(["Rules", "Data", "Cost", "Quality"])
    expect(within(nav).getByRole("button", { name: "Rules" })).toHaveAttribute("aria-current", "true")
    expect(await screen.findByTestId("rules-threshold")).toBeInTheDocument()
    expect(screen.queryByText(/Ask the agent/)).toBeNull()
    for (const [name, id] of [["Data", "data-card"], ["Cost", "cost-shipment"], ["Quality", "quality-table"]] as const) {
      await userEvent.click(within(nav).getByRole("button", { name }))
      expect(within(nav).getByRole("button", { name })).toHaveAttribute("aria-current", "true")
      expect((await screen.findAllByTestId(id)).length).toBeGreaterThan(0)
    }
  })
})
