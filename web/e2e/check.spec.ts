// User Story 1 in the browser (tasks T041; spec User Story 1): against the offline API, the screen's own buttons check
// typed lines and the sample, show the progress, ask before replacing a checked shipment, show the API's file refusals,
// queue a typed line behind a running check, open a single typed line, fill the box from a "Try:" chip, and carry the
// design reference's tokens and fonts. No model is called and no key is needed.
import { checkLines, checkSample, expect, openLine, row, setDelay, test } from "./fixtures.ts"

export const FEATURE = "039"

test.afterEach(async () => {
  await setDelay({ step: 0, call: 0 })
})

test("the empty state before any shipment (FR-015)", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByTestId("empty-state")).toContainText("No lines checked yet")
  await expect(page.getByTestId("card-all")).toHaveCount(0)
  await expect(page.getByTestId("lines-table")).toHaveCount(0)
  await expect(page.getByTestId("page-lead")).toHaveText("Check invoice and packing-list lines before customs declaration")
})

test("two typed lines end as two rows (FR-007)", async ({ page }) => {
  await page.goto("/")
  await checkLines(page, "Ceramic coffee mugs", "Wooden chopsticks")
  await expect(page.getByTestId("line-row")).toHaveCount(2, { timeout: 30_000 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 30_000 })
  await expect(page.getByTestId("card-all")).toContainText("2")
  await expect(page.getByTestId("goods-box")).toHaveValue("")
})

test("the sample ends with 12 rows and the cards 12, 1, 7 and 4 (FR-008, FR-013)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  for (const [card, count] of [["card-all", "12"], ["card-ready", "1"], ["card-review", "7"], ["card-ask", "4"]]) {
    await expect(page.getByTestId(card).getByTestId("card-count")).toHaveText(count)    // the whole number
  }
  await expect(page.getByTestId("page-lead")).toContainText("12 lines")
})

test("a running check shows its step, its seconds and each finished step within 2 s (FR-012, SC-007)", async ({ page }) => {
  await setDelay({ step: 1.5 })
  await page.goto("/")
  await page.getByTestId("tab-upload").click()
  await page.getByTestId("load-sample").click()
  await page.getByTestId("check-all").click()
  await expect(page.getByTestId("progress")).toContainText(/ s/, { timeout: 10_000 })
  await expect(page.getByTestId("download-csv")).toBeDisabled()
  await expect(page.getByTestId("accept-all")).toHaveCount(0)
  for (const finished of [1, 2, 3]) {
    await page.waitForResponse(async (response) => {
      if (!response.url().endsWith("/api/session") || response.request().method() !== "GET") return false
      const body = await response.json().catch(() => null)
      return (body?.job?.steps?.length ?? 0) >= finished
    }, { timeout: 30_000 })
    await expect(page.getByTestId("progress-step")).toHaveCount(finished, { timeout: 2_000 })
  }
  const checking = page.locator('[data-testid="line-row"]').filter({ has: page.locator('[data-look="checking"]') }).first()
  await expect(checking).toBeVisible()
  await expect(checking.getByRole("button")).toHaveCount(0)
  await setDelay({ step: 0 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 30_000 })
})

test("a second file on a checked shipment asks first, and nothing changes before Replace (FR-010)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await page.getByTestId("upload-input").setInputFiles({ name: "other.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") })
  await page.getByTestId("check-all").click()
  const confirm = page.getByTestId("replace-confirm")
  await expect(confirm).toContainText("Replace it with other.csv?")
  await expect(confirm).toContainText("12 lines:")
  await expect(page.getByTestId("card-all")).toContainText("12")
  await page.getByTestId("replace-cancel").click()
  await expect(confirm).toHaveCount(0)
  await expect(page.getByTestId("line-row")).toHaveCount(12)
})

