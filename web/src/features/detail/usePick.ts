// The clerk's unsent pick in the panel (data-model.md §3) and what it selects, read from the API's answer: the HS-6
// block 2 shows as chosen, and the code the open form has picked. Nothing here decides an availability; the API answers
// for the pick (contracts/api-additions.md §1).
import type { Pick } from "@/api/queries"
import type { LineDetail } from "@/api/types"

export { usePick } from "@/api/queries"
export type PickApi = ReturnType<typeof import("@/api/queries").usePick>

/** The HS-6 block 2 shows as chosen: the clerk's selection, else the API's pre-selection or the held typed code. */
export function selectedHs6(detail: LineDetail, pick: Pick): string | null {
  if (pick.hs6 !== undefined) return pick.hs6
  const b = detail.block2
  return b.preselected ?? (b.other_preselected ? b.held_code || null : null)
}

/** The CN-8 or TARIC-10 the open form has picked: the clerk's pick, else the form's pre-selection (the API's). */
export function chosenCode(detail: LineDetail, pick: Pick): string | null {
  const form = detail.block4.plan.form
  if (form === null) return null
  if (pick.picked !== undefined) return pick.picked
  return form === "cn8" ? detail.block4.preselected_cn8 : detail.block4.preselected_taric10
}
