// The knowledge base's state from /api/health (spec FR-005; contracts/ui.md §2): the freshness warning as a warning box
// and each release that could not be fetched in a destructive box, with the page's sentence.
import type { Health } from "@/api/types"
import { Notice } from "@/components/Notice"
import { releaseFailure } from "@/lib/copy"

export function KbNotices({ health }: { health: Health }) {
  const failures = Object.entries(health.fetch_failures)
  if (!health.freshness_warning && failures.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {health.freshness_warning && <Notice look="warn" testId="kb-warning">{health.freshness_warning}</Notice>}
      {failures.map(([kind, reason]) => (
        <Notice key={kind} look="danger" testId="kb-failure">{releaseFailure(kind, reason)}</Notice>
      ))}
    </div>
  )
}
