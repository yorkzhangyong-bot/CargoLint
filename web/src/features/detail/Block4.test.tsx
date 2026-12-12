// Block 4, the tariff (tasks T048; contracts/ui.md §4; spec FR-022, FR-023): what the API's plan shows for the line and
// the clerk's pick — the caption; the CN-8 lines with the follow sentence; the CN-8 pick table; the TARIC-10 pick table
// with duty, anti-dumping, the suggestion and the CN-8's precedent; the decided box and the tariff box; "Change the
// code at" with the offered levels only; the requirements, all measures and the two links.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { LineDetail, SessionView } from "@/api/types"
import accepted from "@/test/fixtures/detail.accepted_taric.json"
import acceptedCn8 from "@/test/fixtures/detail.accepted_taric.level-cn8.json"
import cn8Pending from "@/test/fixtures/detail.cn8_pending.json"
import pending from "@/test/fixtures/detail.pending.json"
import ready from "@/test/fixtures/detail.ready.json"
import review from "@/test/fixtures/detail.review.json"
import taricTwo from "@/test/fixtures/detail.taric_two.json"
import taricPicked from "@/test/fixtures/detail.taric_two.picked.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { DetailPanel } from "./DetailPanel"

export const FEATURE = "039"

function renderPanel(detail: LineDetail, table: MockTable = {}) {
  return renderWithApi(<DetailPanel lineNo={detail.line_no} lineCount={30} session={sessionChecked as SessionView} snapshotCaption="" />,
    { [`GET /api/session/lines/${detail.line_no}`]: json(detail), ...table })
}

async function block4() {
  return screen.findByTestId("block-4")
}

