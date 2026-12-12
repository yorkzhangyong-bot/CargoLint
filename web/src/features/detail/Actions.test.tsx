// "Accept" and "Ask shipper" at the panel's foot (tasks T049; contracts/ui.md §4; spec FR-023, FR-025, FR-037): the
// label, the code beside it, the availability and the reason are the API's for the pick; a click sends what the API's
// answer names; a refusal reads "Not confirmed: …", a failed request the front end's sentence by itself; after an
// answer the panel stays and reads the detail again; a covered line has every control disabled.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { LineDetail, SessionView } from "@/api/types"
import accepted from "@/test/fixtures/detail.accepted_taric.json"
import acceptedCn8 from "@/test/fixtures/detail.accepted_taric.level-cn8.json"
import cn8Pending from "@/test/fixtures/detail.cn8_pending.json"
import covered from "@/test/fixtures/detail.covered.json"
import ics2 from "@/test/fixtures/detail.ics2_term.json"
import ready from "@/test/fixtures/detail.ready.json"
import review from "@/test/fixtures/detail.review.json"
import reviewSecond from "@/test/fixtures/detail.review.hs6-second.json"
import taricTwo from "@/test/fixtures/detail.taric_two.json"
import taricTyped from "@/test/fixtures/detail.taric_two.hs6-typed.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { DetailPanel } from "./DetailPanel"

export const FEATURE = "039"

const decision = json({ line_no: 1, level: "hs6", code: "x", action: "decide_hs6", chosen_how: null, job_id: null, job_state: null,
  status: review.status })

function renderPanel(detail: LineDetail, table: MockTable = {}, session = sessionChecked as SessionView) {
  return renderWithApi(<DetailPanel lineNo={detail.line_no} lineCount={30} session={session} snapshotCaption="" />,
    { [`GET /api/session/lines/${detail.line_no}`]: json(detail), ...table })
}

