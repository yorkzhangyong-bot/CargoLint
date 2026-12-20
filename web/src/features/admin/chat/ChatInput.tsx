// The chat's input at the card's foot (spec FR-012, FR-014; contracts/ui.md §2): a text area of one row that grows
// with its text, and "Send". Enter sends, Shift+Enter breaks the line, and an Enter that confirms what an input method
// is composing (Chinese typed through an IME) is that method's and sends nothing. "Send" is disabled while the text
// area holds no text other than white space; while the API says no message can be sent, both are disabled and its
// reason shows under them. A refusal shows there too. The text is sent as it stands: the API sorts it.
import { CHAT_INPUT_LABEL, CHAT_PLACEHOLDER, CHAT_SEND } from "@/lib/copy"

const FIELD =
  "field-sizing-content max-h-40 min-h-10 min-w-0 flex-1 resize-none rounded-control border border-line-soft px-3 py-[9px] text-ink focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
// The design reference's "Send": the accent, no border, 8 px by 16 px inside, at least 40 px high.
const SEND =
  "min-h-10 rounded-control bg-brand px-4 py-2 font-medium text-white focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

export function ChatInput({ value, onChange, onSend, canSend, reason, refusal, sending }: {
  value: string
  onChange: (text: string) => void
  onSend: () => void
  canSend: boolean
  reason: string | null
  refusal: string | null
  sending: boolean
}) {
  const sendable = canSend && !sending && value.trim() !== ""
  const shownReason = canSend ? null : reason
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2">
        {/* Not disabled while a send is on its way: a disabled text area loses the keyboard focus. */}
        <textarea data-testid="chat-input" aria-label={CHAT_INPUT_LABEL} placeholder={CHAT_PLACEHOLDER} rows={1}
          aria-describedby={shownReason ? "chat-reason" : undefined} value={value} disabled={!canSend}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            if (sendable) onSend()
          }}
          className={FIELD} />
        <button type="button" data-testid="chat-send" disabled={!sendable} onClick={onSend} className={SEND}>
          {CHAT_SEND}
        </button>
      </div>
      {shownReason && <div id="chat-reason" data-testid="chat-reason" className="text-xs text-ink-3">{shownReason}</div>}
      {refusal && <div data-testid="chat-refusal" role="alert" className="break-words text-[13px] text-danger">{refusal}</div>}
    </div>
  )
}
