// A precedent as a card (spec FR-021; contracts/ui.md §4): the ruling's member state, reference and code, its validity,
// its description and the link to it, all from the API's answer.
import type { PrecedentView } from "@/api/types"
import { OPEN_RULING, precedentTitle, validity } from "@/lib/copy"

export function Precedent({ precedent, code }: { precedent: PrecedentView; code: string }) {
  return (
    <div data-testid="precedent" className="flex flex-col gap-0.5 rounded-control border border-line-soft px-3 py-2 text-[13px] leading-snug">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold tabular-nums break-words">{precedentTitle(precedent.member_state, precedent.reference, code)}</span>
        {precedent.url && (
          <a href={precedent.url} target="_blank" rel="noreferrer noopener" className="rounded-sm text-xs text-ink-2 underline underline-offset-2 focus-visible:shadow-focus focus-visible:outline-none">
            {OPEN_RULING}
          </a>
        )}
      </div>
      <span className="text-xs text-ink-3">{validity(precedent.valid_from, precedent.valid_to)}</span>
      {precedent.description && <span className="text-ink-2 break-words">{precedent.description}</span>}
    </div>
  )
}
