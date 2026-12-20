// One entry of the conversation (spec FR-013; contracts/ui.md §2). A clerk's entry is a bubble on the right in the
// accent colour: the API's text and, under it, smaller, the file's name or the pasted text with its line breaks. An
// agent's entry is a bubble on the left in grey with the parts the API gave it. Every text is the API's and is
// rendered as text.
import type { ChatEntry as Entry } from "@/api/types"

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
      {entry.text && <div data-testid="chat-text" className="whitespace-pre-wrap break-words">{entry.text}</div>}
    </div>
  )
}
