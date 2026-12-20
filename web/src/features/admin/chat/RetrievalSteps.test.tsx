// The Retrieval steps of the line a question names (feature 040, tasks T029; contracts/ui.md §2; spec FR-013,
// FR-016): a folded row with the API's label; opened, one row per item: the name in bold, the qualifier, ": " and the
// text.
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { RetrievalPart } from "@/api/types"
import chatQuestion from "@/test/fixtures/chat/chat.question.json"

import { RetrievalSteps } from "./RetrievalSteps"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"
const retrieval = chatQuestion.entries[1].retrieval as RetrievalPart

describe("the Retrieval steps (FR-013)", () => {
  it("folds the steps under the API's label, a button with aria-expanded", async () => {
    render(<RetrievalSteps retrieval={retrieval} />)
    const part = screen.getByTestId("chat-retrieval")
    const button = within(part).getByRole("button", { name: "Retrieval steps · line 2" })
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(within(part).queryAllByRole("listitem")).toEqual([])
    await userEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")
    expect(within(part).getAllByRole("listitem")).toHaveLength(4)
  })

  it("shows the four items: the name in bold, the qualifier where the answer has one, and the text", async () => {
    render(<RetrievalSteps retrieval={retrieval} />)
    await userEvent.click(screen.getByRole("button"))
    const items = screen.getAllByRole("listitem")
    expect(items.map((i) => i.textContent)).toEqual([
      "Original: LED台灯 USB供电 / LED desk lamp, USB powered",
      "Queries (expansion off): LED台灯 USB供电 / LED desk lamp, USB powered",
      "Metadata filter: chapters 84 — shipper history (soft boost of chapters 84)",
      "Hits: BM25 1 + vectors 15 → RRF 9 → 6 chunks to the model (hybrid)",
    ])
    expect(items.map((i) => i.firstElementChild!.textContent)).toEqual(["Original", "Queries", "Metadata filter", "Hits"])
    for (const item of items) expect(item.firstElementChild).toHaveClass("font-semibold")
  })

  it("opens with the keyboard and shows the focus", async () => {
    render(<RetrievalSteps retrieval={retrieval} />)
    await userEvent.tab()
    const button = screen.getByRole("button")
    expect(document.activeElement).toBe(button)
    expect(button.className).toMatch(/focus-visible:/)
    await userEvent.keyboard(" ")
    expect(screen.getAllByRole("listitem")).toHaveLength(4)
  })

  it("shows markup in the label, a name, a qualifier and a text as text (SC-005)", async () => {
    const { container } = render(<RetrievalSteps retrieval={{ label: HOSTILE, items: [{ name: HOSTILE, qualifier: HOSTILE, text: HOSTILE }] }} />)
    await userEvent.click(screen.getByRole("button"))
    expect(container.textContent?.split(HOSTILE)).toHaveLength(5)
    expect(container.querySelector("img, script, a, strong, em")).toBeNull()
  })
})
