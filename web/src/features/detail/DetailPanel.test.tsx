// The detail panel's head, summary, jump links and foot (tasks T046; contracts/ui.md §4; spec FR-016 to FR-018,
// FR-025): every value from the API's detail; no summary on a line that asks the shipper or is being checked; a
// checking line shows the shimmer and its status text.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { LineDetail, SessionView } from "@/api/types"
import { CheckScreen } from "@/features/check/CheckScreen"
import ics2 from "@/test/fixtures/detail.ics2_term.json"
import pending from "@/test/fixtures/detail.pending.json"
import review from "@/test/fixtures/detail.review.json"
import taricTwo from "@/test/fixtures/detail.taric_two.json"
import emailEn from "@/test/fixtures/email.en.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import origins from "@/test/fixtures/origins.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { DetailPanel } from "./DetailPanel"

export const FEATURE = "039"

const session = sessionChecked as SessionView

function renderPanel(detail: LineDetail, lineCount = 12) {
  return renderWithApi(<DetailPanel lineNo={detail.line_no} lineCount={lineCount} session={session} snapshotCaption="TARIC snapshot 2026-10-01" />,
    { [`GET /api/session/lines/${detail.line_no}`]: json(detail) })
}

describe("the panel's head (FR-016)", () => {
  it("shows the line's number and the shipment's line count as two facts, the chip, the description and the status", async () => {
    renderPanel(review as LineDetail)
    const head = await screen.findByTestId("detail-head")
    expect(head).toHaveTextContent(`Line ${review.line_no} · 12 lines`)
    expect(within(screen.getByTestId("detail-panel")).getAllByTestId("status-chip")[0]).toHaveTextContent("Review")
    expect(screen.getByTestId("detail-panel")).toHaveTextContent(review.block1.description)
    expect(screen.getByTestId("detail-status")).toHaveTextContent(review.status.status_text)
  })

  it("says '1 line' for one, keeps a number above the count, and shows the contradiction and the reply's fields", async () => {
    const changed = { ...(review as LineDetail), line_no: 12,
      top: { contradiction_note: "Reply moves the line from chapter 39 (3924.10) to chapter 84 (8452.90)",
        extracted: { material: "steel", part_name: "", use: "bicycles" } } }
    const { unmount } = renderPanel(changed, 11)
    expect(await screen.findByTestId("detail-head")).toHaveTextContent("Line 12 · 11 lines")
    expect(screen.getByTestId("contradiction")).toHaveTextContent("Reply moves the line from chapter 39 (3924.10) to chapter 84 (8452.90)")
    expect(screen.getByTestId("reply-fields")).toHaveTextContent("From the shipper's reply — material: steel · part: — · use: bicycles")
    unmount()
    renderPanel({ ...(review as LineDetail), line_no: 1 }, 1)
    expect(await screen.findByTestId("detail-head")).toHaveTextContent("Line 1 · 1 line")
  })
})

describe("the summary, the jump links and the foot (FR-017, FR-018)", () => {
  it("shows the summary on a line to review, the four jump links that scroll to their blocks, and the foot", async () => {
    const scrolled: string[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this.id) })
    renderPanel(review as LineDetail)
    expect(await screen.findByTestId("summary")).toBeInTheDocument()
    for (const [i, name] of ["1 Description", "2 HS-6 candidates", "3 Similar rulings", "4 Tariff"].entries()) {
      const link = screen.getByTestId(`jump-${i + 1}`)
      expect(link).toHaveTextContent(name)
      await userEvent.click(link)
    }
    expect(scrolled).toEqual(["block-1", "block-2", "block-3", "block-4"])
    expect(screen.getByTestId("accept")).toBeInTheDocument()
    expect(screen.getByTestId("ask-shipper")).toBeInTheDocument()
  })

  it("shows no summary on a line that asks the shipper", async () => {
    renderPanel(ics2 as LineDetail)
    await screen.findByTestId("detail-head")
    expect(screen.queryByTestId("summary")).toBeNull()
    expect(screen.getByTestId("block-1")).toBeInTheDocument()
  })

  it("renders its blocks with a key of their own each, with no warning from React", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      renderPanel(review as LineDetail)
      await screen.findByTestId("block-2")
      expect(errors.mock.calls.map((call) => String(call[0])).filter((m) => m.includes("same key"))).toEqual([])
    } finally {
      errors.mockRestore()
    }
  })

  it("shows the shimmer and the status text in place of the blocks on a checking line, and no summary", async () => {
    renderPanel(pending as LineDetail)
    const checking = await screen.findByTestId("detail-checking")
    expect(checking).toHaveTextContent(pending.status.status_text)
    expect(screen.queryByTestId("summary")).toBeNull()
    expect(screen.queryByTestId("block-2")).toBeNull()
  })
})

describe("another line opened (data-model.md §3)", () => {
  it("drops the pick: the next line's first read names no pick of the line before", async () => {
    const reviewNo = linesSample.lines.find((r) => r.kind === "a_hs6")!.line_no
    const taricNo = linesSample.lines.find((r) => r.kind === "b")!.line_no
    const { mock } = renderWithApi(<CheckScreen />, {
      "GET /api/session": json(sessionChecked),
      "GET /api/session/lines": json(linesSample),
      "GET /api/origins": json(origins),
      "GET /api/session/email": json(emailEn),
      [`GET /api/session/lines/${reviewNo}`]: json({ ...review, line_no: reviewNo }),
      [`GET /api/session/lines/${taricNo}`]: json({ ...taricTwo, line_no: taricNo }),
    })
    const rowOf = async (n: number) => (await screen.findAllByTestId("line-row")).find((r) => r.getAttribute("data-line-no") === String(n))!
    await userEvent.click(within(await rowOf(reviewNo)).getByRole("button"))
    await userEvent.click(within(await screen.findByTestId("other-code")).getByRole("radio"))
    await waitFor(() => expect(mock.calls(`GET /api/session/lines/${reviewNo}`).at(-1)?.query).toEqual({ hs6: "" }))
    await userEvent.click(within(await rowOf(taricNo)).getByRole("button"))
    await waitFor(() => expect(mock.calls(`GET /api/session/lines/${taricNo}`).length).toBeGreaterThan(0))
    expect(mock.calls(`GET /api/session/lines/${taricNo}`)[0].query).toEqual({})
  })
})
