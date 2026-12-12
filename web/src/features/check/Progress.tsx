// The progress row, the queue and the jobs' errors (spec FR-012; contracts/ui.md §3.2). While the session's slot holds a
// job: its label (the running step and the seconds) and one row per finished step from the job's plain fields; else the
// status line in the label's place; the origin's sentence after either. The waiting entries with their texts, or a
// waiting check's job label. Every text is the API's.
import { shell, useConnection, useWaitingLabel } from "@/api/queries"
import type { LinesView, QueueEntry, SessionView } from "@/api/types"
import { Notice } from "@/components/Notice"
import { BY_APP, originLine, recheckEntry, WAITS_FOR_RUNNING } from "@/lib/copy"
import { countryName, stepSeconds } from "@/lib/format"

function entryText(entry: QueueEntry): string | null {
  if (entry.texts === null) return null
  if (entry.kind === "recheck") {
    return recheckEntry(entry.line_no ?? 0) + entry.texts.filter((part) => part.trim() !== "").join(" / ")
  }
  return entry.texts.join(" / ")
}

function WaitingEntry({ entry, slotHoldsJob }: { entry: QueueEntry; slotHoldsJob: boolean }) {
  const label = useWaitingLabel(entry.job_id, !slotHoldsJob).data?.label ?? ""
  const text = entryText(entry)
  return (
    <div data-testid="queue-entry" className="flex flex-col gap-0.5 rounded-control border border-line-soft bg-white px-3 py-2 text-[13px]">
      {text !== null ? <span className="break-words text-ink">{text}</span> : <span className="text-ink">{label}</span>}
      {text !== null && <span className="text-ink-3">{slotHoldsJob ? WAITS_FOR_RUNNING : label}</span>}
    </div>
  )
}

export function Progress({ session, lines }: { session: SessionView; lines: LinesView | undefined }) {
  const { jobErrors } = useConnection()
  const job = session.job
  const origin = session.shipment?.origin ?? session.origin
  const listed = session.queue.filter((e) => e.texts !== null || e.kind === "check")
  const statusLine = lines?.status_line ?? session.status_line
  return (
    <div className="flex flex-col gap-2">
      {job ? (
        <div data-testid="progress" className="flex flex-col gap-2">
          <div className="h-[3px] overflow-hidden rounded-full bg-brand-soft">
            <div className="h-full w-2/5 animate-pulse rounded-full bg-brand" />
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-ink-2">
            <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-[#F59E0B]" />
            <span>{job.label}</span>
            <span className="text-ink-4">·</span>
            <span>{originLine(origin, countryName(origin) ?? origin)}</span>
          </div>
          {job.steps.length > 0 && (
            <ul className="flex flex-col gap-0.5 pl-4 text-[13px] text-ink-2">
              {job.steps.map((step, i) => (
                <li key={i} data-testid="progress-step">
                  {step.ok ? "✓" : "✗"} <span className="font-medium text-ink">{step.tool}</span>
                  {step.run_by === "app" ? BY_APP : ""} {step.summary} · {stepSeconds(step.elapsed_s)}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        statusLine && (
          <div data-testid="status-row" className="flex flex-wrap items-center gap-2.5 text-[13px] text-ink-2">
            <span data-testid="status-line">{statusLine}</span>
            <span className="text-ink-4">·</span>
            <span>{originLine(origin, countryName(origin) ?? origin)}</span>
          </div>
        )
      )}
      {listed.map((entry) => <WaitingEntry key={entry.job_id} entry={entry} slotHoldsJob={job !== null} />)}
      {jobErrors.map((error, i) => (
        <Notice key={`${i}-${error}`} look="danger" role="alert" testId="job-error" onDismiss={() => shell.dismissJobError(i)}>
          {error}
        </Notice>
      ))}
    </div>
  )
}
