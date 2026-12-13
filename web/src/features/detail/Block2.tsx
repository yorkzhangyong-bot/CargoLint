// Block 2, the HS-6 candidates (spec FR-020, FR-023; contracts/ui.md §4): one choice over the API's candidates and
// "Other HS-6 code" with a typed code, opened on the API's pre-selection; a selection or a typed code goes to the API
// as the pick, and the API answers for it. "Why (AI)" shows the selected candidate's reasoning, then the estimate
// caption.
import { useState } from "react"

import type { LineDetail } from "@/api/types"
import { HISTORY_ONLY, JUMPS, OTHER_CODE, OTHER_PLACEHOLDER, WHY } from "@/lib/copy"
import { cn } from "@/lib/utils"

import { BlockTitle } from "./BlockTitle"
import type { PickApi } from "./usePick"

export function Block2({ detail, selected, pickApi, disabled }: {
  detail: LineDetail
  selected: string | null
  pickApi: PickApi
  disabled: boolean
}) {
  const b = detail.block2
  const [other, setOther] = useState(b.other_preselected)
  const [typed, setTyped] = useState(b.held_code)
  const candidate = other ? undefined : b.candidates.find((c) => c.value === selected)
  const name = `hs6-${detail.line_no}`
  return (
    <section id="block-2" data-testid="block-2" className="flex scroll-mt-2 flex-col gap-2">
      <BlockTitle>{JUMPS[1]}</BlockTitle>
      <div role="radiogroup" aria-label="HS-6 candidates" className="flex flex-col gap-2">
        {b.candidates.map((c) => {
          const checked = !other && selected === c.value
          return (
            <label key={c.value} data-testid="candidate"
              className={cn("flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2.5",
                checked ? "border-brand-ring bg-[#F5F7FF]" : "border-line-soft")}>
              <input type="radio" name={name} checked={checked} disabled={disabled} className="mt-1 accent-brand"
                onChange={() => {
                  setOther(false)
                  pickApi.selectHs6(c.value)
                }} />
              <span className="min-w-0 flex-auto">
                <span className="flex justify-between gap-2.5">
                  <span className="font-semibold tabular-nums">{c.code}</span>
                  <span className="text-ink-2 tabular-nums">{c.confidence === null ? "—" : `${c.confidence} %`}</span>
                </span>
                <span className="mt-0.5 block text-[13px] text-ink-2 break-words">
                  {c.label}
                  {c.history_only && (
                    <span className="ml-1.5 rounded-md bg-[#F4F4F5] px-1.5 py-px text-xs text-ink-2">{HISTORY_ONLY}</span>
                  )}
                </span>
              </span>
            </label>
          )
        })}
        <div data-testid="other-code" className="flex items-center gap-3 rounded-control border border-dashed border-line-input px-3 py-2">
          <input type="radio" name={name} checked={other} disabled={disabled} aria-label={OTHER_CODE} className="accent-brand"
            onChange={() => {
              setOther(true)
              pickApi.selectHs6(typed)
            }} />
          <span className="text-[13px] whitespace-nowrap text-ink-2">{OTHER_CODE}</span>
          <input type="text" aria-label={`${OTHER_CODE} (typed)`} placeholder={OTHER_PLACEHOLDER} maxLength={7} value={typed}
            disabled={disabled}
            onChange={(e) => {
              setTyped(e.target.value)
              setOther(true)
              pickApi.typeHs6(e.target.value)
            }}
            className="min-w-0 flex-auto rounded-md border border-line-soft px-2 py-1.5 text-[13px] focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50" />
        </div>
      </div>
      {candidate?.reasoning_text && (
        <div data-testid="why" className="text-[13px] leading-relaxed text-[#3F3F46] break-words">
          <div className="font-semibold text-ink">{WHY}</div>
          {candidate.reasoning_text}
        </div>
      )}
      <div className="text-xs text-ink-3">{b.estimate_caption}</div>
    </section>
  )
}
