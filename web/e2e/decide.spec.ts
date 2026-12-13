// User Story 2 in the browser (tasks T050; spec User Story 2): on the checked sample against the offline API, the
// panel shows each line's evidence and makes every decision of the Streamlit page — a typed HS-6, a subdivision, the
// plain question at the TARIC-10 pick, the Ready line, the locked line, "Change the code at" CN-8, "Accept all", "Ask
// shipper", a malformed code, the copy button — each answered on screen within a second.
import { checkSample, expect, openLine, row, test } from "./fixtures.ts"

export const FEATURE = "039"

const boxes = (page: import("@playwright/test").Page) => page.getByTestId("level-box")

async function decidedLevels(page: import("@playwright/test").Page): Promise<string[]> {
  return boxes(page).evaluateAll((all) => all.map((b) => b.getAttribute("data-decided") ?? ""))
}

/** How far the Pick buttons of a pick table reach past the visible edge of its scrolling box, scrolled to the start. */
function pickOverhang(table: import("@playwright/test").Locator): Promise<number> {
  return table.evaluate((t) => {
    const box = t.parentElement!
    box.scrollLeft = 0
    const edge = box.getBoundingClientRect().left + box.clientLeft + box.clientWidth
    return Math.max(...[...t.querySelectorAll('[data-testid="pick"]')].map((b) => b.getBoundingClientRect().right - edge))
  })
}

test.beforeEach(async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
})

test("a line to review opens with dashed boxes; a typed HS-6 changes block 4 and the button before Accept decides it (FR-023)", async ({ page }) => {
  await openLine(page, 2)
  await expect(page.getByTestId("detail-head")).toContainText("Line 2 · 12 lines")
  expect(await decidedLevels(page)).toEqual(["false", "false", "false", "false", "false"])
  const other = page.getByTestId("other-code")
  await other.getByRole("radio").check()
  await other.getByRole("textbox").fill("8543.70")
  await expect(page.getByTestId("block-4")).toContainText("8543 70 00")
  await expect(page.getByTestId("accept")).toHaveText("Accept 8543 70")
  await expect(row(page, 2)).toContainText("8543.70")
  await expect(row(page, 2)).toHaveAttribute("data-route", "review")
  await page.getByTestId("accept").click()
  await expect(page.getByTestId("detail-panel")).toBeVisible()
  await expect.poll(() => decidedLevels(page), { timeout: 15_000 }).toEqual(["true", "true", "true", expect.any(String), expect.any(String)])
})

test("Accept pressed right after typing a code sends the typed code, never the previous pick (FR-023)", async ({ page }) => {
  await openLine(page, 2)
  const other = page.getByTestId("other-code")
  await other.getByRole("radio").check()
  await other.getByRole("textbox").fill("8543.70")
  await expect(page.getByTestId("accept")).toHaveText("Accept 8543 70")       // the answer for the code typed first
  await other.getByRole("textbox").fill("8452.90")
  const decision = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/session/lines/2/decision"))
  await page.getByTestId("accept").click()
  expect((await decision).postDataJSON()).toEqual({ level: "hs6", code: "8452.90" })
})

test("line 10's TARIC-10 pick lists nine subdivisions, three under anti-dumping, and a pick makes all five boxes solid (FR-022)", async ({ page }) => {
  await openLine(page, 10)
  const rows = page.getByTestId("taric-row")
  await expect(rows).toHaveCount(9)
  await expect(page.getByTestId("anti-dumping").filter({ hasNotText: /^none$/ })).toHaveCount(3)
  await expect(page.locator('[data-testid="taric-row"] [data-testid="pick"][aria-pressed="true"]')).toHaveCount(1)
  const other = rows.nth(4)
  const code = await other.getAttribute("data-value")
  await other.getByTestId("pick").click()
  await expect(other.getByTestId("pick")).toHaveText("Picked")
  await expect(page.getByTestId("accept")).toContainText(code!.slice(0, 4))
  await page.getByTestId("accept").click()
  await expect.poll(() => decidedLevels(page), { timeout: 15_000 }).toEqual(["true", "true", "true", "true", "true"])
  await expect(page.getByTestId("decided")).toContainText("confirmed by you")
})

test("the Pick column of the TARIC-10 and the CN-8 pick tables shows 'Pick' and 'Picked' whole at 1440 and 1024 px (FR-022)", async ({ page }) => {
  await openLine(page, 10)
  const taric = page.getByTestId("taric-table")
  await expect(taric.locator('[data-testid="pick"][aria-pressed="true"]')).toHaveText("Picked")
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await pickOverhang(taric), `TARIC-10 table at ${width} px`).toBeLessThanOrEqual(0)
  }
  await page.getByTestId("accept").click()
  await expect.poll(() => decidedLevels(page), { timeout: 15_000 }).toEqual(["true", "true", "true", "true", "true"])
  await page.getByTestId("change-level").getByRole("button", { name: "CN-8" }).click()
  const cn8 = page.getByTestId("cn8-table")
  await expect(cn8.locator('[data-testid="pick"][aria-pressed="true"]')).toHaveText("Picked")
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await pickOverhang(cn8), `CN-8 table at ${width} px`).toBeLessThanOrEqual(0)
  }
})

