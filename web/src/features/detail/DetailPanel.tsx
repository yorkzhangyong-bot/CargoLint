// The detail panel beside the table (spec FR-016 to FR-025; contracts/ui.md §4): a head that stays, a body that
// scrolls, a foot that stays. The panel reads the line's detail for the clerk's unsent pick; every value, mark,
// pre-selection and availability is the API's answer. A line a job covers has its controls disabled with the API's
// reason; a checking line shows the shimmer in place of the blocks. When the line's read failed and no answer is held,
// the panel asks to be closed: the box under the header shows the failure.
import { useEffect, useState } from "react"

import { slotTaken, useDetail } from "@/api/queries"
import type { SessionView } from "@/api/types"
import { Notice } from "@/components/Notice"
import { JUMPS, lineOf, replyFields } from "@/lib/copy"

import { StatusChip } from "../check/StatusChip"
import type { RowOverride } from "../check/LineTable"
import { Actions } from "./Actions"
import { Block1 } from "./Block1"
import { Block2 } from "./Block2"
import { Block3 } from "./Block3"
import { Block4 } from "./Block4"
import { DeleteConfirm } from "./DeleteConfirm"
import { Summary } from "./Summary"
import { chosenCode, type PickApi, selectedHs6, usePick } from "./usePick"

const PANEL = "flex h-[900px] min-w-0 flex-[1_1_380px] flex-col rounded-card border border-line bg-white shadow-card"

function jump(event: React.MouseEvent, id: string) {
  event.preventDefault()
  document.getElementById(id)?.scrollIntoView?.({ block: "start", behavior: "smooth" })
}

export function DetailPanel({ lineNo, lineCount, session, snapshotCaption, onRow, onDeleted, onFailed }: {
  lineNo: number
  lineCount: number
  session: SessionView
  snapshotCaption: string
  onRow?: (override: RowOverride | null) => void
  onDeleted?: (lineNo: number) => void
  onFailed?: () => void
}) {
  const [version, setVersion] = useState<number | null>(null)
  const pickApi: PickApi = usePick(lineNo, version)
  const read = useDetail(lineNo, pickApi.pick)
  const detail = read.data

  useEffect(() => {
    if (detail && detail.line_no === lineNo) setVersion(detail.version_no)
  }, [detail, lineNo])

  useEffect(() => {
    if (read.isError && read.data === undefined) onFailed?.()
  }, [read.isError, read.data, onFailed])

  useEffect(() => {
    onRow?.(detail && detail.line_no === lineNo
      ? { lineNo, code: detail.status.code, confidence: detail.status.confidence } : null)
  }, [detail, lineNo, onRow])

  useEffect(() => () => onRow?.(null), [onRow])

  if (!detail || detail.line_no !== lineNo) {
    return <aside data-testid="detail-panel" aria-label="Line details" aria-busy="true" className={PANEL} />
  }
  const s = detail.status
  const red = s.colour === "red"
  const checking = s.colour === "gray"
  const covered = s.activity !== null
  const selected = selectedHs6(detail, pickApi.pick)
  const chosen = chosenCode(detail, pickApi.pick)
  const top = detail.top
  return (
    <aside data-testid="detail-panel" aria-label="Line details" className={PANEL}>
      <div className="px-[18px] pt-4">
        <div data-testid="detail-head" className="flex items-center justify-between gap-2.5">
          <span className="text-xs text-ink-3">{lineOf(detail.line_no, lineCount)}</span>
          <StatusChip badge={s.badge} colour={s.colour} accepted={s.accepted} title={s.status_text} />
        </div>
        <div data-testid="detail-description" className="mt-1.5 text-base leading-snug font-semibold break-words">
          {detail.block1.description}
        </div>
        <div data-testid="detail-status" className="mt-1 text-[13px] leading-normal text-ink-2 break-words">{s.status_text}</div>
        {top.contradiction_note && (
          <Notice look="warn" testId="contradiction" className="mt-2">{top.contradiction_note}</Notice>
        )}
        {top.extracted && (
          <div data-testid="reply-fields" className="mt-2 text-[13px] text-ink-2 break-words">
            {replyFields(top.extracted.material, top.extracted.part_name, top.extracted.use)}
          </div>
        )}
        {!red && !checking && <Summary detail={detail} selected={selected} chosen={chosen} snapshotCaption={snapshotCaption} />}
        <nav aria-label="Jump to evidence" className="mt-3 flex flex-wrap gap-1.5 border-b border-line-soft pb-3">
          {JUMPS.map((name, i) => (
            <a key={name} href={`#block-${i + 1}`} data-testid={`jump-${i + 1}`} onClick={(e) => jump(e, `block-${i + 1}`)}
              className="rounded-full border border-line-soft px-2.5 py-1 text-xs font-medium text-[#3F3F46] focus-visible:shadow-focus focus-visible:outline-none">
              {name}
            </a>
          ))}
        </nav>
      </div>
      <div className="flex min-h-0 flex-auto flex-col gap-5 overflow-y-auto px-[18px] pt-1 pb-4">
        {checking ? (
          <div data-testid="detail-checking" className="mt-3 flex flex-col gap-2.5">
            <div className="h-3.5 w-[70%] animate-pulse rounded-md bg-[#EEF0F6]" />
            <div className="h-3.5 w-[90%] animate-pulse rounded-md bg-[#EEF0F6]" />
            <div className="h-3.5 w-[55%] animate-pulse rounded-md bg-[#EEF0F6]" />
            <div className="text-[13px] text-ink-3">{s.status_text}</div>
          </div>
        ) : (
          <>
            <Block1 key={`b1-${detail.line_no}-${detail.version_no}`} detail={detail} covered={covered} slotTaken={slotTaken(session)} />
            <Block2 key={`b2-${detail.line_no}-${detail.version_no}`} detail={detail} selected={selected} pickApi={pickApi}
              disabled={covered} />
            <Block3 detail={detail} />
            <Block4 detail={detail} chosen={chosen} pickApi={pickApi} disabled={covered} />
          </>
        )}
      </div>
      <div className="mt-auto border-t border-line-soft px-[18px] py-3.5">
        <Actions detail={detail} selected={selected} chosen={chosen} pickApi={pickApi} disabled={covered}
          waiting={pickApi.typing || read.isPlaceholderData}>
          <DeleteConfirm key={detail.line_no} lineNo={detail.line_no} disabled={covered} onDeleted={onDeleted} />
        </Actions>
      </div>
    </aside>
  )
}
