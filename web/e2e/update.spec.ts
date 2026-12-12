// User Story 3 in the browser (tasks T062; spec User Story 3): on the checked sample against the offline API, a flagged
// line re-checked with a clear description ends in review; an emptied field is refused; a shipper's reply re-checks its
// line only and shows what was read from it; a deletion leaves the table, the cards and the CSV; a check covering every
// line disables a line's controls with the API's reason, a re-check of another line disables the reply with "Wait for
// the running check".
import { readFile } from "node:fs/promises"

import { checkLines, checkSample, expect, openLine, row, setDelay, test } from "./fixtures.ts"

export const FEATURE = "039"

test.beforeEach(async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
})

test.afterEach(async () => {
  await setDelay({ step: 0, call: 0 })
})

test("a flagged line re-checked with a clear description ends in review, never auto-accepted (FR-026)", async ({ page }) => {
  await openLine(page, 1)
  await page.getByTestId("edit-description").fill("Brake pads for bicycles, steel")
  await page.getByTestId("recheck").click()
  await expect(row(page, 1).getByTestId("status-chip")).toHaveText("Review", { timeout: 30_000 })
  await expect(row(page, 1)).toHaveAttribute("data-route", "review")
})

test("an emptied field is refused with 'Write the goods description first.' (FR-026)", async ({ page }) => {
  await openLine(page, 2)
  await page.getByTestId("edit-description").fill("")
  await page.getByTestId("recheck").click()
  await expect(page.getByTestId("recheck-error")).toHaveText("Write the goods description first.")
  await expect(row(page, 2).getByTestId("status-chip")).toHaveText("Review")
})

test("a shipper's reply re-checks that line only and shows what was read from it (FR-016, FR-026)", async ({ page }) => {
  const others = await page.getByTestId("line-row").evaluateAll((rows) =>
    rows.filter((r) => r.getAttribute("data-line-no") !== "4").map((r) => r.textContent))
  await openLine(page, 4)
  await page.getByTestId("reply-box").fill("steel bobbin cases for industrial sewing machines")
  await page.getByTestId("apply-reply").click()
  await expect(page.getByTestId("reply-fields")).toHaveText(
    "From the shipper's reply — material: steel · part: bobbin cases · use: industrial sewing machines", { timeout: 30_000 })
  await expect(row(page, 4).getByTestId("status-chip")).not.toHaveText("Ask shipper")
  const after = await page.getByTestId("line-row").evaluateAll((rows) =>
    rows.filter((r) => r.getAttribute("data-line-no") !== "4").map((r) => r.textContent))
  expect(after).toEqual(others)
})

test("deleting line 3 leaves 11 rows, the cards follow, line 12 keeps its number and the CSV has 11 lines (FR-024)", async ({ page }) => {
  await openLine(page, 3)
  await page.getByTestId("delete-line").click()
  await expect(page.getByTestId("delete-confirm")).toContainText("The audit trail keeps the deletion and its time.")
  await page.getByTestId("delete-yes").click()
  await expect(page.getByTestId("line-row")).toHaveCount(11)
  await expect(page.getByTestId("card-all")).toContainText("11")
  await expect(page.getByTestId("card-ready")).toContainText("0")
  await openLine(page, 12)
  await expect(page.getByTestId("detail-head")).toContainText("Line 12 · 11 lines")
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-csv").click()])
  const csv = await readFile((await download.path())!, "utf8")
  expect(csv.trim().split("\n")).toHaveLength(12)
})

test("a check that covers every line disables a line's edit, reply, deletion and decisions with the API's reason (FR-025)", async ({ page }) => {
  await setDelay({ step: 2 })
  await checkLines(page, "Ceramic coffee mugs")
  await expect(page.getByTestId("progress")).toBeVisible()
  await openLine(page, 7)
  await expect(page.getByTestId("detail-head").getByTestId("status-chip")).toHaveText("Ask shipper")
  for (const id of ["edit-description", "recheck", "reply-box", "apply-reply", "delete-line", "accept", "ask-shipper"]) {
    await expect(page.getByTestId(id)).toBeDisabled()
  }
  await expect(page.getByTestId("reply-reason")).toHaveText("a job is running on this line")
  await setDelay({ step: 0 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 60_000 })
})

test("a re-check of another line disables 'Apply reply and re-check' with 'Wait for the running check' (FR-026)", async ({ page }) => {
  await setDelay({ call: 2 })
  await openLine(page, 2)
  await page.getByTestId("edit-description").fill("Ceramic dinner plates")
  await page.getByTestId("recheck").click()
  await expect(page.getByTestId("progress")).toBeVisible()
  await openLine(page, 9)
  await expect(page.getByTestId("apply-reply")).toBeDisabled()
  await expect(page.getByTestId("reply-reason")).toHaveText("Wait for the running check")
  await expect(page.getByTestId("edit-description")).toBeEnabled()
  await setDelay({ call: 0 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 60_000 })
})
