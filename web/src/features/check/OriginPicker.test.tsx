// The origin picker (tasks T039, T064; contracts/ui.md §3.1): the API's codes with the browser's English names, the code
// alone where it has none, the session's origin selected, the list narrowing as the clerk types, the description and
// the snapshot caption; a change's message and refusal (T064).
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { SessionView } from "@/api/types"
import origins from "@/test/fixtures/origins.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { OriginPicker } from "./OriginPicker"

export const FEATURE = "039"

const empty = sessionEmpty as SessionView
const checked = sessionChecked as SessionView

/** Clicks the field and deletes its text, as a clerk does before typing another country. */
async function clearInput(input: HTMLElement) {
  await userEvent.click(input)
  await userEvent.keyboard("{Control>}a{/Control}{Backspace}")
}

function renderPicker(session: SessionView, table = {}) {
  return renderWithApi(<OriginPicker session={session} snapshotCaption="TARIC snapshot 2026-10-01 · EBTI rulings built 2026-10-15" />,
    { "GET /api/origins": json(origins), ...table })
}

describe("the origin picker (FR-009, FR-005)", () => {
  it("offers the API's codes with English names, the code alone where the browser has none, on the session's origin", async () => {
    renderPicker(empty)
    const input = await screen.findByRole("combobox", { name: "Origin" })
    await waitFor(() => expect(input).toHaveValue("CN · China"))
    await clearInput(input)
    const options = await screen.findAllByRole("option")
    expect(options).toHaveLength(origins.codes.length)
    const labels = options.map((o) => o.textContent)
    expect(labels).toContain("US · United States")
    expect(labels).toContain("XC")
    expect(labels).toContain("XU")
    expect(screen.getByText("Duty and measures follow this country. Changing it re-applies them without a new model call."))
      .toBeInTheDocument()
    expect(screen.getByTestId("snapshot-caption")).toHaveTextContent("TARIC snapshot 2026-10-01 · EBTI rulings built 2026-10-15")
  })

  it("opens on the open shipment's origin and narrows as the clerk types", async () => {
    renderPicker({ ...checked, origin: "CN", shipment: { ...checked.shipment!, origin: "US" } })
    const input = await screen.findByRole("combobox", { name: "Origin" })
    await waitFor(() => expect(input).toHaveValue("US · United States"))
    await clearInput(input)
    await userEvent.keyboard("germ")
    await waitFor(() => expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["DE · Germany"]))
  })
})
