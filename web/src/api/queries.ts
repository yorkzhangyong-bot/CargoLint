// The reads of the React UI and their polling (feature 039; data-model.md §2 to §4; research R-06). TanStack Query holds
// the server state: one query per read, polled every second while the session's job slot is taken and not at all
// otherwise; /api/health is read every 2 s while the API cannot be reached. The chat (feature 040) is polled by its own
// answer: every second while that says no message can be sent. A small store beside it holds what the shell
// shows: the API cannot be reached, the session was lost, a read failed. Nothing here decides a route, a count, a lock,
// an availability or a pre-selection: whether the slot is taken and whether a job covers a line are read from answers.
import {
  MutationCache,
  QueryCache,
  QueryClient,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"

import { sentenceOf } from "@/lib/errors"

import { ApiError, ApiUnreachable, api, onSessionLost } from "./client"
import type {
  ChatView,
  CostView,
  DataView,
  EmailView,
  Health,
  JobView,
  LineDetail,
  LinesView,
  Origins,
  QualityView,
  RulesView,
  SessionView,
} from "./types"

export const POLL_MS = 1000
export const HEALTH_POLL_MS = 2000
export const TYPED_DELAY_MS = 300

// --------------------------------------------------------------------------- what the shell shows
export interface Connection {
  unreachable: boolean
  sessionLost: boolean
  sessionNo: number // 0 at the start, one more each time a new session replaces a lost one
  failedRead: { key: string; sentence: string } | null
  jobErrors: string[]
  openLine: number | null
}

const initial: Connection = {
  unreachable: false, sessionLost: false, sessionNo: 0, failedRead: null, jobErrors: [], openLine: null,
}
let connection: Connection = initial
const subscribers = new Set<() => void>()

function update(patch: Partial<Connection>): void {
  connection = { ...connection, ...patch }
  for (const notify of subscribers) notify()
}

function subscribe(notify: () => void): () => void {
  subscribers.add(notify)
  return () => subscribers.delete(notify)
}

export function useConnection(): Connection {
  return useSyncExternalStore(subscribe, () => connection)
}

export const shell = {
  dismissSessionLost: () => update({ sessionLost: false }),
  dismissFailedRead: () => update({ failedRead: null }),
  dismissJobError: (index: number) => update({ jobErrors: connection.jobErrors.filter((_, i) => i !== index) }),
  addJobError: (text: string) => update({ jobErrors: [...connection.jobErrors, text] }),
  lineOpened: () => update({ openLine: null }),
  markUnreachable: () => update({ unreachable: true }),
}

/** For the tests: the shell's store as at the start, and no tracked job. */
export function resetQueries(): void {
  connection = initial
  tracked.clear()
  awaitingEnd = false
}

// --------------------------------------------------------------------------- the query client
function isHealth(query: { queryKey: readonly unknown[] }): boolean {
  return query.queryKey[0] === "health"
}

export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (error instanceof ApiUnreachable) {
          update({ unreachable: true })
        } else if (error instanceof ApiError && error.status === 401) {
          if (!isHealth(query)) void client.invalidateQueries({ queryKey: ["health"] })   // the gate was set: the password is asked
        } else {
          // a read the API refused, with its reason, or one that failed while the API answers: the box under the header
          const sentence = sentenceOf(error, { read: true })
          if (sentence !== null) update({ failedRead: { key: query.queryHash, sentence } })
        }
      },
      onSuccess: (data, query) => {
        if (connection.failedRead?.key === query.queryHash) update({ failedRead: null })
        if (query.queryKey[0] === "session") {
          // A read of the list may have been answered while a job still ran and the session's just after it ended:
          // when a job is seen to end, the reads it changes run once more (FR-012).
          if (slotTaken(data as SessionView)) awaitingEnd = true
          else if (awaitingEnd) {
            awaitingEnd = false
            void client.invalidateQueries({ predicate: (q) => AFTER_A_JOB.has(String(q.queryKey[0])) })
          }
        }
        if (isHealth(query) && connection.unreachable) {
          update({ unreachable: false })                                 // the API answers again: every read again
          void client.invalidateQueries({ predicate: (q) => !isHealth(q) })
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (error instanceof ApiUnreachable) update({ unreachable: true })
        else if (error instanceof ApiError && error.status === 401) void client.invalidateQueries({ queryKey: ["health"] })
      },
    }),
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, staleTime: 500 },
      mutations: { retry: false },
    },
  })
  onSessionLost(() => {
    // A new session replaced the lost one (spec FR-004): nothing read for the lost session stays, no job of it is
    // tracked or alerted, no read of it is boxed, and the screens read again for the new session, so the Check shipment
    // screen starts empty.
    tracked.clear()
    awaitingEnd = false
    client.removeQueries({ predicate: (q) => !isHealth(q) })
    update({ sessionLost: true, sessionNo: connection.sessionNo + 1, jobErrors: [], failedRead: null })
  })
  return client
}

