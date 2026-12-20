// The parts of an agent's record that stand before its text (spec FR-013; contracts/ui.md §2), in the contract's
// order: the folded row with the API's label and the finished steps, the five figure cards, "Lines that need you",
// the terms answer with its table, the error in a destructive box, and the agent's notes folded. A part shows when
// the answer holds it; each value and each text is the API's, rendered as text.
import type { ChatEntry as Entry, CountPart, NeedsYouPart } from "@/api/types"
import { CHAT_NOTES } from "@/lib/copy"

import { ChatBadge } from "./ChatBadge"
import { Folded } from "./Folded"
import { StepsList } from "./StepsList"
import { TermsTable } from "./TermsTable"

function Counts({ counts }: { counts: CountPart[] }) {
  return (
    <div data-testid="chat-counts" className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2">
      {counts.map((count, i) => (
        <div key={i} data-testid="chat-count" title={count.help ?? undefined} className="rounded-[10px] border border-line-soft bg-white px-3 py-2">
          <div className="break-words text-xs text-ink-3">{count.label}</div>
          <div className="text-xl font-semibold tabular-nums">{count.value}</div>
        </div>
      ))}
    </div>
  )
}

function NeedsYou({ part }: { part: NeedsYouPart }) {
  if (part.none) return <div data-testid="chat-needs-you" className="text-[13px] text-ink-3">{part.none}</div>
  return (
    <div data-testid="chat-needs-you" className="flex flex-col gap-1">
      <div className="font-semibold">{part.title}</div>
      <ul className="flex flex-col gap-1 text-[13px]">
        {part.items.map((item, i) => (
          <li key={i} className="break-words">
            <span className="font-semibold">{item.line_no}</span> {item.text} {item.flag && <ChatBadge badge={item.flag} />}
            {item.ask}
          </li>
        ))}
      </ul>
      {part.more && <div className="text-[13px] text-ink-3">{part.more}</div>}
    </div>
  )
}

export function RecordParts({ entry }: { entry: Entry }) {
  return (
    <>
      {entry.label != null && (
        <Folded testId="chat-steps" label={entry.label}>
          <StepsList steps={entry.steps ?? []} />
        </Folded>
      )}
      {entry.counts && <Counts counts={entry.counts} />}
      {entry.needs_you && <NeedsYou part={entry.needs_you} />}
      {entry.terms && <TermsTable terms={entry.terms} />}
      {entry.error && (
        <div data-testid="chat-error"
          className="whitespace-pre-wrap break-words rounded-[10px] border border-danger-line bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger">
          {entry.error}
        </div>
      )}
      {entry.notes && (
        <Folded testId="chat-notes" label={CHAT_NOTES}>
          <div className="whitespace-pre-wrap break-words text-[13px]">{entry.notes}</div>
        </Folded>
      )}
    </>
  )
}
