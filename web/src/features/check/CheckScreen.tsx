// The Check shipment screen (spec User Story 1 and 2). Phase 5 holds its reads only; tasks T045 and T054 build it.
import { useLines, useSession } from "@/api/queries"

export function CheckScreen() {
  useSession()
  useLines()
  return <div data-testid="check-screen" />
}
