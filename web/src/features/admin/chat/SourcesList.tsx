// The Sources of a record (spec FR-013; contracts/ui.md §2): a folded row with the API's label; opened, each group's
// name in bold over one row per item, "{id} — {title}", and the group's more text. A title is rendered as text.
import type { SourcesPart } from "@/api/types"
import { sourceLine } from "@/lib/copy"

import { Folded } from "./Folded"

export function SourcesList({ sources }: { sources: SourcesPart }) {
  return (
    <Folded testId="chat-sources" label={sources.label}>
      <div className="flex flex-col gap-2 text-[13px]">
        {sources.groups.map((group, i) => (
          <div key={i} data-testid="chat-source-group" className="flex flex-col gap-0.5">
            <div className="font-semibold">{group.name}</div>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item, j) => <li key={j} className="break-words text-ink-2">{sourceLine(item.id, item.title)}</li>)}
            </ul>
            {group.more && <div className="text-ink-3">{group.more}</div>}
          </div>
        ))}
      </div>
    </Folded>
  )
}
