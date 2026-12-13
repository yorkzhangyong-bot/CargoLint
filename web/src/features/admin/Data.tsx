// Admin › Data (spec FR-031; contracts/ui.md §5): the API's statements as they read, one per card, "Releases" only when
// the API returns them, the freshness warning and each release that could not be fetched, the disabled "Refresh data
// (later)".
import { useData } from "@/api/queries"
import { Notice } from "@/components/Notice"
import { DATA_CARDS, REFRESH_HELP, REFRESH_LATER, releaseFailure } from "@/lib/copy"

const CARD = "rounded-card border border-line-soft bg-white px-5 py-[18px]"

export function Data() {
  const data = useData(true).data
  if (!data) return <div aria-busy="true" />
  const statements: Array<[string, string | null]> = [
    [DATA_CARDS.rulings, data.rulings], [DATA_CARDS.taric, data.taric], [DATA_CARDS.releases, data.releases],
    [DATA_CARDS.model, data.model], [DATA_CARDS.knowledge_base, data.knowledge_base],
  ]
  return (
    <div className="flex flex-col gap-4">
      {data.freshness_warning && <Notice look="warn" testId="data-warning">{data.freshness_warning}</Notice>}
      {Object.entries(data.fetch_failures).map(([kind, reason]) => (
        <Notice key={kind} look="danger" testId="data-failure">{releaseFailure(kind, reason)}</Notice>
      ))}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {statements.filter(([, text]) => text !== null).map(([title, text]) => (
          <div key={title} data-testid="data-card" className={CARD}>
            <div className="text-[13px] text-ink-3">{title}</div>
            <div className="mt-1 text-[13px] leading-relaxed text-ink-2 break-words">{text}</div>
          </div>
        ))}
        <div className={`${CARD} flex flex-col justify-between gap-3`}>
          <div className="text-[13px] text-ink-3">{REFRESH_HELP}</div>
          <div>
            <button type="button" data-testid="refresh-later" disabled
              className="min-h-[38px] rounded-control border border-line-soft bg-white px-3.5 py-2 font-medium text-ink focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
              {REFRESH_LATER}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
