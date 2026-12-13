// Admin › Data (tasks T067; contracts/ui.md §5; spec FR-031): the API's statements, one per card, "Releases" only when
// present, the freshness warning and each release that could not be fetched, the disabled "Refresh data (later)".
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import data from "@/test/fixtures/data.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { Data } from "./Data"

export const FEATURE = "039"

describe("the data statements (FR-031)", () => {
  it("shows each statement as the API gives it, with the warning, and the disabled refresh", async () => {
    renderWithApi(<Data />, { "GET /api/admin/data": json(data) })
    const cards = await screen.findAllByTestId("data-card")
    expect(cards.map((c) => c.textContent)).toEqual([
      `EBTI rulings${data.rulings}`, `TARIC snapshot${data.taric}`, `Model${data.model}`, `Knowledge base${data.knowledge_base}`,
    ])
    expect(screen.getByTestId("data-warning")).toHaveTextContent(data.freshness_warning!)
    expect(screen.queryByTestId("data-failure")).toBeNull()
    expect(screen.getByTestId("refresh-later")).toBeDisabled()
    expect(screen.getByTestId("refresh-later")).toHaveTextContent("Refresh data (later)")
    expect(screen.getByText("A later feature refreshes the data from here")).toBeInTheDocument()
  })

  it("shows the releases when the API returns them, and each release that could not be fetched", async () => {
    renderWithApi(<Data />, { "GET /api/admin/data": json({ ...data, releases: "Releases in use: ebti 2026-11-18, taric 2026-10-01",
      freshness_warning: null, fetch_failures: { taric: "the release could not be downloaded" } }) })
    const cards = await screen.findAllByTestId("data-card")
    expect(cards.map((c) => c.textContent)).toContain("ReleasesReleases in use: ebti 2026-11-18, taric 2026-10-01")
    expect(screen.queryByTestId("data-warning")).toBeNull()
    expect(screen.getByTestId("data-failure")).toHaveTextContent("Knowledge base release: taric: the release could not be downloaded")
  })
})
