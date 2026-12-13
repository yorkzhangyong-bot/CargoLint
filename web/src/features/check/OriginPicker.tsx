// The origin picker (spec FR-009; contracts/ui.md §3.1): the API's codes, each with the browser's English name or the
// code alone; it opens on the open shipment's origin, else the session's kept one, and narrows as the clerk types. A
// change goes to the API, which re-applies the tariff rules or keeps the origin for the next shipment; its message
// shows as a short message, a refusal at the picker, which returns to the kept origin. A running job does not block it.
import { useEffect, useId, useMemo, useState } from "react"
import { toast } from "sonner"

import { useChangeOrigin } from "@/api/mutations"
import { useOrigins } from "@/api/queries"
import type { SessionView } from "@/api/types"
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox"
import { ORIGIN_HELP, ORIGIN_LABEL, ORIGIN_OPTIONS } from "@/lib/copy"
import { sentenceOf } from "@/lib/errors"
import { countryName } from "@/lib/format"

export function originLabel(code: string): string {
  const name = countryName(code)
  return name ? `${code} · ${name}` : code
}

export function OriginPicker({ session, snapshotCaption }: { session: SessionView; snapshotCaption: string }) {
  const codes = useOrigins().data?.codes ?? []
  const kept = session.shipment?.origin ?? session.origin
  const [value, setValue] = useState<string | null>(kept)
  const change = useChangeOrigin()
  const error = sentenceOf(change.error)
  const id = useId()                                             // each input tab has a picker of its own

  useEffect(() => setValue(kept), [kept])                        // the API's origin, after a change or a refusal

  const items = useMemo(() => codes, [codes])

  function pick(code: string | null) {
    if (!code || code === kept) {
      setValue(kept)
      return
    }
    setValue(code)
    change.mutate({ origin: code }, {
      onSuccess: (answer) => toast(answer.message, { className: "toast" }),
      onError: () => setValue(kept),
    })
  }

  return (
    // capped at about the width of the label and the select, so that the description and the caption wrap under them
    // and the check button stays beside the picker at 1280 px and more (FR-009)
    <div data-testid="origin-picker" className="flex max-w-72 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-input`} className="text-[13px] text-[#3F3F46]">{ORIGIN_LABEL}</label>
        <Combobox items={items} value={value} onValueChange={(code: string | null) => pick(code)}
          itemToStringLabel={(code: string) => originLabel(code)}>
          <ComboboxInput id={`${id}-input`} aria-label={ORIGIN_LABEL} aria-describedby={`${id}-help`} triggerLabel={ORIGIN_OPTIONS}
            className="min-h-[38px] w-56 rounded-control border-[#A1A1AA] bg-white text-[13px] [&_input]:text-[13px]" />
          <ComboboxContent>
            <ComboboxEmpty>—</ComboboxEmpty>
            <ComboboxList>
              {(code: string) => (
                <ComboboxItem key={code} value={code}>{originLabel(code)}</ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
      <span id={`${id}-help`} className="text-xs text-ink-3">{ORIGIN_HELP}</span>
      <span data-testid="snapshot-caption" className="text-xs text-ink-3">{snapshotCaption}</span>
      {error && <span data-testid="origin-error" role="alert" className="text-[13px] text-danger">{error}</span>}
    </div>
  )
}
