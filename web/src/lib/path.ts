// The screen from the address (spec FR-001; research R-06): Admin at /admin, Check shipment at every other address,
// switched with the browser's history so that the session, the password and the polling live through the switch.
import { useSyncExternalStore } from "react"

export type Screen = "check" | "admin"

export function screenOf(pathname: string): Screen {
  return pathname.replace(/\/+$/, "") === "/admin" ? "admin" : "check"
}

const EVENT = "popstate"

export function navigate(screen: Screen): void {
  const to = screen === "admin" ? "/admin" : "/"
  if (window.location.pathname !== to) {
    window.history.pushState(null, "", to)
    window.dispatchEvent(new PopStateEvent(EVENT))
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

export function useScreen(): Screen {
  return useSyncExternalStore(subscribe, () => screenOf(window.location.pathname))
}
