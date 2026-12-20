// Every fixture of the chat assigned to its wire type (feature 040, tasks T021; spec FR-015, SC-006; research R-10): the
// type check fails when a hand-written type of src/api/types.ts disagrees with what the API answers today (the fixtures
// are tests/web/chat_fixtures.py's, kept current by tests/web/test_chat_fixtures.py).
import { describe, expect, it } from "vitest"

import chatCheckRunning from "@/test/fixtures/chat/chat.check-running.json"
import chatEmpty from "@/test/fixtures/chat/chat.empty.json"
import chatFailed from "@/test/fixtures/chat/chat.failed.json"
import chatHistory from "@/test/fixtures/chat/chat.history.json"
import chatHostile from "@/test/fixtures/chat/chat.hostile.json"
import chatLines from "@/test/fixtures/chat/chat.lines.json"
import chatPointers from "@/test/fixtures/chat/chat.pointers.json"
import chatQuestion from "@/test/fixtures/chat/chat.question.json"
import chatQueued from "@/test/fixtures/chat/chat.queued.json"
import chatReply from "@/test/fixtures/chat/chat.reply.json"
import chatRunning from "@/test/fixtures/chat/chat.running.json"
import chatSample from "@/test/fixtures/chat/chat.sample.json"
import chatTerms from "@/test/fixtures/chat/chat.terms.json"
import chatTyped from "@/test/fixtures/chat/chat.typed.json"
import refusalChatLong from "@/test/fixtures/chat/refusal.chat-long.json"
import refusalChatWait from "@/test/fixtures/chat/refusal.chat-wait.json"
import sentPointer from "@/test/fixtures/chat/sent.pointer.json"
import sentQuestion from "@/test/fixtures/chat/sent.question.json"

import type {
  Badge,
  ChatEntry,
  ChatProgress,
  ChatView,
  Detail,
  LineCard,
  MessageSent,
  RetrievalPart,
  Segment,
  SourcesPart,
  TermsPart,
} from "./types"

export const FEATURE = "040"

const typed: Array<[string, unknown]> = [
  ["chat.check-running", chatCheckRunning satisfies ChatView],
  ["chat.empty", chatEmpty satisfies ChatView],
  ["chat.failed", chatFailed satisfies ChatView],
  ["chat.history", chatHistory satisfies ChatView],
  ["chat.hostile", chatHostile satisfies ChatView],
  ["chat.lines", chatLines satisfies ChatView],
  ["chat.pointers", chatPointers satisfies ChatView],
  ["chat.question", chatQuestion satisfies ChatView],
  ["chat.queued", chatQueued satisfies ChatView],
  ["chat.reply", chatReply satisfies ChatView],
  ["chat.running", chatRunning satisfies ChatView],
  ["chat.sample", chatSample satisfies ChatView],
  ["chat.terms", chatTerms satisfies ChatView],
  ["chat.typed", chatTyped satisfies ChatView],
  ["refusal.chat-long", refusalChatLong satisfies Detail],
  ["refusal.chat-wait", refusalChatWait satisfies Detail],
  ["sent.pointer", sentPointer satisfies MessageSent],
  ["sent.question", sentQuestion satisfies MessageSent],
]

// The parts, each from the fixture that holds one: a part's type that disagrees with the answer fails the type check here.
const typedCheck = chatTyped.entries[1]
const parts: Array<[string, unknown]> = [
  ["a segment", chatEmpty.welcome.segments[0] satisfies Segment],
  ["an entry", chatSample.entries[0] satisfies ChatEntry],
  ["a badge", typedCheck.cards!.items[0].flag satisfies Badge | null],
  ["a line card", typedCheck.cards!.items[1] satisfies LineCard],
  ["the sources", chatSample.entries[1].sources satisfies SourcesPart | null | undefined],
  ["the retrieval steps", chatQuestion.entries[1].retrieval satisfies RetrievalPart | null | undefined],
  ["the terms", chatTerms.entries[1].terms satisfies TermsPart | null | undefined],
  ["a running job's progress", chatRunning.progress satisfies ChatProgress],
  ["a waiting question's progress", chatQueued.progress satisfies ChatProgress],
  ["a check's progress", chatCheckRunning.progress satisfies ChatProgress],
]

describe("the chat's wire types (FR-015, SC-006)", () => {
  it("hold every fixture of the chat and each part", () => {
    expect(typed).toHaveLength(18)
    for (const [name, value] of [...typed, ...parts]) expect(value, name).toBeTruthy()
  })
})
