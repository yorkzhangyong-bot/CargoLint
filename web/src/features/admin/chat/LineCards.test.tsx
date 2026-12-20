// The line cards of a typed check's record (feature 040, tasks T029; contracts/ui.md §2; spec FR-013, FR-016,
// SC-006): open when the answer says so, else folded under the API's label ("Line results · 3"). Each card: "Line n · "
// and the API's text, the flag's and the route's badges (the API's word in the look of the API's colour, an unknown
// colour neutral), the API's notes, a bar per candidate with its code, label, confidence and extras, the route note;
// under the cards the API's estimate caption.
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { Badge, CardsPart } from "@/api/types"
import chatHistory from "@/test/fixtures/chat/chat.history.json"
import chatHostile from "@/test/fixtures/chat/chat.hostile.json"
import chatPointers from "@/test/fixtures/chat/chat.pointers.json"
import chatTyped from "@/test/fixtures/chat/chat.typed.json"

import { ChatBadge } from "./ChatBadge"
import { LineCards } from "./LineCards"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"
const open = chatTyped.entries[1].cards as CardsPart
const folded = chatHistory.entries[1].cards as CardsPart
const ESTIMATE = "Confidence is a model estimate, not a calibrated probability."

function squeezed(element: Element): string {
  return element.textContent?.replace(/\s+/g, " ").trim() ?? ""
}

describe("open cards (FR-013)", () => {
  it("shows a typed check's three cards open, with no folded row, and the estimate caption under them", () => {
    render(<LineCards cards={open} />)
    const part = screen.getByTestId("chat-cards")
    expect(within(part).queryByRole("button")).toBeNull()
    const cards = within(part).getAllByTestId("chat-card")
    expect(cards.map((c) => c.getAttribute("data-line-no"))).toEqual(["1", "2", "3"])
    expect(part).toHaveTextContent(ESTIMATE)
    expect(cards.at(-1)!.compareDocumentPosition(screen.getByText(ESTIMATE)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows a card's line number, text, two badges, flag note, candidates and route note", () => {
    render(<LineCards cards={open} />)
    const card = screen.getAllByTestId("chat-card")[1]
    expect(card).toHaveTextContent("Line 2 · Spare parts")
    expect(within(card).getAllByTestId("chat-badge").map((b) => b.textContent)).toEqual(["Vague", "Ask shipper"])
    expect(card).toHaveTextContent('"spare parts" is listed by ICS2 as an unacceptable goods description. Ask the shipper for: material, product name, use.')
    expect(within(card).getAllByTestId("chat-candidate").map(squeezed)).toEqual([
      "8714.91 Frames and forks, and parts thereof, of bicycles · 41% · BTI NL NL-BIKE-0002",
      "8487.90 Other machinery parts, not elsewhere specified · 39%",
      "8452.90 Parts of sewing machines · 12% · history only",
    ])
    expect(within(card).getAllByTestId("chat-bar").map((b) => (b.firstElementChild as HTMLElement).style.width)).toEqual(["41%", "39%", "12%"])
    expect(card).toHaveTextContent("Ask the shipper — vague description — ask the shipper")
  })

  it("shows the no-candidate note of a card with no candidate, and no bar", () => {
    render(<LineCards cards={open} />)
    const card = screen.getAllByTestId("chat-card")[2]
    expect(card).toHaveTextContent("Line 3 · Gift")
    expect(within(card).queryAllByTestId("chat-candidate")).toEqual([])
    expect(card).toHaveTextContent("No candidate — stop-word in the description — ask the shipper what the goods actually are")
    expect(card).toHaveTextContent('"gift" is on the firm stop-word list. Ask the shipper for: material, product name, use.')
  })

  it("shows the failed note of a failed line, and a card with no badge when the answer gives none", () => {
    const failed = { ...open.items[0], flag: null, route: null, failed_note: "Failed: the model did not answer", no_candidate: null }
    render(<LineCards cards={{ ...open, items: [failed] }} />)
    const card = screen.getByTestId("chat-card")
    expect(card).toHaveTextContent("Failed: the model did not answer")
    expect(within(card).queryByTestId("chat-badge")).toBeNull()
  })

  it("draws a bar from the answer's confidence as it comes, kept inside the bar (SC-006)", () => {
    const candidate = open.items[1].candidates[0]
    const items = [{ ...open.items[1], candidates: [{ ...candidate, confidence: 140 }, { ...candidate, confidence: -5 }, { ...candidate, confidence: 0 }] }]
    render(<LineCards cards={{ ...open, items }} />)
    expect(screen.getAllByTestId("chat-bar").map((b) => (b.firstElementChild as HTMLElement).style.width)).toEqual(["100%", "0%", "0%"])
    expect(screen.getAllByTestId("chat-candidate").map(squeezed)[0]).toContain("· 140% ·")
  })
})

describe("folded cards (FR-013, FR-016)", () => {
  it("folds an earlier record's cards under the API's label, a button with aria-expanded that a click opens", async () => {
    for (const cards of [folded, chatPointers.entries[1].cards as CardsPart]) {
      const { unmount } = render(<LineCards cards={cards} />)
      const part = screen.getByTestId("chat-cards")
      const button = within(part).getByRole("button", { name: "Line results · 3" })
      expect(button).toHaveAttribute("aria-expanded", "false")
      expect(within(part).queryAllByTestId("chat-card")).toEqual([])
      expect(part).not.toHaveTextContent(ESTIMATE)
      await userEvent.click(button)
      expect(button).toHaveAttribute("aria-expanded", "true")
      expect(within(part).getAllByTestId("chat-card")).toHaveLength(3)
      expect(part).toHaveTextContent(ESTIMATE)
      unmount()
    }
  })

  it("opens the folded cards with the keyboard", async () => {
    render(<LineCards cards={folded} />)
    await userEvent.tab()
    const button = screen.getByRole("button", { name: "Line results · 3" })
    expect(document.activeElement).toBe(button)
    expect(button.className).toMatch(/focus-visible:/)
    await userEvent.keyboard("{Enter}")
    expect(screen.getAllByTestId("chat-card")).toHaveLength(3)
  })

  it("follows the answer, not the record's place: cards open although the answer names a label, folded although it names none", async () => {
    const { unmount } = render(<LineCards cards={{ ...folded, folded: false }} />)
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.getAllByTestId("chat-card")).toHaveLength(3)
    unmount()
    render(<LineCards cards={{ ...open, folded: true, label: "Line results · 3" }} />)
    expect(screen.queryAllByTestId("chat-card")).toEqual([])
    expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "false")
  })
})

