// Updating a line in block 1 (tasks T061; contracts/ui.md §4; spec FR-019, FR-025, FR-026, FR-037): the description field
// with "Re-check this line", the reply box on a line that asks the shipper with "Apply reply and re-check", the API's
// refusals under them, the reply disabled with "Wait for the running check" while the slot is taken on a line no job
// covers, and every update control disabled with the API's reason on a covered line.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { LineDetail, SessionView } from "@/api/types"
import covered from "@/test/fixtures/detail.covered.json"
import ics2 from "@/test/fixtures/detail.ics2_term.json"
import review from "@/test/fixtures/detail.review.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionQueued from "@/test/fixtures/session.queued.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { DetailPanel } from "./DetailPanel"

export const FEATURE = "039"

const started = (n: number) => json({ job_id: "j2", state: "running", line_no: n }, 202)

function renderPanel(detail: LineDetail, table: MockTable = {}, session = sessionChecked as SessionView) {
  return renderWithApi(<DetailPanel lineNo={detail.line_no} lineCount={30} session={session} snapshotCaption="" />,
    { [`GET /api/session/lines/${detail.line_no}`]: json(detail), ...table })
}

describe("the description field (FR-019, FR-026)", () => {
  it("holds the current description, sends it with 'Re-check this line', and shows a refusal under the field", async () => {
    const n = review.line_no
    const { mock } = renderPanel(review as LineDetail, { [`POST /api/session/lines/${n}/recheck`]: started(n) })
    const field = await screen.findByTestId("edit-description")
    expect(field).toHaveValue(review.block1.description)
    expect(screen.getByTestId("block-1")).toHaveTextContent("runs the model again")
    await userEvent.clear(field)
    await userEvent.type(field, "LED desk lamp, aluminium, USB powered")
    await userEvent.click(screen.getByTestId("recheck"))
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${n}/recheck`)).toHaveLength(1))
    expect(mock.calls(`POST /api/session/lines/${n}/recheck`)[0].body).toEqual({ description: "LED desk lamp, aluminium, USB powered" })
    for (const [status, detail] of [[400, "Write the goods description first."], [409, "a job is running on this line"]] as const) {
      mock.set(`POST /api/session/lines/${n}/recheck`, json({ detail }, status))
      await userEvent.click(screen.getByTestId("recheck"))
      await waitFor(() => expect(screen.getByTestId("recheck-error")).toHaveTextContent(detail))
    }
  })
})

describe("the reply box (FR-019, FR-026)", () => {
  it("shows only on a line that asks the shipper and sends the reply; the API's refusals show under it", async () => {
    const { unmount } = renderPanel(review as LineDetail)
    await screen.findByTestId("edit-description")
    expect(screen.queryByTestId("reply-box")).toBeNull()
    unmount()
    const n = ics2.line_no
    const { mock } = renderPanel(ics2 as LineDetail, { [`POST /api/session/lines/${n}/reply`]: started(n) })
    const box = await screen.findByTestId("reply-box")
    expect(box).toHaveAttribute("placeholder", "Paste the shipper's answer, e.g. 金属加工用，矿物油含量约80%")
    await userEvent.type(box, "Steel brake pads for bicycles")
    await userEvent.click(screen.getByTestId("apply-reply"))
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${n}/reply`)).toHaveLength(1))
    expect(mock.calls(`POST /api/session/lines/${n}/reply`)[0].body).toEqual({ text: "Steel brake pads for bicycles" })
    for (const detail of ["write the shipper's reply", "a reply is at most 1500 characters"]) {
      mock.set(`POST /api/session/lines/${n}/reply`, json({ detail }, 400))
      await userEvent.click(screen.getByTestId("apply-reply"))
      await waitFor(() => expect(screen.getByTestId("reply-error")).toHaveTextContent(detail))
    }
  })

  it("is disabled with 'Wait for the running check' while the slot is taken on a line no job covers", async () => {
    for (const session of [sessionRunning, sessionQueued] as SessionView[]) {
      const { mock, unmount } = renderPanel(ics2 as LineDetail, {}, session)
      const apply = await screen.findByTestId("apply-reply")
      expect(apply).toBeDisabled()
      expect(screen.getByTestId("reply-reason")).toHaveTextContent("Wait for the running check")
      expect(mock.requests.filter((r) => r.method === "POST")).toEqual([])
      unmount()
    }
  })
})

describe("a line a job covers (FR-025)", () => {
  it("has the field, the reply and the deletion disabled with the API's reason", async () => {
    renderPanel(covered as LineDetail, {}, sessionRunning as SessionView)
    expect(await screen.findByTestId("recheck")).toBeDisabled()
    expect(screen.getByTestId("edit-description")).toBeDisabled()
    expect(screen.getByTestId("apply-reply")).toBeDisabled()
    expect(screen.getByTestId("reply-box")).toBeDisabled()
    expect(screen.getByTestId("delete-line")).toBeDisabled()
    expect(screen.getByTestId("reply-reason")).toHaveTextContent("a job is running on this line")
    expect(within(screen.getByTestId("detail-panel")).getByTestId("action-reason")).toHaveTextContent("a job is running on this line")
  })
})
