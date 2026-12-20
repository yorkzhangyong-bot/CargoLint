// The quick action under the welcome (feature 040, tasks T026; contracts/ui.md §2; spec FR-013, FR-014, FR-016): the
// API's label in bold, its hint, and its button, "Go", which posts the quick action; disabled with the API's reason
// while no message can be sent. A refusal, or a request that failed, shows at the row (feature 039's rule for an
// action: at its control).
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import chatEmpty from "@/test/fixtures/chat/chat.empty.json"
import refusalChatWait from "@/test/fixtures/chat/refusal.chat-wait.json"
import { json } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { QuickAction } from "./QuickAction"

export const FEATURE = "040"

const GO = "POST /api/session/chat/terms"
const action = chatEmpty.quick_actions[0]
const HOSTILE = "<img src=x onerror=alert(1)> <script>alert(1)</script> **bold** [click](javascript:alert(1))"

describe("the quick action (FR-013)", () => {
  it("shows the API's label in bold, its hint and its button", () => {
    renderWithApi(<QuickAction action={action} canSend reason={null} onDone={() => {}} />)
    const row = screen.getByTestId("chat-quick-action")
    expect(screen.getByText("Which terms does customs reject?")).toHaveClass("font-semibold")
    expect(row).toHaveTextContent("The ICS2 unacceptable-terms lists")
    const go = screen.getByTestId("chat-go")
    expect(go).toHaveAccessibleName("Go")
    expect(go).toBeEnabled()
    expect(go.className).toMatch(/focus-visible:/)
  })

  it("shows the answer's texts, whatever they are, as text (SC-005, SC-006)", () => {
    const { container } = renderWithApi(
      <QuickAction action={{ id: "terms", label: HOSTILE, hint: `hint ${HOSTILE}`, button: "Los" }} canSend reason={null} onDone={() => {}} />)
    expect(screen.getByTestId("chat-quick-action").textContent).toBe(`${HOSTILE}hint ${HOSTILE}Los`)
    expect(screen.getByTestId("chat-go")).toHaveAccessibleName("Los")
    expect(container.querySelector("img, script, a, strong")).toBeNull()
  })
})

describe("Go (FR-014)", () => {
  it("posts the quick action with no body and tells the chat when it is done", async () => {
    const done = vi.fn()
    const { mock } = renderWithApi(<QuickAction action={action} canSend reason={null} onDone={done} />, { [GO]: json({ kind: "terms" }) })
    await userEvent.click(screen.getByTestId("chat-go"))
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1))
    expect(mock.calls(GO).map((r) => r.body)).toEqual([null])
    expect(screen.queryByTestId("chat-go-refusal")).toBeNull()
  })

  it("is disabled with the API's reason while no message can be sent, and posts nothing", async () => {
    const { mock } = renderWithApi(<QuickAction action={action} canSend={false} reason="Wait for the running check" onDone={() => {}} />)
    const go = screen.getByTestId("chat-go")
    expect(go).toBeDisabled()
    expect(go).toHaveAccessibleDescription("Wait for the running check")
    await userEvent.click(go)
    expect(mock.calls(GO)).toEqual([])
  })

  it("shows a refusal's reason at the row and does not tell the chat that it is done", async () => {
    const done = vi.fn()
    renderWithApi(<QuickAction action={action} canSend reason={null} onDone={done} />, { [GO]: json(refusalChatWait, 409) })
    await userEvent.click(screen.getByTestId("chat-go"))
    const refusal = await screen.findByTestId("chat-go-refusal")
    expect(refusal).toHaveTextContent("Wait for the running check")
    expect(refusal).toHaveAttribute("role", "alert")
    expect(done).not.toHaveBeenCalled()
  })

  it("shows feature 039's sentence for a request that failed, and drops it with the next answered click", async () => {
    const { mock } = renderWithApi(<QuickAction action={action} canSend reason={null} onDone={() => {}} />,
      { [GO]: { status: 500, text: "Internal Server Error" } })
    await userEvent.click(screen.getByTestId("chat-go"))
    expect(await screen.findByTestId("chat-go-refusal"))
      .toHaveTextContent("The request failed: the API answered 500. Its terminal shows the error.")
    mock.set(GO, json({ kind: "terms" }))
    await userEvent.click(screen.getByTestId("chat-go"))
    await waitFor(() => expect(screen.queryByTestId("chat-go-refusal")).toBeNull())
    expect(mock.calls(GO)).toHaveLength(2)
  })
})