describe("the badges (FR-016)", () => {
  it("shows the API's word in the chip look of the API's colour, and an unknown colour neutral with its word", () => {
    const looks = [["green", "ready", "bg-ready-bg"], ["orange", "review", "bg-review-bg"], ["blue", "ask", "bg-ask-bg"],
      ["red", "danger", "bg-danger-soft"], ["gray", "checking", "bg-checking-bg"], ["purple", "neutral", "bg-white"],
      ["", "neutral", "bg-white"], ["constructor", "neutral", "bg-white"]] as const
    for (const [colour, look, background] of looks) {
      const badge: Badge = { key: "k", word: `word-${colour}`, colour }
      const { unmount } = render(<ChatBadge badge={badge} />)
      const chip = screen.getByTestId("chat-badge")
      expect(chip.textContent).toBe(`word-${colour}`)
      expect(chip).toHaveAttribute("data-look", look)
      expect(chip).toHaveClass(background)
      unmount()
    }
  })

  it("shows the fixtures' badges by their colour: orange, blue, red and gray", () => {
    render(<LineCards cards={open} />)
    const badges = screen.getAllByTestId("chat-badge").map((b) => [b.textContent, b.getAttribute("data-look")])
    expect(badges).toEqual([["OK", "checking"], ["Review", "review"], ["Vague", "review"], ["Ask shipper", "ask"],
      ["Stop-word", "danger"], ["Ask shipper", "ask"]])
  })
})

describe("hostile text in a card (SC-005)", () => {
  it("shows markup in a description, a note, a label, an extra, a badge and the estimate as text", async () => {
    const hostile = chatHostile.entries[3].cards as CardsPart
    const { container, unmount } = render(<LineCards cards={hostile} />)
    await userEvent.click(screen.getByRole("button", { name: "Line results · 1" }))
    expect(screen.getByTestId("chat-card")).toHaveTextContent(`Line 13 · Ceramic coffee mugs ${HOSTILE}`)
    expect(container.querySelector("img, script, a, strong, em")).toBeNull()
    unmount()
    const badge = { key: "x", word: HOSTILE, colour: HOSTILE }
    const card = { line_no: 1, text: HOSTILE, flag: badge, route: badge, flag_note: HOSTILE, failed_note: HOSTILE,
      candidates: [{ code: HOSTILE, label: HOSTILE, confidence: 50, extras: [HOSTILE, HOSTILE] }], no_candidate: HOSTILE, route_note: HOSTILE }
    const all = render(<LineCards cards={{ folded: false, label: null, estimate: HOSTILE, items: [card] }} />)
    expect(all.container.textContent?.split(HOSTILE)).toHaveLength(13)          // twelve places, each as text
    expect(all.container.querySelector("img, script, a, strong, em")).toBeNull()
  })
})
