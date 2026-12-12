// The email to the shipper (tasks T064; contracts/ui.md §3.2; spec FR-027, FR-039): shown while a line asks the shipper,
// with the count of the draft's questions, the API's draft with its line breaks, the switch to 中文 and "Copy email".
import { QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { LinesView } from "@/api/types"
import { TooltipProvider } from "@/components/ui/tooltip"
import emailEn from "@/test/fixtures/email.en.json"
import emailZh from "@/test/fixtures/email.zh.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { EmailCard } from "./EmailCard"

export const FEATURE = "039"

const lines = linesSample as LinesView

describe("the email card (FR-027)", () => {
  it("shows the count, the English draft with its line breaks, the Chinese one after the switch, and copies it", async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    const { mock } = renderWithApi(<EmailCard lines={lines} />, {
      "GET /api/session/email": (r) => json(r.query.lang === "zh" ? emailZh : emailEn),
    })
    const card = await screen.findByTestId("email-card")
    expect(card).toHaveTextContent("Email to the shipper")
    await waitFor(() => expect(screen.getByTestId("email-text").textContent).toBe(emailEn.text))
    expect(emailEn.text).toContain("\n")
    expect(card).toHaveTextContent(`${emailEn.line_nos.length} questions ready for the shipper`)
    await userEvent.click(screen.getByRole("button", { name: "中文" }))
    await waitFor(() => expect(screen.getByTestId("email-text").textContent).toBe(emailZh.text))
    expect(mock.requests.map((r) => r.query.lang).filter(Boolean)).toEqual(["en", "zh"])
    await userEvent.click(screen.getByTestId("email-copy"))
    expect(writeText).toHaveBeenCalledWith(emailZh.text)
  })

  it("shows no draft of the other language while the switched one loads, and cannot copy it meanwhile", async () => {
    renderWithApi(<EmailCard lines={lines} />, {
      "GET /api/session/email": (r) => (r.query.lang === "zh" ? new Promise<never>(() => {}) : json(emailEn)),
    })
    await waitFor(() => expect(screen.getByTestId("email-text").textContent).toBe(emailEn.text))
    expect(screen.getByTestId("email-copy")).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "中文" }))
    await waitFor(() => expect(screen.getByTestId("email-text").textContent).toBe(""))
    expect(screen.getByTestId("email-copy")).toBeDisabled()
  })

  it("cannot copy the previous draft of the same language while the draft for a changed list loads", async () => {
    let reads = 0
    let release: () => void = () => {}
    const changed = { ...lines, lines: lines.lines.map((r, i) => (i === 0 ? { ...r, version_no: 2 } : r)) }
    const { client, rerender } = renderWithApi(<EmailCard lines={lines} />, {
      "GET /api/session/email": () => (++reads === 1 ? json(emailEn)
        : new Promise((done) => { release = () => done(json(emailEn)) })),
    })
    await waitFor(() => expect(screen.getByTestId("email-text").textContent).toBe(emailEn.text))
    expect(screen.getByTestId("email-copy")).toBeEnabled()
    rerender(
      <QueryClientProvider client={client}>
        <TooltipProvider><EmailCard lines={changed} /></TooltipProvider>
      </QueryClientProvider>,
    )
    await waitFor(() => expect(reads).toBe(2))
    expect(screen.getByTestId("email-text").textContent).toBe(emailEn.text)          // the previous draft, in English
    expect(screen.getByTestId("email-copy")).toBeDisabled()
    release()
    await waitFor(() => expect(screen.getByTestId("email-copy")).toBeEnabled())
  })

  it("is not shown while no line asks the shipper", () => {
    const quiet = { ...lines, summary: { ...lines.summary, ask: 0 } }
    const { mock } = renderWithApi(<EmailCard lines={quiet} />)
    expect(screen.queryByTestId("email-card")).toBeNull()
    expect(mock.calls("GET /api/session/email")).toEqual([])
  })
})
