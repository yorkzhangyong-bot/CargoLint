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
import sessionRunning from "@/test/fixtures/session.running.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"
import { Toaster } from "@/components/ui/sonner"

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

describe("a change of origin (FR-009, FR-037; tasks T064)", () => {
  async function pickUs() {
    const input = await screen.findByRole("combobox", { name: "Origin" })
    await waitFor(() => expect(input).toHaveValue("CN · China"))
    await clearInput(input)
    await userEvent.keyboard("United States")
    await userEvent.click(await screen.findByRole("option", { name: "US · United States" }))
    return input
  }

  it("sends the change and shows the API's message as a short message, also while a job runs", async () => {
    const message = "Origin US — TARIC rules re-applied to 12 lines, no model call"
    const { mock } = renderWithApi(<><OriginPicker session={sessionRunning as SessionView} snapshotCaption="" /><Toaster /></>, {
      "GET /api/origins": json(origins),
      "PUT /api/session/origin": json({ origin: "US", message }),
    })
    expect(await screen.findByRole("combobox", { name: "Origin" })).toBeEnabled()
    await pickUs()
    await waitFor(() => expect(mock.calls("PUT /api/session/origin")).toHaveLength(1))
    expect(mock.calls("PUT /api/session/origin")[0].body).toEqual({ origin: "US" })
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it("shows a refusal at the picker and puts the picker back on the kept origin", async () => {
    renderWithApi(<OriginPicker session={empty} snapshotCaption="" />, {
      "GET /api/origins": json(origins),
      "PUT /api/session/origin": json({ detail: "Origin not changed: the origin must be two letters, such as CN or US, not 'USA'" }, 400),
    })
    const input = await pickUs()
    expect(await screen.findByTestId("origin-error")).toHaveTextContent(
      "Origin not changed: the origin must be two letters, such as CN or US, not 'USA'")
    await waitFor(() => expect(input).toHaveValue("CN · China"))
  })
})
