// Block 3, the similar rulings (spec FR-021; contracts/ui.md §4): the vote of the nearest rulings by code with the API's
// marks for the selected code and the rulings' countries, the API's captions, why the line waits for the clerk, and
// each candidate's precedent as a card.
import type { LineDetail } from "@/api/types"
import { JUMPS, RULINGS_TITLE } from "@/lib/copy"

import { BlockTitle } from "./BlockTitle"
import { Precedent } from "./Precedent"

export function Block3({ detail }: { detail: LineDetail }) {
  const b = detail.block3
  const precedents = detail.block2.candidates.filter((c) => c.precedent !== null)
  return (
    <section id="block-3" data-testid="block-3" className="flex scroll-mt-2 flex-col gap-2">
      <BlockTitle>{JUMPS[2]}</BlockTitle>
      <div className="text-[13px] text-ink-2">{RULINGS_TITLE}</div>
      {b.votes.map((vote) => (
        <div key={vote.code} data-testid="vote-line"
          className="rounded-control border border-line-soft px-3 py-2 text-[13px] tabular-nums break-words">
          <span className={vote.chosen ? "font-bold text-ready-fg" : "font-bold text-danger"}>{vote.chosen ? "✓" : "✗"}</span>
          {" "}{vote.code} · {vote.countries}
        </div>
      ))}
      {b.captions.map((caption) => (
        <div key={caption} className="text-[13px] text-ink-2 break-words">{caption}</div>
      ))}
      {b.explanation && <div className="text-[13px] leading-relaxed text-[#3F3F46] break-words">{b.explanation}</div>}
      {precedents.map((c) => <Precedent key={c.value} precedent={c.precedent!} code={c.code} />)}
    </section>
  )
}
