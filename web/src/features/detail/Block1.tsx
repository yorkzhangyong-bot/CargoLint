// Block 1, the description (spec FR-019; contracts/ui.md §4): the original text, the stop-word check (or the reason line
// alone when it states the result), the customs wording caption, the reason line and, on a line that asks the shipper,
// the question with "Copy question". Every text is the API's, rendered as text.
import { useState } from "react"

import type { LineDetail } from "@/api/types"
import { COPY_FAILED, COPY_QUESTION, DESCRIPTION_CHECK, JUMPS, ORIGINAL, QUESTION } from "@/lib/copy"

import { BlockTitle } from "./BlockTitle"
import { copyText } from "./copyText"
import { SMALL } from "../check/styles"

export function Block1({ detail, children }: { detail: LineDetail; children?: React.ReactNode }) {
  const b = detail.block1
  const red = detail.status.colour === "red"
  const [failed, setFailed] = useState(false)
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
      {children}
    </section>
  )
}
