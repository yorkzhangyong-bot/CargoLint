// The Retrieval steps of the line a question names (spec FR-013; contracts/ui.md §2): a folded row with the API's
// label; opened, one row per item: the name in bold, the qualifier, ": " and the text.
import type { RetrievalPart } from "@/api/types"

import { Folded } from "./Folded"

export function RetrievalSteps({ retrieval }: { retrieval: RetrievalPart }) {
  return (
    <Folded testId="chat-retrieval" label={retrieval.label}>
      <ul className="flex flex-col gap-0.5 text-[13px] text-ink-2">
        {retrieval.items.map((item, i) => (
          <li key={i} className="break-words">
            <span className="font-semibold text-ink">{item.name}</span>
            {item.qualifier ? ` ${item.qualifier}` : ""}: {item.text}
          </li>
        ))}
      </ul>
    </Folded>
  )
}
