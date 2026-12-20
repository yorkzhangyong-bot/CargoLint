// A folded row of the chat (spec FR-016; contracts/ui.md §3): a button with aria-expanded that carries the row's
// label; what it holds is drawn only while the row is open. Which rows the operator has opened is the front end's own
// state; whether a part is folded at all is the API's.
import { type ReactNode, useId, useState } from "react"

export function Folded({ testId, label, children }: { testId: string; label: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div data-testid={testId} className="flex flex-col gap-1.5">
      <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
        className="flex items-start gap-1.5 self-start rounded-md text-left text-[13px] font-medium text-ink-2 focus-visible:shadow-focus focus-visible:outline-none">
        <span aria-hidden="true" className="w-3 shrink-0">{open ? "▾" : "▸"}</span>
        <span className="min-w-0 break-words">{label}</span>
      </button>
      {open && <div id={id}>{children}</div>}
    </div>
  )
}
