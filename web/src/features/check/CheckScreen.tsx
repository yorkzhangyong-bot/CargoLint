// The Check shipment screen (spec User Stories 1 to 4; contracts/ui.md §3, §4): the page head, the input card, the
// progress row, then the count cards, the table with the detail panel beside it and the email card under it; before
// any line exists, the empty state. The open line is the screen's own state; a single typed line opens by itself when
// its check ends, and the panel closes when its line is gone.
import { useEffect, useState } from "react"

import { shell, slotTaken, useConnection, useHealth, useLines, useSession } from "@/api/queries"

import { DetailPanel } from "../detail/DetailPanel"
import { CountCards } from "./CountCards"
import { EmptyState } from "./EmptyState"
import { InputCard } from "./InputCard"
import { LineTable, type RowOverride } from "./LineTable"
import { PageHead } from "./PageHead"
import { Progress } from "./Progress"

export function CheckScreen() {
  const session = useSession().data
  const lines = useLines().data
  const health = useHealth().data
  const { openLine: openedByJob } = useConnection()
  const [openLine, setOpenLine] = useState<number | null>(null)
  const [override, setOverride] = useState<RowOverride | null>(null)

  useEffect(() => {
    if (openedByJob !== null) {
      setOpenLine(openedByJob)
      shell.lineOpened()
    }
  }, [openedByJob])

  useEffect(() => {
    if (openLine !== null && lines && !lines.lines.some((r) => r.line_no === openLine)) setOpenLine(null)
  }, [lines, openLine])

  if (!session) return <div data-testid="check-screen" />
  const caption = health?.kind === "open" ? health.health.snapshot_caption : ""
  const rows = lines?.lines ?? []
  const origin = session.shipment?.origin ?? session.origin
  const empty = !session.shipment || (rows.length === 0 && slotTaken(session))
  return (
    <div data-testid="check-screen" className="flex flex-col gap-4">
      <PageHead session={session} lines={lines} />
      <InputCard session={session} snapshotCaption={caption} />
      <Progress session={session} lines={lines} />
      {empty ? (
        <EmptyState />
      ) : (
        <div className="mt-2 flex flex-col gap-6">
          {lines && <CountCards lines={lines} />}
          <div className="flex flex-wrap items-start gap-6">
            <section className="flex min-w-0 flex-[999_1_460px] flex-col gap-3">
              <LineTable rows={rows} origin={origin} openLine={openLine} onOpen={setOpenLine} override={override} />
            </section>
            {openLine !== null && lines && (
              <DetailPanel lineNo={openLine} lineCount={lines.summary.lines} session={session} snapshotCaption={caption}
                onRow={setOverride} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
