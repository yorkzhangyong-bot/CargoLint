// The empty state before any shipment (spec FR-015; contracts/ui.md §3.2), as the design reference draws it.
import { EMPTY_TEXT, EMPTY_TITLE } from "@/lib/copy"

export function EmptyState() {
  return (
    <div data-testid="empty-state"
      className="flex flex-col items-center gap-4 rounded-card border border-line bg-white px-6 py-14 text-center">
      <svg width="120" height="88" viewBox="0 0 120 88" aria-hidden="true" fill="none">
        <rect x="14" y="10" width="72" height="62" rx="10" fill="#EEF2FF" stroke="#C7D2FE" strokeWidth="2" />
        <path d="M28 30h44M28 42h44M28 54h28" stroke="#A5B4FC" strokeWidth="4" strokeLinecap="round" />
        <circle cx="88" cy="56" r="20" fill="#FFFFFF" stroke="#6366F1" strokeWidth="3" />
        <path d="M79 56l6 6 12-12" stroke="#6366F1" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="text-xl font-bold tracking-tight">{EMPTY_TITLE}</div>
      <div className="max-w-[460px] leading-relaxed text-ink-2">{EMPTY_TEXT}</div>
    </div>
  )
}
