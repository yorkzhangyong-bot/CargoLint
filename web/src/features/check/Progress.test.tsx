// The progress row and the queue (tasks T040; contracts/ui.md §3.2): the job's label with its finished steps from the
// plain fields, never the Markdown step lines; the status line while no job runs; the waiting entries with their texts;
// a check that waits for another session's check with its job's label; a failed job's error until dismissed.
import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { shell } from "@/api/queries"
import type { LinesView, SessionView } from "@/api/types"
import linesSample from "@/test/fixtures/lines.sample.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionQueued from "@/test/fixtures/session.queued.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { Progress } from "./Progress"

export const FEATURE = "039"

const running = sessionRunning as SessionView
const lines = linesSample as LinesView

describe("the progress row (FR-012)", () => {
  it("shows the job's label and one row per finished step, with nothing of the step lines' Markdown", () => {
    const steps = [...running.job!.steps, { tool: "classify_cn8", summary: "1 CN-8 written", elapsed_s: 0.25, ok: false, run_by: "app" }]
    renderWithApi(<Progress session={{ ...running, job: { ...running.job!, steps } }} lines={lines} />)
    const progress = screen.getByTestId("progress")
    expect(progress).toHaveTextContent(running.job!.label)
    const rows = screen.getAllByTestId("progress-step")
    expect(rows.map((r) => r.textContent)).toEqual([
      "✓ check_description 1 line checked: 1 clear, 0 flagged · 0.3 s",
      "✓ classify_hs6 1 line classified: top candidate 6912.00 · 0.3 s",
      "✗ classify_cn8 (app) 1 CN-8 written · 0.3 s",
    ])
    expect(progress).not.toHaveTextContent("*")
    expect(progress).toHaveTextContent("Duty and measures for origin CN · China")
    expect(screen.queryByTestId("status-line")).toBeNull()
  })

  it("shows the status line in the label's place while no job runs, and no step", () => {
    renderWithApi(<Progress session={sessionChecked as SessionView} lines={lines} />)
    expect(screen.getByTestId("status-line")).toHaveTextContent(lines.status_line)
    expect(screen.getByTestId("status-row")).toHaveTextContent(`${lines.status_line}·Duty and measures for origin CN · China`)
    expect(screen.queryByTestId("progress")).toBeNull()
    expect(screen.queryAllByTestId("progress-step")).toEqual([])
  })
})

describe("the queue (FR-012)", () => {
  it("lists a typed check and a re-check with its non-empty parts, not the steps after a decision", () => {
    renderWithApi(<Progress session={sessionQueued as SessionView} lines={lines} />)
    const entries = screen.getAllByTestId("queue-entry")
    expect(entries.map((e) => e.textContent)).toEqual([
      "Re-check line 2: Brake pads for bicycles, steelWaits for the running check",
      "Wooden chopsticksWaits for the running check",
    ])
  })

  it("lists a check that waits for another session's check with its job's label", async () => {
    const waiting = { ...(sessionChecked as SessionView), job: null,
      queue: [{ job_id: "j1", kind: "check", line_no: null, texts: null }] }
    const label = "Queued: check, waiting for another session's check"
    renderWithApi(<Progress session={waiting} lines={lines} />, { "GET /api/session/jobs/j1": json({ job_id: "j1", label }) })
    const entry = await screen.findByTestId("queue-entry")
    expect(await within(entry).findAllByText(label)).not.toHaveLength(0)
  })

  it("shows a failed job's error until it is dismissed", async () => {
    renderWithApi(<Progress session={sessionChecked as SessionView} lines={lines} />)
    act(() => shell.addJobError("The check did not finish: the model did not answer (TimeoutError: timed out)"))
    const box = await screen.findByTestId("job-error")
    expect(box).toHaveTextContent("The check did not finish: the model did not answer (TimeoutError: timed out)")
    await userEvent.click(within(box).getByRole("button", { name: "Dismiss" }))
    expect(screen.queryByTestId("job-error")).toBeNull()
  })
})
