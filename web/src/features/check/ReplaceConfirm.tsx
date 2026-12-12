// The replace confirm (spec FR-010; contracts/ui.md §3.1): the API's question and the open shipment's four counts as the
// API returns them, "Download CSV first", "Cancel" and "Replace". It takes the focus when it opens; "Cancel" leaves
// everything as it is and gives the focus back; while the request of "Replace" runs, neither "Replace" nor "Cancel"
// (nor Escape) can be pressed, since that request replaces the shipment whatever the confirm does. A download that did
// not go through says why in the confirm.
import { useEffect, useRef } from "react"

import { useDownload } from "@/api/mutations"
import type { ConfirmData } from "@/api/types"
import { CANCEL, REPLACE, REPLACE_CSV, replaceCounts } from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"

import { SMALL } from "./styles"

export function ReplaceConfirm({ question, counts, pending = false, onCancel, onReplace }: {
  question: string
  counts: ConfirmData
  pending?: boolean
  onCancel: () => void
  onReplace: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const download = useDownload()
  const error = sentenceOf(download.error)
  useEffect(() => box.current?.focus(), [])
  return (
    <div ref={box} tabIndex={-1} role="alertdialog" aria-label={question} data-testid="replace-confirm"
      onKeyDown={(e) => e.key === "Escape" && !pending && onCancel()}
      className="mx-[18px] mb-4 flex flex-col gap-2.5 rounded-[10px] border border-warn-line bg-warn-soft px-4 py-3.5 focus-visible:shadow-focus focus-visible:outline-none">
      <div className="font-semibold break-words">{question}</div>
      <div className="text-[13px] leading-relaxed text-[#3F3F46]">{replaceCounts(counts)}</div>
      {error && <div role="alert" className="text-[13px] text-danger break-words">{error}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" data-testid="replace-csv" onClick={() => download.mutate("/session/export.csv")} className={SMALL}>
          {REPLACE_CSV}
        </button>
        <button type="button" data-testid="replace-cancel" onClick={onCancel} disabled={pending} className={SMALL}>
          {CANCEL}
        </button>
        <button type="button" data-testid="replace-yes" onClick={onReplace} disabled={pending}
          className="min-h-9 rounded-control bg-warn px-3 py-1.5 text-[13px] font-medium text-white focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50">
          {REPLACE}
        </button>
      </div>
    </div>
  )
}
