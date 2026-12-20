// The chat's read and its two writes (feature 040, tasks T022; contracts/ui.md §3; plan "Reads and writes"). The chat is
// read every second while its own answer says that no message can be sent, and not otherwise; a question's job from a
// 202 is tracked as feature 039 tracks every 202; and after "Send" or "Go" settles, answered, refused or failed, the
// chat and the session are read once more (FR-014, FR-015).
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import chatQuestion from "@/test/fixtures/chat/chat.question.json"
import chatQueued from "@/test/fixtures/chat/chat.queued.json"
import chatRunning from "@/test/fixtures/chat/chat.running.json"
import chatTerms from "@/test/fixtures/chat/chat.terms.json"
import refusalChatWait from "@/test/fixtures/chat/refusal.chat-wait.json"
import sentPointer from "@/test/fixtures/chat/sent.pointer.json"
import sentQuestion from "@/test/fixtures/chat/sent.question.json"
import health from "@/test/fixtures/health.json"
import jobFailed from "@/test/fixtures/job.failed.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, mockApi, sequence } from "@/test/mockApi"

import { ApiError, RequestFailed, resetClient } from "./client"
import { useSendMessage, useTermsAction } from "./mutations"
import { createQueryClient, resetQueries, useChat, useConnection, useJobWatcher, useSession } from "./queries"
import type { SessionView } from "./types"

export const FEATURE = "040"

const SESSION_KEY = "cargolint.session"
const idle = sessionChecked as SessionView
const running = sessionRunning as SessionView
const CHAT = "GET /api/session/chat"
const SEND = "POST /api/session/chat/message"
const GO = "POST /api/session/chat/terms"

function wrapperFor() {
  const client = createQueryClient()
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.setItem(SESSION_KEY, "o".repeat(32))
  resetClient()
  resetQueries()
})

afterEach(() => {
  sessionStorage.clear()
})

describe("the chat's poll (FR-014, FR-015)", () => {
  it("reads the chat every second while its answer says no message can be sent, never faster", async () => {
    for (const waiting of [chatRunning, chatQueued]) {
      resetQueries()
      const mock = mockApi({ "GET /api/health": json(health), [CHAT]: json(waiting) })
      const { unmount } = renderHook(() => useChat(), { wrapper: wrapperFor() })
      await tick(10)
      expect(mock.calls(CHAT)).toHaveLength(1)
      await tick(990)
      expect(mock.calls(CHAT).length).toBeLessThanOrEqual(2)
      await tick(3000)
      expect(mock.calls(CHAT).length).toBeGreaterThanOrEqual(4)
      expect(mock.calls(CHAT).length).toBeLessThanOrEqual(5)
      unmount()
    }
  })

  it("reads the chat once while a message can be sent", async () => {
    const mock = mockApi({ "GET /api/health": json(health), [CHAT]: json(chatQuestion) })
    const { result } = renderHook(() => useChat(), { wrapper: wrapperFor() })
    await tick(5000)
    expect(mock.calls(CHAT)).toHaveLength(1)
    expect(result.current.data?.can_send).toBe(true)
  })

  it("stops reading with the first answer that says a message can be sent", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      [CHAT]: sequence(json(chatRunning), json(chatRunning), json(chatQuestion)),
    })
    const { result } = renderHook(() => useChat(), { wrapper: wrapperFor() })
    await tick(10)
    expect(result.current.data?.progress?.label).toBe(chatRunning.progress.label)
    await tick(2000)
    await tick(10)
    expect(mock.calls(CHAT)).toHaveLength(3)
    expect(result.current.data?.progress).toBeNull()
    expect(result.current.data?.entries).toHaveLength(chatQuestion.entries.length)
    await tick(5000)
    expect(mock.calls(CHAT)).toHaveLength(3)
  })

  it("takes the poll from the answer alone: an answer that allows a message while it shows a progress is not read again", async () => {
    const contradicting = { ...chatRunning, can_send: true, reason: null }
    const mock = mockApi({ "GET /api/health": json(health), [CHAT]: json(contradicting) })
    renderHook(() => useChat(), { wrapper: wrapperFor() })
    await tick(5000)
    expect(mock.calls(CHAT)).toHaveLength(1)
  })
})

