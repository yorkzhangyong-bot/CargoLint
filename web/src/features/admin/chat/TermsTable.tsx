// The terms answer of the quick action (spec FR-008, FR-013; contracts/ui.md §2): the API's sentence, em as italic; a
// table of the API's columns and rows, 300 px high with its own scroll; above it a search field that narrows the rows
// to those holding the typed text in any column, whatever its case. The narrowing is presentation: it adds no row and
// changes no cell.
import { useState } from "react"

import type { TermsPart } from "@/api/types"
import { CHAT_SEARCH } from "@/lib/copy"

import { Segments } from "./Segments"

export function TermsTable({ terms }: { terms: TermsPart }) {
  const [typed, setTyped] = useState("")
  const sought = typed.toLowerCase()
  const rows = terms.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(sought)))
  return (
    <div data-testid="chat-terms" className="flex flex-col gap-2">
      <div className="whitespace-pre-wrap break-words"><Segments segments={terms.segments} /></div>
      <input type="search" data-testid="chat-terms-search" aria-label={CHAT_SEARCH} placeholder={CHAT_SEARCH} value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="rounded-control border border-line-soft bg-white px-3 py-2 text-[13px] text-ink focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none" />
      <div className="h-[300px] overflow-auto rounded-control border border-line-soft bg-white">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr>
              {terms.columns.map((column, i) => (
                <th key={i} scope="col" className="sticky top-0 bg-[#FAFAFA] px-3 py-2 text-xs font-medium text-ink-3">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} data-testid="chat-terms-row" className="border-t border-line-soft">
                {row.map((cell, j) => <td key={j} className="break-words px-3 py-1.5 align-top">{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
