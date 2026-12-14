// An answer whose body breaks off on its way, for the mock API (issue #39): its status and its headers come, then some
// bytes, and then the reading of the body fails. A browser does so when the connection ends before the length the
// answer declared: Chrome rejects response.text() and response.blob() with "TypeError: Failed to fetch".
import type { ReplySpec } from "./mockApi"

/** An answer with `status` whose body gives `head` and then breaks off. A body is read once: give it as a function
 * reply, `() => brokenOff(502)`, so that each request gets a body of its own. */
export function brokenOff(status: number, head = '{"detail": "Requ', headers?: Record<string, string>): ReplySpec {
  let sent = false
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent) {
        controller.error(new TypeError("Failed to fetch"))
        return
      }
      sent = true
      controller.enqueue(new TextEncoder().encode(head))
    },
  })
  return { status, headers, bytes: body as unknown as Uint8Array }    // mockApi gives `bytes` to the answer as they are
}
