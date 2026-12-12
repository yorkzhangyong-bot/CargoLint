// Block 4, the tariff (spec FR-022, FR-023; contracts/ui.md §4): what the API's plan for the line and the clerk's pick
// shows — the caption when no code is chosen, the CN-8 lines under a code that is not decided, the CN-8 or the TARIC-10
// pick, or the decided line with the tariff box and "Change the code at" over the levels the API offers; then the
// shown subdivision's requirements, measures and links. A pick or a level goes to the API as the clerk's pick.
import type { LineDetail } from "@/api/types"
import { CHANGE_AT, DECIDED, JUMPS, tariffBox } from "@/lib/copy"
import { spacedCode } from "@/lib/format"
import { cn } from "@/lib/utils"

import { BlockTitle } from "./BlockTitle"
import { Measures } from "./Measures"
import { Cn8PickTable, TaricPickTable } from "./PickTables"
import type { PickApi } from "./usePick"

const LEVEL_NAMES: Record<string, string> = { cn8: "CN-8", taric10: "TARIC-10" }

export function Block4({ detail, chosen, pickApi, disabled }: {
  detail: LineDetail
  chosen: string | null
  pickApi: PickApi
  disabled: boolean
}) {
  const b = detail.block4
  const plan = b.plan
  const t = b.taric
  const open = pickApi.pick.level
  const levels = plan.show_decided ? b.offered_levels.filter((level) => LEVEL_NAMES[level]) : []
  const shown = plan.form === "taric10" ? chosen : detail.decided.taric10
  return (
    <section id="block-4" data-testid="block-4" className="flex scroll-mt-2 flex-col gap-3">
      <BlockTitle>{JUMPS[3]}</BlockTitle>
      <div className="text-[13px] text-ink-2">{`Origin ${b.origin}${t ? ` · ${t.caption}` : ""}`}</div>
      {plan.caption && <div data-testid="tariff-caption" className="text-[13px] text-[#3F3F46] break-words">{plan.caption}</div>}
      {plan.show_cn8_lines && (b.cn8_lines ?? []).length > 0 && (
        <div className="flex flex-col gap-1.5">
          {b.cn8_lines!.map((line) => (
            <div key={line.code} data-testid="cn8-line" className="flex gap-2.5 rounded-control border border-line-soft px-2.5 py-2 text-[13px]">
              <span className="font-semibold whitespace-nowrap tabular-nums">{line.code}</span>
              <span className="text-ink-2 break-words">{line.label}</span>
            </div>
          ))}
        </div>
      )}
      {b.follow && <div data-testid="follow" className="text-[13px] text-[#3F3F46]">{b.follow}</div>}
      {plan.show_decided && b.decided_line && (
        <div data-testid="decided" className="rounded-control border border-ready-line bg-ready-bg px-3 py-2.5 text-[13px] leading-relaxed">
          <div className="font-semibold text-accepted-fg">{DECIDED}</div>
          <div className="break-words">{b.decided_line}</div>
        </div>
      )}
      {plan.show_tariff && (
        <div data-testid="tariff-box" className="flex flex-col gap-1 rounded-control border border-line-soft px-3 py-2.5 text-[13px]">
          <div className="font-semibold tabular-nums">
            {tariffBox(detail.decided.cn8 ? spacedCode(detail.decided.cn8) : "—",
              detail.decided.taric10 ? spacedCode(detail.decided.taric10) : "—")}
          </div>
          {t?.duty_line ? <div className="break-words">{t.duty_line}</div> : b.note_8_digits && <div>{b.note_8_digits}</div>}
          {t && <div className="text-xs text-ink-3">{t.caption}</div>}
        </div>
      )}
      {levels.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span className="text-ink-2">{CHANGE_AT}</span>
            <div data-testid="change-level" role="group" aria-label={CHANGE_AT} className="flex rounded-control bg-[#F4F4F5] p-[3px]">
              {levels.map((level) => (
                <button key={level} type="button" aria-pressed={open === level} disabled={disabled}
                  onClick={() => pickApi.openLevel(open === level ? undefined : level)}
                  className={cn("min-h-[30px] rounded-md px-3 py-1 text-[13px] font-medium focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50",
                    open === level ? "bg-white text-ink shadow-sm" : "text-ink-2")}>
                  {LEVEL_NAMES[level]}
                </button>
              ))}
            </div>
          </div>
          {b.change_note && <div className="text-[13px] text-ink-2">{b.change_note}</div>}
        </div>
      )}
      {plan.form === "cn8" && (
        <div className="flex flex-col gap-2">
          {(b.explain_a ?? []).map((line) => <div key={line} className="text-[13px] leading-relaxed text-[#3F3F46]">{line}</div>)}
          <Cn8PickTable rows={b.cn8_rows ?? []} chosen={chosen} disabled={disabled} onPick={pickApi.choose} />
        </div>
      )}
      {plan.form === "taric10" && t && (
        <TaricPickTable taric={t} chosen={chosen} precedent={b.cn8_precedent} disabled={disabled} onPick={pickApi.choose} />
      )}
      {t && <Measures taric={t} code={shown} />}
    </section>
  )
}
