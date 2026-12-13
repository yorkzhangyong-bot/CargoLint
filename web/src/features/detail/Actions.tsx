// "Accept" and "Ask shipper" at the panel's foot (spec FR-023, FR-025, FR-037; contracts/ui.md §4). Their labels, their
// availability and their reasons are the API's answer for the clerk's pick. "Accept" sends what `accept_action` names;
// "Ask shipper" sends the level the pick stands at, read from the answer. While a typed code has not reached the pick or
// the answer shown is still the one for the previous pick (`waiting`), neither button can be pressed, so a click never
// sends another code than the field holds. A refusal shows as "Not confirmed: {reason}", a request that failed shows
// the front end's sentence by itself; the reads that follow a write run either way.
import { type ReactNode, useState } from "react"

import { useAccept, useAskShipper, useDecide } from "@/api/mutations"
import type { LineDetail } from "@/api/types"
import { ASK_SHIPPER, notConfirmed } from "@/lib/copy"
import { isRefusal, sentenceOf } from "@/lib/errors"
import { spacedCode } from "@/lib/format"

import type { PickApi } from "./usePick"

const KNOWN = new Set(["decide_hs6", "confirm_cn8", "confirm_taric10", "accept_ready"])

export function Actions({ detail, selected, chosen, pickApi, disabled, waiting = false, children }: {
  detail: LineDetail
  selected: string | null
  chosen: string | null
  pickApi: PickApi
  disabled: boolean
  waiting?: boolean
  children?: ReactNode
}) {
  const a = detail.actions
  const n = detail.line_no
  const decide = useDecide()
  const accept = useAccept()
  const ask = useAskShipper()
  const [outcome, setOutcome] = useState<string | null>(null)
  const busy = decide.isPending || accept.isPending || ask.isPending || waiting
  const unknown = a.accept_action !== null && !KNOWN.has(a.accept_action)
  const d = detail.decided
  const code = a.accept_action === "decide_hs6" ? selected
    : a.accept_action === "confirm_cn8" || a.accept_action === "confirm_taric10" ? chosen
      : d.taric10 ?? d.cn8 ?? d.hs6
  const reasons = [unknown ? a.accept_action : a.accept_action === null ? a.accept_reason : null,
    a.ask_action === null ? a.ask_reason : null].filter((r): r is string => !!r)
  const uniqueReasons = [...new Set(reasons)]

  const handlers = {
    onSuccess: () => {
      setOutcome(null)
      pickApi.reset()
    },
    onError: (error: Error) => setOutcome(isRefusal(error) ? notConfirmed(error.detail) : sentenceOf(error)),
  }

  function onAccept() {
    setOutcome(null)
    if (a.accept_action === "decide_hs6") decide.mutate({ lineNo: n, level: "hs6", code: selected ?? "" }, handlers)
    else if (a.accept_action === "confirm_cn8") decide.mutate({ lineNo: n, level: "cn8", code: chosen ?? "" }, handlers)
    else if (a.accept_action === "confirm_taric10") decide.mutate({ lineNo: n, level: "taric10", code: chosen ?? "" }, handlers)
    else if (a.accept_action === "accept_ready") accept.mutate({ lineNo: n }, handlers)
  }

  function onAsk() {
    setOutcome(null)
    const level = a.accept_action === "decide_hs6" ? "hs6" : pickApi.pick.level
    ask.mutate({ lineNo: n, level }, handlers)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" data-testid="accept" onClick={onAccept}
        disabled={disabled || busy || a.accept_action === null || unknown}
        className="min-h-[42px] flex-[1_1_150px] rounded-control bg-brand px-2.5 py-2.5 font-medium text-white focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
        {code ? `${a.accept_label} ${spacedCode(code)}` : a.accept_label}
      </button>
      <button type="button" data-testid="ask-shipper" onClick={onAsk} disabled={disabled || busy || a.ask_action === null}
        className="min-h-[42px] flex-[1_1_150px] rounded-control border border-line-soft bg-white px-2.5 py-2.5 font-medium text-ink focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
        {ASK_SHIPPER}
      </button>
      <div className="flex flex-[1_1_100%] flex-wrap items-center justify-between gap-2.5">
        <span data-testid="action-reason" className="text-xs text-ink-3 break-words">{uniqueReasons.join(" · ")}</span>
        {children}
      </div>
      {outcome && (
        <div data-testid="not-confirmed" role="alert"
          className="flex-[1_1_100%] rounded-control border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger break-words">
          {outcome}
        </div>
      )}
    </div>
  )
}
