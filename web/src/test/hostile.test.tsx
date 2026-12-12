// Untrusted text as text (tasks T056; spec FR-036, SC-006): descriptions, a file name, a reply's fields, a need, a status
// text, reasons, a question, an email, a refusal's detail, a job's error, a step's summary and a queue text holding
// markup, a script and Markdown show as that text in the table, the tooltip, the panel, the progress row, the queue,
// the confirm, the email card, the boxes and the Admin screen's data and evaluation; no element is created from them,
// and an address from an answer becomes a link only when it is a web address.
import { QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { createQueryClient, shell } from "@/api/queries"
import type { LineDetail, LinesView, SessionView } from "@/api/types"
import { Data } from "@/features/admin/Data"
import { Quality } from "@/features/admin/Quality"
import { EmailCard } from "@/features/check/EmailCard"
import { InputCard } from "@/features/check/InputCard"
import { LineTable } from "@/features/check/LineTable"
import { PageHead } from "@/features/check/PageHead"
import { Progress } from "@/features/check/Progress"
import { ReplaceConfirm } from "@/features/check/ReplaceConfirm"
import { DetailPanel } from "@/features/detail/DetailPanel"
import ics2 from "@/test/fixtures/detail.ics2_term.json"
import taricTwo from "@/test/fixtures/detail.taric_two.json"
import dataView from "@/test/fixtures/data.json"
import emailEn from "@/test/fixtures/email.en.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import origins from "@/test/fixtures/origins.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionQueued from "@/test/fixtures/session.queued.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

export const FEATURE = "039"

const IMG = "<img src=x onerror=alert(1)>"
const SCRIPT = "<script>alert(1)</script>"
const MARKDOWN = "**bold** [click](javascript:alert(1))"
const HOSTILE = `${IMG} ${SCRIPT} ${MARKDOWN}`

function noElementFromText(container: HTMLElement) {
  expect(container.querySelector("img, script, strong")).toBeNull()
  expect(container.querySelector('a[href^="javascript"]')).toBeNull()
}

const lines = linesSample as LinesView
const checked = sessionChecked as SessionView

describe("hostile text in the table and the page head (FR-036, SC-006)", () => {
  it("shows a description, a need, a status text, a code note and a file name as text", () => {
    const rows = lines.lines.map((r, i) => (i === 0 ? { ...r, filed: HOSTILE, need: HOSTILE, status_text: HOSTILE, code_note: HOSTILE } : r))
    const { container } = render(<LineTable rows={rows} origin="CN" openLine={null} onOpen={() => {}} />)
    const first = screen.getAllByTestId("line-row")[0]
    expect(first.textContent?.split(HOSTILE).length).toBe(4)
    expect(first.querySelector('[data-testid="status-chip"]')).toHaveAttribute("title", HOSTILE)
    noElementFromText(container)
    const shipment = { ...checked.shipment!, file_name: HOSTILE }
    const head = renderWithApi(<PageHead session={{ ...checked, shipment }} lines={lines} />)
    expect(screen.getByTestId("page-lead")).toHaveTextContent(HOSTILE)
    noElementFromText(head.container)
  })
})

describe("hostile text in the panel (FR-036, SC-006)", () => {
  it("shows the description, the status, the reply's fields, the reasons, the question and the model's texts as text", async () => {
    const hostile = { ...(ics2 as LineDetail),
      status: { ...ics2.status, status_text: HOSTILE },
      top: { contradiction_note: HOSTILE, extracted: { material: HOSTILE, part_name: "", use: "" } },
      block1: { ...ics2.block1, original: HOSTILE, description: HOSTILE, reason_line: HOSTILE, question: HOSTILE, stop_word_check: HOSTILE,
        reason_is_stop_word: false },
      block2: { ...ics2.block2, candidates: ics2.block2.candidates.map((c) => ({ ...c, label: HOSTILE, reasoning_text: HOSTILE })) },
      block3: { ...ics2.block3, captions: [HOSTILE], explanation: HOSTILE },
      actions: { ...ics2.actions, accept_reason: HOSTILE, ask_reason: HOSTILE } }
    const { container } = renderWithApi(<DetailPanel lineNo={hostile.line_no} lineCount={12} session={checked} snapshotCaption={HOSTILE} />,
      { [`GET /api/session/lines/${hostile.line_no}`]: json(hostile) })
    await screen.findByTestId("detail-head")
    for (const id of ["detail-status", "contradiction", "reply-fields", "question", "action-reason"]) {
      expect(screen.getByTestId(id)).toHaveTextContent(HOSTILE)
    }
    expect(screen.getByTestId("block-1").textContent).toContain(HOSTILE)
    expect(screen.getByTestId("block-3").textContent).toContain(HOSTILE)
    noElementFromText(container)
  })
})

describe("hostile links in the panel (FR-036, SC-006)", () => {
  it("shows the ruling's, the EU TARIC and the EZT-online link only for a web address", async () => {
    const bad = "javascript:window.__pwned=1"
    const t = taricTwo as LineDetail
    const taric = t.block4.taric!
    const hostile = { ...t,
      block2: { ...t.block2, candidates: t.block2.candidates.map((c) => ({ ...c, precedent: c.precedent && { ...c.precedent, url: bad } })) },
      block4: { ...t.block4, taric: { ...taric, eu_taric_url: Object.fromEntries(Object.keys(taric.eu_taric_url).map((k) => [k, bad])),
        ezt_url: bad } } }
    const { container } = renderWithApi(<DetailPanel lineNo={t.line_no} lineCount={12} session={checked} snapshotCaption="" />,
      { [`GET /api/session/lines/${t.line_no}`]: json(hostile) })
    expect((await screen.findAllByTestId("precedent")).length).toBeGreaterThan(0)
    expect(screen.getByTestId("measures")).toBeInTheDocument()
    noElementFromText(container)
    expect([...container.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => !h!.startsWith("#")))
      .toEqual([])
  })
})

describe("hostile text in the progress row, the queue, the boxes, the confirm and the email (FR-036, SC-006)", () => {
  it("shows a job's label, a step's summary, a queue text and a job's error as text", async () => {
    const running = sessionRunning as SessionView
    const job = { ...running.job!, label: HOSTILE, steps: running.job!.steps.map((s) => ({ ...s, summary: HOSTILE })) }
    const { container, unmount } = renderWithApi(<Progress session={{ ...running, job }} lines={lines} />)
    expect(screen.getByTestId("progress").textContent).toContain(HOSTILE)
    for (const step of screen.getAllByTestId("progress-step")) expect(step.textContent).toContain(HOSTILE)
    noElementFromText(container)
    unmount()
    const queued = sessionQueued as SessionView
    const queue = queued.queue.map((e) => (e.texts ? { ...e, texts: e.texts.map((t) => (t ? HOSTILE : t)) } : e))
    const second = renderWithApi(<Progress session={{ ...queued, queue }} lines={lines} />)
    for (const entry of screen.getAllByTestId("queue-entry")) expect(entry.textContent).toContain(HOSTILE)
    act(() => shell.addJobError(HOSTILE))
    expect(await screen.findByTestId("job-error")).toHaveTextContent(HOSTILE)
    noElementFromText(second.container)
  })

  it("shows a refusal's detail under the box and a replace question in the confirm as text", async () => {
    const { container } = renderWithApi(<InputCard session={checked} snapshotCaption="" />, {
      "GET /api/origins": json(origins),
      "POST /api/session/checks/text": json({ detail: HOSTILE }, 400),
    })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    await userEvent.click(screen.getByTestId("check-lines"))
    expect(await screen.findByTestId("goods-error")).toHaveTextContent(HOSTILE)
    noElementFromText(container)
    const counts = { lines: 1, accepted: 0, ready_to_accept: 0, needs_action: 1, csv: "/session/export.csv" }
    const confirm = render(
      <QueryClientProvider client={createQueryClient()}>
        <ReplaceConfirm question={HOSTILE} counts={counts} onCancel={() => {}} onReplace={() => {}} />
      </QueryClientProvider>,
    )
    expect(screen.getByTestId("replace-confirm")).toHaveTextContent(HOSTILE)
    noElementFromText(confirm.container)
  })

  it("shows the email draft as text", async () => {
    const { container } = renderWithApi(<EmailCard lines={lines} />, {
      "GET /api/session/email": json({ ...emailEn, text: HOSTILE, body: HOSTILE }),
    })
    await waitFor(() => expect(screen.getByTestId("email-text")).toHaveTextContent(HOSTILE))
    noElementFromText(container)
  })
})

describe("hostile text on the Admin screen (FR-036, SC-006)", () => {
  it("shows the data statements, a release's failure, the evaluation rows, the captions and the history as text", async () => {
    const data = { ...dataView, rulings: HOSTILE, taric: HOSTILE, releases: HOSTILE, model: HOSTILE, knowledge_base: HOSTILE,
      freshness_warning: HOSTILE, fetch_failures: { taric: HOSTILE } }
    const first = renderWithApi(<Data />, { "GET /api/admin/data": json(data) })
    await waitFor(() => expect(screen.getAllByTestId("data-card")).toHaveLength(5))
    for (const card of screen.getAllByTestId("data-card")) expect(card.textContent).toContain(HOSTILE)
    expect(screen.getByTestId("data-warning")).toHaveTextContent(HOSTILE)
    expect(screen.getByTestId("data-failure")).toHaveTextContent(HOSTILE)
    noElementFromText(first.container)
    first.unmount()
    const quality = { rows: [{ [HOSTILE]: HOSTILE }], captions: [HOSTILE], empty: null, history: HOSTILE }
    const second = renderWithApi(<Quality />, { "GET /api/admin/quality": json(quality), "GET /api/session": json(checked) })
    const table = await screen.findByTestId("quality-table")
    expect(table.textContent?.split(HOSTILE).length).toBe(3)                  // the column's name and its value
    expect(second.container.textContent?.split(HOSTILE).length).toBe(5)       // and the caption and the history
    noElementFromText(second.container)
  })
})
