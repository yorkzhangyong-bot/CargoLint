// Admin › Rules (tasks T067; contracts/ui.md §5; spec FR-030, FR-037): the API's threshold on a slider from 60 to 99, the
// floor as a value with no control, the hybrid switch, their three texts; a change written with PUT, the rules read
// again and the answer shown; a 422's reason under the control.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import rulesShipment from "@/test/fixtures/rules.shipment.json"
import { json, sequence } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { Rules } from "./Rules"

// Base UI keeps the slider's thumb hidden until it has measured the track, which jsdom never lays out: the role queries
// below include hidden elements; the browser tests of e2e/admin.spec.ts drive the visible slider.

export const FEATURE = "039"

describe("the rules (FR-030)", () => {
  it("shows the threshold on a slider of the API's bounds, the floor with no control, the switch and their texts", async () => {
    renderWithApi(<Rules />, { "GET /api/session/rules": json({ ...rulesShipment, threshold: 85, floor: 95, hybrid: true }) })
    const threshold = await screen.findByTestId("rules-threshold")
    const slider = within(threshold).getByRole("slider", { hidden: true })
    expect(slider).toHaveAttribute("min", "60")                     // a native range input: its bounds and value
    expect(slider).toHaveAttribute("max", "99")
    expect(slider).toHaveValue("85")
    expect(threshold).toHaveTextContent("85")
    expect(threshold.textContent).toContain("At the HS-6, the higher of this and the floor applies.")
    const floor = screen.getByTestId("rules-floor")
    expect(floor).toHaveTextContent("95")
    expect(floor).toHaveTextContent("Every auto-accept of an HS-6, by the ruling vote or the override, needs at least this confidence")
    expect(within(floor).queryByRole("slider")).toBeNull()
    expect(within(floor).queryByRole("spinbutton")).toBeNull()
    const hybrid = screen.getByTestId("rules-hybrid")
    expect(within(hybrid).getByRole("switch")).toBeChecked()
    expect(hybrid).toHaveTextContent("BM25 keyword search plus vectors when finding similar rulings.")
  })

  it("writes a change with PUT, reads the rules again and shows the API's answer", async () => {
    const { mock } = renderWithApi(<Rules />, {
      "GET /api/session/rules": sequence(json({ ...rulesShipment, threshold: 85, hybrid: true }),
        json({ ...rulesShipment, threshold: 86, hybrid: true }), json({ ...rulesShipment, threshold: 86, hybrid: false })),
      "PUT /api/session/rules": (r) => json({ threshold: 86, hybrid: (r.body as { hybrid?: boolean }).hybrid ?? true, source: "shipment" }),
    })
    const slider = within(await screen.findByTestId("rules-threshold")).getByRole("slider", { hidden: true })
    slider.focus()
    await userEvent.keyboard("{ArrowRight}")
    await waitFor(() => expect(mock.calls("PUT /api/session/rules").map((r) => r.body)).toEqual([{ threshold: 86 }]))
    await waitFor(() => expect(screen.getByTestId("rules-threshold")).toHaveTextContent("86"))
    await userEvent.click(within(screen.getByTestId("rules-hybrid")).getByRole("switch"))
    await waitFor(() => expect(mock.calls("PUT /api/session/rules").at(-1)?.body).toEqual({ hybrid: false }))
    await waitFor(() => expect(within(screen.getByTestId("rules-hybrid")).getByRole("switch")).not.toBeChecked())
    expect(mock.calls("GET /api/session/rules").length).toBeGreaterThanOrEqual(3)
  })

  it("keeps the slider usable with the keyboard while a change is written, and writes the changes one after another (FR-038)", async () => {
    let stored = 85
    let open = 0
    let most = 0
    const gates: Array<() => void> = []
    const { mock } = renderWithApi(<Rules />, {
      "GET /api/session/rules": () => json({ ...rulesShipment, threshold: stored, hybrid: true }),
      "PUT /api/session/rules": async (r) => {
        open += 1
        most = Math.max(most, open)
        await new Promise<void>((release) => gates.push(release))
        stored = (r.body as { threshold: number }).threshold
        open -= 1
        return json({ threshold: stored, hybrid: true, source: "shipment" })
      },
    })
    const slider = within(await screen.findByTestId("rules-threshold")).getByRole("slider", { hidden: true })
    slider.focus()
    await userEvent.keyboard("{ArrowRight}")
    await waitFor(() => expect(gates).toHaveLength(1))                // the first write is in flight
    expect(slider).toBeEnabled()
    expect(slider).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}{ArrowRight}")
    expect(screen.getByTestId("rules-threshold")).toHaveTextContent("88")
    for (let i = 0; i < 3; i++) {
      await waitFor(() => expect(gates.length).toBeGreaterThan(0))
      gates.shift()!()
    }
    await waitFor(() => expect(mock.calls("PUT /api/session/rules").map((r) => r.body))
      .toEqual([{ threshold: 86 }, { threshold: 87 }, { threshold: 88 }]))
    await waitFor(() => expect(stored).toBe(88))
    expect(most).toBe(1)                                               // never two writes at once: the last one wins
    await waitFor(() => expect(slider).toHaveValue("88"))
    expect(screen.getByTestId("rules-threshold")).toHaveTextContent("88")
  })

  it("keeps the hybrid switch usable with the keyboard while its change is written, and writes each choice in turn (FR-038)", async () => {
    let stored = true
    const gates: Array<() => void> = []
    const { mock } = renderWithApi(<Rules />, {
      "GET /api/session/rules": () => json({ ...rulesShipment, threshold: 85, hybrid: stored }),
      "PUT /api/session/rules": async (r) => {
        await new Promise<void>((release) => gates.push(release))
        stored = (r.body as { hybrid: boolean }).hybrid
        return json({ threshold: 85, hybrid: stored, source: "shipment" })
      },
    })
    const toggle = within(await screen.findByTestId("rules-hybrid")).getByRole("switch")
    toggle.focus()
    await userEvent.keyboard(" ")
    await waitFor(() => expect(gates).toHaveLength(1))                // the first write is in flight
    expect(toggle).toBeEnabled()
    expect(toggle).toHaveFocus()
    expect(toggle).not.toBeChecked()                                  // the operator's choice while it is written
    await userEvent.keyboard(" ")
    expect(toggle).toBeChecked()
    for (let i = 0; i < 2; i++) {
      await waitFor(() => expect(gates.length).toBeGreaterThan(0))
      gates.shift()!()
    }
    await waitFor(() => expect(mock.calls("PUT /api/session/rules").map((r) => r.body)).toEqual([{ hybrid: false }, { hybrid: true }]))
    await waitFor(() => expect(stored).toBe(true))
    await waitFor(() => expect(toggle).toBeChecked())
  })

  it("shows a 422's reason under the control", async () => {
    renderWithApi(<Rules />, {
      "GET /api/session/rules": json({ ...rulesShipment, threshold: 99 }),
      "PUT /api/session/rules": json({ detail: [{ loc: ["body", "threshold"], msg: "Input should be less than or equal to 99",
        type: "less_than_equal" }] }, 422),
    })
    const slider = within(await screen.findByTestId("rules-threshold")).getByRole("slider", { hidden: true })
    slider.focus()
    await userEvent.keyboard("{ArrowLeft}")
    expect(await screen.findByTestId("rules-error")).toHaveTextContent("Input should be less than or equal to 99")
  })
})
