// The chat's input (feature 040, tasks T026; contracts/ui.md §2; spec FR-012, FR-014, FR-016): a text area labelled
// "Message the agent" and "Send". Enter sends, Shift+Enter breaks the line, and an Enter that confirms what an input
// method composes sends nothing, also the one WebKit reports after the composition has ended; "Send" is disabled
// while the text area holds no text other than white space; while no message can be sent both are disabled with the
// API's reason; a refusal shows under them.
import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"

import { ChatInput } from "./ChatInput"

export const FEATURE = "040"

function draw(options: { canSend?: boolean; reason?: string | null; refusal?: string | null; sending?: boolean; start?: string } = {}) {
  const sent: string[] = []
  function Harness() {
    const [text, setText] = useState(options.start ?? "")
    return (
      <ChatInput value={text} onChange={setText} onSend={() => sent.push(text)} canSend={options.canSend ?? true}
        reason={options.reason ?? null} refusal={options.refusal ?? null} sending={options.sending ?? false} />
    )
  }
  const { rerender } = render(<Harness />)
  /** Draws the same text area again with another `canSend`, as a read of the chat does. */
  function redraw(canSend: boolean) {
    options.canSend = canSend
    rerender(<Harness />)
  }
  return { sent, redraw, input: screen.getByTestId("chat-input") as HTMLTextAreaElement, send: screen.getByTestId("chat-send") }
}

describe("the chat's input (FR-012)", () => {
  it("is a text area of one row labelled 'Message the agent' with the placeholder, beside 'Send'", () => {
    const { input, send } = draw()
    expect(input.tagName).toBe("TEXTAREA")
    expect(input).toHaveAttribute("rows", "1")
    expect(input).toHaveAccessibleName("Message the agent")
    expect(input).toHaveAttribute("placeholder", "Ask about a line…")
    expect(send).toHaveAccessibleName("Send")
    expect(send.tagName).toBe("BUTTON")
  })

  it("sends on Enter and on a click on Send, the text as it stands", async () => {
    const { sent, input, send } = draw()
    await userEvent.type(input, "  Why is line 2 in review? {Enter}")
    expect(sent).toEqual(["  Why is line 2 in review? "])
    expect(input).toHaveValue("  Why is line 2 in review? ")           // Enter added no line break
    await userEvent.click(send)
    expect(sent).toHaveLength(2)
  })

  it("breaks the line on Shift+Enter and sends nothing", async () => {
    const { sent, input } = draw()
    await userEvent.type(input, "Wooden chopsticks{Shift>}{Enter}{/Shift}Plastic toy cars")
    expect(input).toHaveValue("Wooden chopsticks\nPlastic toy cars")
    expect(sent).toEqual([])
  })

  it("sends nothing on an Enter that confirms what an input method composes", () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.keyDown(input, { key: "Enter", isComposing: true })
    expect(sent).toEqual([])
    fireEvent.keyDown(input, { key: "Enter" })
    expect(sent).toEqual(["为什么"])
  })

  it("keeps a pasted text's line breaks", async () => {
    const { input } = draw()
    input.focus()
    await userEvent.paste("Wooden chopsticks\nPlastic toy cars")
    expect(input).toHaveValue("Wooden chopsticks\nPlastic toy cars")
  })
})

