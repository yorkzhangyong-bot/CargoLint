// The progress at the end of the conversation (feature 040, tasks T026; contracts/ui.md §2; spec FR-014, SC-006): an
// agent's bubble with a pulsing dot and the API's label, the steps finished so far as feature 039's progress row draws
// them ("✓" or "✗", the tool, " (app)", the summary, the seconds with one decimal), and for a check the bar of
// `classified` with the API's text. Every text is the answer's.
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { ChatProgress as Progress } from "@/api/types"
import chatCheckRunning from "@/test/fixtures/chat/chat.check-running.json"
import chatQueued from "@/test/fixtures/chat/chat.queued.json"
import chatRunning from "@/test/fixtures/chat/chat.running.json"

import { ChatProgress } from "./ChatProgress"
import { StepsList } from "./StepsList"

export const FEATURE = "040"

const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"

function draw(progress: Progress) {
  const utils = render(<ChatProgress progress={progress} />)
  return { ...utils, bubble: screen.getByTestId("chat-progress") }
}

describe("the progress bubble (FR-014)", () => {
  it("shows a running question: the pulsing dot, the API's label and the finished steps", () => {
    const progress = chatRunning.progress as Progress
    const { bubble } = draw(progress)
    expect(bubble).toHaveTextContent(progress.label)
    const dot = bubble.querySelector('[aria-hidden="true"]')!
    expect(dot.className).toMatch(/animate-pulse/)
    const steps = within(bubble).getAllByTestId("chat-step")
    expect(steps.map((s) => s.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "✓ check_description 1 line checked: 1 clear, 0 flagged · 0.3 s",
      "✗ classify_hs6 (app) TimeoutError: the model did not answer · 0.3 s",
    ])
    expect(within(bubble).queryByRole("progressbar")).toBeNull()
  })

  it("shows a question that waits for another session's turn with its label alone", () => {
    const progress = chatQueued.progress as Progress
    const { bubble } = draw(progress)
    expect(bubble).toHaveTextContent("Queued: question, waiting for another session's turn")
    expect(within(bubble).queryAllByTestId("chat-step")).toEqual([])
    expect(within(bubble).queryByRole("progressbar")).toBeNull()
  })

  it("shows a running check with the bar of the classified lines and the API's text", () => {
    const progress = chatCheckRunning.progress as Progress
    const { bubble } = draw(progress)
    expect(bubble).toHaveTextContent(progress.label)
    const bar = within(bubble).getByRole("progressbar")
    expect(bar).toHaveAttribute("aria-valuenow", "2")
    expect(bar).toHaveAttribute("aria-valuemax", "3")
    expect(bar).toHaveAccessibleName("2 / 3 lines classified")
    expect(parseFloat((bar.firstElementChild as HTMLElement).style.width)).toBeCloseTo((2 / 3) * 100, 3)
    expect(bubble).toHaveTextContent("2 / 3 lines classified")
  })

  it("draws the bar from the answer's numbers as they come, and an empty one for a count of none", () => {
    const base = chatCheckRunning.progress as Progress
    const { bubble, unmount } = draw({ ...base, classified: { done: 5, of: 3, text: "5 / 3 lines classified" } })
    expect((within(bubble).getByRole("progressbar").firstElementChild as HTMLElement).style.width).toBe("100%")
    expect(bubble).toHaveTextContent("5 / 3 lines classified")
    unmount()
    const none = draw({ ...base, classified: { done: 0, of: 0, text: "0 / 0 lines classified" } })
    expect((within(none.bubble).getByRole("progressbar").firstElementChild as HTMLElement).style.width).toBe("0%")
  })

  it("shows the seconds of a step with one decimal", () => {
    const base = chatRunning.progress as Progress
    const { bubble } = draw({ ...base, steps: [{ ...base.steps[0], elapsed_s: 12 }, { ...base.steps[0], elapsed_s: 0.349 }] })
    const steps = within(bubble).getAllByTestId("chat-step")
    expect(steps[0]).toHaveTextContent("· 12.0 s")
    expect(steps[1]).toHaveTextContent("· 0.3 s")
  })

  it("shows markup in the label and in a step as text (SC-005)", () => {
    const base = chatRunning.progress as Progress
    const { bubble, container } = draw({ ...base, label: HOSTILE,
      steps: [{ tool: HOSTILE, summary: HOSTILE, elapsed_s: 0.3, ok: true, run_by: "agent" }] })
    expect(bubble.textContent?.split(HOSTILE)).toHaveLength(4)
    expect(container.querySelector("img, script, a, strong")).toBeNull()
  })
})

describe("the steps' rows (FR-013)", () => {
  it("draws nothing for no step", () => {
    const { container } = render(<StepsList steps={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("marks a step the app ran, and only that one", () => {
    const base = (chatRunning.progress as Progress).steps
    render(<StepsList steps={[{ ...base[0], run_by: "app" }, { ...base[0], run_by: "agent" }, { ...base[0], run_by: "other" }]} />)
    expect(screen.getAllByTestId("chat-step").map((s) => s.textContent?.includes(" (app)"))).toEqual([true, false, false])
  })
})
