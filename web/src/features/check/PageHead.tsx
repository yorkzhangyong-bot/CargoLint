// The page head (spec FR-013, FR-028; contracts/ui.md §3.1): the lead line naming the shipment, the heading, "Accept all
// K ready" with the API's label (shown when K is at least 1 and no check runs) and "Download CSV" (disabled with the
// reason while a check runs), which saves the API's CSV under the API's file name.
import { useAcceptAll, useDownload } from "@/api/mutations"
import { checkRuns } from "@/api/queries"
import type { LinesView, SessionView } from "@/api/types"
import { DOWNLOAD_CSV, HEADING, LEAD_EMPTY, shipmentLead, WAIT } from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"

import { PRIMARY, SECONDARY } from "./styles"

export function PageHead({ session, lines }: { session: SessionView; lines: LinesView | undefined }) {
  const acceptAll = useAcceptAll()
  const download = useDownload()
  const shipment = session.shipment
  const running = checkRuns(session)
  const showAcceptAll = !!lines && lines.to_accept >= 1 && !running
  const error = sentenceOf(acceptAll.error) ?? sentenceOf(download.error)
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div data-testid="page-lead" className="text-[13px] text-ink-3 break-words">
          {shipment ? shipmentLead(shipment.file_name ?? shipment.reference, shipment.line_count) : LEAD_EMPTY}
        </div>
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight">{HEADING}</h1>
      </div>
      {shipment && (
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap gap-2">
            {showAcceptAll && (
              <button type="button" data-testid="accept-all" disabled={acceptAll.isPending} onClick={() => acceptAll.mutate()}
                className={SECONDARY}>
                {lines.accept_all_label}
              </button>
            )}
            <button type="button" data-testid="download-csv" disabled={running || download.isPending}
              aria-describedby={running ? "download-reason" : undefined}
              onClick={() => download.mutate("/session/export.csv")} className={`${PRIMARY} flex items-center gap-2`}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" /></svg>
              {DOWNLOAD_CSV}
            </button>
          </div>
          {running && <span id="download-reason" data-testid="download-reason" className="text-xs text-ink-3">{WAIT}</span>}
          {error && <span role="alert" className="text-[13px] text-danger">{error}</span>}
        </div>
      )}
    </div>
  )
}
