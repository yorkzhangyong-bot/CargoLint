// The line cards of a typed check's record (spec FR-013; contracts/ui.md §2): open when the API says so, else folded
// under the API's label. Each card: "Line n · " and the API's text, the flag's and the route's badges, the API's notes,
// a bar per candidate with its code, label, confidence and extras, and the route note; under the cards the API's
// estimate caption. A bar's width is the answer's confidence.
import type { CardsPart, LineCard } from "@/api/types"
import { candidateLine, cardLine } from "@/lib/copy"

import { ChatBadge } from "./ChatBadge"
import { Folded } from "./Folded"

const NOTE = "break-words text-[13px] text-ink-3"

function Card({ card }: { card: LineCard }) {
  return (
    <div data-testid="chat-card" data-line-no={card.line_no} className="flex flex-col gap-1.5 rounded-[10px] border border-line-soft bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium">{cardLine(card.line_no, card.text)}</span>
        {card.flag && <ChatBadge badge={card.flag} />}
        {card.route && <ChatBadge badge={card.route} />}
      </div>
      {card.flag_note && <div className={NOTE}>{card.flag_note}</div>}
      {card.failed_note && <div className={NOTE}>{card.failed_note}</div>}
      {card.candidates.map((candidate, i) => (
        <div key={i} data-testid="chat-candidate" className="flex flex-col gap-1">
          <div className="break-words text-[13px]">{candidateLine(candidate)}</div>
          <div data-testid="chat-bar" aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-brand-soft">
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(0, Math.min(100, candidate.confidence))}%` }} />
          </div>
        </div>
      ))}
      {card.no_candidate && <div className={NOTE}>{card.no_candidate}</div>}
      <div className={NOTE}>{card.route_note}</div>
    </div>
  )
}

export function LineCards({ cards }: { cards: CardsPart }) {
  const list = (
    <div className="flex flex-col gap-2">
      {cards.items.map((card, i) => <Card key={i} card={card} />)}
      <div className="text-xs text-ink-3">{cards.estimate}</div>
    </div>
  )
  if (cards.folded) return <Folded testId="chat-cards" label={cards.label}>{list}</Folded>
  return <div data-testid="chat-cards">{list}</div>
}
