// A text the API wrote in segments (feature 040; specs/040-admin-agent-chat/contracts/ui.md §2): "strong" is drawn
// bold and "em" italic by this markup; every other style, and every text, is a text node. The element around it sets
// white-space, so the text's own line breaks show.
import { Fragment } from "react"

import type { Segment } from "@/api/types"

export function Segments({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((segment, i) => {
        if (segment.style === "strong") return <strong key={i} className="font-semibold">{segment.text}</strong>
        if (segment.style === "em") return <em key={i}>{segment.text}</em>
        return <Fragment key={i}>{segment.text}</Fragment>
      })}
    </>
  )
}
