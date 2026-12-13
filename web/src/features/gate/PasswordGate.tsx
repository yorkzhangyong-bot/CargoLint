// The demo password field (spec FR-003; contracts/ui.md §2): shown alone when the API answers 401. The password goes to
// the request module's memory only (never an address or the browser's storage); a refused one shows the API's text.
import { useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"

import { setPassword } from "@/api/client"
import { BRAND, GATE_CONTINUE, GATE_LABEL } from "@/lib/copy"

export function PasswordGate({ detail }: { detail: string }) {
  const client = useQueryClient()
  const [value, setValue] = useState("")
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setPassword(value)
    await client.invalidateQueries({ queryKey: ["health"] })
    setBusy(false)
    setTried(true)
  }

  return (
    <form data-testid="gate" onSubmit={submit}
      className="mx-auto mt-24 flex w-full max-w-sm flex-col gap-3 rounded-card border border-line bg-white p-6 shadow-card">
      <div className="text-[17px] font-bold tracking-tight text-brand">{BRAND}</div>
      <label htmlFor="gate-password" className="text-[13px] font-medium">{GATE_LABEL}</label>
      <input id="gate-password" data-testid="gate-password" type="password" autoComplete="current-password" autoFocus
        value={value} onChange={(e) => setValue(e.target.value)}
        className="min-h-10 rounded-control border border-line-input px-3 focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none" />
      {tried && !busy && <div data-testid="gate-error" role="alert" className="text-[13px] text-danger">{detail}</div>}
      <button type="submit" disabled={busy}
        className="min-h-10 rounded-control bg-brand px-4 font-medium text-white focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50">
        {GATE_CONTINUE}
      </button>
    </form>
  )
}
