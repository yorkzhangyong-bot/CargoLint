// "Ask the agent" on the Admin screen (feature 040, tasks T026; contracts/ui.md §2, §3; spec FR-012 to FR-016, SC-005,
// SC-006): the card with the API's welcome, the quick action and the folded statement, the conversation in the API's
// order (a clerk's entry on the right with its file's name or pasted text, an agent's on the left with its text), the
// progress at its end, and the input at its foot. While the answer says no message can be sent, the text area, "Send" and "Go" are disabled with its reason. A
// refusal shows under the input, which keeps its text; a 202 or a 200 empties it, and so does a 202 whose body broke
// off. The view moves to the conversation's end after the operator's own send or quick action only. Every text on
// screen is the answer's; markup in it shows as text.
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { ChatView } from "@/api/types"
import { brokenOff } from "@/test/brokenBody"
import chatCheckRunning from "@/test/fixtures/chat/chat.check-running.json"
import chatEmpty from "@/test/fixtures/chat/chat.empty.json"
import chatHistory from "@/test/fixtures/chat/chat.history.json"
import chatHostile from "@/test/fixtures/chat/chat.hostile.json"
import chatLines from "@/test/fixtures/chat/chat.lines.json"
import chatPointers from "@/test/fixtures/chat/chat.pointers.json"
import chatQuestion from "@/test/fixtures/chat/chat.question.json"
import chatRunning from "@/test/fixtures/chat/chat.running.json"
import chatSample from "@/test/fixtures/chat/chat.sample.json"
import chatTerms from "@/test/fixtures/chat/chat.terms.json"
import chatTyped from "@/test/fixtures/chat/chat.typed.json"
import refusalChatLong from "@/test/fixtures/chat/refusal.chat-long.json"
import refusalChatWait from "@/test/fixtures/chat/refusal.chat-wait.json"
import sentPointer from "@/test/fixtures/chat/sent.pointer.json"
import sentQuestion from "@/test/fixtures/chat/sent.question.json"
import data from "@/test/fixtures/data.json"
import rulesShipment from "@/test/fixtures/rules.shipment.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import { json, type MockTable, sequence } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { AdminScreen } from "../AdminScreen"
import { AgentChat } from "./AgentChat"

export const FEATURE = "040"

const CHAT = "GET /api/session/chat"
const SEND = "POST /api/session/chat/message"
const GO = "POST /api/session/chat/terms"
const QUESTION = "Why is line 2 in review?"
const IMG = "<img src=x onerror=alert(1)>"
const HOSTILE = `${IMG} <script>alert(1)</script> **bold** [click](javascript:alert(1))`

type Scroll = (arg?: boolean | ScrollIntoViewOptions) => void
let scrolled = vi.fn<Scroll>()

beforeEach(() => {
  scrolled = vi.fn<Scroll>()
  Element.prototype.scrollIntoView = scrolled           // jsdom has none
})

async function draw(chat: unknown, table: MockTable = {}) {
  const utils = renderWithApi(<AgentChat />, { [CHAT]: json(chat), ...table })
  const card = await screen.findByTestId("agent-chat")
  return { ...utils, card, input: screen.getByTestId("chat-input") as HTMLTextAreaElement, send: screen.getByTestId("chat-send") }
}

function entries() {
  return screen.queryAllByTestId("chat-entry")
}

function textOf(segments: Array<{ text: string }>): string {
  return segments.map((s) => s.text).join("")
}