describe("what Accept shows and sends (FR-023)", () => {
  const cases: Array<[string, LineDetail, string, string, unknown]> = [
    ["decide_hs6", review as LineDetail, "Accept 9405 21", "decision", { level: "hs6", code: "9405.21" }],
    ["confirm_cn8", cn8Pending as LineDetail, "Accept 9503 00 95", "decision", { level: "cn8", code: "95030095" }],
    ["confirm_taric10", taricTwo as LineDetail, "Accept 7318 15 58 10", "decision", { level: "taric10", code: "7318155810" }],
    ["accept_ready", ready as LineDetail, "Accept 9617 00 00", "accept", null],
  ]
  for (const [action, detail, label, endpoint, body] of cases) {
    it(`${action}: the label with the code, and the request the action names`, async () => {
      const { mock } = renderPanel(detail, {
        [`POST /api/session/lines/${detail.line_no}/decision`]: decision,
        [`POST /api/session/lines/${detail.line_no}/accept`]: json({ confirmed: 1, action, job_id: null, job_state: null, status: detail.status }),
      })
      const accept = await screen.findByTestId("accept")
      expect(accept).toHaveTextContent(label)
      expect(accept).toBeEnabled()
      await userEvent.click(accept)
      await waitFor(() => expect(mock.calls(`POST /api/session/lines/${detail.line_no}/${endpoint}`)).toHaveLength(1))
      expect(mock.calls(`POST /api/session/lines/${detail.line_no}/${endpoint}`)[0].body).toEqual(body)
      await waitFor(() => expect(mock.calls(`GET /api/session/lines/${detail.line_no}`).length).toBeGreaterThanOrEqual(2))
      expect(screen.getByTestId("detail-panel")).toBeInTheDocument()
    })
  }

  it("is disabled with the API's reasons on a locked line, and with the name of an action it does not know", async () => {
    const { unmount } = renderPanel(ics2 as LineDetail)
    const accept = await screen.findByTestId("accept")
    expect(accept).toBeDisabled()
    expect(screen.getByTestId("ask-shipper")).toBeDisabled()
    const reasons = screen.getByTestId("action-reason")
    expect(reasons).toHaveTextContent(ics2.actions.accept_reason!)
    expect(reasons).toHaveTextContent(ics2.actions.ask_reason!)
    unmount()
    renderPanel({ ...(review as LineDetail), actions: { ...review.actions, accept_action: "frobnicate" } })
    expect(await screen.findByTestId("accept")).toBeDisabled()
    expect(screen.getByTestId("action-reason")).toHaveTextContent("frobnicate")
  })

  it("sends what the HS-6 field holds when Accept is pressed right after typing, never the previous pick", async () => {
    const { mock } = renderPanel(review as LineDetail, { [`POST /api/session/lines/${review.line_no}/decision`]: decision })
    await userEvent.click(within((await screen.findAllByTestId("candidate"))[1]).getByRole("radio"))
    await waitFor(() => expect(screen.getByTestId("accept")).toHaveTextContent("Accept 8543 70"))
    await userEvent.type(within(screen.getByTestId("other-code")).getByRole("textbox"), "8452.90")
    expect(screen.getByTestId("ask-shipper")).toBeDisabled()
    await userEvent.click(screen.getByTestId("accept"))                       // at once: the answer is for 8543.70
    await waitFor(() => expect(screen.getByTestId("accept")).toHaveTextContent("Accept 8452 90"))
    await waitFor(() => expect(screen.getByTestId("accept")).toBeEnabled())
    expect(mock.calls(`POST /api/session/lines/${review.line_no}/decision`)).toEqual([])
    await userEvent.click(screen.getByTestId("accept"))
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${review.line_no}/decision`)).toHaveLength(1))
    expect(mock.calls(`POST /api/session/lines/${review.line_no}/decision`)[0].body).toEqual({ level: "hs6", code: "8452.90" })
  })

  it("keeps Accept and Ask shipper unavailable while the answer shown is still the one for the previous pick", async () => {
    let release: () => void = () => {}
    const { mock } = renderPanel(review as LineDetail, {
      [`GET /api/session/lines/${review.line_no}`]: (r) => (r.query.hs6 === "8543.70"
        ? new Promise((done) => { release = () => done(json(reviewSecond)) }) : json(review)),
      [`POST /api/session/lines/${review.line_no}/decision`]: decision,
    })
    expect(await screen.findByTestId("accept")).toBeEnabled()
    await userEvent.click(within(screen.getAllByTestId("candidate")[1]).getByRole("radio"))
    await waitFor(() => expect(mock.calls(`GET /api/session/lines/${review.line_no}`)).toHaveLength(2))
    expect(screen.getByTestId("accept")).toBeDisabled()                       // the answer shown is for 9405.21
    expect(screen.getByTestId("ask-shipper")).toBeDisabled()
    await userEvent.click(screen.getByTestId("accept"))
    expect(mock.calls(`POST /api/session/lines/${review.line_no}/decision`)).toEqual([])
    release()
    await waitFor(() => expect(screen.getByTestId("accept")).toBeEnabled())
    expect(screen.getByTestId("accept")).toHaveTextContent("Accept 8543 70")
  })

  it("shows a refusal as 'Not confirmed: …' and a failed request's sentence by itself", async () => {
    const { mock } = renderPanel(review as LineDetail, {
      [`POST /api/session/lines/${review.line_no}/decision`]: json({ detail: "'8452' is not an HS-6 code; type it as 8452.90" }, 409),
    })
    await userEvent.click(await screen.findByTestId("accept"))
    expect(await screen.findByTestId("not-confirmed")).toHaveTextContent("Not confirmed: '8452' is not an HS-6 code; type it as 8452.90")
    mock.set(`POST /api/session/lines/${review.line_no}/decision`, { status: 500, text: "Internal Server Error" })
    await userEvent.click(screen.getByTestId("accept"))
    await waitFor(() => expect(screen.getByTestId("not-confirmed")).toHaveTextContent(
      "The request failed: the API answered 500. Its terminal shows the error."))
    expect(screen.getByTestId("not-confirmed")).not.toHaveTextContent("Not confirmed:")
  })
})

describe("what Ask shipper sends (FR-023)", () => {
  it("sends level hs6 when the answer names decide_hs6, as on a line at the TARIC-10 pick with another HS-6 typed", async () => {
    const asked = json({ line_no: taricTwo.line_no, route: "ask_shipper", question: "q", status: taricTwo.status })
    const { mock } = renderPanel(taricTwo as LineDetail, {
      [`GET /api/session/lines/${taricTwo.line_no}`]: (r) => json(r.query.hs6 === "8714.91" ? taricTyped : taricTwo),
      [`POST /api/session/lines/${taricTwo.line_no}/ask-shipper`]: asked,
    })
    const other = await screen.findByTestId("other-code")
    await userEvent.click(within(other).getByRole("radio"))
    await userEvent.type(within(other).getByRole("textbox"), "8714.91")
    await waitFor(() => expect(screen.getByTestId("accept")).toHaveTextContent("Accept 8714 91"))
    await userEvent.click(screen.getByTestId("ask-shipper"))
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${taricTwo.line_no}/ask-shipper`)).toHaveLength(1))
    expect(mock.calls(`POST /api/session/lines/${taricTwo.line_no}/ask-shipper`)[0].body).toEqual({ level: "hs6" })
  })

  it("sends the open level of 'Change the code at', and no level otherwise", async () => {
    const asked = json({ line_no: accepted.line_no, route: "ask_shipper", question: "q", status: accepted.status })
    const { mock } = renderPanel(accepted as LineDetail, {
      [`GET /api/session/lines/${accepted.line_no}`]: (r) => json(r.query.level === "cn8" ? acceptedCn8 : accepted),
      [`POST /api/session/lines/${accepted.line_no}/ask-shipper`]: asked,
    })
    await userEvent.click(await screen.findByTestId("ask-shipper"))
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${accepted.line_no}/ask-shipper`)).toHaveLength(1))
    await userEvent.click(within(screen.getByTestId("change-level")).getByRole("button", { name: "CN-8" }))
    await waitFor(() => expect(screen.getByTestId("cn8-table")).toBeInTheDocument())
    await userEvent.click(screen.getByTestId("ask-shipper"))
    await waitFor(() => expect(mock.calls(`POST /api/session/lines/${accepted.line_no}/ask-shipper`)).toHaveLength(2))
    expect(mock.calls(`POST /api/session/lines/${accepted.line_no}/ask-shipper`).map((r) => r.body)).toEqual([{}, { level: "cn8" }])
  })
})

describe("a line a job covers (FR-025)", () => {
  it("has every control of the panel disabled with the API's reason", async () => {
    renderPanel(covered as LineDetail, {}, sessionRunning as SessionView)
    const accept = await screen.findByTestId("accept")
    expect(accept).toBeDisabled()
    expect(screen.getByTestId("ask-shipper")).toBeDisabled()
    expect(screen.getByTestId("action-reason")).toHaveTextContent("a job is running on this line")
    for (const radio of within(screen.getByTestId("block-2")).getAllByRole("radio")) expect(radio).toBeDisabled()
  })
})
