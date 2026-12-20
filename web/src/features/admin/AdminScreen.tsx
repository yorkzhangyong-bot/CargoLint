// The Admin screen (spec FR-029; contracts/ui.md §5): its heading and sentence, and its sections in a side list — Rules,
// Data, Cost, Quality and Ask the agent (feature 040; specs/040-admin-agent-chat/contracts/ui.md).
import { useState } from "react"

import { ADMIN_HEADING, ADMIN_LEAD, SECTIONS } from "@/lib/copy"
import { cn } from "@/lib/utils"

import { AgentChat } from "./chat/AgentChat"
import { Cost } from "./Cost"
import { Data } from "./Data"
import { Quality } from "./Quality"
import { Rules } from "./Rules"

type Section = keyof typeof SECTIONS

export function AdminScreen() {
  const [section, setSection] = useState<Section>("rules")
  return (
    <div data-testid="admin-screen" className="flex flex-col gap-5">
      <div data-testid="admin-heading">
        <h1 className="text-2xl font-semibold tracking-tight">{ADMIN_HEADING}</h1>
        <p className="mt-1.5 text-ink-3">{ADMIN_LEAD}</p>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <nav data-testid="admin-nav" aria-label="Admin sections" className="flex max-w-full flex-[1_1_200px] flex-col gap-0.5">
          {(Object.keys(SECTIONS) as Section[]).map((key) => (
            <button key={key} type="button" aria-current={section === key ? "true" : undefined} onClick={() => setSection(key)}
              className={cn("min-h-10 rounded-md px-3 py-2 text-left font-medium focus-visible:shadow-focus focus-visible:outline-none",
                section === key ? "bg-[#F4F4F5] text-ink" : "text-ink-2")}>
              {SECTIONS[key]}
            </button>
          ))}
        </nav>
        <section className="flex min-w-0 flex-[999_1_640px] flex-col gap-4">
          {section === "rules" && <Rules />}
          {section === "data" && <Data />}
          {section === "cost" && <Cost />}
          {section === "quality" && <Quality />}
          {section === "agent" && <AgentChat />}
        </section>
      </div>
    </div>
  )
}
