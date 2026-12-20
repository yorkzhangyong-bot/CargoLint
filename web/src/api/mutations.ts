// One function per action of the two screens (plan "Action-to-endpoint map"). Each action calls an endpoint of feature
// 035 and, when it settles, answered or failed, invalidates the reads it may have changed: the API may have stored a
// write before its request failed, so the screen then shows what the API actually stored (the author's decision of
// 2026-12-11; spec FR-037). A job's reference from a 202 is tracked, so that its end is read once.
import { type QueryClient, useMutation, type UseMutationOptions, useQueryClient } from "@tanstack/react-query"

import { api, download, saveFile } from "./client"
import { trackJob } from "./queries"
import type {
  AcceptAllResult,
  AcceptResult,
  AskResult,
  DecisionResult,
  Deleted,
  FileCheckStarted,
  JobStarted,
  LineJobStarted,
  MessageSent,
  OriginChanged,
  Rules,
} from "./types"

type Keys = ReadonlyArray<readonly unknown[]>

const SESSION_READS: Keys = [["session"], ["lines"]]

function lineReads(lineNo: number): Keys {
  return [...SESSION_READS, ["line", lineNo]]
}

async function invalidate(client: QueryClient, keys: Keys): Promise<void> {
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })))
}

function useAction<V, R>(call: (vars: V) => Promise<R>, reads: (vars: V, failed: boolean) => Keys,
  options?: Pick<UseMutationOptions<R, Error, V>, "mutationKey" | "scope">) {
  const client = useQueryClient()
  return useMutation<R, Error, V>({
    ...options,
    mutationFn: async (vars) => {
      const result = await call(vars)
      const jobId = (result as { job_id?: string | null } | undefined)?.job_id
      trackJob(jobId)
      return result
    },
    onSettled: (_result, error, vars) => invalidate(client, reads(vars, error !== null)),
  })
}

// --------------------------------------------------------------------------- starting a check
export function useCheckText() {
  return useAction(
    (vars: { descriptions: string[]; origin?: string }) =>
      api<JobStarted>("/session/checks/text", { method: "POST", json: vars }),
    () => SESSION_READS,
  )
}

export function useCheckSample() {
  return useAction(
    (vars: { origin?: string; confirm: boolean }) =>
      api<FileCheckStarted>("/session/checks/sample", { method: "POST", json: vars }),
    () => SESSION_READS,
  )
}

export function useCheckFile() {
  return useAction((vars: { file: File; origin?: string; confirm: boolean }) => {
    const form = new FormData()
    form.append("file", vars.file, vars.file.name)
    if (vars.origin) form.append("origin", vars.origin)
    form.append("confirm", vars.confirm ? "true" : "false")
    return api<FileCheckStarted>("/session/checks/file", { method: "POST", form })
  }, () => SESSION_READS)
}

export function useChangeOrigin() {
  return useAction(
    (vars: { origin: string }) => api<OriginChanged>("/session/origin", { method: "PUT", json: vars }),
    () => [...SESSION_READS, ["line"], ["email"]],
  )
}

// --------------------------------------------------------------------------- deciding
export function useAcceptAll() {
  return useAction(
    () => api<AcceptAllResult>("/session/lines/accept-all", { method: "POST" }),
    () => [...SESSION_READS, ["line"]],
  )
}

export function useDecide() {
  return useAction(
    (vars: { lineNo: number; level: string; code: string }) =>
      api<DecisionResult>(`/session/lines/${vars.lineNo}/decision`, {
        method: "POST",
        json: { level: vars.level, code: vars.code },
      }),
    (vars) => lineReads(vars.lineNo),
  )
}

export function useAccept() {
  return useAction(
    (vars: { lineNo: number }) => api<AcceptResult>(`/session/lines/${vars.lineNo}/accept`, { method: "POST" }),
    (vars) => lineReads(vars.lineNo),
  )
}

export function useAskShipper() {
  return useAction(
    (vars: { lineNo: number; level?: string }) =>
      api<AskResult>(`/session/lines/${vars.lineNo}/ask-shipper`, {
        method: "POST",
        json: vars.level ? { level: vars.level } : {},
      }),
    (vars) => lineReads(vars.lineNo),
  )
}

// --------------------------------------------------------------------------- updating
export function useRecheck() {
  return useAction(
    (vars: { lineNo: number; description: string }) =>
      api<LineJobStarted>(`/session/lines/${vars.lineNo}/recheck`, { method: "POST", json: { description: vars.description } }),
    (vars) => lineReads(vars.lineNo),
  )
}

export function useReply() {
  return useAction(
    (vars: { lineNo: number; text: string }) =>
      api<LineJobStarted>(`/session/lines/${vars.lineNo}/reply`, { method: "POST", json: { text: vars.text } }),
    (vars) => lineReads(vars.lineNo),
  )
}

export function useDeleteLine() {
  return useAction(
    (vars: { lineNo: number }) => api<Deleted>(`/session/lines/${vars.lineNo}`, { method: "DELETE" }),
    // a deleted line is not read again: it is gone, and the panel moves on
    (vars, failed) => (failed ? [...lineReads(vars.lineNo), ["email"]] : [...SESSION_READS, ["email"]]),
  )
}

// --------------------------------------------------------------------------- the chat (feature 040)
const CHAT_READS: Keys = [["chat"], ["session"]]

/** "Send": a question's job comes back with a 202 and is tracked; a message that got a pointer comes back with a 200. */
export function useSendMessage() {
  return useAction(
    (vars: { text: string }) => api<MessageSent>("/session/chat/message", { method: "POST", json: vars }),
    () => CHAT_READS,
  )
}

/** "Go": the quick action, which adds the clerk's question and the terms answer to the conversation. */
export function useTermsAction() {
  return useAction(
    () => api<{ kind: string }>("/session/chat/terms", { method: "POST" }),
    () => CHAT_READS,
  )
}

// --------------------------------------------------------------------------- the rules and the downloads
/** Writes of the rules run one after another, so the last change the operator made is the one the API keeps. */
export const RULES_WRITE = ["rules-write"] as const

export function useSetRules() {
  return useAction(
    (vars: { threshold?: number; hybrid?: boolean }) => api<Rules>("/session/rules", { method: "PUT", json: vars }),
    () => [["rules"], ...SESSION_READS, ["line"]],
    { mutationKey: [...RULES_WRITE], scope: { id: RULES_WRITE[0] } },
  )
}

/** Saves the API's CSV or audit trail under the API's file name. */
export function useDownload() {
  return useMutation<void, Error, string>({
    mutationFn: async (path) => {
      const file = await download(path)
      saveFile(file.name, file.blob)
    },
  })
}