// WebKit (Safari) reports the Enter that confirms a composition after `compositionend` and not marked as composing:
// with keyCode 229 (WebKit bug 165004), in some reports with keyCode 13. Neither may send (the author's answer 1B of
// 2026-12-20, code review round 1).
describe("the Enter that ends a composition on WebKit (FR-012)", () => {
  const ENTER = { key: "Enter", keyCode: 13, isComposing: false }

  /** One tick of the event loop: the composition's flag clears there. */
  async function tick() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }

  it("sends nothing on an Enter whose keyCode is 229, though it is not marked as composing", () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229, isComposing: false })
    expect(sent).toEqual([])
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual(["为什么"])
  })

  it("sends nothing on an Enter in the same turn as the end of a composition, and sends again one tick later", async () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    fireEvent.compositionEnd(input)
    fireEvent.keyDown(input, ENTER)                              // the Enter that ended it, with keyCode 13
    expect(sent).toEqual([])
    await tick()
    fireEvent.keyDown(input, ENTER)                              // a plain Enter
    expect(sent).toEqual(["为什么"])
  })

  it("sends nothing on an unmarked Enter while the composition lasts", () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual([])
  })

  it("keeps ignoring Enter when the next composition starts before that tick", async () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    fireEvent.compositionEnd(input)
    fireEvent.compositionStart(input)                            // the next character, before the tick
    await tick()
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual([])
    fireEvent.compositionEnd(input)
    await tick()
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual(["为什么"])
  })

  // A composition can end with no `compositionend`: the text area loses the focus, or is disabled under it. The flag
  // must not outlive it, or every Enter from then on would break the line and send nothing (code review round 2, nit 1).
  it("sends on a plain Enter after the text area lost the focus during a composition that reported no end", () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    fireEvent.blur(input)
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual(["为什么"])
  })

  it("sends on a plain Enter after the text area was disabled during a composition that reported no end", () => {
    const { sent, input, redraw } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    redraw(false)                                                // a read of the chat: no message can be sent now
    expect(input).toBeDisabled()
    redraw(true)
    expect(input).toBeEnabled()
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual(["为什么"])
  })

  it("keeps ignoring Enter while a composition lasts, also after a composed character drew the text area again", () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: "为什么呢" } })    // a new draw alone ends no composition
    expect(input).toHaveValue("为什么呢")
    fireEvent.keyDown(input, ENTER)
    expect(sent).toEqual([])
  })

  it("leaves Shift+Enter as it is, also in the turn a composition ends: a line break and nothing sent", async () => {
    const { sent, input } = draw({ start: "为什么" })
    fireEvent.compositionStart(input)
    fireEvent.compositionEnd(input)
    // jsdom gives a fired key-down no default action, so the line break of these two shows as "not prevented"
    expect(fireEvent.keyDown(input, { ...ENTER, shiftKey: true })).toBe(true)
    expect(fireEvent.keyDown(input, { key: "Enter", keyCode: 229, isComposing: false, shiftKey: true })).toBe(true)
    await tick()
    await userEvent.type(input, "{Shift>}{Enter}{/Shift}")
    expect(input).toHaveValue("为什么\n")
    expect(sent).toEqual([])
  })
})

describe("when nothing can be sent (FR-014)", () => {
  it("disables Send while the text area holds no text other than white space, and Enter sends nothing then", async () => {
    const { sent, input, send } = draw()
    expect(send).toBeDisabled()
    await userEvent.type(input, "  {Shift>}{Enter}{/Shift}  ")
    expect(send).toBeDisabled()
    await userEvent.type(input, "{Enter}")
    expect(sent).toEqual([])
    await userEvent.type(input, "x")
    expect(send).toBeEnabled()
  })

  it("disables the text area and Send with the API's reason while no message can be sent", () => {
    const { input, send } = draw({ canSend: false, reason: "Wait for the running check", start: "Why?" })
    expect(input).toBeDisabled()
    expect(send).toBeDisabled()
    expect(screen.getByTestId("chat-reason")).toHaveTextContent("Wait for the running check")
    expect(input).toHaveAccessibleDescription("Wait for the running check")
  })

  it("shows no reason while a message can be sent, whatever the answer holds", () => {
    const { input } = draw({ canSend: true, reason: "a reason the answer left" })
    expect(input).toBeEnabled()
    expect(screen.queryByTestId("chat-reason")).toBeNull()
  })

  it("sends nothing a second time while a send is on its way", async () => {
    const { sent, input, send } = draw({ sending: true, start: "Why?" })
    expect(send).toBeDisabled()
    expect(input).toBeEnabled()                                   // it keeps the focus
    await userEvent.type(input, "{Enter}")
    expect(sent).toEqual([])
  })

  it("shows a refusal under the input as text, as an alert", () => {
    draw({ refusal: "a question is at most 1500 characters <b>x</b>", start: "Why?" })
    const refusal = screen.getByTestId("chat-refusal")
    expect(refusal).toHaveTextContent("a question is at most 1500 characters <b>x</b>")
    expect(refusal).toHaveAttribute("role", "alert")
    expect(refusal.querySelector("b")).toBeNull()
  })
})
