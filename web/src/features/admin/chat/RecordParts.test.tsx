// A record's parts (feature 040, tasks T029; contracts/ui.md §2; spec FR-013, FR-016, SC-006): the folded row with the
// API's label and, opened, the finished steps; the five figure cards with the API's labels, values and help; "Lines
// that need you" with its items, its more text or its none text alone; the error in a destructive box; and "Assistant
// notes" folded. A part shows when the answer holds it, and never otherwise.
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { ChatEntry as Entry } from "@/api/types"
import chatFailed from "@/test/fixtures/chat/chat.failed.json"
import chatHistory from "@/test/fixtures/chat/chat.history.json"
import chatHostile from "@/test/fixtures/chat/chat.hostile.json"
import chatPointers from "@/test/fixtures/chat/chat.pointers.json"
import chatQuestion from "@/test/fixtures/chat/chat.question.json"
import chatReply from "@/test/fixtures/chat/chat.reply.json"
import chatSample from "@/test/fixtures/chat/chat.sample.json"
import chatTyped from "@/test/fixtures/chat/chat.typed.json"

import { ChatEntry } from "./ChatEntry"
import { RecordParts } from "./RecordParts"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"
const sample = chatSample.entries[1] as Entry
const typed = chatTyped.entries[1] as Entry

function parts(entry: Entry) {
  return render(<RecordParts entry={entry} />)
}

/** The test names of the parts an entry shows, in the order they stand in its bubble. */
function shown(bubble: HTMLElement): string[] {
  const names = ["chat-steps", "chat-counts", "chat-needs-you", "chat-terms", "chat-error", "chat-notes", "chat-text", "chat-cards",
    "chat-sources", "chat-retrieval"]
  return [...bubble.querySelectorAll("[data-testid]")].map((e) => e.getAttribute("data-testid")!).filter((id) => names.includes(id))
}

describe("the label and the steps (FR-013)", () => {
  it("shows the API's label on a folded row that a click opens to the finished steps, and closes again", async () => {
    parts(sample)
    const row = screen.getByTestId("chat-steps")
    const button = within(row).getByRole("button", { name: "12 lines checked · 6 tools · 4 s" })
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(within(row).queryAllByTestId("chat-step")).toEqual([])
    await userEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")
    const steps = within(row).getAllByTestId("chat-step").map((s) => s.textContent?.replace(/\s+/g, " ").trim())
    expect(steps).toHaveLength(6)
    expect(steps[1]).toBe("✓ check_description 12 lines → 3 vague, 1 stop-words (gift) · 0.3 s")
    expect(steps.map((s) => s?.split(" ")[1])).toEqual(sample.steps!.map((s) => s.tool))
    await userEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(within(row).queryAllByTestId("chat-step")).toEqual([])
  })

  it("opens the steps with the keyboard", async () => {
    parts(typed)
    const button = within(screen.getByTestId("chat-steps")).getByRole("button")
    await userEvent.tab()
    expect(document.activeElement).toBe(button)
    await userEvent.keyboard("{Enter}")
    expect(button).toHaveAttribute("aria-expanded", "true")
    expect(screen.getAllByTestId("chat-step")).toHaveLength(5)
    await userEvent.keyboard(" ")
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(button.className).toMatch(/focus-visible:/)
  })

  it("shows the label of a record with no step, and no row for a record with no label", () => {
    const question = chatQuestion.entries[1] as Entry
    const { unmount } = parts(question)
    expect(within(screen.getByTestId("chat-steps")).getByRole("button")).toHaveTextContent("Answered · 0 tools · 4 s")
    unmount()
    parts(chatPointers.entries[3] as Entry)
    expect(screen.queryByTestId("chat-steps")).toBeNull()
  })
})

describe("the counts (FR-013)", () => {
  it("shows the five figure cards with the API's labels over its values, and the help as a card's description", () => {
    parts(sample)
    const cards = within(screen.getByTestId("chat-counts")).getAllByTestId("chat-count")
    expect(cards.map((c) => c.textContent)).toEqual(["Auto-accept2", "Human review6", "Ask the shipper4", "CN-8 to confirm0", "TARIC-10 to confirm1"])
    expect(cards.map((c) => c.getAttribute("title"))).toEqual([null, null, null,
      "Confirmations waiting for you, not a route", "Confirmations waiting for you, not a route"])
  })

  it("shows the counts the answer holds, however many and whatever they say (SC-006)", () => {
    parts({ ...sample, counts: [{ label: "Only one", value: 99, help: null }] })
    expect(screen.getAllByTestId("chat-count").map((c) => c.textContent)).toEqual(["Only one99"])
  })

  it("shows no figure card for a record without counts", () => {
    parts(chatQuestion.entries[1] as Entry)
    expect(screen.queryByTestId("chat-counts")).toBeNull()
  })
})

