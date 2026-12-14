// The sentence a control shows for an action that did not go through (spec FR-037; contracts/ui.md §2, §3.1): the
// API's reason for a refusal, the front end's sentence for a 413 or for a request that failed while the API answers,
// nothing when the API cannot be reached (the shell's notice says that).
import { ApiError, ApiUnreachable, RequestFailed } from "@/api/client"

import { requestFailed } from "./copy"

export interface SentenceOptions {
  tooLarge?: string // the sentence for a body the API stopped reading (413), which carries no sentence of the product
  // the sentence for a request that failed, in place of "The request failed: …"; not for one that timed out, which
  // shows as every request that got no answer (the author's decision of 2026-12-14)
  failed?: string
}

export function sentenceOf(error: unknown, options: SentenceOptions = {}): string | null {
  if (!error || error instanceof ApiUnreachable) return null
  if (error instanceof ApiError) return error.status === 413 && options.tooLarge ? options.tooLarge : error.detail
  if (error instanceof RequestFailed) return (error.timedOut ? undefined : options.failed) ?? requestFailed(error.status)
  return null
}

/** Whether the API refused the action with a reason of its own (as opposed to a request that failed). */
export function isRefusal(error: unknown): error is ApiError {
  return error instanceof ApiError
}
