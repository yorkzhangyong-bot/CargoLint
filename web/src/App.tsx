// The shell of the React UI (spec FR-001 to FR-005; contracts/ui.md §2): the query client, the header, the screen from
// the address, the gate and the notices. While the API cannot be reached, or asks for the password, that alone shows.
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"

import { createQueryClient, useConnection, useHealth, useJobWatcher, useReady } from "@/api/queries"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AdminScreen } from "@/features/admin/AdminScreen"
import { CheckScreen } from "@/features/check/CheckScreen"
import { UnsentInputProvider } from "@/features/check/unsentInput"
import { ApiUnreachable } from "@/features/gate/ApiUnreachable"
import { FailedRequest } from "@/features/gate/FailedRequest"
import { KbNotices } from "@/features/gate/KbNotices"
import { PasswordGate } from "@/features/gate/PasswordGate"
import { SessionLost } from "@/features/gate/SessionLost"
import { BRAND, NAV_ADMIN, NAV_CHECK } from "@/lib/copy"
import { navigate, type Screen, useScreen } from "@/lib/path"
import { cn } from "@/lib/utils"

const NAV = "rounded-md px-3 py-2 font-medium focus-visible:shadow-focus focus-visible:outline-none"

function Header({ screen }: { screen: Screen }) {
  return (
    <header data-testid="header" className="border-b border-line-soft bg-white">
      <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center gap-6 px-8">
        <span className="text-[17px] font-bold tracking-tight text-brand">{BRAND}</span>
        <nav aria-label="Main" className="flex gap-1">
          {screen === "check" ? (
            <span data-testid="nav-check" aria-current="page" className={cn(NAV, "bg-[#F4F4F5] text-ink")}>{NAV_CHECK}</span>
          ) : (
            <>
              <button type="button" data-testid="nav-check" onClick={() => navigate("check")}
                className={cn(NAV, "text-ink-3 hover:text-ink")}>{NAV_CHECK}</button>
              <span data-testid="nav-admin" aria-current="page" className={cn(NAV, "bg-[#F4F4F5] text-ink")}>{NAV_ADMIN}</span>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

function Ready({ screen }: { screen: Screen }) {
  useJobWatcher()
  const health = useHealth().data
  const { sessionNo } = useConnection()
  return (
    <>
      <Header screen={screen} />
      <main className="mx-auto flex max-w-[1440px] flex-col gap-4 px-8 pt-7 pb-14">
        <SessionLost />
        <FailedRequest />
        {screen === "check" && health?.kind === "open" && <KbNotices health={health.health} />}
        {/* a new session in place of a lost one starts the screen over: no line open, nothing kept of the lost one but
            the clerk's unsent input, which lives above the shell (spec FR-004) */}
        {screen === "admin" ? <AdminScreen /> : <CheckScreen key={sessionNo} />}
      </main>
    </>
  )
}

function Shell() {
  const screen = useScreen()
  const { unreachable } = useConnection()
  const health = useHealth()
  const ready = useReady()
  if (unreachable) return <ApiUnreachable />
  if (health.data?.kind === "gate") return <PasswordGate detail={health.data.detail} />
  if (!ready) return null
  return <Ready screen={screen} />
}

export function App({ client }: { client?: QueryClient }) {
  const [queryClient] = useState(() => client ?? createQueryClient())
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        {/* the clerk's unsent input outlives the screens, the notices and the password field (spec FR-004) */}
        <UnsentInputProvider>
          <Shell />
        </UnsentInputProvider>
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

export default App