describe("sending a message (FR-014)", () => {
  it("posts the text, tracks a 202's job and reads the chat and the session at once", async () => {
    // The session never shows the question in its slot here: it ended before the next read, which shows its tokens.
    // Only the 202's own reference can lead to the job, which is read once; a failed one becomes the shell's alert, as
    // any job's does.
    const ended = { ...idle, job: null, queue: [] }
    const after = { ...ended, cost: { ...ended.cost, total_tokens: ended.cost.total_tokens + 10 } }
    const job = `GET /api/session/jobs/${sentQuestion.job_id}`
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": sequence(json(ended), json(after)),
      [CHAT]: json(chatQuestion),
      [SEND]: json(sentQuestion, 202),
      [job]: json({ ...jobFailed, job_id: sentQuestion.job_id, kind: "question" }),
    })
    const { result } = renderHook(() => {
      useSession()
      useChat()
      useJobWatcher()
      return { send: useSendMessage(), connection: useConnection() }
    }, { wrapper: wrapperFor() })
    await tick(10)
    expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length, mock.calls(job).length]).toEqual([1, 1, 0])
    let answer: unknown = null
    await act(async () => {
      answer = await result.current.send.mutateAsync({ text: "Why is line 2 in review?" })
    })
    await tick(10)
    expect(answer).toEqual(sentQuestion)
    expect(mock.calls(SEND).map((r) => r.body)).toEqual([{ text: "Why is line 2 in review?" }])
    expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length, mock.calls(job).length]).toEqual([2, 2, 1])
    expect(result.current.connection.jobErrors).toEqual([jobFailed.error])
    await tick(3000)
    expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length, mock.calls(job).length]).toEqual([2, 2, 1])
  })

  it("keeps reading the chat while the question runs and stops when its answer came", async () => {
    const ended = { ...idle, job: null, queue: [] }
    const asking = { ...running, job: { ...running.job!, job_id: sentQuestion.job_id, kind: "question" } }
    const job = `GET /api/session/jobs/${sentQuestion.job_id}`
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": sequence(json(ended), json(asking), json(ended)),
      [CHAT]: sequence(json(chatQuestion), json(chatRunning), json(chatQuestion)),
      [SEND]: json(sentQuestion, 202),
      [job]: json({ ...jobFailed, job_id: sentQuestion.job_id, kind: "question", state: "done", error: null }),
    })
    const { result } = renderHook(() => {
      useSession()
      const chat = useChat()
      useJobWatcher()
      return { send: useSendMessage(), chat, connection: useConnection() }
    }, { wrapper: wrapperFor() })
    await tick(10)
    await act(async () => {
      await result.current.send.mutateAsync({ text: "Why is line 2 in review?" })
    })
    await tick(10)
    expect(result.current.chat.data?.can_send).toBe(false)
    expect(mock.calls(job)).toHaveLength(0)                    // it runs: not read yet
    await tick(1000)                                           // the next poll: the question ended
    await tick(10)
    expect(result.current.chat.data?.can_send).toBe(true)
    expect(mock.calls(job)).toHaveLength(1)
    expect(result.current.connection.jobErrors).toEqual([])
    await tick(3000)
    expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length, mock.calls(job).length]).toEqual([3, 3, 1])
  })

  it("reads the chat and the session once more after a message that got a pointer, and tracks no job", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "GET /api/session": json(idle),
      [CHAT]: json(chatQuestion),
      [SEND]: json(sentPointer),
    })
    const { result } = renderHook(() => {
      useSession()
      useChat()
      useJobWatcher()
      return useSendMessage()
    }, { wrapper: wrapperFor() })
    await tick(10)
    await act(async () => {
      await result.current.mutateAsync({ text: "Wooden chopsticks\nPlastic toy cars" })
    })
    await tick(10)
    expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length]).toEqual([2, 2])
    await tick(3000)
    expect(mock.requests.filter((r) => r.path.startsWith("/api/session/jobs/"))).toHaveLength(0)
    expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length]).toEqual([2, 2])
  })

  it("reads the chat and the session once more after a refusal and after a request that failed", async () => {
    for (const [reply, kind] of [[json(refusalChatWait, 409), "refused"],
      [{ status: 500, text: "Internal Server Error" }, "failed"]] as const) {
      resetQueries()
      const mock = mockApi({
        "GET /api/health": json(health),
        "GET /api/session": json(idle),
        [CHAT]: json(chatQuestion),
        [SEND]: reply,
      })
      const { result, unmount } = renderHook(() => {
        useSession()
        useChat()
        return useSendMessage()
      }, { wrapper: wrapperFor() })
      await tick(10)
      let failure: unknown = null
      await act(async () => {
        failure = await result.current.mutateAsync({ text: "Why is line 2 in review?" }).catch((e: unknown) => e)
      })
      await tick(10)
      if (kind === "refused") {
        expect(failure).toBeInstanceOf(ApiError)
        expect((failure as ApiError).detail).toBe(refusalChatWait.detail)
      } else {
        expect(failure).toBeInstanceOf(RequestFailed)
        expect((failure as RequestFailed).status).toBe(500)
      }
      expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length]).toEqual([2, 2])
      unmount()
    }
  })
})

describe("the quick action (FR-014)", () => {
  it("posts with no body and reads the chat and the session once more, answered or refused", async () => {
    for (const reply of [json({ kind: "terms" }), json(refusalChatWait, 409)]) {
      resetQueries()
      const mock = mockApi({
        "GET /api/health": json(health),
        "GET /api/session": json(idle),
        [CHAT]: sequence(json(chatQuestion), json(chatTerms)),
        [GO]: reply,
      })
      const { result, unmount } = renderHook(() => {
        useSession()
        return { chat: useChat(), go: useTermsAction() }
      }, { wrapper: wrapperFor() })
      await tick(10)
      await act(async () => {
        await result.current.go.mutateAsync().catch(() => undefined)
      })
      await tick(10)
      expect(mock.calls(GO).map((r) => r.body)).toEqual([null])
      expect([mock.calls(CHAT).length, mock.calls("GET /api/session").length]).toEqual([2, 2])
      expect(result.current.chat.data?.entries).toHaveLength(chatTerms.entries.length)
      unmount()
    }
  })
})
