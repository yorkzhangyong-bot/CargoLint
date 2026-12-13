import type { ReactNode } from "react"

/** A block's numbered title in the panel, as the design reference sets it. */
export function BlockTitle({ children }: { children: ReactNode }) {
  return <h3 className="mt-3 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{children}</h3>
}