test("the file chooser shows where the focus is when the keyboard reaches it (FR-038)", async ({ page }) => {
  await page.goto("/")
  await page.getByTestId("tab-upload").click()
  const input = page.getByTestId("upload-input")
  for (let i = 0; i < 10 && !(await input.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab")
  await expect(input).toBeFocused()
  const label = page.locator('label[for="upload-input"]')
  expect(await label.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none")
})

test("the API's file refusals show beside the upload (FR-008)", async ({ page }) => {
  await page.goto("/")
  await page.getByTestId("tab-upload").click()
  await page.getByTestId("upload-input").setInputFiles({ name: "notes.docx", mimeType: "application/octet-stream", buffer: Buffer.from("x") })
  await page.getByTestId("check-all").click()
  await expect(page.getByTestId("upload-error")).toHaveText("unsupported file type '.docx' — use XLSX, CSV, PDF, JPG or PNG")
  await page.getByTestId("upload-input").setInputFiles({ name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(21_000_000, 65) })
  await page.getByTestId("check-all").click()
  await expect(page.getByTestId("upload-error")).toHaveText("the file is 21.0 MB; the limit is 21 MB", { timeout: 30_000 })
})

test("a 25 MB file shows one of the two upload sentences, never the notice (FR-008, FR-037)", async ({ page }) => {
  await page.goto("/")
  await page.getByTestId("tab-upload").click()
  await page.getByTestId("upload-input").setInputFiles({ name: "huge.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(25 * 1024 * 1024, 66) })
  await page.getByTestId("check-all").click()
  const error = page.getByTestId("upload-error")
  await expect(error).toHaveText(/^(The file is too large to check\.|The file could not be sent\. It may be over the upload limit\.)$/,
    { timeout: 60_000 })
  const shown = (await error.textContent()) ?? ""
  test.info().annotations.push({ type: "25 MB upload", description: shown })
  console.log(`25 MB upload showed: ${shown}`)
  await expect(page.getByTestId("api-unreachable")).toHaveCount(0)
})

test("a typed line during a check waits and is checked afterwards (FR-011, FR-012)", async ({ page }) => {
  await setDelay({ step: 1.0 })
  await page.goto("/")
  await page.getByTestId("tab-upload").click()
  await page.getByTestId("load-sample").click()
  await page.getByTestId("check-all").click()
  await expect(page.getByTestId("progress")).toBeVisible()
  await checkLines(page, "Ceramic coffee mugs")
  const entry = page.getByTestId("queue-entry")
  await expect(entry).toContainText("Ceramic coffee mugs")
  await expect(entry).toContainText("Waits for the running check")
  await setDelay({ step: 0 })
  await expect(page.getByTestId("line-row")).toHaveCount(13, { timeout: 60_000 })
  await expect(page.getByTestId("queue-entry")).toHaveCount(0, { timeout: 30_000 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 30_000 })
})

test("a single typed line opens by itself when its check ends (FR-015)", async ({ page }) => {
  await page.goto("/")
  await checkLines(page, "Ceramic coffee mugs")
  await expect(row(page, 1)).toHaveAttribute("aria-selected", "true", { timeout: 30_000 })
})

test("a 'Try:' chip fills the box and sends nothing (FR-007)", async ({ page }) => {
  await page.goto("/")
  const posts: string[] = []
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/session/checks")) posts.push(r.url())
  })
  await page.getByTestId("try-chip").first().click()
  await expect(page.getByTestId("goods-box")).toHaveValue("不锈钢真空保温杯，750毫升")
  expect(posts).toEqual([])
})

test("the page carries the design reference's tokens and a Chinese font (FR-002, FR-039)", async ({ page }) => {
  await page.goto("/")
  await page.getByTestId("try-chip").first().click()
  const styles = await page.evaluate(() => {
    const css = (el: Element | null, prop: string) => (el ? getComputedStyle(el).getPropertyValue(prop) : "")
    return {
      background: css(document.body, "background-color"),
      accent: css(document.querySelector('[data-testid="check-lines"]'), "background-color"),
      corners: css(document.querySelector('[data-testid="input-card"]'), "border-top-left-radius"),
      border: css(document.querySelector('[data-testid="input-card"]'), "border-top-color"),
      font: css(document.body, "font-family"),
    }
  })
  expect(styles).toEqual({
    background: "rgb(246, 247, 251)",
    accent: "rgb(79, 70, 229)",
    corners: "16px",
    border: "rgb(236, 237, 243)",
    font: expect.stringMatching(/^"?Inter/),
  })
  const chinese = await page.evaluate(async () => {
    await document.fonts.load('14px "Noto Sans SC Variable"', "保温杯")
    return document.fonts.check('14px "Noto Sans SC Variable"', "保温杯")
  })
  expect(chinese).toBe(true)
})

test("the chips, the table's headers and the panel's description have the reference's text sizes (FR-002)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await openLine(page, 3)
  const size = (locator: import("@playwright/test").Locator) => locator.evaluate((el) => getComputedStyle(el).fontSize)
  expect(await size(page.getByTestId("lines-table").getByTestId("status-chip").first())).toBe("12px")
  expect(await size(page.getByTestId("lines-table").locator("th").first())).toBe("12px")
  expect(await size(page.getByTestId("detail-description"))).toBe("16px")
  expect(await size(page.locator("body"))).toBe("14px")                                   // the base size stays
})

test("'Check lines' and 'Check all lines' sit beside the origin picker at 1440 and 1280 px (FR-009)", async ({ page }) => {
  await page.goto("/")
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [tab, button] of [["tab-goods", "check-lines"], ["tab-upload", "check-all"]]) {
      await page.getByTestId(tab).click()
      await expect(page.getByTestId(button)).toBeVisible()
      // Base UI keeps the closing panel on screen (data-ending-style) until the next frame: measure once it is hidden
      await expect(page.getByTestId("origin-picker").filter({ visible: true })).toHaveCount(1)
      const place = await page.evaluate((id) => {
        const visible = (el: Element) => el.getClientRects().length > 0
        const picker = [...document.querySelectorAll('[data-testid="origin-picker"]')].find(visible)!.getBoundingClientRect()
        const check = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
        return { right: check.left >= picker.right, sameRow: check.top < picker.bottom && check.bottom > picker.top }
      }, button)
      expect(place, `${button} at ${width} px`).toEqual({ right: true, sameRow: true })
    }
  }
})

test("the table's header cells and the count cards have the reference's padding, on a 16 px root (FR-002)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  const padding = (locator: import("@playwright/test").Locator) => locator.evaluate((el) => {
    const s = getComputedStyle(el)
    return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].join(" ")
  })
  expect(await padding(page.getByTestId("lines-table").locator("th").first())).toBe("10px 12px 10px 12px")
  expect(await padding(page.getByTestId("card-all"))).toBe("18px 20px 18px 20px")
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("16px")
})

test("the lines table's Origin header is whole with the panel open at 1280 and 1160 px (FR-002)", async ({ page }) => {
  await page.goto("/")
  await checkSample(page)
  await openLine(page, 1)
  const origin = page.getByTestId("lines-table").locator("th").last()
  await expect(origin).toHaveText("Origin")
  for (const width of [1280, 1160]) {                     // 1280 px: the spec's narrowest window; 1160 px: cut at 8 %
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => origin.evaluate((th) => th.scrollWidth - th.clientWidth), { message: `Origin at ${width} px` })
      .toBeLessThanOrEqual(0)
  }
})
