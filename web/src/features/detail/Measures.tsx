// The shown subdivision's requirements, all its measures in their three groups as the API returns them, the link to EU
// TARIC and the EZT-online link with the code to copy (spec FR-022; contracts/ui.md §4).
import type { TaricBlock } from "@/api/types"
import { ALL_MEASURES, EU_TARIC, EZT, MEASURE_COLS, MEASURE_GROUPS, NONE, requirements } from "@/lib/copy"

const GROUPS = ["duties", "trade_defence", "requirements"] as const

export function Measures({ taric, code }: { taric: TaricBlock; code: string | null }) {
  if (!code || !taric.measures[code]) return null
  const groups = taric.measures[code]
  return (
    <div className="flex flex-col gap-2 text-[13px]">
      {taric.requirements_text[code] !== undefined && (
        <div data-testid="requirements" className="break-words">{requirements(taric.requirements_text[code])}</div>
      )}
      <details data-testid="measures" className="rounded-control border border-line-soft px-3 py-2">
        <summary className="cursor-pointer font-medium focus-visible:shadow-focus focus-visible:outline-none">{ALL_MEASURES}</summary>
        {GROUPS.map((group) => {
          const measures = groups[group] ?? []
          return (
            <div key={group} className="mt-2">
              <div className="font-semibold">{`${MEASURE_GROUPS[group]} · ${measures.length}`}</div>
              {measures.length === 0 ? (
                <div className="text-ink-3">{NONE}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-0 text-left text-xs">
                    <thead>
                      <tr className="text-ink-3">
                        <th scope="col" className="px-1.5 py-1 font-medium">{MEASURE_COLS.type}</th>
                        <th scope="col" className="px-1.5 py-1 font-medium">{MEASURE_COLS.area}</th>
                        {group === "trade_defence" && <th scope="col" className="px-1.5 py-1 font-medium">{MEASURE_COLS.additional}</th>}
                        <th scope="col" className="px-1.5 py-1 font-medium">{MEASURE_COLS.duty}</th>
                        <th scope="col" className="px-1.5 py-1 font-medium">{MEASURE_COLS.regulation}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {measures.map((m) => (
                        <tr key={m.sid} className="align-top">
                          <td className="border-t border-line-soft px-1.5 py-1">{`${m.measure_type} ${m.measure_type_label}`}</td>
                          <td className="border-t border-line-soft px-1.5 py-1">{`${m.geo_area} ${m.geo_area_name}`.trim()}</td>
                          {group === "trade_defence" && <td className="border-t border-line-soft px-1.5 py-1">{m.additional_code ?? ""}</td>}
                          <td className="border-t border-line-soft px-1.5 py-1 break-words">{m.duty}</td>
                          <td className="border-t border-line-soft px-1.5 py-1">{`${m.regulation_id} ${m.regulation_ref}`.trim()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )
        })}
      </details>
      <div className="flex flex-wrap items-center gap-3.5">
        {taric.eu_taric_url[code] && (
          <a data-testid="eu-taric" href={taric.eu_taric_url[code]} target="_blank" rel="noreferrer noopener"
            className="rounded-sm underline underline-offset-2 focus-visible:shadow-focus focus-visible:outline-none">{EU_TARIC}</a>
        )}
        <a data-testid="ezt" href={taric.ezt_url} target="_blank" rel="noreferrer noopener" className="rounded-sm underline underline-offset-2 focus-visible:shadow-focus focus-visible:outline-none">{EZT}</a>
        {taric.ezt_code && <code className="select-all rounded bg-[#F4F4F5] px-1.5 py-0.5 font-mono text-xs">{taric.ezt_code}</code>}
      </div>
    </div>
  )
}