// --------------------------------------------------------------------------- health and the gate
export type HealthState = { kind: "open"; health: Health } | { kind: "gate"; detail: string }

export function useHealth() {
  const { unreachable } = useConnection()
  return useQuery<HealthState>({
    queryKey: ["health"],
    queryFn: async () => {
      try {
        return { kind: "open", health: await api<Health>("/health") }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return { kind: "gate", detail: error.detail }
        throw error
      }
    },
    refetchInterval: unreachable ? HEALTH_POLL_MS : false,
    staleTime: Infinity,
  })
}

/** Whether the app may read: the API answers and no password is asked. */
export function useReady(): boolean {
  const { unreachable } = useConnection()
  const health = useHealth()
  return !unreachable && health.data?.kind === "open"
}

// --------------------------------------------------------------------------- the session, the list, the detail
export function slotTaken(session: SessionView | null | undefined): boolean {
  return !!session && (session.job !== null || session.queue.length > 0)
}

/** A check runs: the slot's job is a running check (data-model.md §6). */
export function checkRuns(session: SessionView | null | undefined): boolean {
  return !!session?.job && session.job.kind === "check" && session.job.state === "running"
}

export function useSession() {
  const ready = useReady()
  return useQuery<SessionView>({
    queryKey: ["session"],
    queryFn: () => api<SessionView>("/session"),
    enabled: ready,
    refetchInterval: (query) => (slotTaken(query.state.data) ? POLL_MS : false),
  })
}

export function useLines() {
  const ready = useReady()
  const session = useSession().data
  return useQuery<LinesView>({
    queryKey: ["lines"],
    queryFn: () => api<LinesView>("/session/lines"),
    enabled: ready,
    refetchInterval: slotTaken(session) ? POLL_MS : false,
  })
}

/** The clerk's unsent choice in the panel (data-model.md §3): sent only as the detail's query parameters. */
export interface Pick {
  hs6?: string
  level?: string
  picked?: string
}

export function useDetail(lineNo: number | null, pick: Pick) {
  const ready = useReady()
  return useQuery<LineDetail>({
    queryKey: ["line", lineNo, pick.hs6 ?? null, pick.level ?? null, pick.picked ?? null],
    queryFn: () => api<LineDetail>(`/session/lines/${lineNo}`, {
      query: { hs6: pick.hs6, level: pick.level, picked: pick.picked },
    }),
    enabled: ready && lineNo !== null,
    placeholderData: (previous) => (previous?.line_no === lineNo ? previous : undefined),
    refetchInterval: (query) => (query.state.data?.status.activity ? POLL_MS : false),
  })
}

/** The pick and its rules (data-model.md §3): another HS-6 clears the level and the pick; opening or closing a level
 * clears the pick; a typed code reaches the pick 300 ms after the last keystroke; a new line or version drops it.
 * `typing` holds while the field holds a code that has not reached the pick yet. */
export function usePick(lineNo: number | null, versionNo: number | null) {
  const [pick, setPick] = useState<Pick>({})
  const [typed, setTyped] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    setPick({})
    setTyped(null)
  }, [lineNo, versionNo])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  const selectHs6 = useCallback((hs6: string) => {
    if (timer.current) clearTimeout(timer.current)
    setTyped(null)
    setPick({ hs6 })
  }, [])
  const typeHs6 = useCallback((text: string) => {
    setTyped(text)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setPick({ hs6: text }), TYPED_DELAY_MS)
  }, [])
  const openLevel = useCallback((level: string | undefined) => {
    setPick((current) => ({ hs6: current.hs6, level }))
  }, [])
  const choose = useCallback((picked: string) => {
    setPick((current) => ({ ...current, picked }))
  }, [])
  const reset = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    setTyped(null)
    setPick({})
  }, [])
  const typing = typed !== null && typed !== pick.hs6
  return { pick, typed, typing, selectHs6, typeHs6, openLevel, choose, reset }
}

