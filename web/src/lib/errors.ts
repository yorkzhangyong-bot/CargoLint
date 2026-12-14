// The sentence a control shows for an action that did not go through (spec FR-037; contracts/ui.md §2, §3.1): the
// API's reason for a refusal, the front end's sentence for a 413 or for a request that failed while the API answers,
// nothing when the API cannot be reached (the shell's notice says that).
import { ApiError, ApiUnreachable, DownloadBrokeOff, RequestFailed } from "@/api/client"

import { ANSWER_BROKE_OFF, DOWNLOAD_BROKE_OFF, READ_BROKE_OFF, requestFailed } from "./copy"

export interface SentenceOptions {
  tooLarge?: string // the sentence for a body the API stopped reading (413), which carries no sentence of the product
  // the sentence for a request that failed, in place of "The request failed: …"; not for one that timed out, which
  // shows as every request that got no answer (the author's decision of 2026-12-14)
  failed?: string
  read?: boolean // a read, which no control sent: its answer that broke off says no more than that
}

export function sentenceOf(error: unknown, options: SentenceOptions = {}): string | null {
  if (!error || error instanceof ApiUnreachable) return null
  if (error instanceof ApiError) return error.status === 413 && options.tooLarge ? options.tooLarge : error.detail
  if (error instanceof DownloadBrokeOff) return DOWNLOAD_BROKE_OFF
  if (error instanceof RequestFailed) {
    // A 2xx fails only when its body broke off on its way. The API had no error, so no sentence says that it had, and
    // `failed` does not stand in: a file's upload was sent (the author's decisions of 2026-12-14).
    const brokeOff = error.status !== null && error.status >= 200 && error.status < 300
    if (brokeOff) return options.read ? READ_BROKE_OFF : ANSWER_BROKE_OFF
    return (error.timedOut ? undefined : options.failed) ?? requestFailed(error.status)
  }
  return null
}

/** Whether the API refused the action with a reason of its own (as opposed to a request that failed). */
export function isRefusal(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** Whether a request that starts a job was answered 202, though that answer broke off on its way: the job runs, so its
 * control goes on as after any 202 (the author's decision of 2026-12-14). Only a body that broke off makes a
 * RequestFailed of 202; the 201 of a session that was opened for the request is no such answer. */
export function startedAnyway(error: unknown): boolean {
  return error instanceof RequestFailed && error.status === 202
}
