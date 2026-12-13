// Block 1, the description (spec FR-019, FR-026; contracts/ui.md §4): the original text, the stop-word check (or the
// reason line alone when it states the result), the customs wording caption, the reason line; the description field
// with "Re-check this line"; on a line that asks the shipper, the question with "Copy question" and the reply box with
// "Apply reply and re-check". Every text is the API's, rendered as text; the API's refusals show under their field. The
// reply waits for the session's job slot ("Wait for the running check"), as the API takes no reply then; on a line a job
// covers every control here is disabled with the API's reason.
import { useState } from "react"

import { useRecheck, useReply } from "@/api/mutations"
import type { LineDetail } from "@/api/types"
import {
  APPLY_REPLY,
  COPY_FAILED,
  COPY_QUESTION,
  DESCRIPTION_CHECK,
  EDIT_DESCRIPTION,
  JUMPS,
  ORIGINAL,
  QUESTION,
  RECHECK,
  RECHECK_HINT,
  REPLY,
  REPLY_PLACEHOLDER,
  WAIT,
} from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"

import { FIELD, PRIMARY, SMALL } from "../check/styles"
import { BlockTitle } from "./BlockTitle"
import { copyText } from "./copyText"

export function Block1({ detail, covered, slotTaken }: { detail: LineDetail; covered: boolean; slotTaken: boolean }) {
  const b = detail.block1
  const n = detail.line_no
  const red = detail.status.colour === "red"
  const [failed, setFailed] = useState(false)
  const [text, setText] = useState(b.description)
  const [reply, setReply] = useState("")
  const recheck = useRecheck()
  const applyReply = useReply()
  const recheckError = sentenceOf(recheck.error)
  const replyError = sentenceOf(applyReply.error)
  const replyReason = covered ? detail.actions.accept_reason : slotTaken ? WAIT : null
  return (
    <section id="block-1" data-testid="block-1" className="flex scroll-mt-2 flex-col gap-3">
      <BlockTitle>{JUMPS[0]}</BlockTitle>
      <div className="text-[13px]">
        <span className="text-ink-3">{ORIGINAL}</span>
        <div className="mt-0.5 break-words">{b.original}</div>
      </div>
      {!(red && b.reason_is_stop_word) && (
        <div data-testid="description-check" className="flex items-start gap-2 rounded-control bg-[#FAFAFA] px-3 py-2.5 text-[13px] leading-normal">
          <span className="font-semibold whitespace-nowrap">{DESCRIPTION_CHECK}</span>
          <span className="break-words">{b.stop_word_check}</span>
        </div>
      )}
      {b.wording_caption && <div className="text-xs text-ink-3 break-words">{b.wording_caption}</div>}
      {b.reason_line && <div className="text-[13px] leading-relaxed break-words">{b.reason_line}</div>}
      <label htmlFor={`edit-${n}`} className="text-[13px] font-medium">{EDIT_DESCRIPTION}</label>
      <textarea id={`edit-${n}`} data-testid="edit-description" rows={2} value={text} disabled={covered}
        onChange={(e) => setText(e.target.value)} className={`${FIELD} resize-y text-[13px]`} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="recheck" disabled={covered || recheck.isPending} className={SMALL}
          onClick={() => recheck.mutate({ lineNo: n, description: text })}>
          {RECHECK}
        </button>
        <span className="text-xs text-ink-3">{RECHECK_HINT}</span>
      </div>
      {recheckError && <div data-testid="recheck-error" role="alert" className="text-[13px] text-danger break-words">{recheckError}</div>}
      {red && b.question && (
        <div data-testid="question" className="flex flex-col gap-2 rounded-control border border-ask-line bg-ask-bg px-3 py-3 text-[13px] leading-relaxed">
          <div className="font-semibold text-[#1E3A8A]">{QUESTION}</div>
          <div className="whitespace-pre-line break-words select-all">{b.question}</div>
          <div>
            <button type="button" data-testid="copy-question" className={SMALL}
              onClick={async () => setFailed(!(await copyText(b.question ?? "")))}>
              {COPY_QUESTION}
            </button>
          </div>
          {failed && <div role="alert" className="text-danger">{COPY_FAILED}</div>}
        </div>
      )}
      {red && (
        <>
          <label htmlFor={`reply-${n}`} className="text-[13px] font-medium">{REPLY}</label>
          <textarea id={`reply-${n}`} data-testid="reply-box" rows={3} placeholder={REPLY_PLACEHOLDER} value={reply}
            disabled={covered} onChange={(e) => setReply(e.target.value)} className={`${FIELD} resize-y text-[13px]`} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-testid="apply-reply" disabled={covered || slotTaken || applyReply.isPending}
              aria-describedby={replyReason ? `reply-reason-${n}` : undefined} className={`${PRIMARY} min-h-9 px-3 py-1.5 text-[13px]`}
              onClick={() => applyReply.mutate({ lineNo: n, text: reply })}>
              {APPLY_REPLY}
            </button>
            {replyReason && <span id={`reply-reason-${n}`} data-testid="reply-reason" className="text-xs text-ink-3">{replyReason}</span>}
          </div>
          {replyError && <div data-testid="reply-error" role="alert" className="text-[13px] text-danger break-words">{replyError}</div>}
        </>
      )}
    </section>
  )
}
