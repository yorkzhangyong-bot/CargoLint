// The Admin screen (spec User Story 5). Phase 5 holds its read of the rules only; task T069 builds it.
import { useRules } from "@/api/queries"
import { ADMIN_HEADING } from "@/lib/copy"

export function AdminScreen() {
  useRules()
  return (
    <div data-testid="admin-screen">
      <h1>{ADMIN_HEADING}</h1>
    </div>
  )
}
