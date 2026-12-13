// Admin › Rules (spec FR-030; contracts/ui.md §5): the read-only confidence floor the API returns, the auto-accept
// threshold on a slider over the bounds the API accepts, and the hybrid-search switch. A change is written through the
// API and the screen then shows the API's values, read again; a refusal's reason shows under the control.
import { useIsMutating } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { RULES_WRITE, useSetRules } from "@/api/mutations"
import { useRules } from "@/api/queries"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { FLOOR_TEXT, FLOOR_TITLE, HYBRID_TEXT, HYBRID_TITLE, THRESHOLD_TEXT, THRESHOLD_TITLE } from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"
import { THRESHOLD_MAX, THRESHOLD_MIN } from "@/lib/limits"

const CARD = "rounded-card border border-line-soft bg-white px-5 py-[18px] shadow-rules"

function first(value: number | readonly number[]): number {
  return Array.isArray(value) ? value[0] : (value as number)
}

export function Rules() {
  const rules = useRules().data
  const write = useSetRules()
  const writing = useIsMutating({ mutationKey: [...RULES_WRITE] }) > 0
  const [threshold, setThreshold] = useState<number | null>(null)
  const [hybrid, setHybrid] = useState<boolean | null>(null)
  const error = sentenceOf(write.error)

  useEffect(() => {
    // The API's values, after every read once no write is left; while the operator steps the slider or flips the switch
    // and the writes run one after another, each control keeps the value it is at.
    if (rules && !writing) {
      setThreshold(rules.threshold)
      setHybrid(rules.hybrid)
    }
  }, [rules, writing])

  if (!rules) return <div aria-busy="true" />
  const shown = threshold ?? rules.threshold
  return (
    <div className="flex flex-col gap-4">
      <div data-testid="rules-floor" className={CARD}>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">{FLOOR_TITLE}</span>
          <span className="text-xl font-semibold tabular-nums">{rules.floor}</span>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">{FLOOR_TEXT}</p>
      </div>
      <div data-testid="rules-threshold" className={CARD}>
        <div className="flex items-baseline justify-between gap-3">
          <span id="threshold-label" className="font-semibold">{THRESHOLD_TITLE}</span>
          <span className="text-xl font-semibold tabular-nums">{shown}</span>
        </div>
        {/* Not disabled while a write runs: a disabled slider loses the keyboard focus (FR-038). */}
        <Slider className="mt-3" min={THRESHOLD_MIN} max={THRESHOLD_MAX} step={1} value={[shown]} aria-labelledby="threshold-label"
          onValueChange={(value) => setThreshold(first(value))}
          onValueCommitted={(value) => {
            if (writing || first(value) !== rules.threshold) write.mutate({ threshold: first(value) })
          }} />
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">{THRESHOLD_TEXT}</p>
        {error && <div data-testid="rules-error" role="alert" className="mt-2 text-[13px] text-danger">{error}</div>}
      </div>
      <div data-testid="rules-hybrid" className={`${CARD} flex items-center justify-between gap-4`}>
        <div>
          <div id="hybrid-label" className="font-semibold">{HYBRID_TITLE}</div>
          <div className="mt-0.5 text-[13px] text-ink-3">{HYBRID_TEXT}</div>
        </div>
        {/* Not disabled while a write runs either, like the slider (FR-038). */}
        <Switch checked={hybrid ?? rules.hybrid} aria-labelledby="hybrid-label"
          onCheckedChange={(checked) => {
            setHybrid(checked)
            write.mutate({ hybrid: checked })
          }} />
      </div>
    </div>
  )
}
