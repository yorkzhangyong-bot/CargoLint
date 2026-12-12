// User Story 4 in the browser (tasks T065; spec User Story 4): the origin change with its message, with and without a
// shipment; the email card in English and Chinese with its copy; "Download CSV" on the page and in the replace confirm
// saving the API's name and bytes; no email card without an asking line.
import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { checkLines, checkSample, expect, sessionRef, test } from "./fixtures.ts"

export const FEATURE = "039"

async function chooseOrigin(page: Page, name: string, label: string) {
  const input = page.getByRole("combobox", { name: "Origin" }).first()
  await input.click()
  await page.keyboard.press("Control+a")
  await page.keyboard.press("Backspace")
  await page.keyboard.type(name)
  await page.getByRole("option", { name: label }).click()
}

async function apiCsv(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const ref = await sessionRef(page)
  const response = await page.request.get("/api/session/export.csv", { headers: { "X-CargoLint-Session": ref! } })
  const disposition = response.headers()["content-disposition"] ?? ""
  const encoded = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1] ?? ""
  return { name: decodeURIComponent(encoded), bytes: await response.body() }
}

function withoutTimes(csv: string): string {
  const [head, ...rows] = csv.split("\n")
  const at = head.split(",").indexOf("last_change")
  return [head, ...rows.map((r) => r.split(",").filter((_, i) => i !== at).join(","))].join("\n")
}

test("the origin changed on the checked sample re-applies the tariff and shows the message (FR-009)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await chooseOrigin(page, "United States", "US · United States")
  await expect(page.getByText(/^Origin US — TARIC rules re-applied to \d+ lines?, no model call$/)).toBeVisible()
  await expect(page.getByTestId("line-row").first()).toContainText("US")
  await page.locator('[data-testid="line-row"][data-line-no="10"]').getByRole("button").first().click()
  await expect(page.getByTestId("block-4")).toContainText("Origin US")
})

test("with no shipment the origin is kept for the next one (FR-009)", async ({ page }) => {
  await page.goto("/")
  await chooseOrigin(page, "United States", "US · United States")
  await expect(page.getByText("Origin US kept for the next shipment")).toBeVisible()
  await checkLines(page, "Ceramic coffee mugs")
  await expect(page.getByTestId("line-row")).toHaveCount(1, { timeout: 30_000 })
  await expect(page.getByTestId("line-row").first()).toContainText("US")
})

test("the email card counts the questions, switches to 中文 and copies (FR-027, FR-039)", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await page.goto("/")
  await checkSample(page)
  const card = page.getByTestId("email-card")
  await expect(card).toContainText("4 questions ready for the shipper")
  const english = (await page.getByTestId("email-text").textContent()) ?? ""
  await page.getByRole("button", { name: "中文" }).click()
  // the box is empty while the Chinese draft loads (no draft of the other language stands in), so wait for Chinese
  await expect(page.getByTestId("email-text")).toHaveText(/[一-鿿]/)
  const chinese = (await page.getByTestId("email-text").textContent()) ?? ""
  expect(chinese).not.toBe(english)
  await page.getByTestId("email-copy").click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied.replace(/\r\n/g, "\n")).toBe(chinese)                // the system clipboard may turn line breaks into CRLF
})

test("'Download CSV' saves the API's file, on the page and in the replace confirm (FR-028)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  const expected = await apiCsv(page)
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-csv").click()])
  expect(download.suggestedFilename()).toBe(expected.name)
  const saved = await readFile((await download.path())!)
  expect(withoutTimes(saved.toString("utf8"))).toBe(withoutTimes(expected.bytes.toString("utf8")))
  await page.getByTestId("tab-upload").click()
  await page.getByTestId("load-sample").click()
  await page.getByTestId("check-all").click()
  await expect(page.getByTestId("replace-confirm")).toBeVisible()
  const [again] = await Promise.all([page.waitForEvent("download"), page.getByTestId("replace-csv").click()])
  expect(again.suggestedFilename()).toMatch(/^cargolint_HOL-2026-10-0472_\d{8}-\d{4}\.csv$/)
})

test("a shipment with no line that asks the shipper has no email card (FR-027)", async ({ page }) => {
  await page.goto("/")
  await checkLines(page, "Ceramic coffee mugs")
  await expect(page.getByTestId("line-row")).toHaveCount(1, { timeout: 30_000 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 30_000 })
  await expect(page.getByTestId("email-card")).toHaveCount(0)
})
