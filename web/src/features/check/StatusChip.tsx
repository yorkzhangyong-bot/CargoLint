// A line's status chip (spec FR-013; contracts/ui.md §1): the API's word in the look of the API's colour; the status
// text as its tooltip. The state is in the word, never in the colour alone.
import { chipLook, type ChipLook } from "@/lib/format"
import { cn } from "@/lib/utils"

const LOOKS: Record<ChipLook, string> = {
  ready: "bg-ready-bg text-ready-fg border-ready-line",
  accepted: "bg-accepted-bg text-accepted-fg border-accepted-line",
  review: "bg-review-bg text-review-fg border-review-line",
  ask: "bg-ask-bg text-ask-fg border-ask-line",
  checking: "bg-checking-bg text-checking-fg border-checking-line",
  neutral: "bg-checking-bg text-checking-fg border-checking-line",
}

export function StatusChip({ badge, colour, accepted, title }: {
  badge: string
  colour: string
  accepted: boolean
  title?: string
}) {
  const look = chipLook(colour, accepted)
  return (
    <span data-testid="status-chip" data-look={look} title={title}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        LOOKS[look])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {badge}
    </span>
  )
}
