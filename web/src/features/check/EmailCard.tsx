// The email to the shipper (spec FR-027; contracts/ui.md §3.2): while a line asks the shipper, the count of the draft's
// questions, the API's draft in English or, after the switch, in Chinese, with its line breaks, and "Copy email", which
// copies only the draft answered for the list and the language shown. Nothing is sent.
import { useState } from "react"

import { useEmail } from "@/api/queries"
import type { LinesView } from "@/api/types"
import { COPY_EMAIL, COPY_FAILED, EMAIL_EN, EMAIL_TITLE, EMAIL_ZH, questionsReady } from "@/lib/copy"
import { cn } from "@/lib/utils"

import { copyText } from "../detail/copyText"
import { CARD, SECONDARY } from "./styles"

export function EmailCard({ lines }: { lines: LinesView }) {
  const [lang, setLang] = useState<"en" | "zh">("en")
  const [failed, setFailed] = useState(false)
  const read = useEmail(lang, lines)
  const email = read.data
  if (lines.summary.ask <= 0) return null
  return (
    <div data-testid="email-card" className={cn(CARD, "flex flex-col gap-3 px-[18px] py-4")}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="font-semibold">{EMAIL_TITLE}</div>
          {email && <div className="mt-0.5 text-[13px] text-ink-3">{questionsReady(email.line_nos.length)}</div>}
        </div>
        <div data-testid="email-lang" role="group" aria-label="Email language" className="flex rounded-control bg-[#F4F4F5] p-[3px]">
          {([["en", EMAIL_EN], ["zh", EMAIL_ZH]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={lang === value} onClick={() => setLang(value)}
              className={cn("min-h-[30px] rounded-md px-3 py-1 text-[13px] font-medium focus-visible:shadow-focus focus-visible:outline-none",
                lang === value ? "bg-white text-ink shadow-sm" : "text-ink-2")}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div data-testid="email-text"
        className="rounded-control border border-[#F4F4F5] bg-[#FAFAFA] px-3.5 py-3 text-[13px] leading-relaxed whitespace-pre-line break-words select-text">
        {email?.text ?? ""}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="email-copy" disabled={!email || read.isPlaceholderData} className={`${SECONDARY} inline-flex items-center gap-2`}
          onClick={async () => setFailed(!(await copyText(email?.text ?? "")))}>
          <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" /></svg>
          {COPY_EMAIL}
        </button>
        {failed && <span role="alert" className="text-[13px] text-danger">{COPY_FAILED}</span>}
      </div>
    </div>
  )
}
