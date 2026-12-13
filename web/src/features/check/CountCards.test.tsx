// The count cards and the page head (tasks T040; contracts/ui.md §3.1, §3.2): four cards with the API's counts; "Accept
// all K ready" with the API's label, hidden at K 0 and while a check runs; "Download CSV" disabled with the reason while
// a check runs; the lead line naming the shipment.
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { LinesView, SessionView } from "@/api/types"
import linesSample from "@/test/fixtures/lines.sample.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { renderWithApi } from "@/test/render"

import { CountCards } from "./CountCards"
import { PageHead } from "./PageHead"

export const FEATURE = "039"

const lines = linesSample as LinesView
const checked = sessionChecked as SessionView

describe("the count cards (FR-013)", () => {
  it("shows the four cards with the API's counts", () => {
    renderWithApi(<CountCards lines={{ ...lines, counts: { ready_to_accept: 3, needs_review: 9, ask_shipper: 5 },
      summary: { ...lines.summary, lines: 40 } }} />)
    expect(screen.getByTestId("card-all")).toHaveTextContent("All lines40")
    expect(screen.getByTestId("card-ready")).toHaveTextContent("Ready to accept3")
    expect(screen.getByTestId("card-review")).toHaveTextContent("Needs review9")
    expect(screen.getByTestId("card-ask")).toHaveTextContent("Ask shipper5")
  })
})

describe("the page head (FR-013, FR-028)", () => {
  it("names the shipment, offers 'Accept all K ready' with the API's label and an enabled 'Download CSV'", () => {
    renderWithApi(<PageHead session={checked} lines={lines} />)
    expect(screen.getByTestId("page-lead")).toHaveTextContent(`Shipment · ${checked.shipment!.file_name ?? checked.shipment!.reference} · 12 lines`)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Check goods descriptions")
    expect(screen.getByTestId("accept-all")).toHaveTextContent(lines.accept_all_label)
    expect(screen.getByTestId("download-csv")).toBeEnabled()
  })

  it("hides 'Accept all' at K 0 and while a check runs, and disables 'Download CSV' with the reason", () => {
    const { unmount } = renderWithApi(<PageHead session={checked} lines={{ ...lines, to_accept: 0, accept_all_label: "Accept all 0 ready" }} />)
    expect(screen.queryByTestId("accept-all")).toBeNull()
    unmount()
    const runningCheck = { ...(sessionRunning as SessionView), shipment: checked.shipment }
    renderWithApi(<PageHead session={runningCheck} lines={lines} />)
    expect(screen.queryByTestId("accept-all")).toBeNull()
    expect(screen.getByTestId("download-csv")).toBeDisabled()
    expect(screen.getByTestId("download-reason")).toHaveTextContent("Wait for the running check")
  })

  it("leads with the page's sentence and offers no button while no shipment is open", () => {
    renderWithApi(<PageHead session={sessionEmpty as SessionView} lines={undefined} />)
    expect(screen.getByTestId("page-lead")).toHaveTextContent("Check invoice and packing-list lines before customs declaration")
    expect(screen.queryByTestId("download-csv")).toBeNull()
    expect(screen.queryByTestId("accept-all")).toBeNull()
  })
})
