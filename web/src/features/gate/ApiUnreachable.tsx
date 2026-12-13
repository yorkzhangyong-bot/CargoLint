// "The API cannot be reached" (spec FR-005; contracts/ui.md §2): shown alone while /api/health gets no answer of the
// API's; the page reads /api/health every 2 s and the notice goes with its first answer.
import { Notice } from "@/components/Notice"
import { BRAND, UNREACHABLE_AFTER, UNREACHABLE_BEFORE, UNREACHABLE_COMMAND } from "@/lib/copy"

export function ApiUnreachable() {
  return (
    <div className="mx-auto mt-24 flex w-full max-w-xl flex-col gap-4">
      <div className="text-[17px] font-bold tracking-tight text-brand">{BRAND}</div>
      <Notice look="danger" role="alert" testId="api-unreachable">
        {UNREACHABLE_BEFORE}
        <code className="rounded bg-white/70 px-1 font-mono">{UNREACHABLE_COMMAND}</code>
        {UNREACHABLE_AFTER}
      </Notice>
    </div>
  )
}
