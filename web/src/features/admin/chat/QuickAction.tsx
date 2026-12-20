// The quick action under the welcome (spec FR-013, FR-014; contracts/ui.md §2): the API's label in bold, its hint and
// its button, which posts the quick action; disabled with the API's reason while no message can be sent. A refusal,
// or a request that failed, shows at the row, as feature 039 shows an action's at its control.
import { useState } from "react"

import { useTermsAction } from "@/api/mutations"
import type { QuickAction as Action } from "@/api/types"
import { SMALL } from "@/features/check/styles"
import { sentenceOf } from "@/lib/errors"

export function QuickAction({ action, canSend, reason, onDone }: {
  action: Action
  canSend: boolean
  reason: string | null
  onDone: () => void
}) {
  const go = useTermsAction()
  const [error, setError] = useState<string | null>(null)

  function run() {
    setError(null)
    go.mutateAsync().then(onDone, (e: unknown) => setError(sentenceOf(e)))
  }

  return (
    <div data-testid="chat-quick-action" className="flex max-w-[80%] flex-col gap-1 self-start">
      <div className="flex flex-wrap items-center gap-3 rounded-control border border-line-soft px-3.5 py-2.5">
        <div className="min-w-0 flex-1 break-words">
          <div className="font-semibold">{action.label}</div>
          <div className="text-[13px] text-ink-3">{action.hint}</div>
        </div>
        <button type="button" data-testid="chat-go" disabled={!canSend || go.isPending}
          title={!canSend && reason ? reason : undefined} onClick={run} className={SMALL}>
          {action.button}
        </button>
      </div>
      {error && <div data-testid="chat-go-refusal" role="alert" className="text-[13px] text-danger">{error}</div>}
    </div>
  )
}
