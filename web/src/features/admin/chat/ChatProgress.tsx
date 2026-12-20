// The progress at the end of the conversation (spec FR-014; contracts/ui.md §2): an agent's bubble with a pulsing dot
// and the API's label, the steps finished so far, and for a check the bar of the lines classified with the API's
// text. The bar's width is the answer's two numbers; nothing else is computed.
import type { ChatProgress as Progress } from "@/api/types"

import { AGENT_BUBBLE } from "./ChatEntry"
import { StepsList } from "./StepsList"

export function ChatProgress({ progress }: { progress: Progress }) {
  const classified = progress.classified
  const share = classified && classified.of > 0 ? Math.min(100, (classified.done / classified.of) * 100) : 0
  return (
    <div data-testid="chat-progress" data-state={progress.state} className={`${AGENT_BUBBLE} flex flex-col gap-2`}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-[#F59E0B]" />
        <span className="min-w-0 break-words">{progress.label}</span>
      </div>
      <StepsList steps={progress.steps} />
      {classified && (
        <div className="flex flex-col gap-1">
          <div role="progressbar" aria-label={classified.text} aria-valuemin={0} aria-valuemax={classified.of}
            aria-valuenow={classified.done} className="h-1.5 overflow-hidden rounded-full bg-brand-soft">
            <div className="h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
          </div>
          <span className="text-xs text-ink-3">{classified.text}</span>
        </div>
      )}
    </div>
  )
}
