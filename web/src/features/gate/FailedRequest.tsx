// The box of a read that failed while the API answers (spec FR-037; contracts/ui.md §2): one destructive box under the
// header with "Dismiss"; it goes with that read's next answer.
import { shell, useConnection } from "@/api/queries"
import { Notice } from "@/components/Notice"

export function FailedRequest() {
  const { failedRead } = useConnection()
  if (!failedRead) return null
  return (
    <Notice look="danger" role="alert" testId="request-failed" onDismiss={shell.dismissFailedRead}>
      {failedRead.sentence}
    </Notice>
  )
}
