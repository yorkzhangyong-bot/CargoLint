// User Story 5 in the browser (tasks T068; spec User Story 5): /admin opened directly with the rules, the floor and the
// switch; the threshold kept and the lines routed by the API; Data and Cost as the API answers; the audit trail export;
// the way back to the shipment, and no Admin entry on Check shipment.
import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { checkSample, expect, sessionRef, test } from "./fixtures.ts"

export const FEATURE = "039"

async function apiGet(page: Page, path: string) {
  const ref = await sessionRef(page)
  return page.request.get(`/api${path}`, { headers: ref ? { "X-CargoLint-Session": ref } : {} })
}

test("/admin opens with Rules: the threshold at 85, the floor at 95, the hybrid search on, in the reference's cards (FR-030, FR-002)", async ({ page }) => {
  await page.goto("/admin")
  await expect(page.getByTestId("admin-heading")).toContainText("For the operator. The clerk's work happens on Check shipment.")
  await expect(page.getByTestId("rules-threshold")).toContainText("85")
  await expect(page.getByTestId("rules-floor")).toContainText("95")
  await expect(page.getByTestId("rules-hybrid").getByRole("switch")).toBeChecked()
  const border = await page.getByTestId("rules-threshold").evaluate((el) => getComputedStyle(el).borderTopColor)
  expect(border).toBe("rgb(228, 228, 231)")
  await expect(page.getByTestId("export-audit")).toHaveCount(0)
  await page.getByTestId("admin-nav").getByRole("button", { name: "Quality" }).click()
  await expect(page.getByTestId("export-audit")).toBeDisabled()
})

test("the threshold set to 90 is kept, and Check shipment shows the lines as the API routes them (FR-030)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await expect(page.getByTestId("header")).not.toContainText("Admin")
  await page.goto("/admin")
  const slider = page.getByTestId("rules-threshold").getByRole("slider")
  await slider.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("rules-threshold")).toContainText("90")
  await expect.poll(async () => (await (await apiGet(page, "/session/rules")).json()).threshold).toBe(90)
  await page.getByTestId("nav-check").click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId("line-row")).toHaveCount(12)
  const routes = (await (await apiGet(page, "/session/lines")).json()).lines.map((r: { line_no: number; route: string }) => [String(r.line_no), r.route])
  const shown = await page.getByTestId("line-row").evaluateAll((rows) => rows.map((r) => [r.getAttribute("data-line-no"), r.getAttribute("data-route")]))
  expect(shown).toEqual(routes)
  await page.goto("/admin")
  await expect(page.getByTestId("rules-threshold")).toContainText("90")
})

test("Data and Cost read as the API answers; the audit trail saves the API's bytes (FR-031, FR-032, FR-033)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await page.goto("/admin")
  const nav = page.getByTestId("admin-nav")
  await nav.getByRole("button", { name: "Data" }).click()
  const data = await (await apiGet(page, "/admin/data")).json()
  const cards = page.getByTestId("data-card")
  await expect(cards).toHaveCount(4)
  for (const statement of [data.rulings, data.taric, data.model, data.knowledge_base]) await expect(page.getByText(statement)).toBeVisible()
  await expect(page.getByTestId("refresh-later")).toBeDisabled()
  await nav.getByRole("button", { name: "Cost" }).click()
  const cost = await (await apiGet(page, "/session/cost")).json()
  await expect(page.getByTestId("cost-shipment")).toContainText(String(cost.shipment.lines))
  await expect(page.getByTestId("cost-shipment")).toContainText(cost.shipment.total_tokens.toLocaleString("en-US"))
  await nav.getByRole("button", { name: "Quality" }).click()
  const audit = await apiGet(page, "/session/audit.csv")
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-audit").click()])
  expect(download.suggestedFilename()).toMatch(/^cargolint_audit_HOL-2026-10-0472_\d{8}-\d{4}\.csv$/)
  expect(await readFile((await download.path())!)).toEqual(await audit.body())
})

test("'Check shipment' in the Admin header returns to the shipment as it was (FR-001)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  const cards = ["card-all", "card-ready", "card-review", "card-ask"]
  const state = async () => ({
    cards: await Promise.all(cards.map((id) => page.getByTestId(id).textContent())),
    rows: await page.getByTestId("line-row").evaluateAll((rows) => rows.map((r) => [r.getAttribute("data-line-no"), r.getAttribute("data-route")])),
  })
  const before = await state()
  await page.goto("/admin")
  await expect(page.getByTestId("nav-admin")).toHaveAttribute("aria-current", "page")
  await page.getByTestId("nav-check").click()
  await expect(page.getByTestId("line-row")).toHaveCount(12)
  expect(await state()).toEqual(before)
})
