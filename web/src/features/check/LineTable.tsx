// The table of lines (spec FR-014; contracts/ui.md §3.2): the API's rows in the API's order, 50 a page. Every cell is the
// answer's; a row whose chip is "checking" has no button; the open row is marked and, for the clerk's unsent pick, shows
// the code and the confidence the detail answered for that pick (`override`). Untrusted text is rendered as text.
import { useEffect, useState } from "react"

import type { LineRow } from "@/api/types"
import {
  COL_CODE,
  COL_DESCRIPTION,
  COL_NO,
  COL_ORIGIN,
  COL_STATUS,
  NEXT,
  NO_LINES,
  NO_TEXT,
  pageOf,
  PREVIOUS,
  TABLE_FOOT,
} from "@/lib/copy"
import { cn } from "@/lib/utils"

import { StatusChip } from "./StatusChip"

export const PAGE_SIZE = 50

const TH = "bg-[#FAFAFA] px-3 py-2.5 text-xs font-medium text-ink-3"
const TD = "border-t border-line-soft px-3 py-[11px] align-top"

export interface RowOverride {
  lineNo: number
  code: string
  confidence: string
}

export function LineTable({ rows, origin, openLine, onOpen, override }: {
  rows: LineRow[]
  origin: string
  openLine: number | null
  onOpen: (lineNo: number) => void
  override?: RowOverride | null
}) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const [page, setPage] = useState(1)
  const current = Math.min(page, pages)

  useEffect(() => {
    if (openLine === null) return
    const at = rows.findIndex((r) => r.line_no === openLine)
    if (at >= 0) setPage(Math.floor(at / PAGE_SIZE) + 1)         // a line that opens by itself shows its page
    // only when the open line changes (not the rows): turning pages leaves the open line in the panel
  }, [openLine])

  if (rows.length === 0) {
    return (
      <div data-testid="no-lines" className="rounded-card border border-line bg-white px-6 py-10 text-center text-ink-2 shadow-card">
        {NO_LINES}
      </div>
    )
  }

  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-card border border-line bg-white shadow-card">
        <table data-testid="lines-table" className="w-full table-fixed border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              <th scope="col" className={cn(TH, "w-[6%]")}>{COL_NO}</th>
              <th scope="col" className={cn(TH, "w-[22%]")}>{COL_STATUS}</th>
              <th scope="col" className={cn(TH, "w-[41%]")}>{COL_DESCRIPTION}</th>
              <th scope="col" className={cn(TH, "w-[22%]")}>{COL_CODE}</th>
              {/* with the panel open, the 9 % column holds its label down to a window of about 1120 px; narrower, an
                  ellipsis, not a table that scrolls sideways */}
              <th scope="col" className={cn(TH, "w-[9%] truncate")}>{COL_ORIGIN}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const open = row.line_no === openLine
              const opens = row.colour !== "gray"
              const cell = cn(TD, open && "bg-[#FAFAFA]")
              const code = override && override.lineNo === row.line_no ? override.code : row.code
              const confidence = override && override.lineNo === row.line_no ? override.confidence : row.confidence
              return (
                <tr key={row.line_no} data-testid="line-row" data-line-no={row.line_no} data-route={row.route}
                  aria-selected={open}>
                  <td className={cn(cell, "text-ink-3", open && "shadow-[inset_3px_0_0_var(--color-brand)]")}>{row.line_no}</td>
                  <td className={cell}>
                    <StatusChip badge={row.badge} colour={row.colour} accepted={row.accepted} title={row.status_text} />
                  </td>
                  <td className={cn(cell, "min-w-0 break-words")}>
                    {opens ? (
                      <button type="button" onClick={() => onOpen(row.line_no)}
                        className={cn("rounded-sm text-left text-ink hover:underline hover:underline-offset-[3px] focus-visible:shadow-focus focus-visible:outline-none",
                          open && "font-semibold")}>
                        {row.filed || NO_TEXT}
                      </button>
                    ) : (
                      <span className="text-ink">{row.filed || NO_TEXT}</span>
                    )}
                    <div className="mt-0.5 text-xs text-ink-3">{row.need}</div>
                  </td>
                  <td className={cn(cell, "break-words")}>
                    <span className="font-semibold tabular-nums">{code}</span>{" "}
                    <span className="text-xs text-ink-3 tabular-nums">{confidence}</span>
                    {row.code_note && <div className="text-xs text-ink-3">{row.code_note}</div>}
                  </td>
                  <td className={cn(cell, "text-ink-2")}>{origin}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-3">
        <span data-testid="table-foot">{TABLE_FOOT}</span>
        {pages > 1 && (
          <div data-testid="page-control" className="flex items-center gap-2">
            <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)}
              className="rounded-control border border-line-soft bg-white px-2.5 py-1 text-ink focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50">
              {PREVIOUS}
            </button>
            <span>{pageOf(current, pages)}</span>
            <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)}
              className="rounded-control border border-line-soft bg-white px-2.5 py-1 text-ink focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50">
              {NEXT}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
