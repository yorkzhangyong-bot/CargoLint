// A badge of the chat (spec FR-016; contracts/ui.md §2): the API's word in feature 039's chip looks by the API's
// colour: green ready, orange review, blue ask shipper, red destructive, gray checking; any other colour neutral. The
// word always shows, so no status is told by colour alone.
import type { Badge } from "@/api/types"
import { cn } from "@/lib/utils"

const LOOKS = new Map([
  ["green", ["ready", "bg-ready-bg text-ready-fg border-ready-line"]],
  ["orange", ["review", "bg-review-bg text-review-fg border-review-line"]],
  ["blue", ["ask", "bg-ask-bg text-ask-fg border-ask-line"]],
  ["red", ["danger", "bg-danger-soft text-danger border-danger-line"]],
  ["gray", ["checking", "bg-checking-bg text-checking-fg border-checking-line"]],
])
const NEUTRAL = ["neutral", "bg-white text-ink-2 border-line-soft"]

export function ChatBadge({ badge }: { badge: Badge }) {
  const [look, colours] = LOOKS.get(badge.colour) ?? NEUTRAL
  return (
    <span data-testid="chat-badge" data-look={look}
      className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", colours)}>
      {badge.word}
    </span>
  )
}
