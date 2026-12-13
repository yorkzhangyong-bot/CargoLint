// The class names the Check shipment screen's controls share (contracts/ui.md §1): controls with 8 px corners, the
// accent on primary buttons, the focus ring of the design reference.
export const FOCUS = "focus-visible:border-brand-ring focus-visible:shadow-focus focus-visible:outline-none"
export const PRIMARY = `min-h-10 rounded-control border border-transparent bg-brand px-[18px] py-2 font-medium text-white ${FOCUS} disabled:cursor-not-allowed disabled:opacity-50`
export const SECONDARY = `min-h-10 rounded-control border border-line-soft bg-white px-3.5 py-2 font-medium text-ink ${FOCUS} disabled:cursor-not-allowed disabled:opacity-50`
export const SMALL = `min-h-9 rounded-control border border-line-soft bg-white px-3 py-1.5 text-[13px] font-medium text-ink ${FOCUS} disabled:cursor-not-allowed disabled:opacity-50`
export const FIELD = `w-full rounded-control border border-line-input px-3 py-2.5 text-ink ${FOCUS} disabled:opacity-50`
export const CARD = "rounded-card border border-line bg-white shadow-card"
