// The four count cards (spec FR-013; contracts/ui.md §3.2): "All lines" and the API's three counts, under the Streamlit
// page's labels.
import type { LinesView } from "@/api/types"
import { CARD_ALL, CARD_ASK, CARD_READY, CARD_REVIEW } from "@/lib/copy"

const CARD = "rounded-card border border-line-soft bg-white px-5 py-[18px] shadow-card"

export function CountCards({ lines }: { lines: LinesView }) {
  const cards = [
    { id: "card-all", label: CARD_ALL, count: lines.summary.lines, dot: "bg-brand" },
    { id: "card-ready", label: CARD_READY, count: lines.counts.ready_to_accept, dot: "bg-ready-fg" },
    { id: "card-review", label: CARD_REVIEW, count: lines.counts.needs_review, dot: "bg-review-fg" },
    { id: "card-ask", label: CARD_ASK, count: lines.counts.ask_shipper, dot: "bg-ask-fg" },
  ]
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
      {cards.map((card) => (
        <div key={card.id} data-testid={card.id} className={CARD}>
          <div className="flex items-center gap-2 text-[13px] text-ink-2">
            <span aria-hidden="true" className={`size-2 rounded-full ${card.dot}`} />
            {card.label}
          </div>
          <div data-testid="card-count" className="mt-1.5 text-[32px] font-bold tracking-tight">{card.count}</div>
        </div>
      ))}
    </div>
  )
}
