// The address of a link built from an API answer (spec FR-036): only a web address, http or https, becomes a link;
// any other address (a script, a data or a relative address) is not shown as a link at all.
export function webAddress(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const { protocol } = new URL(url)
    return protocol === "https:" || protocol === "http:" ? url : null
  } catch {
    return null
  }
}
