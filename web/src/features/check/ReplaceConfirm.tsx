// The replace confirm (spec FR-010; contracts/ui.md §3.1): the API's question and the open shipment's four counts as the
// API returns them, "Download CSV first", "Cancel" and "Replace". It takes the focus when it opens; "Cancel" leaves
// everything as it is and gives the focus back.
import { useEffect, useRef } from "react"

import { useDownload } from "@/api/mutations"
import type { ConfirmData } from "@/api/types"
import { CANCEL, REPLACE, REPLACE_CSV, replaceCounts } from "@/lib/copy"

import { SMALL } from "./styles"

export function ReplaceConfirm({ question, counts, onCancel, onReplace }: {
  question: string
  counts: ConfirmData
  onCancel: () => void
  onReplace: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const download = useDownload()
  useEffect(() => box.current?.focus(), [])
  return (
    <div ref={box} tabIndex={-1} role="alertdialog" aria-label={question} data-testid="replace-confirm"
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      className="mx-[18px] mb-4 flex flex-col gap-2.5 rounded-[10px] border border-warn-line bg-warn-soft px-4 py-3.5 focus-visible:shadow-focus focus-visible:outline-none">
      <div className="font-semibold break-words">{question}</div>
      <div className="text-[13px] leading-relaxed text-[#3F3F46]">{replaceCounts(counts)}</div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" data-testid="replace-csv" onClick={() => download.mutate("/session/export.csv")} className={SMALL}>
          {REPLACE_CSV}
        </button>
        <button type="button" data-testid="replace-cancel" onClick={onCancel} className={SMALL}>{CANCEL}</button>
        <button type="button" data-testid="replace-yes" onClick={onReplace}
          className="min-h-9 rounded-control bg-warn px-3 py-1.5 text-[13px] font-medium text-white focus-visible:shadow-focus focus-visible:outline-none">
          {REPLACE}
        </button>
      </div>
    </div>
  )
}
