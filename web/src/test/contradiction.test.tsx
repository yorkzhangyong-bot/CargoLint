// No rule in the front end (tasks T055; spec FR-034, SC-004): real fixtures with one answer turned against the usual
// rule; the table, the cards, the summary and the buttons show the answer's values and nothing derived.
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { LineDetail, LinesView, SessionView } from "@/api/types"
import { CountCards } from "@/features/check/CountCards"
import { LineTable } from "@/features/check/LineTable"
import { DetailPanel } from "@/features/detail/DetailPanel"
import firmStopWord from "@/test/fixtures/detail.firm_stop_word.json"
import ics2 from "@/test/fixtures/detail.ics2_term.json"
import ready from "@/test/fixtures/detail.ready.json"
import review from "@/test/fixtures/detail.review.json"
import linesStates from "@/test/fixtures/lines.states.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

export const FEATURE = "039"

const session = sessionChecked as SessionView

function renderPanel(detail: LineDetail) {
  return renderWithApi(<DetailPanel lineNo={detail.line_no} lineCount={30} session={session} snapshotCaption="" />,
    { [`GET /api/session/lines/${detail.line_no}`]: json(detail) })
}

describe("answers that contradict the usual rules (FR-034, SC-004)", () => {
  it("lets a line flagged by a stop word be accepted when the answer says so", async () => {
    const turned = { ...(firmStopWord as LineDetail),
      actions: { accept_action: "decide_hs6", accept_label: "Accept", accept_reason: null, ask_action: "ask_shipper", ask_reason: null } }
    renderPanel(turned)
    expect(await screen.findByTestId("accept")).toBeEnabled()
    expect(screen.getByTestId("ask-shipper")).toBeEnabled()
    expect(screen.getByTestId("action-reason")).toHaveTextContent(/^$/)
  })

  it("keeps a Ready line's Accept disabled with the answer's reason", async () => {
    const turned = { ...(ready as LineDetail), actions: { ...ready.actions, accept_action: null, accept_reason: "the answer says no" } }
    renderPanel(turned)
    expect(await screen.findByTestId("accept")).toBeDisabled()
    expect(screen.getByTestId("action-reason")).toHaveTextContent("the answer says no")
  })

  it("shows a review row whose badge is 'Accepted' with that word, and counts that do not match the rows", () => {
    const lines = linesStates as LinesView
    const row = lines.lines.find((r) => r.colour === "orange")!
    const turnedRows = lines.lines.map((r) => (r.line_no === row.line_no ? { ...r, badge: "Accepted", colour: "green" } : r))
    render(<LineTable rows={turnedRows} origin="CN" openLine={null} onOpen={() => {}} />)
    const shown = screen.getAllByTestId("line-row").find((r) => r.getAttribute("data-line-no") === String(row.line_no))!
    expect(within(shown).getByTestId("status-chip")).toHaveTextContent("Accepted")
    expect(within(shown).getByTestId("status-chip")).toHaveAttribute("data-look", "ready")
    render(<CountCards lines={{ ...lines, counts: { ready_to_accept: 99, needs_review: 0, ask_shipper: 7 },
      summary: { ...lines.summary, lines: 3 } }} />)
    expect(screen.getByTestId("card-all")).toHaveTextContent("3")
    expect(screen.getByTestId("card-ready")).toHaveTextContent("99")
    expect(screen.getByTestId("card-review")).toHaveTextContent("0")
  })

  it("offers a level on a line that asks the shipper when the answer does", async () => {
    const turned = { ...(ics2 as LineDetail), block4: { ...ics2.block4, offered_levels: ["hs6", "cn8"], change_forms: ["CN-8"],
      decided_line: "Decided: as the answer says", plan: { ...ics2.block4.plan, show_decided: true, show_cn8_lines: false } } }
    renderPanel(turned)
    const levels = await screen.findByTestId("change-level")
    expect(within(levels).getAllByRole("button").map((b) => b.textContent)).toEqual(["CN-8"])
  })

  it("shows a decided TARIC-10 solid on a row whose chip says 'Review'", async () => {
    const turned = { ...(review as LineDetail), decided: { hs6: "9405.21", cn8: "94052140", taric10: "9405214000" } }
    renderPanel(turned)
    const boxes = await screen.findAllByTestId("level-box")
    expect(boxes.map((b) => b.getAttribute("data-decided"))).toEqual(["true", "true", "true", "true", "true"])
    expect(within(screen.getByTestId("detail-head")).getByTestId("status-chip")).toHaveTextContent("Review")
    expect(screen.getByTestId("copy-code")).toHaveTextContent("Copy 9405 21 40 00")
  })
})
