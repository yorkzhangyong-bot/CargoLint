// Copying to the clipboard (research R-14): navigator.clipboard on 127.0.0.1, with a short message either way; when it
// fails the caller leaves the text selectable.
import { toast } from "sonner"

import { COPIED, COPY_FAILED } from "@/lib/copy"

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    toast(COPIED, { className: "toast" })
    return true
  } catch {
    toast(COPY_FAILED, { className: "toast" })
    return false
  }
}
