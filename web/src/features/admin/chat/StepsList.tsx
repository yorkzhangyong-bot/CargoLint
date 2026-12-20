// The rows of the steps a job has finished (contracts/ui.md §2), as feature 039's progress row draws them: "✓", or "✗"
// when the step failed, the tool, " (app)" when the app ran it, the summary and the seconds with one decimal. Shared by
// the progress and by a record's folded steps. Every value is the API's.
import type { StepView } from "@/api/types"
import { BY_APP } from "@/lib/copy"
import { stepSeconds } from "@/lib/format"

export function StepsList({ steps }: { steps: StepView[] }) {
  if (steps.length === 0) return null
  return (
    <ul className="flex flex-col gap-0.5 text-[13px] text-ink-2">
      {steps.map((step, i) => (
        <li key={i} data-testid="chat-step" className="break-words">
          {step.ok ? "✓" : "✗"} <span className="font-medium text-ink">{step.tool}</span>
          {step.run_by === "app" ? BY_APP : ""} {step.summary} · {stepSeconds(step.elapsed_s)}
        </li>
      ))}
    </ul>
  )
}
