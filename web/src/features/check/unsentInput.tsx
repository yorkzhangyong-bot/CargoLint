// The clerk's unsent input on Check shipment (spec FR-004; contracts/ui.md §2; data-model.md §4): the typed descriptions
// and the file waiting to be checked. It lives above the screen, which starts over when a new session replaces a lost
// one, so a lost session keeps it; the rest of the screen (the lines, the open line, the tab, a confirm) starts over.
import { createContext, type Dispatch, type ReactNode, type SetStateAction, useContext, useState } from "react"

/** The file waiting to be checked: a dropped or browsed file, or the bundled sample (FR-008). */
export type Waiting = { kind: "file"; file: File } | { kind: "sample" } | null

interface UnsentInput {
  goods: string
  setGoods: Dispatch<SetStateAction<string>>
  waiting: Waiting
  setWaiting: Dispatch<SetStateAction<Waiting>>
}

const UnsentInputContext = createContext<UnsentInput | null>(null)

export function UnsentInputProvider({ children }: { children: ReactNode }) {
  const [goods, setGoods] = useState("")
  const [waiting, setWaiting] = useState<Waiting>(null)
  return (
    <UnsentInputContext.Provider value={{ goods, setGoods, waiting, setWaiting }}>{children}</UnsentInputContext.Provider>
  )
}

export function useUnsentInput(): UnsentInput {
  const input = useContext(UnsentInputContext)
  if (input === null) throw new Error("useUnsentInput needs an UnsentInputProvider above it")
  return input
}
