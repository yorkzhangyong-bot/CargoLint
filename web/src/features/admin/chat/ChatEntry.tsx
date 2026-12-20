// One entry of the conversation (spec FR-013; contracts/ui.md §2). A clerk's entry is a bubble on the right in the
// accent colour: the API's text and, under it, smaller, the file's name or the pasted text with its line breaks. An
// agent's entry is a bubble on the left in grey with the parts the API gave it, in the contract's order: the label
// and steps, the counts, the lines that need the clerk, the error and the notes (RecordParts), then the text, the
// line cards, the Sources and the Retrieval steps. Every text is the API's and is rendered as text.
import type { ChatEntry as Entry } from "@/api/types"

import { LineCards } from "./LineCards"
import { RecordParts } from "./RecordParts"
import { RetrievalSteps } from "./RetrievalSteps"
import { SourcesList } from "./SourcesList"

const BUBBLE = "max-w-[80%] rounded-card px-3.5 py-2.5 leading-[1.55]"
export const AGENT_BUBBLE = `${BUBBLE} self-start bg-[#F4F4F5]`

export function ChatEntry({ entry }: { entry: Entry }) {
  if (entry.role === "user") {
    return (
      <div data-testid="chat-entry" data-role={entry.role} className={`${BUBBLE} self-end bg-brand text-white`}>
        <div className="whitespace-pre-wrap break-words">{entry.text}</div>
        {entry.file && <div data-testid="chat-file" className="mt-1 break-words text-xs text-white/85">{entry.file}</div>}
        {entry.pasted && (
          <div data-testid="chat-pasted" className="mt-1 whitespace-pre-wrap break-words text-xs text-white/85">{entry.pasted}</div>
        )}
      </div>
    )
  }
  return (
    <div data-testid="chat-entry" data-role={entry.role} data-kind={entry.kind} className={`${AGENT_BUBBLE} flex flex-col gap-2`}>
      <RecordParts entry={entry} />
      {entry.text && <div data-testid="chat-text" className="whitespace-pre-wrap break-words">{entry.text}</div>}
      {entry.cards && <LineCards cards={entry.cards} />}
      {entry.sources && <SourcesList sources={entry.sources} />}
      {entry.retrieval && <RetrievalSteps retrieval={entry.retrieval} />}
    </div>
  )
}
