// Admin › Quality (spec FR-033; contracts/ui.md §5): the API's evaluation rows in a table whose columns are the rows'
// keys, the captions, the API's empty sentence with no row, the history sentence, and "Export audit trail", which saves
// the API's audit CSV under its file name and is disabled while no shipment is open.
import { useDownload } from "@/api/mutations"
import { useQuality, useSession } from "@/api/queries"
import { EXPORT_AUDIT } from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"

export function Quality() {
  const quality = useQuality(true).data
  const session = useSession().data
  const download = useDownload()
  const error = sentenceOf(download.error)
  if (!quality) return <div aria-busy="true" />
  const keys = quality.rows.length ? Object.keys(quality.rows[0]) : []
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button type="button" data-testid="export-audit" disabled={!session?.shipment || download.isPending}
          onClick={() => download.mutate("/session/audit.csv")}
          className="min-h-[38px] rounded-control border border-line-soft bg-white px-3.5 py-2 font-medium text-ink focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
          {EXPORT_AUDIT}
        </button>
      </div>
      {error && <div role="alert" className="text-[13px] text-danger">{error}</div>}
      {quality.rows.length === 0 ? (
        <div data-testid="quality-empty" className="rounded-card border border-line-soft bg-white px-5 py-6 text-ink-2">{quality.empty}</div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line-soft bg-white">
          <table data-testid="quality-table" className="w-full border-separate border-spacing-0 text-left">
            <thead>
              <tr>
                {keys.map((key) => (
                  <th key={key} scope="col" className="bg-[#FAFAFA] px-3.5 py-2.5 text-xs font-medium text-ink-3">{key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {quality.rows.map((row, i) => (
                <tr key={i}>
                  {keys.map((key) => <td key={key} className="border-t border-line-soft px-3.5 py-2.5 text-[13px] break-words">{row[key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {quality.captions.map((caption) => <p key={caption} className="text-[13px] leading-relaxed text-ink-2">{caption}</p>)}
      <p className="text-[13px] text-ink-3">{quality.history}</p>
    </div>
  )
}
