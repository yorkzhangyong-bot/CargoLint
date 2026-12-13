// "Delete line" with its confirm (spec FR-024; contracts/ui.md §4): the confirm says that the line leaves the table and
// the CSV export and that the audit trail keeps the deletion and its time; "Cancel" sends nothing and gives the focus
// back; "Delete" calls the endpoint, and the panel moves to the next line or closes. A refusal shows its reason.
import { useEffect, useRef, useState } from "react"

import { useDeleteLine } from "@/api/mutations"
import { CANCEL, DELETE, DELETE_LINE, deleteQuestion } from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"

import { SMALL } from "../check/styles"

export function DeleteConfirm({ lineNo, disabled, onDeleted }: { lineNo: number; disabled: boolean; onDeleted?: (lineNo: number) => void }) {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const remove = useDeleteLine()
  const error = sentenceOf(remove.error)

  useEffect(() => {
    if (open) box.current?.focus()
  }, [open])

  function cancel() {
    setOpen(false)
    opener.current?.focus()
  }

  return (
    <>
      <button ref={opener} type="button" data-testid="delete-line" disabled={disabled} onClick={() => setOpen(true)}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-control px-2 py-1.5 text-[13px] font-medium text-danger focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
        {DELETE_LINE}
      </button>
      {open && (
        <div ref={box} tabIndex={-1} role="alertdialog" aria-label={`${DELETE_LINE} ${lineNo}`} data-testid="delete-confirm"
          onKeyDown={(e) => e.key === "Escape" && cancel()}
          className="flex flex-[1_1_100%] flex-col gap-2.5 rounded-control border border-danger-line bg-danger-soft p-3 focus-visible:shadow-focus focus-visible:outline-none">
          <div className="text-[13px] leading-normal">{deleteQuestion(lineNo)}</div>
          {error && <div role="alert" className="text-[13px] text-danger">{error}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" data-testid="delete-cancel" onClick={cancel} className={SMALL}>{CANCEL}</button>
            <button type="button" data-testid="delete-yes" disabled={remove.isPending}
              onClick={() => remove.mutate({ lineNo }, { onSuccess: () => {
                setOpen(false)
                onDeleted?.(lineNo)
              } })}
              className="min-h-9 rounded-control bg-danger px-3 py-1.5 text-[13px] font-medium text-white focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50">
              {DELETE}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
