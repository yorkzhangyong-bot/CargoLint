// The API's texts in segments (feature 040, tasks T026; contracts/ui.md §2; spec FR-013, SC-005): "strong" is drawn
// bold and "em" italic by the front end's own markup; every other style, and every text, shows as text.
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { Segment } from "@/api/types"
import chatEmpty from "@/test/fixtures/chat/chat.empty.json"
import chatTerms from "@/test/fixtures/chat/chat.terms.json"

import { Segments } from "./Segments"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"

function draw(segments: Segment[]) {
  return render(<p data-testid="text"><Segments segments={segments} /></p>)
}

describe("segments (FR-013)", () => {
  it("draws the welcome's three route words bold and the rest as text", () => {
    draw(chatEmpty.welcome.segments)
    const text = screen.getByTestId("text")
    expect(text.textContent).toBe(chatEmpty.welcome.segments.map((s) => s.text).join(""))
    expect([...text.querySelectorAll("strong")].map((s) => s.textContent)).toEqual(["auto-accept", "human review", "ask the shipper"])
    expect(text.querySelector("em")).toBeNull()
  })

  it("draws the statement's Can: and Cannot: bold and keeps its line break", () => {
    draw(chatEmpty.statement.segments)
    const text = screen.getByTestId("text")
    expect([...text.querySelectorAll("strong")].map((s) => s.textContent)).toEqual(["Can:", "Cannot:"])
    expect(text.textContent).toContain(".\n\nCannot:")
  })

  it("draws the terms answer's two flags italic", () => {
    const terms = chatTerms.entries[1].terms!
    draw(terms.segments)
    const text = screen.getByTestId("text")
    expect([...text.querySelectorAll("em")].map((s) => s.textContent)).toEqual(["Vague", "Stop-word"])
    expect(text.textContent).toBe(terms.segments.map((s) => s.text).join(""))
  })

  it("shows a style it does not know as plain text, and markup in any segment as text (SC-005)", () => {
    const { container } = draw([
      { style: "", text: HOSTILE }, { style: "strong", text: HOSTILE }, { style: "em", text: HOSTILE },
      { style: "h1", text: "a heading" }, { style: "script", text: "alert(1)" },
    ])
    expect(screen.getByTestId("text").textContent).toBe(`${HOSTILE}${HOSTILE}${HOSTILE}a headingalert(1)`)
    expect(container.querySelector("img, script, a, h1")).toBeNull()
    expect([...container.querySelectorAll("strong")].map((s) => s.textContent)).toEqual([HOSTILE])
    expect([...container.querySelectorAll("em")].map((s) => s.textContent)).toEqual([HOSTILE])
  })
})
