// Admin › Cost (spec FR-032; contracts/ui.md §5): this shipment's tokens, cost in euros, lines and check time, and the
// session's tokens and cost; a cost under one cent with three decimals; "—" for the shipment while none is open.
import { useCost } from "@/api/queries"
import { COST_COST, COST_LINES, COST_SESSION, COST_SHIPMENT, COST_TIME, COST_TOKENS, NOT_OPEN } from "@/lib/copy"
import { money, seconds, tokens } from "@/lib/format"

const CARD = "rounded-card border border-line-soft bg-white px-4 py-3.5"

function Figures({ testId, title, figures }: { testId: string; title: string; figures: Array<[string, string]> }) {
  return (
    <div data-testid={testId} className="flex flex-col gap-3">
      <div className="font-semibold">{title}</div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        {figures.map(([label, value]) => (
          <div key={label} className={CARD}>
            <div className="text-[13px] text-ink-3">{label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Cost() {
  const cost = useCost(true).data
  if (!cost) return <div aria-busy="true" />
  const s = cost.shipment
  return (
    <div className="flex flex-col gap-4">
      <Figures testId="cost-shipment" title={COST_SHIPMENT} figures={[
        [COST_TOKENS, s ? tokens(s.total_tokens) : NOT_OPEN], [COST_COST, s ? money(s.cost_eur) : NOT_OPEN],
        [COST_LINES, s ? String(s.lines) : NOT_OPEN], [COST_TIME, s ? seconds(s.seconds) : NOT_OPEN],
      ]} />
      <Figures testId="cost-session" title={COST_SESSION} figures={[
        [COST_TOKENS, tokens(cost.session.total_tokens)], [COST_COST, money(cost.session.cost_eur)],
      ]} />
    </div>
  )
}
