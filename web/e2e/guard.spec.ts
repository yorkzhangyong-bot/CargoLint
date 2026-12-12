// User Story 6 in the browser (tasks T058; spec User Story 6): the password gate with nothing kept where it should not
// be, a lost session, a real outage of the API behind the second preview server with its recovery, markup in a typed
// description shown as text, a reload that keeps the shipment; and, through the fixture, no request to another origin.
import {
  checkLines,
  checkSample,
  expect,
  OUTAGE_PORT,
  OUTAGE_URL,
  openLine,
  row,
  sessionRef,
  setGate,
  test,
} from "./fixtures.ts"

export const FEATURE = "039"

const PASSWORD = "guard-pass-039"

test("the gate asks for the password, refuses a wrong one, and keeps it out of the address and the storage (FR-003, SC-010)", async ({ page }) => {
  const addresses: string[] = []
  page.on("request", (r) => addresses.push(r.url()))
  await setGate(PASSWORD)
  try {
    await page.goto("/")
    await expect(page.getByTestId("gate")).toBeVisible()
    await expect(page.getByTestId("header")).toHaveCount(0)
    await page.getByTestId("gate-password").fill("wrong")
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByTestId("gate-error")).toHaveText("Wrong password.")
    await page.getByTestId("gate-password").fill(PASSWORD)
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByTestId("check-screen")).toBeVisible()
    await checkLines(page, "Ceramic coffee mugs")
    await expect(page.getByTestId("line-row")).toHaveCount(1, { timeout: 30_000 })
    const kept = await page.evaluate(() => ({
      address: window.location.href,
      history: window.history.length,
      session: JSON.stringify({ ...sessionStorage }),
      local: JSON.stringify({ ...localStorage }),
    }))
    for (const value of [kept.address, kept.session, kept.local]) {
      expect(value).not.toContain(PASSWORD)
      expect(value).not.toMatch(/sk-or-/)
    }
    const ref = await sessionRef(page)
    expect(ref).toMatch(/^[0-9a-f]{32}$/)
    expect(addresses.filter((a) => a.includes(ref!) || a.includes(PASSWORD))).toEqual([])
  } finally {
    await setGate(null)
  }
})

test("a session dropped by the API shows the lost session and an empty screen with a new session (FR-004)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  const before = await sessionRef(page)
  const dropped = await page.request.delete("/api/session", { headers: { "X-CargoLint-Session": before! } })
  expect(dropped.status()).toBe(204)
  await page.reload()
  await expect(page.getByTestId("session-lost")).toBeVisible()
  await expect(page.getByTestId("empty-state")).toBeVisible()
  expect(await sessionRef(page)).not.toBe(before)
})

test("a real outage: the notice alone, the recovery with a new session, the notice again, then the lost session (FR-005)", async ({ page, processes }) => {
  test.setTimeout(240_000)
  await page.goto(OUTAGE_URL)
  await expect(page.getByTestId("api-unreachable")).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId("header")).toHaveCount(0)
  await processes.start(OUTAGE_PORT)
  await expect(page.getByTestId("api-unreachable")).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByTestId("empty-state")).toBeVisible()
  const first = await sessionRef(page)
  expect(first).toMatch(/^[0-9a-f]{32}$/)
  await processes.stop(OUTAGE_PORT)
  await page.getByTestId("goods-box").fill("Wooden chopsticks")
  await page.getByTestId("check-lines").click()
  await expect(page.getByTestId("api-unreachable")).toBeVisible({ timeout: 15_000 })
  await processes.start(OUTAGE_PORT)
  await expect(page.getByTestId("api-unreachable")).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByTestId("session-lost")).toBeVisible({ timeout: 15_000 })
  expect(await sessionRef(page)).not.toBe(first)
})

test("markup in a typed description shows as text in the table and the panel (FR-036, SC-006)", async ({ page }) => {
  const markup = "<img src=x onerror=alert(1)> plastic box"
  let dialogs = 0
  page.on("dialog", async (d) => {
    dialogs++
    await d.dismiss()
  })
  await page.goto("/")
  await checkLines(page, markup)
  await expect(page.getByTestId("line-row")).toHaveCount(1, { timeout: 30_000 })
  await expect(row(page, 1)).toContainText(markup)
  await openLine(page, 1)
  await expect(page.getByTestId("detail-panel")).toContainText(markup)
  expect(await page.locator("main img").count()).toBe(0)
  expect(dialogs).toBe(0)
})

test("a reload keeps the checked shipment (FR-004)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  const ref = await sessionRef(page)
  await page.reload()
  await expect(page.getByTestId("line-row")).toHaveCount(12)
  expect(await sessionRef(page)).toBe(ref)
  await expect(page.getByTestId("session-lost")).toHaveCount(0)
})
