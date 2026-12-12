// Block 2, the HS-6 candidates (tasks T047; contracts/ui.md §4; spec FR-020, FR-023): one choice over the API's
// candidates with code, label, confidence and "history only", opened on the API's pre-selection or on "Other HS-6 code"
// with the held code; "Why (AI)" with the selected candidate's reasoning; the estimate caption; a selection or a typed
// code asks the API for the detail of that pick and shows its answer.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { LineDetail, SessionView } from "@/api/types"
import review from "@/test/fixtures/detail.review.json"
import reviewSecond from "@/test/fixtures/detail.review.hs6-second.json"
import reviewTyped from "@/test/fixtures/detail.review.hs6-typed.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { DetailPanel } from "./DetailPanel"

export const FEATURE = "039"

const n = review.line_no

function renderPanel(table: MockTable) {
  return renderWithApi(<DetailPanel lineNo={n} lineCount={12} session={sessionChecked as SessionView} snapshotCaption="" />, table)
}

function picks() {
  return {
    [`GET /api/session/lines/${n}`]: (r: { query: Record<string, string> }) =>
      json(r.query.hs6 === "8543.70" ? reviewSecond : r.query.hs6 === "7318.16" ? reviewTyped : review),
  }
}

describe("the candidates (FR-020)", () => {
  it("lists the API's candidates as one choice, opened on the pre-selection, with the reasoning and the caption", async () => {
    renderPanel(picks())
    const block = await screen.findByTestId("block-2")
    const candidates = within(block).getAllByTestId("candidate")
    expect(candidates).toHaveLength(3)
    review.block2.candidates.forEach((c, i) => {
      expect(candidates[i]).toHaveTextContent(c.code)
      expect(candidates[i]).toHaveTextContent(`${c.confidence} %`)
      expect(candidates[i]).toHaveTextContent(c.label)
      expect(candidates[i].textContent?.includes("history only")).toBe(c.history_only)
    })
    expect(within(candidates[0]).getByRole("radio")).toBeChecked()
    expect(within(block).getByTestId("why")).toHaveTextContent(review.block2.candidates[0].reasoning_text!)
    expect(block).toHaveTextContent(review.block2.estimate_caption)
  })

  it("opens on 'Other HS-6 code' holding the typed code when the API pre-selects it", async () => {
    const held = { ...(review as LineDetail), block2: { ...review.block2, preselected: null, held_code: "8518.30", other_preselected: true } }
    renderPanel({ [`GET /api/session/lines/${n}`]: json(held) })
    const other = await screen.findByTestId("other-code")
    expect(within(other).getByRole("radio")).toBeChecked()
    expect(within(other).getByRole("textbox")).toHaveValue("8518.30")
  })

  it("asks for the detail of a selected candidate or a typed code and shows that answer (FR-023)", async () => {
    const { mock } = renderPanel(picks())
    const block = await screen.findByTestId("block-2")
    await userEvent.click(within(within(block).getAllByTestId("candidate")[1]).getByRole("radio"))
    await waitFor(() => expect(mock.requests.at(-1)?.query).toEqual({ hs6: "8543.70" }))
    await waitFor(() => expect(screen.getByTestId("block-4")).toHaveTextContent(reviewSecond.block4.cn8_lines![0].code))
    expect(within(block).getByTestId("why")).toHaveTextContent(reviewSecond.block2.candidates[1].reasoning_text!)
    const other = within(block).getByTestId("other-code")
    await userEvent.click(within(other).getByRole("radio"))
    await userEvent.type(within(other).getByRole("textbox"), "7318.16")
    await waitFor(() => expect(mock.requests.at(-1)?.query).toEqual({ hs6: "7318.16" }))
    await waitFor(() => expect(screen.getByTestId("block-4")).toHaveTextContent("No CN-8 line under 7318.16."))
  })
})
