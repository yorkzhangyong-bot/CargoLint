// Block 1's read-only part (tasks T054; contracts/ui.md §4; spec FR-019; plan parity row C28): the original, the
// description check, shown once, as the reason, when it is the reason; the wording caption; the reason line; and, on a
// line that asks the shipper, the question with "Copy question".
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { LineDetail } from "@/api/types"
import ics2 from "@/test/fixtures/detail.ics2_term.json"
import review from "@/test/fixtures/detail.review.json"
import sent from "@/test/fixtures/detail.sent.json"
import { renderWithApi } from "@/test/render"

import { Block1 } from "./Block1"

export const FEATURE = "039"

function renderBlock(detail: LineDetail) {
  return renderWithApi(<Block1 detail={detail} covered={false} slotTaken={false} />, {})
}

describe("block 1's read-only part (FR-019)", () => {
  it("shows the original, the description check and the wording caption on a line to review, and no question", () => {
    const withCaption = { ...review, block1: { ...review.block1, wording_caption: "Customs wording: LED desk lamp" } }
    renderBlock(withCaption as LineDetail)
    const block = screen.getByTestId("block-1")
    expect(block).toHaveTextContent(`Original${review.block1.original}`)
    expect(screen.getByTestId("description-check")).toHaveTextContent(`Description check${review.block1.stop_word_check}`)
    expect(block).toHaveTextContent("Customs wording: LED desk lamp")
    expect(screen.queryByTestId("question")).toBeNull()
  })

  it("shows the stop-word result once, as the reason line, on a line it flags, and the question", () => {
    renderBlock(ics2 as LineDetail)
    expect(screen.queryByTestId("description-check")).toBeNull()
    const block = screen.getByTestId("block-1")
    expect(block).toHaveTextContent(ics2.block1.reason_line!)
    expect(block.textContent!.split(ics2.block1.stop_word_check).length - 1).toBe(1)
    expect(within(screen.getByTestId("question")).getByText(ics2.block1.question!)).toBeInTheDocument()
  })

  it("shows the description check beside the reason when the reason is not a stop word", () => {
    renderBlock(sent as LineDetail)
    expect(screen.getByTestId("description-check")).toHaveTextContent(sent.block1.stop_word_check)
    expect(screen.getByTestId("block-1")).toHaveTextContent(sent.block1.reason_line!)
    expect(screen.getByTestId("question")).toHaveTextContent(sent.block1.question!)
  })

  it("copies the question with 'Copy question', and says so when copying fails", async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    const { unmount } = renderBlock(ics2 as LineDetail)
    await userEvent.click(screen.getByTestId("copy-question"))
    expect(writeText).toHaveBeenLastCalledWith(ics2.block1.question)
    expect(within(screen.getByTestId("question")).queryByRole("alert")).toBeNull()
    unmount()
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => { throw new Error("denied") }) },
      configurable: true })
    renderBlock(ics2 as LineDetail)
    await userEvent.click(screen.getByTestId("copy-question"))
    await waitFor(() => expect(within(screen.getByTestId("question")).getByRole("alert"))
      .toHaveTextContent("Copying failed. Select the text and copy it by hand."))
  })
})
