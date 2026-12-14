// The goods-description tab (spec FR-007; contracts/ui.md §3.1): one description per line, "Check lines" sending each
// non-empty line as one description (the origin only while no shipment is open), the "Try:" chips that fill the box and
// send nothing, the notice line. A refusal or a failed request shows under the box until the next edit or check, and the
// box keeps its text; after a 202 the box is emptied, unless the clerk typed in it while the request ran, and so it is
// after a 202 whose answer broke off on its way, which shows its sentence as well. A taken slot does not disable it:
// the lines wait in the queue.
import { useLayoutEffect, useRef } from "react"

import { useCheckText } from "@/api/mutations"
import type { SessionView } from "@/api/types"
import {
  CHECK_LINES,
  GOODS_LABEL,
  GOODS_PLACEHOLDER,
  NOTICE_LINE,
  TEXT_TOO_LONG,
  TRY,
  TRY_EXAMPLES,
  tryLabel,
} from "@/lib/copy"
import { sentenceOf, startedAnyway } from "@/lib/errors"

import { OriginPicker } from "./OriginPicker"
import { FIELD, PRIMARY } from "./styles"
import { useUnsentInput } from "./unsentInput"

export function GoodsBox({ session, snapshotCaption }: { session: SessionView; snapshotCaption: string }) {
  const { goods: text, setGoods: setText, goodsError: error, setGoodsError: setError, goodsHadFocus } = useUnsentInput()
  const check = useCheckText()
  const box = useRef<HTMLTextAreaElement>(null)
  const descriptions = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "")

  // When the box had the focus as it went (the screen starting over for a new session, the notice that the API cannot
  // be reached, the password field), it gets the focus back with the caret at the end, so typing goes on (FR-038).
  useLayoutEffect(() => {
    const element = box.current
    if (element && goodsHadFocus.current) {
      goodsHadFocus.current = false
      element.focus()
      element.setSelectionRange(element.value.length, element.value.length)
    }
    return () => {
      goodsHadFocus.current = element !== null && document.activeElement === element
    }
  }, [goodsHadFocus])

  function edit(next: string) {
    setText(next)
    setError(null)
  }

  function submit() {
    const sent = text
    const empty = () => setText((current) => (current === sent ? "" : current))
    setError(null)
    // Through the promise, not callbacks of this box: a check whose request found the session lost runs in the new
    // session while the screen starts over, so the text it sent must not stay, and the refusal it got shows here.
    check.mutateAsync(session.shipment ? { descriptions } : { descriptions, origin: session.origin })
      .then(empty, (e: unknown) => {
        if (startedAnyway(e)) empty()                    // the 202 came, so the check runs: as after any 202
        setError(sentenceOf(e, { tooLarge: TEXT_TOO_LONG }))
      })
  }

  return (
    <div className="flex flex-col gap-3 px-[18px] py-4">
      <textarea ref={box} data-testid="goods-box" aria-label={GOODS_LABEL} placeholder={GOODS_PLACEHOLDER} rows={3}
        value={text} onChange={(e) => edit(e.target.value)} className={`${FIELD} resize-y leading-relaxed`} />
      {error && <div data-testid="goods-error" role="alert" className="text-[13px] text-danger">{error}</div>}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-ink-3">{TRY}</span>
        {TRY_EXAMPLES.map((example) => (
          <button key={example} type="button" data-testid="try-chip" title={example} onClick={() => edit(example)}
            className="min-h-[30px] rounded-full border border-line-soft bg-[#FAFAFA] px-3 py-1 text-[13px] text-[#3F3F46] focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none">
            {tryLabel(example)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <span data-testid="notice-line" className="flex max-w-xl items-start gap-1.5 text-[13px] text-ink-3">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
            <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
          </svg>
          {NOTICE_LINE}
        </span>
        <div className="flex flex-wrap items-start gap-2.5">
          <OriginPicker session={session} snapshotCaption={snapshotCaption} />
          <button type="button" data-testid="check-lines" disabled={descriptions.length === 0 || check.isPending}
            onClick={submit} className={PRIMARY}>
            {CHECK_LINES}
          </button>
        </div>
      </div>
    </div>
  )
}
