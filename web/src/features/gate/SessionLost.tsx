// "The session was lost" (spec FR-004; contracts/ui.md §2): the API was restarted, a new session is open; shown until
// it is dismissed.
import { shell, useConnection } from "@/api/queries"
import { Notice } from "@/components/Notice"
import { SESSION_LOST } from "@/lib/copy"

export function SessionLost() {
  const { sessionLost } = useConnection()
  if (!sessionLost) return null
  return (
    <Notice look="warn" role="alert" testId="session-lost" onDismiss={shell.dismissSessionLost}>
      {SESSION_LOST}
    </Notice>
  )
}
