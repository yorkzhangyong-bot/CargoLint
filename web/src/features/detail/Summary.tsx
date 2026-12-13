// The summary on top of the panel (spec FR-017; contracts/ui.md §4): the code by level in five boxes, solid where the
// API's `decided` holds the level and dashed where it is still to pick, with the selected candidate's digits or the
// API's pre-selection where the API suggests a code; the confidence with the rulings' first caption; the snapshot
// caption; a button that copies the most specific decided code, else the selected candidate. The front end only cuts
// the codes the API returned into their groups.
import { useState } from "react"

import type { LineDetail } from "@/api/types"
import {
  confidenceLine,
  copyCode,
  COPY_FAILED,
  LEGEND,
  LEVELS,
  NO_DIGITS,
  SUMMARY_DECIDED,
  SUMMARY_SUGGESTED,
} from "@/lib/copy"
import { codeDigits, levelGroups, spacedCode } from "@/lib/format"
import { cn } from "@/lib/utils"

import { copyText } from "./copyText"

export function Summary({ detail, selected, chosen, snapshotCaption }: {
  detail: LineDetail
  selected: string | null
  chosen: string | null
  snapshotCaption: string
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const d = detail.decided
  const form = detail.block4.plan.form
  const suggestedTaric = form === "taric10" ? chosen : null
  const suggestedCn8 = form === "cn8" ? chosen : null
  const shown = d.taric10 ?? suggestedTaric ?? d.cn8 ?? suggestedCn8 ?? d.hs6 ?? (selected || null)
  const groups = levelGroups(shown)
  const solid = [d.hs6, d.hs6, d.hs6, d.cn8, d.taric10].map((v) => v !== null)
  const candidate = detail.block2.candidates.find((c) => c.value === selected)
  const toCopy = d.taric10 ?? d.cn8 ?? d.hs6 ?? (selected || null)

  async function copy(code: string) {
    setFailed((await copyText(codeDigits(code))) ? null : codeDigits(code))
  }

  return (
    <div data-testid="summary" className="mt-3 flex flex-col gap-3 rounded-[10px] border border-[#F4F4F5] bg-[#FAFAFA] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xs text-ink-3">{d.hs6 ? SUMMARY_DECIDED : SUMMARY_SUGGESTED}</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-ready-line bg-ready-bg px-2.5 py-0.5 text-xs font-medium text-ready-fg">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /></svg>
          {snapshotCaption}
        </span>
      </div>
      <div role="list" aria-label="Code by level" className="flex flex-nowrap gap-1.5">
        {LEVELS.map((level, i) => (
          <div key={level} role="listitem" data-testid="level-box" data-level={level} data-decided={String(solid[i])}
            className="flex flex-col items-center gap-1">
            <div className={cn("flex h-[38px] w-11 items-center justify-center rounded-[9px] text-[17px] font-bold tracking-wide tabular-nums",
              solid[i] ? "border border-brand bg-brand text-white" : "border border-dashed border-[#A5B4FC] bg-white text-brand")}>
              {groups[i] ?? NO_DIGITS}
            </div>
            <span className="text-[11px] text-ink-3">{level}</span>
          </div>
        ))}
      </div>
      <div className="text-xs text-ink-3">{LEGEND}</div>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[13px] text-ink-2">{confidenceLine(candidate?.confidence ?? null, detail.block3.captions[0] ?? null)}</span>
        {toCopy && (
          <button type="button" data-testid="copy-code" onClick={() => copy(toCopy)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-control bg-[#18181B] px-3 py-1.5 text-[13px] font-medium text-white focus-visible:shadow-focus focus-visible:outline-none">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" /></svg>
            {copyCode(spacedCode(toCopy))}
          </button>
        )}
      </div>
      {failed && (
        <div data-testid="copy-failed" role="alert" className="text-[13px] text-danger">
          {COPY_FAILED} <code className="select-all rounded bg-white px-1 font-mono text-ink">{failed}</code>
        </div>
      )}
    </div>
  )
}
