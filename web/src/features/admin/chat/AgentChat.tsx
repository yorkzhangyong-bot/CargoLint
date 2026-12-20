// Admin › Ask the agent (feature 040; spec FR-012 to FR-016; specs/040-admin-agent-chat/contracts/ui.md): one card with
// the API's welcome, the quick action, the statement folded under the API's title, the conversation in the API's
// order with the progress at its end, and the input at its foot. The chat holds no rule: whether a message can be sent and why not, every text, every part and
// what a message becomes are the API's. It keeps the input's text, a refusal, and when to move the view: to the
// conversation's end after the operator's own send or quick action, and never for an entry that a poll brings.
import { useEffect, useRef, useState } from "react"

import { useSendMessage } from "@/api/mutations"
import { useChat } from "@/api/queries"
import { sentenceOf, startedAnyway } from "@/lib/errors"

import { AGENT_BUBBLE, ChatEntry } from "./ChatEntry"
import { ChatInput } from "./ChatInput"
import { ChatProgress } from "./ChatProgress"
import { Folded } from "./Folded"
import { QuickAction } from "./QuickAction"
import { Segments } from "./Segments"

export function AgentChat() {
  const chat = useChat().data
  const send = useSendMessage()
  const [text, setText] = useState("")
  const [refusal, setRefusal] = useState<string | null>(null)
  const [ownActions, setOwnActions] = useState(0)
  const foot = useRef<HTMLDivElement>(null)

  // After the operator's own send or quick action, once the chat read after it is drawn (the action settles after
  // that read): the card's foot comes into view, and the conversation's end with it.
  useEffect(() => {
    if (ownActions > 0) foot.current?.scrollIntoView({ block: "nearest" })
  }, [ownActions])

  if (!chat) return <div aria-busy="true" />

  const acted = () => setOwnActions((n) => n + 1)

  function edit(next: string) {
    setText(next)
    setRefusal(null)
  }

  function submit() {
    const sent = text
    const taken = () => {
      setText((current) => (current === sent ? "" : current))
      acted()
    }
    setRefusal(null)
    send.mutateAsync({ text: sent }).then(taken, (e: unknown) => {
      if (startedAnyway(e)) taken()                       // the 202 came, so the question runs: as after any 202
      setRefusal(sentenceOf(e))
    })
  }

  return (
    <div data-testid="agent-chat" className="flex min-h-[420px] flex-col rounded-card border border-line-soft bg-white">
      <div className="flex flex-1 flex-col gap-3 px-5 py-[18px]">
        <div data-testid="chat-welcome" className={`${AGENT_BUBBLE} whitespace-pre-wrap break-words`}>
          <Segments segments={chat.welcome.segments} />
        </div>
        {chat.quick_actions.map((action) => (
          <QuickAction key={action.id} action={action} canSend={chat.can_send} reason={chat.reason} onDone={acted} />
        ))}
        <Folded testId="chat-statement" label={chat.statement.title}>
          <div className="max-w-[80%] whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-2">
            <Segments segments={chat.statement.segments} />
          </div>
        </Folded>
        {chat.entries.map((entry, i) => <ChatEntry key={i} entry={entry} />)}
        {chat.progress && <ChatProgress progress={chat.progress} />}
      </div>
      <div ref={foot} className="border-t border-line-soft px-3.5 py-3">
        <ChatInput value={text} onChange={edit} onSend={submit} canSend={chat.can_send} reason={chat.reason}
          refusal={refusal} sending={send.isPending} />
      </div>
    </div>
  )
}
