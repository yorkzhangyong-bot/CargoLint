// Presentation only (spec FR-034; data-model.md §6): the digit groups of a code the API returned, the chip's look from
// the API's colour, the formats of numbers, a country's English name. Nothing here decides a route, a count, a lock, an
// availability, an offered level or a pre-selection.

/** The digits of a code, for the clipboard: "8708 30 91 10" → "8708309110". */
export function codeDigits(code: string | null | undefined): string {
  return (code ?? "").replace(/\D/g, "")
}

/** The five two-digit groups of the level boxes (chapter, heading, subheading, EU CN, TARIC); null where the code
 * stops. */
export function levelGroups(code: string | null | undefined): Array<string | null> {
  const digits = codeDigits(code)
  return [0, 2, 4, 6, 8].map((at) => (digits.length >= at + 2 ? digits.slice(at, at + 2) : null))
}

/** A code in the groups of its label: "8708309110" → "8708 30 91 10", "8714.91" → "8714 91". */
export function spacedCode(code: string | null | undefined): string {
  const digits = codeDigits(code)
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8), digits.slice(8, 10)].filter(Boolean).join(" ")
}

export type ChipLook = "ready" | "accepted" | "review" | "ask" | "checking" | "neutral"

/** The chip's look (contracts/ui.md §1): from the API's `colour` and `accepted`; an unknown colour looks neutral. */
export function chipLook(colour: string, accepted: boolean): ChipLook {
  switch (colour) {
    case "green":
      return accepted ? "accepted" : "ready"
    case "orange":
      return "review"
    case "red":
      return "ask"
    case "gray":
      return "checking"
    default:
      return "neutral"
  }
}

/** A cost in euros: "€0.10"; three decimals above zero and under one cent. */
export function money(eur: number): string {
  if (eur > 0 && eur < 0.01) return `€${eur.toFixed(3)}`
  return `€${eur.toFixed(2)}`
}

/** Tokens with thousands separators. */
export function tokens(n: number): string {
  return n.toLocaleString("en-US")
}

/** Whole seconds: "5 s". */
export function seconds(s: number): string {
  return `${Math.round(s)} s`
}

/** A finished step's seconds with one decimal: "0.3 s". */
export function stepSeconds(s: number): string {
  return `${s.toFixed(1)} s`
}

const regions = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null

/** The browser's English name of a country, or null where it has none (TARIC's XC, XI, XL, XS, XU). */
export function countryName(code: string): string | null {
  try {
    const name = regions?.of(code)
    return name && name !== code ? name : null
  } catch {
    return null
  }
}
