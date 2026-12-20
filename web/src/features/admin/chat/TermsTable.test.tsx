// The terms answer of the quick action (feature 040, tasks T032; contracts/ui.md §2; spec FR-008, FR-013, FR-016): the
// API's sentence with its two flags italic, the table of the API's columns and rows, 300 px high with its own scroll,
// and above it the search field "Search the table", which narrows the rows to those holding the typed text in any
// column. The narrowing is the front end's one computation here; it adds no row and changes no cell.
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { ChatEntry as Entry, TermsPart } from "@/api/types"
import chatTerms from "@/test/fixtures/chat/chat.terms.json"

import { ChatEntry } from "./ChatEntry"
import { TermsTable } from "./TermsTable"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"
const record = chatTerms.entries[1] as Entry
const terms = record.terms as TermsPart

function rows(): string[][] {
  return screen.queryAllByTestId("chat-terms-row").map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent ?? ""))
}

describe("the terms answer (FR-008, FR-013)", () => {
  it("shows the API's sentence with its two flags italic", () => {
    render(<TermsTable terms={terms} />)
    const part = screen.getByTestId("chat-terms")
    expect(part).toHaveTextContent("Customs rejects descriptions that are only a generic term. 38 ICS2 terms (→ Vague) and 32 firm stop-words (→ Stop-word). Search the table:")
    expect([...part.querySelectorAll("em")].map((e) => e.textContent)).toEqual(["Vague", "Stop-word"])
  })

  it("shows the API's columns and every row, in a box 300 px high with its own scroll", () => {
    render(<TermsTable terms={terms} />)
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Term", "List", "Source", "Flag"])
    expect(rows()).toEqual(terms.rows)
    expect(rows()).toHaveLength(70)
    const box = screen.getByRole("table").parentElement!
    expect(box).toHaveClass("h-[300px]", "overflow-auto")
  })

  it("is the whole of the terms record: no label row, no text beside it", () => {
    render(<ChatEntry entry={record} />)
    const bubble = screen.getByTestId("chat-entry")
    expect(bubble).toHaveAttribute("data-kind", "terms")
    expect(within(bubble).getByTestId("chat-terms")).toBeInTheDocument()
    for (const id of ["chat-steps", "chat-counts", "chat-text", "chat-notes", "chat-cards", "chat-sources"]) {
      expect(within(bubble).queryByTestId(id)).toBeNull()
    }
  })
})

describe("the search (FR-008, FR-016)", () => {
  it("narrows the rows to those holding the typed text in any column, ignoring case, and shows all again when cleared", async () => {
    render(<TermsTable terms={terms} />)
    const search = screen.getByTestId("chat-terms-search")
    await userEvent.type(search, "PARTS")
    const holding = terms.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes("parts")))
    expect(holding.length).toBeGreaterThan(0)
    expect(holding.length).toBeLessThan(terms.rows.length)
    expect(rows()).toEqual(holding)
    await userEvent.clear(search)
    expect(rows()).toEqual(terms.rows)
  })

  it("finds a text in the term, the list, the source and the flag column", async () => {
    const few: TermsPart = { ...terms, rows: [["gift", "Firm stop-words", "house rules", "Stop-word"], ["parts", "ICS2 unacceptable terms", "DG TAXUD", "Vague"]] }
    render(<TermsTable terms={few} />)
    const search = screen.getByTestId("chat-terms-search")
    for (const [typed, found] of [["gif", "gift"], ["ics2", "parts"], ["taxud", "parts"], ["stop-word", "gift"], ["vague", "parts"]]) {
      await userEvent.clear(search)
      await userEvent.type(search, typed)
      expect(rows().map((row) => row[0])).toEqual([found])
    }
    await userEvent.clear(search)
    await userEvent.type(search, "no such term")
    expect(rows()).toEqual([])
    expect(screen.getAllByRole("columnheader")).toHaveLength(4)
  })

  it("is labelled 'Search the table', reachable with Tab, and shows the focus", async () => {
    render(<TermsTable terms={terms} />)
    const search = screen.getByTestId("chat-terms-search")
    expect(search).toHaveAccessibleName("Search the table")
    await userEvent.tab()
    expect(document.activeElement).toBe(search)
    expect(search.className).toMatch(/focus-visible:/)
    await userEvent.keyboard("gift")
    expect(rows().length).toBeLessThan(terms.rows.length)
  })
})

describe("hostile text in the terms (SC-005)", () => {
  it("shows markup in the sentence, a column and a cell as text, and takes a typed pattern as plain text", async () => {
    const hostile: TermsPart = { segments: [{ style: "", text: HOSTILE }, { style: "em", text: HOSTILE }], columns: [HOSTILE, "List"],
      rows: [[HOSTILE, "a.c"], ["plain", "abc"]] }
    const { container } = render(<TermsTable terms={hostile} />)
    expect(container.textContent?.split(HOSTILE)).toHaveLength(5)
    expect(container.querySelector("img, script, a, strong")).toBeNull()
    expect([...container.querySelectorAll("em")].map((e) => e.textContent)).toEqual([HOSTILE])
    await userEvent.type(screen.getByTestId("chat-terms-search"), "a.c")
    expect(rows().map((row) => row[1])).toEqual(["a.c"])                       // a dot is a dot, not any character
  })
})