describe("the card and the welcome (FR-012, FR-013)", () => {
  it("shows the API's full welcome with its three route words bold while the shipment has no line", async () => {
    const { card } = await draw(chatEmpty)
    const welcome = screen.getByTestId("chat-welcome")
    expect(welcome.textContent).toBe(textOf(chatEmpty.welcome.segments))
    expect([...welcome.querySelectorAll("strong")].map((s) => s.textContent)).toEqual(["auto-accept", "human review", "ask the shipper"])
    expect(entries()).toEqual([])
    expect(screen.queryByTestId("chat-progress")).toBeNull()
    // the design reference's layout: the welcome on top, the quick action under it, the input at the card's foot
    const order = ["chat-welcome", "chat-quick-action", "chat-input"].map((id) => screen.getByTestId(id))
    for (const id of order) expect(card.contains(id)).toBe(true)
    expect(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(order[1].compareDocumentPosition(order[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows the short welcome once the shipment has lines", async () => {
    await draw(chatLines)
    const welcome = screen.getByTestId("chat-welcome")
    expect(welcome.textContent).toBe("Ask about any line.")
    expect(welcome.querySelector("strong")).toBeNull()
  })

  it("shows the quick action with the API's label, hint and button", async () => {
    await draw(chatEmpty)
    const row = screen.getByTestId("chat-quick-action")
    expect(row).toHaveTextContent("Which terms does customs reject?")
    expect(row).toHaveTextContent("The ICS2 unacceptable-terms lists")
    expect(screen.getByTestId("chat-go")).toHaveAccessibleName("Go")
  })

  it("shows nothing but a busy mark until the chat's first answer", () => {
    const { container } = renderWithApi(<AgentChat />, { [CHAT]: () => new Promise(() => {}) })
    expect(screen.queryByTestId("agent-chat")).toBeNull()
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})

describe("the statement (FR-013, FR-016)", () => {
  it("folds the statement under the API's title, a button with aria-expanded, and shows Can: and Cannot: bold when opened", async () => {
    await draw(chatEmpty)
    const statement = screen.getByTestId("chat-statement")
    const row = within(statement).getByRole("button", { name: "What I can and cannot do" })
    expect(row).toHaveAttribute("aria-expanded", "false")
    expect(statement).not.toHaveTextContent("Can:")
    await userEvent.click(row)
    expect(row).toHaveAttribute("aria-expanded", "true")
    const text = textOf(chatEmpty.statement.segments)
    expect(statement.textContent).toContain(text)
    expect(text).toContain("draft the email to the shipper (you copy and send it).\n\nCannot:")
    expect([...statement.querySelectorAll("strong")].map((s) => s.textContent)).toEqual(["Can:", "Cannot:"])
    expect(statement.querySelector("strong")!.parentElement).toHaveClass("whitespace-pre-wrap")
  })

  it("stands under the quick action and over the conversation, and opens with the keyboard", async () => {
    await draw(chatQuestion)
    const statement = screen.getByTestId("chat-statement")
    const row = within(statement).getByRole("button")
    expect(screen.getByTestId("chat-quick-action").compareDocumentPosition(statement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(statement.compareDocumentPosition(entries()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    row.focus()
    await userEvent.keyboard("{Enter}")
    expect(row).toHaveAttribute("aria-expanded", "true")
    expect(row.className).toMatch(/focus-visible:/)
  })

  it("shows the answer's title and segments, whatever they are, as text (SC-005, SC-006)", async () => {
    const { card } = await draw({ ...chatEmpty, statement: { title: HOSTILE, segments: [{ style: "", text: HOSTILE }, { style: "strong", text: "x" }] } })
    await userEvent.click(within(screen.getByTestId("chat-statement")).getByRole("button", { name: HOSTILE }))
    expect(screen.getByTestId("chat-statement").textContent?.split(HOSTILE)).toHaveLength(3)
    expect(card.querySelector("img, script, a")).toBeNull()
  })
})

describe("the conversation (FR-013, SC-006)", () => {
  it("shows the entries in the API's order, the clerk's on the right in the accent colour and the agent's on the left", async () => {
    await draw(chatHistory)
    const shown = entries()
    expect(shown.map((e) => e.getAttribute("data-role"))).toEqual(chatHistory.entries.map((e) => e.role))
    expect(shown.map((e) => e.getAttribute("data-kind"))).toEqual([null, "check", null, "question"])
    expect(shown[0]).toHaveTextContent("[3 descriptions added as lines 1–3]")
    expect(shown[2]).toHaveTextContent(QUESTION)
    expect(shown[3]).toHaveTextContent("Line 2 is in review: the nearest rulings do not agree with the model.")
    for (const [i, entry] of shown.entries()) {
      const clerk = chatHistory.entries[i].role === "user"
      if (clerk) expect(entry).toHaveClass("self-end", "bg-brand", "text-white", "max-w-[80%]")
      else expect(entry).toHaveClass("self-start", "bg-[#F4F4F5]", "max-w-[80%]")
    }
  })

  it("shows a clerk's entry with its file's name under it", async () => {
    await draw(chatSample)
    const clerk = entries()[0]
    expect(clerk).toHaveTextContent("Check the packing list for HOL-2026-10-0472.")
    expect(within(clerk).getByTestId("chat-file").textContent).toBe("sample_packing_list.xlsx")
    expect(within(clerk).queryByTestId("chat-pasted")).toBeNull()
  })

  it("shows a clerk's entry with its pasted text under it, with the line breaks", async () => {
    await draw(chatTyped)
    const clerk = entries()[0]
    const pasted = within(clerk).getByTestId("chat-pasted")
    expect(pasted.textContent).toBe("Ceramic coffee mugs\nSpare parts\nGift")
    expect(pasted).toHaveClass("whitespace-pre-wrap")
    expect(within(clerk).queryByTestId("chat-file")).toBeNull()
  })

  it("shows an agent's text as plain text with its line breaks", async () => {
    await draw(chatQuestion)
    const text = within(entries()[1]).getByTestId("chat-text")
    expect(text.textContent).toBe("Line 2 is in review: the nearest rulings do not agree with the model.\n\nNothing was changed.")
    expect(text).toHaveClass("whitespace-pre-wrap")
    expect(text.children).toHaveLength(0)
  })

  it("shows the two pointers with the pasted texts they answer", async () => {
    await draw(chatPointers)
    const shown = entries()
    expect(shown.map((e) => e.getAttribute("data-kind"))).toEqual([null, "check", null, "pointer", null, "pointer"])
    expect(within(shown[2]).getByTestId("chat-pasted").textContent).toBe("Wooden chopsticks\nPlastic toy cars")
    expect(within(shown[3]).getByTestId("chat-text").textContent).toBe(chatPointers.entries[3].text)
    expect(within(shown[5]).getByTestId("chat-text").textContent).toBe(chatPointers.entries[5].text)
  })
})

describe("while no message can be sent (FR-014)", () => {
  it("disables the text area, Send and Go with the API's reason, and shows the progress after the last entry", async () => {
    const { input, send } = await draw(chatRunning)
    expect(input).toBeDisabled()
    expect(send).toBeDisabled()
    expect(screen.getByTestId("chat-go")).toBeDisabled()
    expect(screen.getByTestId("chat-reason")).toHaveTextContent("Wait for the running check")
    expect(screen.getByTestId("chat-go")).toHaveAccessibleDescription("Wait for the running check")
    const progress = screen.getByTestId("chat-progress")
    expect(progress).toHaveTextContent(chatRunning.progress.label)
    expect(entries().at(-1)!.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(progress.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows a running check's progress with its classified lines", async () => {
    await draw(chatCheckRunning)
    expect(screen.getByTestId("chat-progress")).toHaveTextContent("2 / 3 lines classified")
    expect(screen.getByTestId("chat-input")).toBeDisabled()
  })
})

describe("sending (FR-014)", () => {
  it("posts the text on Enter, empties the input after a 202 and reads the chat again", async () => {
    const { mock, input } = await draw(chatLines, { [CHAT]: sequence(json(chatLines), json(chatRunning)), [SEND]: json(sentQuestion, 202) })
    await userEvent.type(input, `${QUESTION}{Enter}`)
    await waitFor(() => expect(mock.calls(SEND)).toHaveLength(1))
    expect(mock.calls(SEND)[0].body).toEqual({ text: QUESTION })
    await waitFor(() => expect(entries()).toHaveLength(1))
    expect(input).toHaveValue("")
    expect(entries()[0]).toHaveTextContent(QUESTION)
    expect(mock.calls(CHAT)).toHaveLength(2)
    expect(screen.getByTestId("chat-progress")).toBeInTheDocument()
    expect(screen.queryByTestId("chat-refusal")).toBeNull()
  })

  it("posts a pasted text as it stands, with its line breaks and its white space, and empties the input after a 200", async () => {
    const { mock, input, send } = await draw(chatTyped, { [CHAT]: sequence(json(chatTyped), json(chatPointers)), [SEND]: json(sentPointer) })
    input.focus()
    await userEvent.paste("  Wooden chopsticks\nPlastic toy cars \n")
    await userEvent.click(send)
    await waitFor(() => expect(entries()).toHaveLength(chatPointers.entries.length))
    expect(mock.calls(SEND).map((r) => r.body)).toEqual([{ text: "  Wooden chopsticks\nPlastic toy cars \n" }])   // the API sorts it
    expect(input).toHaveValue("")
    expect(screen.queryByTestId("chat-progress")).toBeNull()
  })

  it("shows a refusal's reason under the input, keeps the text and reads the chat again", async () => {
    for (const [refusal, status] of [[refusalChatLong, 400], [refusalChatWait, 409]] as const) {
      const { mock, input, unmount } = await draw(chatLines, { [SEND]: json(refusal, status) })
      await userEvent.type(input, `${QUESTION}{Enter}`)
      expect(await screen.findByTestId("chat-refusal")).toHaveTextContent(refusal.detail)
      expect(input).toHaveValue(QUESTION)
      await waitFor(() => expect(mock.calls(CHAT)).toHaveLength(2))
      expect(entries()).toEqual([])
      unmount()
    }
  })

  it("drops the refusal with the next edit", async () => {
    const { input } = await draw(chatLines, { [SEND]: json(refusalChatLong, 400) })
    await userEvent.type(input, `${QUESTION}{Enter}`)
    await screen.findByTestId("chat-refusal")
    await userEvent.type(input, "!")
    expect(screen.queryByTestId("chat-refusal")).toBeNull()
    expect(input).toHaveValue(`${QUESTION}!`)
  })

  it("empties the input after a 202 whose body broke off on its way, as after any 202, and says that it broke off", async () => {
    const { mock, input } = await draw(chatLines, { [CHAT]: sequence(json(chatLines), json(chatRunning)), [SEND]: () => brokenOff(202) })
    await userEvent.type(input, `${QUESTION}{Enter}`)
    expect(await screen.findByTestId("chat-refusal"))
      .toHaveTextContent("The answer broke off on its way. The page shows what the API stored.")
    expect(input).toHaveValue("")
    await waitFor(() => expect(entries()).toHaveLength(1))
    expect(mock.calls(CHAT)).toHaveLength(2)
  })

  it("shows feature 039's sentence for a send that failed, keeps the text and reads the chat again", async () => {
    const { mock, input } = await draw(chatLines, { [SEND]: { status: 500, text: "Internal Server Error" } })
    await userEvent.type(input, `${QUESTION}{Enter}`)
    expect(await screen.findByTestId("chat-refusal"))
      .toHaveTextContent("The request failed: the API answered 500. Its terminal shows the error.")
    expect(input).toHaveValue(QUESTION)
    await waitFor(() => expect(mock.calls(CHAT)).toHaveLength(2))
  })

  it("posts the quick action on Go and shows what the chat then answers", async () => {
    const { mock } = await draw(chatEmpty, { [CHAT]: sequence(json(chatEmpty), json(chatTerms)), [GO]: json({ kind: "terms" }) })
    await userEvent.click(screen.getByTestId("chat-go"))
    await waitFor(() => expect(entries()).toHaveLength(2))
    expect(mock.calls(GO)).toHaveLength(1)
    expect(entries()[0]).toHaveTextContent("Which terms does customs reject?")
    expect(entries()[1]).toHaveAttribute("data-kind", "terms")
  })
})

describe("a refused Go (FR-014)", () => {
  // contracts/ui.md §2, the row of a refused or failed "Go" (the author's answer 2A of 2026-12-20): the sentence goes
  // with the next click on "Go" (QuickAction.test.tsx) and when the section is left; a poll, an edit of the input or
  // a send does not take it away.
  it("keeps its sentence at the row through a poll, an edit and a send, and loses it when the section is left", async () => {
    const { mock } = renderWithApi(<AdminScreen />, {
      "GET /api/session": json(sessionChecked),
      "GET /api/session/rules": json(rulesShipment),
      "GET /api/admin/data": json(data),
      // free; read again after the refusal: another tab's check runs; the poll: it has ended; after the send: a question runs
      [CHAT]: sequence(json(chatLines), json(chatCheckRunning), json(chatTyped), json(chatRunning)),
      [GO]: json(refusalChatWait, 409),
      [SEND]: json(sentQuestion, 202),
    })
    const nav = screen.getByTestId("admin-nav")
    await userEvent.click(within(nav).getByRole("button", { name: "Ask the agent" }))
    await screen.findByTestId("agent-chat")
    const sentence = () => screen.queryByTestId("chat-go-refusal")

    await userEvent.click(screen.getByTestId("chat-go"))                       // the API refuses it
    expect((await screen.findByTestId("chat-go-refusal")).textContent).toBe("Wait for the running check")
    expect(screen.getByTestId("chat-quick-action").lastElementChild).toBe(sentence())   // in the row, under the rest
    await screen.findByTestId("chat-progress")                                 // the chat was read again: a check runs
    expect(screen.getByTestId("chat-go")).toBeDisabled()
    expect(sentence()).toHaveTextContent("Wait for the running check")

    await waitFor(() => expect(entries()).toHaveLength(chatTyped.entries.length), { timeout: 3000 })   // a poll
    expect(mock.calls(CHAT)).toHaveLength(3)
    expect(sentence()).toHaveTextContent("Wait for the running check")

    await userEvent.type(screen.getByTestId("chat-input"), QUESTION)           // an edit of the input
    expect(sentence()).toHaveTextContent("Wait for the running check")

    await userEvent.keyboard("{Enter}")                                        // a send
    await waitFor(() => expect(mock.calls(SEND)).toHaveLength(1))
    await waitFor(() => expect(entries()).toHaveLength(chatRunning.entries.length))
    expect(screen.getByTestId("chat-input")).toHaveValue("")
    expect(sentence()).toHaveTextContent("Wait for the running check")

    await userEvent.click(within(nav).getByRole("button", { name: "Data" }))  // the section is left
    await screen.findAllByTestId("data-card")
    expect(sentence()).toBeNull()
    await userEvent.click(within(nav).getByRole("button", { name: "Ask the agent" }))
    await screen.findByTestId("chat-quick-action")
    expect(sentence()).toBeNull()
  })
})

describe("the scroll (FR-014)", () => {
  it("moves to the conversation's end after the operator's own send, and not when the answer arrives on its own", async () => {
    const { mock, input } = await draw(chatLines, {
      [CHAT]: sequence(json(chatLines), json(chatRunning), json(chatQuestion)), [SEND]: json(sentQuestion, 202),
    })
    expect(scrolled).not.toHaveBeenCalled()
    await userEvent.type(input, `${QUESTION}{Enter}`)
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(entries()).toHaveLength(1)                         // the view moved once the clerk's entry was drawn
    expect(scrolled.mock.instances[0]).toBe(screen.getByTestId("agent-chat").lastElementChild)   // to the card's foot
    await waitFor(() => expect(entries()).toHaveLength(2), { timeout: 3000 })     // the poll brings the answer
    expect(mock.calls(CHAT)).toHaveLength(3)
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it("moves to the conversation's end after the operator's own quick action", async () => {
    await draw(chatEmpty, { [CHAT]: sequence(json(chatEmpty), json(chatTerms)), [GO]: json({ kind: "terms" }) })
    await userEvent.click(screen.getByTestId("chat-go"))
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(entries()).toHaveLength(2)
  })

  it("does not move when a poll brings an entry on its own, or after a refused send", async () => {
    const { input } = await draw(chatCheckRunning, { [CHAT]: sequence(json(chatCheckRunning), json(chatTyped)), [SEND]: json(refusalChatWait, 409) })
    await waitFor(() => expect(entries()).toHaveLength(2), { timeout: 3000 })     // the check's record arrived
    expect(scrolled).not.toHaveBeenCalled()
    await userEvent.type(input, `${QUESTION}{Enter}`)
    await screen.findByTestId("chat-refusal")
    expect(scrolled).not.toHaveBeenCalled()
  })
})

describe("the keyboard (FR-016)", () => {
  it("names the text area, Send and Go, reaches each with Tab and gives each a focus style", async () => {
    const { input, send } = await draw(chatEmpty)
    await userEvent.type(input, "x")
    const go = screen.getByTestId("chat-go")
    expect(input).toHaveAccessibleName("Message the agent")
    expect(send).toHaveAccessibleName("Send")
    expect(go).toHaveAccessibleName("Go")
    ;(document.activeElement as HTMLElement).blur()
    const reached: Element[] = []
    for (let i = 0; i < 12 && reached.length < 12; i++) {
      await userEvent.tab()
      if (document.activeElement === document.body) break
      reached.push(document.activeElement!)
    }
    for (const control of [go, input, send]) {
      expect(reached).toContain(control)
      expect(control.className).toMatch(/focus-visible:/)
    }
    expect(reached.indexOf(go)).toBeLessThan(reached.indexOf(input))
    expect(reached.indexOf(input)).toBeLessThan(reached.indexOf(send))
  })
})

describe("answers that contradict the usual rules (FR-015, SC-006)", () => {
  it("lets a message be sent while a progress shows when the answer says so", async () => {
    const { input, send } = await draw({ ...chatRunning, can_send: true, reason: null })
    expect(input).toBeEnabled()
    expect(screen.getByTestId("chat-go")).toBeEnabled()
    expect(screen.queryByTestId("chat-reason")).toBeNull()
    expect(screen.getByTestId("chat-progress")).toHaveTextContent(chatRunning.progress.label)
    await userEvent.type(input, "x")
    expect(send).toBeEnabled()
  })

  it("keeps the input disabled with no progress and no reason when the answer says so", async () => {
    const { input } = await draw({ ...chatQuestion, can_send: false, reason: null })
    expect(input).toBeDisabled()
    expect(screen.getByTestId("chat-go")).toBeDisabled()
    expect(screen.queryByTestId("chat-reason")).toBeNull()
    expect(screen.queryByTestId("chat-progress")).toBeNull()
  })

  it("shows the entries as they come, whichever record the answer marks as the latest", async () => {
    const history = chatHistory as ChatView
    const turned = { ...history, entries: history.entries.map((e, i) => (e.role === "assistant" ? { ...e, latest: i === 1 } : e)) }
    await draw(turned)
    const shown = entries()
    expect(shown.map((e) => e.getAttribute("data-kind"))).toEqual([null, "check", null, "question"])
    expect(within(shown[3]).getByTestId("chat-text")).toHaveTextContent("Nothing was changed.")
  })

  it("shows the full welcome over a conversation when the answer sends both", async () => {
    await draw({ ...chatQuestion, welcome: chatEmpty.welcome })
    expect(screen.getByTestId("chat-welcome").textContent).toBe(textOf(chatEmpty.welcome.segments))
    expect(entries()).toHaveLength(2)
  })
})

describe("hostile text (FR-013, SC-005)", () => {
  it("shows markup in a file's name, a pasted description, a question and an answer as text", async () => {
    const { card } = await draw(chatHostile)
    const shown = entries()
    expect(within(shown[0]).getByTestId("chat-file").textContent).toBe(`${IMG} & PL.xlsx`)
    expect(within(shown[2]).getByTestId("chat-pasted").textContent).toBe(`Ceramic coffee mugs ${HOSTILE}`)
    expect(shown[4].textContent).toBe(`${HOSTILE} why is line 2 in review?`)
    expect(within(shown[5]).getByTestId("chat-text").textContent).toBe(`${HOSTILE}\n\nsecond paragraph`)
    expect(card.querySelector("img, script, a")).toBeNull()
    expect([...card.querySelectorAll("strong, em, b, i")].map((e) => e.textContent)).toEqual([])
  })

  it("shows markup in the reason, a refusal and the progress as text", async () => {
    const hostile = { ...chatRunning, reason: HOSTILE, progress: { ...chatRunning.progress, label: HOSTILE } }
    const { card, unmount } = await draw(hostile)
    expect(screen.getByTestId("chat-reason").textContent).toBe(HOSTILE)
    expect(screen.getByTestId("chat-progress").textContent).toContain(HOSTILE)
    expect(card.querySelector("img, script, a")).toBeNull()
    unmount()
    const refused = await draw(chatLines, { [SEND]: json({ detail: HOSTILE }, 400) })
    await userEvent.type(refused.input, `${QUESTION}{Enter}`)
    expect((await screen.findByTestId("chat-refusal")).textContent).toBe(HOSTILE)
    expect(refused.card.querySelector("img, script, a")).toBeNull()
  })
})
