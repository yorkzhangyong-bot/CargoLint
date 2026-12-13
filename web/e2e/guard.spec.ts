// User Story 6 in the browser (tasks T058; spec User Story 6): the password gate with nothing kept where it should not
// be through both screens, a lost session found by a reload, a click or an action, a real outage of the API behind the
// second preview server with its recovery, markup in a typed description shown as text, the web server forwarding only
// /api/, a reload that keeps the shipment; and, through the fixture, no request to another origin.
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

test("the gate asks for the password, refuses a wrong one, and keeps it out of the address, the history and the storage through both screens (FR-003, SC-010)", async ({ page, context }) => {
  const addresses: string[] = []
  page.on("request", (r) => addresses.push(r.url()))
  const enter = async (password: string) => {
    await page.getByTestId("gate-password").fill(password)
    await page.getByRole("button", { name: "Continue" }).click()
  }
  await setGate(PASSWORD)
  try {
    await page.goto("/")
    await expect(page.getByTestId("gate")).toBeVisible()
    await expect(page.getByTestId("header")).toHaveCount(0)
    await enter("wrong")
    await expect(page.getByTestId("gate-error")).toHaveText("Wrong password.")
    await enter(PASSWORD)
    await expect(page.getByTestId("check-screen")).toBeVisible()
    await checkLines(page, "Ceramic coffee mugs")
    await expect(page.getByTestId("line-row")).toHaveCount(1, { timeout: 30_000 })
    await openLine(page, 1)
    // the Admin screen at its address: a new page, which asks for the password again (it lives in the page's memory)
    await page.goto("/admin")
    await enter(PASSWORD)
    await expect(page.getByTestId("admin-screen")).toBeVisible()
    for (const section of ["Rules", "Data", "Cost", "Quality"]) {
      await page.getByTestId("admin-nav").getByRole("button", { name: section }).click()
    }
    await page.getByTestId("nav-check").click()
    await expect(page.getByTestId("line-row")).toHaveCount(1)                 // the same session on both screens
    const ref = await sessionRef(page)
    expect(ref).toMatch(/^[0-9a-f]{32}$/)
    const kept = await page.evaluate(async () => ({
      session: JSON.stringify({ ...sessionStorage }),
      local: JSON.stringify({ ...localStorage }),
      cookies: document.cookie,
      databases: JSON.stringify(await indexedDB.databases()),
      caches: JSON.stringify(await caches.keys()),
      entries: window.history.length,
    }))
    expect([kept.local, kept.cookies, kept.databases, kept.caches]).toEqual(["{}", "", "[]", "[]"])
    expect(await context.cookies()).toEqual([])
    const history = [page.url()]                                                // every entry of the tab's history
    for (let i = 1; i < kept.entries; i++) {
      await page.goBack()
      history.push(page.url())
    }
    expect(history.length).toBeGreaterThanOrEqual(3)
    for (const address of history) {
      expect(address === "about:blank" || /^http:\/\/127\.0\.0\.1:4173\/(admin)?$/.test(address), address).toBe(true)
    }
    for (const value of [...history, kept.session]) {
      expect(value).not.toContain(PASSWORD)
      expect(value).not.toMatch(/sk-or-/)
    }
    expect(history.filter((a) => a.includes(ref!))).toEqual([])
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

/** Drops the tab's session through the API, as a restart of the API process does, and returns its reference. */
async function dropSession(page: import("@playwright/test").Page): Promise<string> {
  const before = await sessionRef(page)
  const dropped = await page.request.delete("/api/session", { headers: { "X-CargoLint-Session": before! } })
  expect(dropped.status()).toBe(204)
  return before!
}

async function expectEmptyWithNewSession(page: import("@playwright/test").Page, before: string): Promise<void> {
  await expect(page.getByTestId("session-lost")).toBeVisible()
  await expect(page.getByTestId("empty-state")).toBeVisible()
  await expect(page.getByTestId("line-row")).toHaveCount(0)
  await expect(page.getByTestId("detail-panel")).toHaveCount(0)
  await expect(page.getByTestId("request-failed")).toHaveCount(0)
  expect(await sessionRef(page)).not.toBe(before)
}

test("a session dropped by the API, then a row clicked with no reload: the lost session, an empty screen and the typed text kept (FR-004)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await page.getByTestId("tab-goods").click()
  await page.getByTestId("goods-box").fill("Wooden chopsticks")
  const before = await dropSession(page)
  await row(page, 2).getByRole("button").first().click()
  await expectEmptyWithNewSession(page, before)
  await expect(page.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
})

test("a session dropped by the API, then Accept pressed with no reload: the lost session and an empty screen (FR-004)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await openLine(page, 3)
  const before = await dropSession(page)
  await page.getByTestId("accept").click()
  await expectEmptyWithNewSession(page, before)
})

// Run by the project "outage" alone, after the other tests (playwright.config.ts).
test("a real outage: the notice alone, the recovery with a new session, the notice again, then the lost session (FR-005)", { tag: "@outage" }, async ({ page, processes }) => {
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

test("the web server forwards /api/ with the prefix removed, and no other path, to the API (FR-006)", async ({ page }) => {
  const forwarded = await page.request.get("/api/health")
  expect(forwarded.status()).toBe(200)
  expect(await forwarded.json()).toHaveProperty("snapshot_caption")
  const other = await page.request.get("/apihealth")
  expect(other.headers()["content-type"] ?? "").not.toContain("application/json")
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