describe("lines that need you (FR-013, FR-016)", () => {
  it("shows the API's title and, per item, the line number in bold, the text, the flag's badge and what to ask", () => {
    parts(sample)
    const part = screen.getByTestId("chat-needs-you")
    expect(part).toHaveTextContent("Lines that need you")
    const items = within(part).getAllByRole("listitem")
    expect(items).toHaveLength(sample.needs_you!.items.length)
    expect(items[0].textContent?.replace(/\s+/g, " ").trim()).toBe("1 配件 / Parts Vague → ask for material, product name, use")
    expect(within(items[0]).getByText("1")).toHaveClass("font-semibold")
    expect(within(items[0]).getByTestId("chat-badge")).toHaveTextContent("Vague")
    expect(items.map((i) => within(i).getByTestId("chat-badge").textContent)).toEqual(sample.needs_you!.items.map((i) => i.flag!.word))
  })

  it("shows the more text under the items when the answer has one", () => {
    parts({ ...sample, needs_you: { ...sample.needs_you!, more: "… and 3 more in the table." } })
    const part = screen.getByTestId("chat-needs-you")
    expect(part).toHaveTextContent("… and 3 more in the table.")
    expect(within(part).getAllByRole("listitem")).toHaveLength(sample.needs_you!.items.length)
  })

  it("shows the none text alone when the answer has one", () => {
    parts({ ...sample, needs_you: { title: "Lines that need you", items: [], more: null, none: "No line needs you — all auto-accepted." } })
    const part = screen.getByTestId("chat-needs-you")
    expect(part.textContent).toBe("No line needs you — all auto-accepted.")
  })

  it("shows an item without a flag with no badge", () => {
    const first = sample.needs_you!.items[0]
    parts({ ...sample, needs_you: { ...sample.needs_you!, items: [{ ...first, flag: null }] } })
    expect(within(screen.getByTestId("chat-needs-you")).queryByTestId("chat-badge")).toBeNull()
  })

  it("shows no list on a record the answer gives none, the latest or not", () => {
    parts(chatHistory.entries[1] as Entry)
    expect(screen.queryByTestId("chat-needs-you")).toBeNull()
    expect(screen.getByTestId("chat-counts")).toBeInTheDocument()
  })
})

describe("the notes and the error (FR-013)", () => {
  it("folds the agent's notes under 'Assistant notes' and shows them as plain text with their line breaks", async () => {
    parts({ ...sample, notes: "All 12 lines checked.\n\n**Two** need a look." })
    const row = screen.getByTestId("chat-notes")
    const button = within(row).getByRole("button", { name: "Assistant notes" })
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(row).not.toHaveTextContent("All 12 lines checked.")
    button.focus()
    await userEvent.keyboard("{Enter}")                                         // the keyboard opens it
    expect(button).toHaveAttribute("aria-expanded", "true")
    const text = within(row).getByText(/All 12 lines checked\./)
    expect(text.textContent).toBe("All 12 lines checked.\n\n**Two** need a look.")
    expect(text).toHaveClass("whitespace-pre-wrap")
    expect(row.querySelector("strong")).toBeNull()
  })

  it("shows a failed question's error in a destructive box", () => {
    const failed = chatFailed.entries[1] as Entry
    parts(failed)
    const box = screen.getByTestId("chat-error")
    expect(box.textContent).toBe("I could not finish this: the model did not answer (TimeoutError: timed out)")
    expect(box).toHaveClass("bg-danger-soft", "border-danger-line", "text-danger")
    expect(screen.queryByTestId("chat-notes")).toBeNull()
  })

  it("shows no box and no notes on a record that has neither", () => {
    parts(chatQuestion.entries[1] as Entry)
    expect(screen.queryByTestId("chat-error")).toBeNull()
    expect(screen.queryByTestId("chat-notes")).toBeNull()
  })
})

