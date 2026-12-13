// The summary on top of the panel (tasks T046; contracts/ui.md §4; spec FR-017): five level boxes, solid exactly where
// the API's `decided` holds the level and dashed otherwise, with the selected candidate's or the API's pre-selected
// digits, "··" where there is no code; the title by `decided.hs6`; the confidence with the first caption; the snapshot
// caption; the copy button with the most specific decided code, else the selected candidate.
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { LineDetail } from "@/api/types"
import { levelGroups, spacedCode } from "@/lib/format"
import accepted from "@/test/fixtures/detail.accepted_taric.json"
import review from "@/test/fixtures/detail.review.json"
import taricTwo from "@/test/fixtures/detail.taric_two.json"

import { Summary } from "./Summary"

export const FEATURE = "039"

const details = Object.values(import.meta.glob<{ default: LineDetail }>("@/test/fixtures/detail.*.json", { eager: true }))
  .map((m) => m.default)

function boxes() {
  return screen.getAllByTestId("level-box").map((b) => [b.getAttribute("data-level"), b.getAttribute("data-decided"), b.textContent])
}

describe("the level boxes (FR-017)", () => {
  it("are solid exactly where decided holds the level, on every fixture", () => {
    for (const detail of details) {
      const selected = detail.block2.preselected ?? (detail.block2.held_code || null)
      const { unmount } = render(<Summary detail={detail} selected={selected} chosen={null} snapshotCaption="TARIC snapshot 2026-10-01" />)
      const decided = boxes().map((b) => b[1])
      const d = detail.decided
      expect(decided).toEqual([d.hs6, d.hs6, d.hs6, d.cn8, d.taric10].map((v) => String(v !== null)))
      expect(screen.getByTestId("summary")).toHaveTextContent(d.hs6 ? "Code by level" : "Suggested code by level, waiting for review")
      expect(screen.getByTestId("summary")).toHaveTextContent("TARIC snapshot 2026-10-01")
      unmount()
    }
  })

  it("shows the decided digits solid, the pre-selected TARIC-10 dashed, and '··' where there is no code", () => {
    render(<Summary detail={taricTwo as LineDetail} selected="7318.15" chosen={taricTwo.block4.preselected_taric10} snapshotCaption="" />)
    expect(boxes()).toEqual([
      ["Chapter", "true", "73Chapter"], ["Heading", "true", "18Heading"], ["Subheading", "true", "15Subheading"],
      ["EU CN", "true", "58EU CN"], ["TARIC", "false", "10TARIC"],
    ])
  })

  it("shows the selected candidate's digits dashed on a line to review, and its confidence with the first caption", () => {
    const { rerender } = render(<Summary detail={review as LineDetail} selected="9405.21" chosen={null} snapshotCaption="" />)
    expect(boxes()).toEqual([
      ["Chapter", "false", "94Chapter"], ["Heading", "false", "05Heading"], ["Subheading", "false", "21Subheading"],
      ["EU CN", "false", "··EU CN"], ["TARIC", "false", "··TARIC"],
    ])
    expect(screen.getByTestId("summary")).toHaveTextContent("confidence 58 % · No relevant rulings found.")
    rerender(<Summary detail={review as LineDetail} selected="8543.70" chosen={null} snapshotCaption="" />)
    expect(boxes().map((b) => b[2])).toEqual(["85Chapter", "43Heading", "70Subheading", "··EU CN", "··TARIC"])
    expect(screen.getByTestId("summary")).toHaveTextContent("confidence 20 %")
  })
})

describe("the copy button (FR-017, edge case 'The clipboard is not available')", () => {
  it("copies the digits of the most specific decided code, else of the selected candidate", async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    const { rerender } = render(<Summary detail={accepted as LineDetail} selected="7318.15" chosen={null} snapshotCaption="" />)
    const button = screen.getByTestId("copy-code")
    expect(button).toHaveTextContent(`Copy ${spacedCode("7318155810")}`)
    await userEvent.click(button)
    expect(writeText).toHaveBeenLastCalledWith("7318155810")
    rerender(<Summary detail={review as LineDetail} selected="8543.70" chosen={null} snapshotCaption="" />)
    expect(screen.getByTestId("copy-code")).toHaveTextContent("Copy 8543 70")
    await userEvent.click(screen.getByTestId("copy-code"))
    expect(writeText).toHaveBeenLastCalledWith("854370")
    expect(levelGroups("854370")).toEqual(["85", "43", "70", null, null])
  })

  it("says that copying failed and leaves the code selectable", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => { throw new Error("denied") }) },
      configurable: true })
    render(<Summary detail={accepted as LineDetail} selected="7318.15" chosen={null} snapshotCaption="" />)
    await userEvent.click(screen.getByTestId("copy-code"))
    await waitFor(() => expect(screen.getByTestId("copy-failed")).toHaveTextContent(
      "Copying failed. Select the text and copy it by hand."))
    expect(screen.getByTestId("copy-failed")).toHaveTextContent("7318155810")
  })
})