// --------------------------------------------------------------------------- the jobs the client started
const tracked = new Set<string>()
const AFTER_A_JOB = new Set(["lines", "line", "email", "cost"])
let awaitingEnd = false

/** Remembers a job the client started (every 202 and the slot's job), to read it once when it has ended. */
export function trackJob(jobId: string | null | undefined): void {
  if (jobId) {
    tracked.add(jobId)
    awaitingEnd = true
  }
}

/** Reads each tracked job that left the slot and the queue once: a failed one's error becomes a dismissible alert; the
 * check of a single typed line opens that line (data-model.md §2). Runs on both screens. */
export function useJobWatcher(): void {
  const client = useQueryClient()
  const session = useSession().data
  useEffect(() => {
    if (!session) return
    trackJob(session.job?.job_id)
    const waiting = new Set([session.job?.job_id, ...session.queue.map((e) => e.job_id)])
    for (const jobId of [...tracked]) {
      if (waiting.has(jobId)) continue
      tracked.delete(jobId)
      void client
        .fetchQuery({ queryKey: ["job", jobId], queryFn: () => api<JobView>(`/session/jobs/${jobId}`), staleTime: 0 })
        .then((job) => {
          if (job.state === "failed" && job.error) shell.addJobError(job.error)
          if (job.kind === "check" && job.line_nos?.length === 1 && !job.file_name) update({ openLine: job.line_nos[0] })
        })
        .catch(() => undefined)
    }
  }, [client, session])
}

/** The label of a queue entry's job while the session's slot holds no job: it waits for another session's check. */
export function useWaitingLabel(jobId: string, enabled: boolean) {
  const ready = useReady()
  return useQuery<JobView>({
    queryKey: ["job", jobId, "waiting"],
    queryFn: () => api<JobView>(`/session/jobs/${jobId}`),
    enabled: ready && enabled,
    refetchInterval: enabled ? POLL_MS : false,
  })
}

// --------------------------------------------------------------------------- the other reads
export function useOrigins() {
  const ready = useReady()
  return useQuery<Origins>({ queryKey: ["origins"], queryFn: () => api<Origins>("/origins"), enabled: ready, staleTime: Infinity })
}

/** The email draft, read again when the list changes while a line asks the shipper. While the next draft loads, the
 * previous one of the same language stays; a draft of the other language never stands in for it. */
export function useEmail(lang: string, lines: LinesView | undefined) {
  const ready = useReady()
  const asking = (lines?.summary.ask ?? 0) > 0
  const signature = useMemo(
    () => (lines ? lines.lines.map((r) => `${r.line_no}:${r.version_no}:${r.badge}:${r.status_text}`).join("|") : ""),
    [lines],
  )
  return useQuery<EmailView>({
    queryKey: ["email", lang, signature],
    queryFn: () => api<EmailView>("/session/email", { query: { lang } }),
    enabled: ready && asking,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === lang ? previous : undefined),
  })
}

export function useRules() {
  const ready = useReady()
  return useQuery<RulesView>({ queryKey: ["rules"], queryFn: () => api<RulesView>("/session/rules"), enabled: ready })
}

export function useCost(enabled: boolean) {
  const ready = useReady()
  return useQuery<CostView>({ queryKey: ["cost"], queryFn: () => api<CostView>("/session/cost"), enabled: ready && enabled })
}

export function useData(enabled: boolean) {
  const ready = useReady()
  return useQuery<DataView>({ queryKey: ["data"], queryFn: () => api<DataView>("/admin/data"), enabled: ready && enabled })
}

export function useQuality(enabled: boolean) {
  const ready = useReady()
  return useQuery<QualityView>({ queryKey: ["quality"], queryFn: () => api<QualityView>("/admin/quality"), enabled: ready && enabled })
}

// --------------------------------------------------------------------------- the chat (feature 040)
/** The chat of the Admin screen (specs/040-admin-agent-chat/contracts/ui.md §3): read when its section opens, and again
 * every second while its own answer says that no message can be sent; not otherwise. */
export function useChat() {
  const ready = useReady()
  return useQuery<ChatView>({
    queryKey: ["chat"],
    queryFn: () => api<ChatView>("/session/chat"),
    enabled: ready,
    refetchInterval: (query) => (query.state.data?.can_send === false ? POLL_MS : false),
  })
}
