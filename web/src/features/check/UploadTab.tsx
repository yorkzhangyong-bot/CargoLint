// The upload tab (spec FR-008, FR-010, FR-011; contracts/ui.md §3.1): one file, dropped or browsed, or the bundled
// sample, waits; "Check all lines" sends it with the origin. The API checks a file's kind and size when its check starts
// and its sentence shows under the zone; a 413 and an upload that got no answer of the API's have sentences of the front
// end. A 409 with confirm data opens the replace confirm. While the session's slot is taken the zone, the sample button
// and "Check all lines" are disabled with "Wait for the running check".
import { type DragEvent, useRef, useState } from "react"

import { ApiError } from "@/api/client"
import { useCheckFile, useCheckSample } from "@/api/mutations"
import { slotTaken } from "@/api/queries"
import type { ConfirmData, SessionView } from "@/api/types"
import {
  BROWSE,
  CHECK_ALL,
  CHECK_HINT,
  DROP_ZONE,
  FILE_TOO_LARGE,
  LOAD_SAMPLE,
  NOTHING_WAITS,
  readyToCheck,
  UPLOAD_FAILED,
  WAIT,
} from "@/lib/copy"
import { sentenceOf, startedAnyway } from "@/lib/errors"
import { cn } from "@/lib/utils"

import { OriginPicker } from "./OriginPicker"
import { ReplaceConfirm } from "./ReplaceConfirm"
import { PRIMARY, SECONDARY } from "./styles"
import { useUnsentInput, type Waiting } from "./unsentInput"

const SAMPLE_NAME = "sample_packing_list.xlsx"

export function UploadTab({ session, snapshotCaption }: { session: SessionView; snapshotCaption: string }) {
  const { waiting, setWaiting, uploadError: error, setUploadError: setError } = useUnsentInput()
  const [confirm, setConfirm] = useState<{ question: string; counts: ConfirmData } | null>(null)
  const checkFile = useCheckFile()
  const checkSample = useCheckSample()
  const checkAll = useRef<HTMLButtonElement>(null)
  const taken = slotTaken(session)
  // the origin only while no shipment is open, as the goods box sends it: with one open, the API takes the session's
  // kept origin, which is the open shipment's, and a check resent in a new session never carries a lost one's (FR-009)
  const origin = session.shipment ? undefined : session.origin
  const pending = checkFile.isPending || checkSample.isPending
  const reason = taken ? WAIT : waiting === null ? NOTHING_WAITS : null

  function wait(next: Waiting) {
    setWaiting(next)
    setError(null)
    setConfirm(null)
  }

  function start(confirmed: boolean) {
    if (waiting === null) return
    setError(null)
    const isFile = waiting.kind === "file"
    const started = waiting.kind === "file"
      ? checkFile.mutateAsync({ file: waiting.file, origin, confirm: confirmed })
      : checkSample.mutateAsync({ origin, confirm: confirmed })
    // Through the promise, not callbacks of this tab: a check whose request found the session lost runs in the new
    // session while the screen starts over, so its file must not stay waiting, and the refusal it got shows here.
    started.then(() => {
      setWaiting(null)
      setConfirm(null)
    }, (e: unknown) => {
      setConfirm(null)
      if (e instanceof ApiError && e.status === 409 && e.confirm) {
        setConfirm({ question: e.detail, counts: e.confirm })
        return
      }
      if (startedAnyway(e)) setWaiting(null)             // the 202 came, so the check runs: as after any 202
      setError(sentenceOf(e, { tooLarge: FILE_TOO_LARGE, failed: isFile ? UPLOAD_FAILED : undefined }))
    })
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const file = event.dataTransfer?.files?.[0]
    if (file && !taken) wait({ kind: "file", file })
  }

  const name = waiting === null ? null : waiting.kind === "file" ? waiting.file.name : SAMPLE_NAME
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-4 px-[18px] py-4">
        <div data-testid="upload-zone" onDragOver={(e) => e.preventDefault()} onDrop={drop} aria-disabled={taken}
          className={cn("flex min-w-0 flex-[1_1_360px] items-center gap-3.5 rounded-[10px] border-[1.5px] border-dashed border-line-input bg-[#FAFAFA] p-[18px]",
            taken && "opacity-60")}>
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#71717A" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
            <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
            <path d="M4 15v3.5A1.5 1.5 0 005.5 20h13a1.5 1.5 0 001.5-1.5V15" />
          </svg>
          <div className="min-w-0">
            <div className="font-medium">
              {DROP_ZONE.replace(BROWSE, "")}
              {/* the input comes first: its label, which follows it, shows the keyboard focus (FR-038) */}
              <input id="upload-input" data-testid="upload-input" type="file" className="peer sr-only" disabled={taken}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) wait({ kind: "file", file })
                  e.target.value = ""
                }} />
              <label htmlFor="upload-input"
                className={cn("cursor-pointer rounded-sm underline underline-offset-[3px] peer-focus-visible:shadow-focus",
                  taken && "cursor-not-allowed")}>
                {BROWSE}
              </label>
            </div>
            <div className="mt-0.5 text-[13px] text-ink-3">
              {name && <span data-testid="ready-to-check" className="break-words">{readyToCheck(name)} · </span>}
              {CHECK_HINT}
            </div>
          </div>
        </div>
        <button type="button" data-testid="load-sample" disabled={taken} onClick={() => wait({ kind: "sample" })}
          className={SECONDARY}>
          {LOAD_SAMPLE}
        </button>
        <OriginPicker session={session} snapshotCaption={snapshotCaption} />
        <div className="flex flex-col items-start gap-1">
          <button ref={checkAll} type="button" data-testid="check-all" disabled={reason !== null || pending}
            aria-describedby={reason ? "check-all-reason" : undefined} onClick={() => start(false)} className={PRIMARY}>
            {CHECK_ALL}
          </button>
          {reason && <span id="check-all-reason" data-testid="check-all-reason" className="text-xs text-ink-3">{reason}</span>}
        </div>
      </div>
      {error && (
        <div data-testid="upload-error" role="alert" className="px-[18px] pb-3 text-[13px] text-danger break-words">{error}</div>
      )}
      {confirm && (
        <ReplaceConfirm question={confirm.question} counts={confirm.counts} pending={pending}
          onCancel={() => {
            setConfirm(null)
            checkAll.current?.focus()
          }}
          onReplace={() => start(true)} />
      )}
    </div>
  )
}
