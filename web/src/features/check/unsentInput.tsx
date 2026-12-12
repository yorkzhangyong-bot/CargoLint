// The clerk's unsent input on Check shipment (spec FR-004; contracts/ui.md §2; data-model.md §4): the typed descriptions
// and the file waiting to be checked, with the refusal of their last check. It lives above the shell, so the screen
// starting over for a new session, the notice that the API cannot be reached, the password field and a visit to Admin
// all keep it; the rest of the screen (the lines, the open line, the tab, a confirm) starts over. When the goods box had
// the focus as it went, it gets the focus back when it returns.
import {
  createContext,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type SetStateAction,
  useContext,
  useRef,
  useState,
} from "react"

/** The file waiting to be checked: a dropped or browsed file, or the bundled sample (FR-008). */
export type Waiting = { kind: "file"; file: File } | { kind: "sample" } | null

interface UnsentInput {
  goods: string
  setGoods: Dispatch<SetStateAction<string>>
  goodsError: string | null
  setGoodsError: Dispatch<SetStateAction<string | null>>
  goodsHadFocus: MutableRefObject<boolean>
  waiting: Waiting
  setWaiting: Dispatch<SetStateAction<Waiting>>
  uploadError: string | null
  setUploadError: Dispatch<SetStateAction<string | null>>
}

const UnsentInputContext = createContext<UnsentInput | null>(null)

export function UnsentInputProvider({ children }: { children: ReactNode }) {
  const [goods, setGoods] = useState("")
  const [goodsError, setGoodsError] = useState<string | null>(null)
  const goodsHadFocus = useRef(false)
  const [waiting, setWaiting] = useState<Waiting>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  return (
    <UnsentInputContext.Provider
      value={{ goods, setGoods, goodsError, setGoodsError, goodsHadFocus, waiting, setWaiting, uploadError, setUploadError }}>
      {children}
    </UnsentInputContext.Provider>
  )
}

export function useUnsentInput(): UnsentInput {
  const input = useContext(UnsentInputContext)
  if (input === null) throw new Error("useUnsentInput needs an UnsentInputProvider above it")
  return input
}
