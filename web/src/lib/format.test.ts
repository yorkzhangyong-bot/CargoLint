// What the front end derives for presentation only (tasks T032; data-model.md §6): the digit groups of a code the API
// returned, the chip's look from the API's colour, the formats of money, tokens and seconds, a country's English name.
import { describe, expect, it } from "vitest"

import { chipLook, codeDigits, countryName, levelGroups, money, seconds, spacedCode, stepSeconds, tokens } from "./format"

export const FEATURE = "039"

describe("a code's groups (FR-017)", () => {
  it("cuts a code into the five two-digit level groups, a shorter code leaving the rest empty", () => {
    expect(levelGroups("8708309110")).toEqual(["87", "08", "30", "91", "10"])
    expect(levelGroups("8714.91")).toEqual(["87", "14", "91", null, null])
    expect(levelGroups("87149110")).toEqual(["87", "14", "91", "10", null])
    expect(levelGroups(null)).toEqual([null, null, null, null, null])
  })

  it("labels a code 4-2-2-2 and gives its digits for the clipboard", () => {
    expect(spacedCode("8708309110")).toBe("8708 30 91 10")
    expect(spacedCode("8714.91")).toBe("8714 91")
    expect(spacedCode("87149110")).toBe("8714 91 10")
    expect(codeDigits("8708 30 91 10")).toBe("8708309110")
    expect(codeDigits("8714.91")).toBe("871491")
  })
})

describe("the chip's look (FR-013)", () => {
  it("follows the API's colour and accepted, with a neutral look for an unknown colour", () => {
    expect(chipLook("green", false)).toBe("ready")
    expect(chipLook("green", true)).toBe("accepted")
    expect(chipLook("orange", false)).toBe("review")
    expect(chipLook("red", false)).toBe("ask")
    expect(chipLook("gray", false)).toBe("checking")
    expect(chipLook("purple", false)).toBe("neutral")
  })
})

describe("numbers (FR-032)", () => {
  it("formats money in euros, three decimals under one cent", () => {
    expect(money(0.1)).toBe("€0.10")
    expect(money(1.2345)).toBe("€1.23")
    expect(money(0.0042)).toBe("€0.004")
    expect(money(0)).toBe("€0.00")
  })

  it("formats tokens with separators and seconds as whole seconds or one decimal", () => {
    expect(tokens(1234567)).toBe("1,234,567")
    expect(tokens(0)).toBe("0")
    expect(seconds(4.6)).toBe("5 s")
    expect(stepSeconds(0.25)).toBe("0.3 s")
  })
})

describe("a country's name (FR-009)", () => {
  it("is the browser's English name, and null where the browser has none", () => {
    expect(countryName("CN")).toBe("China")
    expect(countryName("US")).toBe("United States")
    for (const code of ["XC", "XI", "XL", "XS", "XU"]) expect(countryName(code)).toBeNull()
  })
})
