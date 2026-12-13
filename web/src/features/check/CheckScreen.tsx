// The Check shipment screen (spec User Stories 1 to 4; contracts/ui.md §3, §4): the page head, the input card, the
// count cards, then the progress row above the table, the detail panel beside them and the email card under the table,
// as the design reference lays them out; before any line exists, the progress row and the empty state. The open line
// is the screen's own state; a single typed line opens by itself when its check ends, and the panel closes when its
// line is gone or its read failed (the box under the header says why). The table, the cards and the email card wait
// for the list.
import { useCallback, useEffect, useState } from "react"

import { shell, slotTaken, useConnection, useHealth, useLines, useSession } from "@/api/queries"

import { DetailPanel } from "../detail/DetailPanel"
import { CountCards } from "./CountCards"
import { EmailCard } from "./EmailCard"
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

  /** After a deletion the panel moves to the next row of the list, else the one before, or closes. */
  function moveOn(deleted: number) {
    const order = (lines?.lines ?? []).map((r) => r.line_no)
    const at = order.indexOf(deleted)
    setOpenLine(order[at + 1] ?? order[at - 1] ?? null)
  }

  const closeLine = useCallback(() => setOpenLine(null), [])

  if (!session) return <div data-testid="check-screen" />
  const caption = health?.kind === "open" ? health.health.snapshot_caption : ""
  const rows = lines?.lines ?? []
  const origin = session.shipment?.origin ?? session.origin
  const empty = !session.shipment || (rows.length === 0 && slotTaken(session))
  return (
    <div data-testid="check-screen" className="flex flex-col gap-4">
      <PageHead session={session} lines={lines} />
      <InputCard session={session} snapshotCaption={caption} />
      {empty ? (
        <>
          <Progress session={session} lines={lines} />
          <EmptyState />
        </>
      ) : (
        <div className="mt-2 flex flex-col gap-6">
          {lines && <CountCards lines={lines} />}
          <div className="flex flex-wrap items-start gap-6">
            <section className="flex min-w-0 flex-[999_1_460px] flex-col gap-3">
              <Progress session={session} lines={lines} />
              {lines && <LineTable rows={rows} origin={origin} openLine={openLine} onOpen={setOpenLine} override={override} />}
              {lines && <EmailCard lines={lines} />}
            </section>
            {openLine !== null && lines && (
              <DetailPanel key={openLine} lineNo={openLine} lineCount={lines.summary.lines} session={session}
                snapshotCaption={caption} onRow={setOverride} onDeleted={moveOn} onFailed={closeLine} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
