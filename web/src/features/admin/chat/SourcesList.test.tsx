// The Sources of a record (feature 040, tasks T029; contracts/ui.md §2; spec FR-013, FR-016): a folded row with the
// API's label; opened, each group's name in bold, one row per item, "{id} — {title}", and the group's more text.
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { SourcesPart } from "@/api/types"
import chatHostile from "@/test/fixtures/chat/chat.hostile.json"
import chatSample from "@/test/fixtures/chat/chat.sample.json"

import { SourcesList } from "./SourcesList"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"
const sources = chatSample.entries[1].sources as SourcesPart
const LABEL = "Sources · 27 — ICS2 rules 3 · Nomenclature 20 · Shipper history 1 · Firm list 1 · BTI rulings 2"

describe("the Sources (FR-013)", () => {
  it("folds the sources under the API's label, a button with aria-expanded", async () => {
    render(<SourcesList sources={sources} />)
    const part = screen.getByTestId("chat-sources")
    const button = within(part).getByRole("button", { name: LABEL })
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(within(part).queryAllByRole("listitem")).toEqual([])
    await userEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")
    expect(within(part).getAllByRole("listitem")).toHaveLength(27)
  })

  it("shows each group's name in bold over its items, in the API's order", async () => {
    render(<SourcesList sources={sources} />)
    await userEvent.click(screen.getByRole("button"))
    const groups = screen.getAllByTestId("chat-source-group")
    expect(groups.map((g) => g.firstElementChild!.textContent)).toEqual(["ICS2 rules", "Nomenclature", "Shipper history", "Firm list", "BTI rulings"])
    for (const group of groups) expect(group.firstElementChild).toHaveClass("font-semibold")
    expect(groups.map((g) => within(g).getAllByRole("listitem").length)).toEqual([3, 20, 1, 1, 2])
    const first = sources.groups[1].items[0]
    expect(within(groups[1]).getAllByRole("listitem")[0].textContent).toBe(`${first.id} — ${first.title}`)
  })

  it("shows a group's more text under its items", async () => {
    const more = { ...sources, groups: sources.groups.map((g, i) => (i === 1 ? { ...g, more: "… and 12 more" } : g)) }
    render(<SourcesList sources={more} />)
    await userEvent.click(screen.getByRole("button"))
    const groups = screen.getAllByTestId("chat-source-group")
    expect(groups[1]).toHaveTextContent("… and 12 more")
    expect(groups[1].lastElementChild!.textContent).toBe("… and 12 more")
    expect(groups[0]).not.toHaveTextContent("more")
  })

  it("opens with the keyboard and shows the focus", async () => {
    render(<SourcesList sources={sources} />)
    await userEvent.tab()
    const button = screen.getByRole("button")
    expect(document.activeElement).toBe(button)
    expect(button.className).toMatch(/focus-visible:/)
    await userEvent.keyboard("{Enter}")
    expect(screen.getAllByTestId("chat-source-group")).toHaveLength(5)
  })

  it("shows markup in a source's title, its reference, a group's name and the label as text (SC-005)", async () => {
    const planted = chatHostile.entries[1].sources as SourcesPart
    const { container, unmount } = render(<SourcesList sources={planted} />)
    await userEvent.click(screen.getByRole("button"))
    expect(screen.getByText(`hs:9503.00 — ${HOSTILE}`)).toBeInTheDocument()
    expect(container.querySelector("img, script, a, strong, em")).toBeNull()
    unmount()
    const all = render(<SourcesList sources={{ label: HOSTILE, groups: [{ name: HOSTILE, items: [{ id: HOSTILE, title: HOSTILE }], more: HOSTILE }] }} />)
    await userEvent.click(screen.getByRole("button"))
    expect(all.container.textContent?.split(HOSTILE)).toHaveLength(6)
    expect(all.container.querySelector("img, script, a, strong, em")).toBeNull()
  })
})