describe("a whole record in its bubble (FR-013, SC-006)", () => {
  it("draws the sample check's record with its label, counts, list, notes and Sources, and no line card", () => {
    render(<ChatEntry entry={sample} />)
    const bubble = screen.getByTestId("chat-entry")
    expect(shown(bubble)).toEqual(["chat-steps", "chat-counts", "chat-needs-you", "chat-notes", "chat-sources"])
    expect(screen.queryByTestId("chat-card")).toBeNull()
  })

  it("draws a typed check's record with its cards open, in the contract's order", () => {
    render(<ChatEntry entry={typed} />)
    expect(shown(screen.getByTestId("chat-entry"))).toEqual(["chat-steps", "chat-counts", "chat-needs-you", "chat-notes", "chat-cards", "chat-sources"])
    expect(screen.getAllByTestId("chat-card")).toHaveLength(3)
  })

  it("draws a question's record with its label, its text and the Retrieval steps of the named line", () => {
    render(<ChatEntry entry={chatQuestion.entries[1] as Entry} />)
    expect(shown(screen.getByTestId("chat-entry"))).toEqual(["chat-steps", "chat-text", "chat-retrieval"])
  })

  it("draws a failed question's record with its error box, and a reply's with its text and Sources", () => {
    const { unmount } = render(<ChatEntry entry={chatFailed.entries[1] as Entry} />)
    expect(shown(screen.getByTestId("chat-entry"))).toEqual(["chat-steps", "chat-error", "chat-retrieval"])
    unmount()
    render(<ChatEntry entry={chatReply.entries[1] as Entry} />)
    const bubble = screen.getByTestId("chat-entry")
    expect(shown(bubble)).toEqual(["chat-steps", "chat-text", "chat-sources"])
    expect(bubble).toHaveAttribute("data-kind", "reply_line")
    expect(within(bubble).getByTestId("chat-steps")).toHaveTextContent("Line 1 updated from the shipper's reply · 4 s")
  })

  it("draws the parts of a record the answer does not mark as the latest, and the cards of a record of another kind (SC-006)", () => {
    render(<ChatEntry entry={{ ...typed, kind: "reply", latest: false }} />)
    const bubble = screen.getByTestId("chat-entry")
    expect(shown(bubble)).toEqual(["chat-steps", "chat-counts", "chat-needs-you", "chat-notes", "chat-cards", "chat-sources"])
    expect(within(bubble).getAllByTestId("chat-count")).toHaveLength(5)
    expect(within(bubble).getAllByTestId("chat-card")).toHaveLength(3)
  })

  it("draws a pointer with its text alone", () => {
    render(<ChatEntry entry={chatPointers.entries[5] as Entry} />)
    expect(shown(screen.getByTestId("chat-entry"))).toEqual(["chat-text"])
  })

  it("draws every part an answer holds, also together: an error, notes, a text and folded cards on one record (SC-006)", () => {
    const all = { ...typed, error: "an error", text: "a text", retrieval: (chatQuestion.entries[1] as Entry).retrieval,
      cards: { ...typed.cards!, folded: true, label: "Line results · 3" } }
    render(<ChatEntry entry={all} />)
    expect(shown(screen.getByTestId("chat-entry"))).toEqual(["chat-steps", "chat-counts", "chat-needs-you", "chat-error", "chat-notes",
      "chat-text", "chat-cards", "chat-sources", "chat-retrieval"])
    expect(screen.queryByTestId("chat-card")).toBeNull()                        // folded, as the answer says
  })
})

describe("hostile text in a record (SC-005)", () => {
  it("shows markup in the label, a step, a count, the list, the error and the notes as text", async () => {
    const step = { tool: HOSTILE, summary: HOSTILE, elapsed_s: 0.3, ok: true, run_by: "agent" }
    const hostile: Entry = { ...sample, label: HOSTILE, steps: [step], error: HOSTILE, notes: HOSTILE,
      counts: [{ label: HOSTILE, value: 1, help: HOSTILE }],
      needs_you: { title: HOSTILE, items: [{ line_no: 1, text: HOSTILE, flag: { key: "x", word: HOSTILE, colour: HOSTILE }, ask: HOSTILE }],
        more: HOSTILE, none: null } }
    const { container } = parts(hostile)
    for (const button of screen.getAllByRole("button")) await userEvent.click(button)
    expect(container.textContent?.split(HOSTILE)).toHaveLength(12)             // eleven places, each as text
    expect(screen.getByTestId("chat-count")).toHaveAttribute("title", HOSTILE)
    expect(container.querySelector("img, script, a, strong, em")).toBeNull()
  })

  it("shows the hostile fixture's records with no element made from their texts", async () => {
    const { container } = render(<>{chatHostile.entries.map((entry, i) => <ChatEntry key={i} entry={entry as Entry} />)}</>)
    for (const button of screen.getAllByRole("button")) await userEvent.click(button)
    expect(container.textContent).toContain(`${HOSTILE}\n\nsecond paragraph`)
    expect(container.querySelector("img, script, a, strong, em")).toBeNull()
  })
})
