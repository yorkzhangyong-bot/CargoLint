// The two pick tables of block 4 (spec FR-022; contracts/ui.md §4): the CN-8 lines with their model estimate and
// precedent, and the TARIC-10 subdivisions with duty, anti-dumping and the suggestion. A pick goes to the API as the
// clerk's pick; "Picked" marks the form's pick, the API's pre-selection until the clerk picks another.
import type { Cn8RowView, PrecedentView, SubdivisionRowView, TaricBlock } from "@/api/types"
import {
  COL_ANTI_DUMPING,
  COL_CN8,
  COL_CONFIDENCE,
  COL_DESCRIPTION,
  COL_DUTY,
  COL_TARIC10,
  HISTORY_ONLY,
  MODEL_ESTIMATE,
  NO_PRECEDENT,
  NONE,
  PICK,
  PICKED,
  suggested,
  suggestionUnavailable,
} from "@/lib/copy"
import { cn } from "@/lib/utils"

import { Precedent } from "./Precedent"

const TABLE = "w-full table-fixed border-separate border-spacing-0 text-left text-[13px]"
const TH = "bg-[#FAFAFA] px-2.5 py-2 font-medium text-ink-3"
const TD = "border-t border-line-soft px-2.5 py-2 align-top break-words"
// The Pick column holds "Picked" whole in the panel's 340 px at its default width: a wider share than the reference's,
// taken from the other columns, and less padding beside the button, so that no button reaches past the table's edge.
const PICK_CELL = "px-1.5"

function PickButton({ picked, disabled, onPick }: { picked: boolean; disabled: boolean; onPick: () => void }) {
  return (
    <button type="button" data-testid="pick" aria-pressed={picked} disabled={disabled} onClick={onPick}
      className={cn("min-h-7 rounded-md border px-2.5 py-1 text-xs font-medium focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50",
        picked ? "border-brand bg-brand text-white" : "border-line-soft bg-white text-ink")}>
      {picked ? PICKED : PICK}
    </button>
  )
}

export function Cn8PickTable({ rows, chosen, disabled, onPick }: {
  rows: Cn8RowView[]
  chosen: string | null
  disabled: boolean
  onPick: (value: string) => void
}) {
  return (
    <div className="overflow-x-auto rounded-control border border-line-soft">
      <table data-testid="cn8-table" className={TABLE}>
        <thead>
          <tr>
            <th scope="col" className={cn(TH, "w-[20%]")}>{COL_CN8}</th>
            <th scope="col" className={cn(TH, "w-[42%]")}>{COL_DESCRIPTION}</th>
            <th scope="col" className={cn(TH, "w-[16%]")}>{COL_CONFIDENCE}<div className="font-normal">{MODEL_ESTIMATE}</div></th>
            <th scope="col" className={cn(TH, PICK_CELL, "w-[22%]")}>{PICK}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.value} data-testid="cn8-row" data-value={row.value}>
              <td className={cn(TD, "font-semibold tabular-nums")}>{row.code}</td>
              <td className={cn(TD, "text-[#3F3F46]")}>
                {row.description}
                {row.history_only && <span className="ml-1.5 rounded-md bg-[#F4F4F5] px-1.5 py-px text-xs">{HISTORY_ONLY}</span>}
                {row.rationale && <div className="mt-0.5 text-xs text-ink-3">{row.rationale}</div>}
                {row.precedent ? (
                  <div className="mt-1"><Precedent precedent={row.precedent} code={row.precedent.code} /></div>
                ) : (
                  row.confidence !== null && <div className="mt-0.5 text-xs text-ink-3">{NO_PRECEDENT}</div>
                )}
              </td>
              <td className={cn(TD, "tabular-nums")}>{row.confidence === null ? "" : `${row.confidence} %`}</td>
              <td className={cn(TD, PICK_CELL)}>
                <PickButton picked={row.value === chosen} disabled={disabled} onPick={() => onPick(row.value)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function TaricPickTable({ taric, chosen, precedent, disabled, onPick }: {
  taric: TaricBlock
  chosen: string | null
  precedent: PrecedentView | null
  disabled: boolean
  onPick: (value: string) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      {(taric.explain_b ?? []).map((line) => <div key={line} className="text-[13px] leading-relaxed text-[#3F3F46]">{line}</div>)}
      {precedent && <Precedent precedent={precedent} code={precedent.code} />}
      {taric.suggestion_error && (
        <div className="text-[13px] text-ink-3">{suggestionUnavailable(taric.suggestion_error)}</div>
      )}
      <div className="overflow-x-auto rounded-control border border-line-soft">
        <table data-testid="taric-table" className={TABLE}>
          <thead>
            <tr>
              <th scope="col" className={cn(TH, "w-[18%]")}>{COL_TARIC10}</th>
              <th scope="col" className={cn(TH, "w-[30%]")}>{COL_DESCRIPTION}</th>
              <th scope="col" className={cn(TH, "w-[12%]")}>{COL_DUTY}</th>
              <th scope="col" className={cn(TH, "w-[18%]")}>{COL_ANTI_DUMPING}</th>
              <th scope="col" className={cn(TH, PICK_CELL, "w-[22%]")}>{PICK}</th>
            </tr>
          </thead>
          <tbody>
            {taric.rows.map((row: SubdivisionRowView) => (
              <tr key={row.value} data-testid="taric-row" data-value={row.value}>
                <td className={cn(TD, "font-semibold tabular-nums")}>{row.code}</td>
                <td className={cn(TD, "text-[#3F3F46]")}>
                  {row.description}
                  {row.suggested && taric.suggestion && (
                    <span data-testid="suggested"
                      className="ml-1.5 inline-block rounded-full border border-ask-line bg-ask-bg px-1.5 py-px text-[11px] font-medium text-ask-fg">
                      {suggested(taric.suggestion.confidence)}
                    </span>
                  )}
                </td>
                <td className={TD}>{row.duty}</td>
                <td data-testid="anti-dumping" className={cn(TD, row.anti_dumping === NONE ? "" : "font-medium text-danger")}>
                  {row.anti_dumping}
                </td>
                <td className={cn(TD, PICK_CELL)}>
                  <PickButton picked={row.value === chosen} disabled={disabled} onPick={() => onPick(row.value)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {taric.suggested_caption && <div className="text-xs text-ink-3">{taric.suggested_caption}</div>}
    </div>
  )
}
