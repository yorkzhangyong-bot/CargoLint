// A box of the shell or of a control (contracts/ui.md §1): destructive, warning or neutral, with an optional "Dismiss".
// Its content is text: whatever the API sent is rendered as a text node, never as markup.
import type { ReactNode } from "react"

import { DISMISS } from "@/lib/copy"
import { cn } from "@/lib/utils"

const LOOKS = {
  danger: "bg-danger-soft border-danger-line text-danger",
  warn: "bg-warn-soft border-warn-line text-ink",
  info: "bg-ask-bg border-ask-line text-ink",
  success: "bg-ready-bg border-ready-line text-ink",
} as const

export function Notice({ look, children, onDismiss, className, testId, role = "status" }: {
  look: keyof typeof LOOKS
  children: ReactNode
  onDismiss?: () => void
  className?: string
  testId?: string
  role?: "status" | "alert"
}) {
  return (
    <div role={role} data-testid={testId}
      className={cn("flex items-start justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-[13px] leading-relaxed",
        LOOKS[look], className)}>
      <div className="min-w-0 break-words">{children}</div>
      {onDismiss && (
        <button type="button" onClick={onDismiss}
          className="shrink-0 rounded-control border border-line-soft bg-white px-2.5 py-1 text-[13px] font-medium text-ink focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none">
          {DISMISS}
        </button>
      )}
    </div>
  )
}