test("on line 10, a typed other HS-6 and 'Ask shipper' ask the plain question (FR-023)", async ({ page }) => {
  await openLine(page, 10)
  const other = page.getByTestId("other-code")
  await other.getByRole("radio").check()
  await other.getByRole("textbox").fill("9503.00")
  await expect(page.getByTestId("accept")).toHaveText("Accept 9503 00")
  await page.getByTestId("ask-shipper").click()
  await expect(row(page, 10).getByTestId("status-chip")).toHaveAttribute("title", "Ask: what exactly are the goods?", { timeout: 10_000 })
  await expect(page.getByTestId("question")).toBeVisible()
  await expect(page.getByTestId("question")).not.toContainText("TARIC subdivisions")
})

test("line 3 reads 'auto-completed' and Accept makes it Accepted within a second (FR-023, SC-007)", async ({ page }) => {
  await openLine(page, 3)
  await expect(page.getByTestId("decided")).toContainText("auto-completed")
  await page.getByTestId("accept").click()
  await expect(page.getByTestId("detail-head").getByTestId("status-chip")).toHaveText("Accepted", { timeout: 1_000 })
  await expect(row(page, 3).getByTestId("status-chip")).toHaveText("Accepted")
})

test("a line flagged by an ICS2 term has both buttons disabled with the API's reasons (FR-023)", async ({ page }) => {
  await openLine(page, 1)
  await expect(page.getByTestId("accept")).toBeDisabled()
  await expect(page.getByTestId("ask-shipper")).toBeDisabled()
  await expect(page.getByTestId("action-reason")).toContainText("Locked: ICS2 unacceptable term 'parts'")
  await expect(page.getByTestId("action-reason")).toContainText("This line asks the shipper already")
  await expect(page.getByTestId("question")).toBeVisible()
})

test("'Change the code at' CN-8 on a decided line, another pick, Accept (FR-022, FR-023)", async ({ page }) => {
  await openLine(page, 10)
  await page.getByTestId("accept").click()
  await expect.poll(() => decidedLevels(page), { timeout: 15_000 }).toEqual(["true", "true", "true", "true", "true"])
  await page.getByTestId("change-level").getByRole("button", { name: "CN-8" }).click()
  const rows = page.getByTestId("cn8-row")
  await expect(rows.first()).toBeVisible()
  const another = rows.filter({ has: page.locator('[data-testid="pick"][aria-pressed="false"]') }).first()
  const code = await another.getAttribute("data-value")
  await another.getByTestId("pick").click()
  await page.getByTestId("accept").click()
  // the CN-8 is the clerk's and the TARIC step runs again: the new CN-8's subdivisions are to pick
  const cn = page.locator('[data-testid="level-box"][data-level="EU CN"]')
  await expect(cn).toHaveAttribute("data-decided", "true", { timeout: 15_000 })
  await expect(cn).toContainText(code!.slice(6, 8), { timeout: 15_000 })
  await expect(page.getByTestId("taric-row").first()).toContainText(`${code!.slice(0, 4)} ${code!.slice(4, 6)} ${code!.slice(6, 8)}`,
    { timeout: 15_000 })
})

test("'Accept all 1 ready' accepts the Ready line (FR-013)", async ({ page }) => {
  await page.getByTestId("accept-all").click()
  await expect(row(page, 3).getByTestId("status-chip")).toHaveText("Accepted")
  await expect(page.getByTestId("accept-all")).toHaveCount(0)
})

test("'Ask shipper' on a line to review sends it to the shipper (FR-023)", async ({ page }) => {
  await openLine(page, 5)
  await page.getByTestId("ask-shipper").click()
  await expect(row(page, 5).getByTestId("status-chip")).toHaveText("Ask shipper")
  await expect(page.getByTestId("question")).toBeVisible()
  await expect(page.getByTestId("card-ask")).toContainText("5")
})

test("a malformed typed code is refused with 'Not confirmed: …' and nothing changes (FR-023)", async ({ page }) => {
  await openLine(page, 6)
  const other = page.getByTestId("other-code")
  await other.getByRole("radio").check()
  await other.getByRole("textbox").fill("9503")
  await expect(page.getByTestId("accept")).toHaveText("Accept 9503")
  await page.getByTestId("accept").click()
  await expect(page.getByTestId("not-confirmed")).toHaveText("Not confirmed: '9503' is not an HS-6 code; type it as 8452.90")
  await expect(row(page, 6).getByTestId("status-chip")).toHaveText("Review")
})

test("the copy button puts the code's digits on the clipboard (FR-017)", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await openLine(page, 3)
  await expect(page.getByTestId("copy-code")).toHaveText("Copy 9617 00 00 00")
  await page.getByTestId("copy-code").click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("9617000000")
})