describe("the plan's parts (FR-022)", () => {
  it("shows the plan's caption when no code is chosen", async () => {
    renderPanel({ ...(pending as LineDetail), status: { ...pending.status, colour: "orange", badge: "Review" } })
    expect(within(await block4()).getByTestId("tariff-caption")).toHaveTextContent("Choose a candidate, or type the HS-6 code.")
  })

  it("shows the CN-8 lines under a code that is not decided, with the follow sentence", async () => {
    renderPanel(review as LineDetail)
    const block = await block4()
    expect(within(block).getAllByTestId("cn8-line").map((l) => l.textContent)).toEqual(
      review.block4.cn8_lines!.map((l) => `${l.code}${l.label}`))
    expect(within(block).getByTestId("follow")).toHaveTextContent("CN-8 and TARIC-10 follow when you accept this code.")
  })

  it("shows the CN-8 pick table labelled a model estimate, opened on the pre-selection", async () => {
    renderPanel(cn8Pending as LineDetail)
    const block = await block4()
    const table = within(block).getByTestId("cn8-table")
    expect(table).toHaveTextContent("model estimate")
    for (const line of cn8Pending.block4.explain_a!) expect(block).toHaveTextContent(line)
    const rows = within(table).getAllByTestId("cn8-row")
    expect(rows).toHaveLength(cn8Pending.block4.cn8_rows!.length)
    const picked = rows.filter((r) => within(r).getByTestId("pick").textContent === "Picked")
    expect(picked.map((r) => r.getAttribute("data-value"))).toEqual([cn8Pending.block4.preselected_cn8])
    const estimate = cn8Pending.block4.cn8_rows!.find((r) => r.confidence !== null)!
    const row = rows.find((r) => r.getAttribute("data-value") === estimate.value)!
    expect(row).toHaveTextContent(`${estimate.confidence} %`)
    const precedent = estimate.precedent as { reference: string } | null
    expect(row).toHaveTextContent(precedent ? precedent.reference : "no close precedent")
  })

  it("shows the TARIC-10 pick table with duty, anti-dumping, the suggestion and the CN-8's precedent", async () => {
    const t = taricTwo.block4.taric!
    const suggested = { ...(taricTwo as LineDetail), block4: { ...taricTwo.block4,
      cn8_precedent: { reference: "DE-7318-01", member_state: "DE", code: "7318155800", valid_from: "2025-03-01", valid_to: null,
        description: "hexagon bolts", url: "https://ec.europa.eu/x" },
      taric: { ...t, suggestion: { code: "7318155890", confidence: 70 }, suggestion_error: "the model did not answer",
        suggested_caption: "Suggested: a model estimate; it is never written without your confirmation.",
        rows: t.rows.map((r) => ({ ...r, suggested: r.value === "7318155890" })),
      } } }
    renderPanel(suggested)
    const block = await block4()
    const table = within(block).getByTestId("taric-table")
    const rows = within(table).getAllByTestId("taric-row")
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent("Self-locking bolts and nuts")
    expect(rows[0]).toHaveTextContent("3.7 %")
    expect(within(rows[0]).getByTestId("anti-dumping")).toHaveTextContent("22–85 % AD")
    expect(within(rows[0]).getByTestId("anti-dumping").className).toContain("text-danger")
    expect(within(rows[1]).getByTestId("suggested")).toHaveTextContent("suggested · 70 %")
    expect(within(rows[0]).getByTestId("pick")).toHaveTextContent("Picked")
    expect(block).toHaveTextContent("Suggestion unavailable: the model did not answer")
    expect(block).toHaveTextContent("Suggested: a model estimate; it is never written without your confirmation.")
    expect(within(block).getByTestId("precedent")).toHaveTextContent("BTI DE DE-7318-01 · 7318155800")
    for (const line of t.explain_b!) expect(block).toHaveTextContent(line)
  })

  it("asks for the detail of a picked subdivision and shows its measures, requirements and links (FR-023)", async () => {
    const { mock } = renderPanel(taricTwo as LineDetail, {
      [`GET /api/session/lines/${taricTwo.line_no}`]: (r) => json(r.query.picked === "7318155890" ? taricPicked : taricTwo),
    })
    const block = await block4()
    const other = within(block).getAllByTestId("taric-row").find((r) => r.getAttribute("data-value") === "7318155890")!
    await userEvent.click(within(other).getByTestId("pick"))
    await waitFor(() => expect(mock.requests.at(-1)?.query).toEqual({ picked: "7318155890" }))
    await waitFor(() => expect(within(other).getByTestId("pick")).toHaveTextContent("Picked"))
    const t = taricPicked.block4.taric!
    expect(within(block).getByTestId("requirements")).toHaveTextContent(`Requirements: ${t.requirements_text["7318155890"]}`)
    const measures = within(block).getByTestId("measures")
    expect(measures).toHaveTextContent("Duties · 1")
    expect(measures).toHaveTextContent("Trade defence · 1")
    expect(measures).toHaveTextContent("Requirements · 5")
    expect(within(block).getByTestId("eu-taric")).toHaveAttribute("href", t.eu_taric_url["7318155890"])
    expect(within(block).getByTestId("ezt")).toHaveAttribute("href", t.ezt_url)
    expect(block).toHaveTextContent(t.ezt_code!)
  })
})

describe("a decided line (FR-022, FR-023)", () => {
  it("shows the decided box, the tariff box from decided with the duty line, and the offered levels only", async () => {
    const { mock } = renderPanel(accepted as LineDetail, {
      [`GET /api/session/lines/${accepted.line_no}`]: (r) => json(r.query.level === "cn8" ? acceptedCn8 : accepted),
    })
    const block = await block4()
    expect(within(block).getByTestId("decided")).toHaveTextContent(accepted.block4.decided_line!)
    const box = within(block).getByTestId("tariff-box")
    expect(box).toHaveTextContent("CN-8: 7318 15 58 · TARIC: 7318 15 58 10")
    expect(box).toHaveTextContent(accepted.block4.taric!.duty_line!)
    const levels = within(within(block).getByTestId("change-level")).getAllByRole("button")
    expect(levels.map((b) => b.textContent)).toEqual(["CN-8", "TARIC-10"])
    await userEvent.click(levels[0])
    await waitFor(() => expect(mock.requests.at(-1)?.query).toEqual({ level: "cn8" }))
    await waitFor(() => expect(within(block).getByTestId("cn8-table")).toBeInTheDocument())
    expect(block).toHaveTextContent(accepted.block4.change_note!)
  })

  it("shows the note when the code stops at 8 digits and no level the API does not offer", async () => {
    renderPanel(ready as LineDetail)
    const block = await block4()
    expect(within(block).getByTestId("tariff-box")).toHaveTextContent("TARIC not available")
    expect(within(block).queryByTestId("change-level")).toBeNull()
  })
})
