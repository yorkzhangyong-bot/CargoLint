// The Admin screen (tasks T067; contracts/ui.md §5; spec FR-029): its heading and sentence, the side list Rules, Data,
// Cost, Quality and "Ask the agent" (feature 040), Rules open at the start, and the chat once its section is chosen.
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import chatEmpty from "@/test/fixtures/chat/chat.empty.json"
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
  it("shows the heading, the sentence and the five sections, Rules first, and the chat once it is chosen (040/FR-012)", async () => {
    renderWithApi(<AdminScreen />, {
      "GET /api/session": json(sessionChecked),
      "GET /api/session/rules": json(rulesShipment),
      "GET /api/admin/data": json(data),
      "GET /api/session/cost": json(costChecked),
      "GET /api/admin/quality": json(qualityRows),
      "GET /api/session/chat": json(chatEmpty),
    })
    const heading = screen.getByTestId("admin-heading")
    expect(heading).toHaveTextContent("Admin")
    expect(heading).toHaveTextContent("For the operator. The clerk's work happens on Check shipment.")
    const nav = screen.getByTestId("admin-nav")
    expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual(["Rules", "Data", "Cost", "Quality", "Ask the agent"])
    expect(within(nav).getByRole("button", { name: "Rules" })).toHaveAttribute("aria-current", "true")
    expect(await screen.findByTestId("rules-threshold")).toBeInTheDocument()
    // 040/FR-012: the side list offers "Ask the agent", and the chat shows only once it is chosen
    const ask = within(nav).getByRole("button", { name: "Ask the agent" })
    expect(screen.queryByTestId("agent-chat")).toBeNull()
    await userEvent.click(ask)
    expect(ask).toHaveAttribute("aria-current", "true")
    expect(await screen.findByTestId("agent-chat")).toBeInTheDocument()
    for (const [name, id] of [["Data", "data-card"], ["Cost", "cost-shipment"], ["Quality", "quality-table"]] as const) {
      await userEvent.click(within(nav).getByRole("button", { name }))
      expect(within(nav).getByRole("button", { name })).toHaveAttribute("aria-current", "true")
      expect((await screen.findAllByTestId(id)).length).toBeGreaterThan(0)
    }
  })
})
