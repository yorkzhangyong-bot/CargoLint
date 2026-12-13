// Block 3, the similar rulings (tasks T047; contracts/ui.md §4; spec FR-021): the vote by code with the API's marks and
// countries, the captions, why the line waits, each candidate's precedent with reference, member state, code,
// validity, description and link.
import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { LineDetail, SessionView } from "@/api/types"
import review from "@/test/fixtures/detail.review.json"
import veto from "@/test/fixtures/detail.hs6_veto.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { DetailPanel } from "./DetailPanel"

export const FEATURE = "039"

function renderPanel(detail: LineDetail) {
  return renderWithApi(<DetailPanel lineNo={detail.line_no} lineCount={30} session={sessionChecked as SessionView} snapshotCaption="" />,
    { [`GET /api/session/lines/${detail.line_no}`]: json(detail) })
}

describe("the similar rulings (FR-021)", () => {
  it("shows the vote by code with the API's marks, the captions and why the line waits", async () => {
    renderPanel(veto as LineDetail)
    const block = await screen.findByTestId("block-3")
    expect(block).toHaveTextContent("5 nearest EBTI rulings")
    const rows = within(block).getAllByTestId("vote-line")
    expect(rows.map((r) => r.textContent)).toEqual(["✓ 9405.21 · IE, DE, DE, FR", "✗ 8543.70 · NL"])
    for (const caption of veto.block3.captions) expect(block).toHaveTextContent(caption)
    if (veto.block3.explanation) expect(block).toHaveTextContent(veto.block3.explanation)
  })

  it("shows each candidate's precedent as a card with its link", async () => {
    renderPanel(review as LineDetail)
    const block = await screen.findByTestId("block-3")
    const withPrecedent = review.block2.candidates.filter((c) => c.precedent)
    const cards = within(block).getAllByTestId("precedent")
    expect(cards).toHaveLength(withPrecedent.length)
    const p = withPrecedent[0].precedent!
    expect(cards[0]).toHaveTextContent(`BTI ${p.member_state} ${p.reference} · ${withPrecedent[0].code}`)
    expect(cards[0]).toHaveTextContent(`valid ${p.valid_from ?? "?"} – ${p.valid_to ?? "open"}`)
    expect(cards[0]).toHaveTextContent(p.description)
    expect(within(cards[0]).getByRole("link", { name: "Open ruling ↗" })).toHaveAttribute("href", p.url!)
    expect(block).toHaveTextContent(review.block3.explanation!)
  })
})
