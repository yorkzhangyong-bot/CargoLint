// Feature 039's browser tests against the React UI and the offline API (spec US1–US6; results/plan.md scenarios
// 1–57). Every test drives the screen's own controls; the sample and the typed lines run through the offline API,
// which scripts the agent and the recorded client, so no model is called and no key is needed.
//
// The React suite of the QA platform (tests/e2e-react/README.md): these tests run against the offline API behind the
// built React UI, which the React callers start (.github/workflows/test-and-heal-react.yml); the root
// playwright.config.ts runs them when TEST_DIR is tests/e2e-react.
import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

import { AdminPage } from './pages/AdminPage';
import { CheckShipmentPage } from './pages/CheckShipmentPage';
import { GatePage } from './pages/GatePage';
import { LineDetailPanel } from './pages/LineDetailPanel';
import {
  checkLines,
  checkSample,
  deleteSession,
  expect,
  openLine,
  row,
  sessionRef,
  setDelay,
  setGate,
  test,
} from './react-fixtures';

const FEATURE = '039';

const GOODS_PLACEHOLDER =
  'Material, use, how it works: one to three sentences in your own words. One goods description per line.';
const NOTICE_LINE =
  'Describe the goods only: no names, prices or customer details. The text is sent to an AI model. The results are suggestions, not customs advice.';
const LEGEND = 'Solid: decided · dashed: still to pick';

async function apiGet(page: Page, path: string) {
  const ref = await sessionRef(page);
  return page.request.get(`/api${path}`, { headers: ref ? { 'X-CargoLint-Session': ref } : {} });
}

/** The five level boxes' data-decided values, in Chapter…TARIC order. */
async function decidedLevels(page: Page): Promise<string[]> {
  return page.getByTestId('level-box').evaluateAll((all) => all.map((box) => box.getAttribute('data-decided') ?? ''));
}

test.describe('Check shipment (US1)', () => {
  test('1. shows the empty state before any shipment [FR-015] [FR-001]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await expect(check.emptyState).toContainText('No lines checked yet');
    await expect(check.emptyState).toContainText(
      'Type a goods description or upload an invoice above. Each line gets an HS code with its evidence, and a status that tells you what to do next.',
    );
    await expect(page.getByTestId('card-all')).toHaveCount(0);
    await expect(page.getByTestId('card-ready')).toHaveCount(0);
    await expect(page.getByTestId('card-review')).toHaveCount(0);
    await expect(page.getByTestId('card-ask')).toHaveCount(0);
    await expect(check.linesTable).toHaveCount(0);
    await expect(page.getByTestId('detail-panel')).toHaveCount(0);
    await expect(check.emailCard).toHaveCount(0);
    await expect(check.pageLead).toHaveText('Check invoice and packing-list lines before customs declaration');
    await expect(check.header).toContainText('Check shipment');
    await expect(check.header).not.toContainText('Admin');
  });

  test('2. creates two rows from two typed descriptions [FR-007] [FR-013]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    const started = page.waitForResponse(
      (response) => response.url().endsWith('/api/session/checks/text') && response.request().method() === 'POST',
    );
    await check.checkLines('Ceramic coffee mugs', 'Wooden chopsticks');
    expect((await started).status()).toBe(202);
    await expect(page.getByTestId('line-row')).toHaveCount(2, { timeout: 30_000 });
    await expect(check.progress).toHaveCount(0, { timeout: 30_000 });
    await expect(check.cardCount('card-all')).toHaveText('2');
    await expect(check.goodsBox).toHaveValue('');
    await expect(page.getByTestId('line-row').filter({ hasText: 'Ceramic coffee mugs' })).toHaveCount(1);
    await expect(page.getByTestId('line-row').filter({ hasText: 'Wooden chopsticks' })).toHaveCount(1);
  });

  test('3. checks the sample invoice to 12 lines and the four cards [FR-008] [FR-013] [SC-002]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.checkSample();
    await expect(page.getByTestId('line-row')).toHaveCount(12, { timeout: 60_000 });
    await expect(check.progress).toHaveCount(0, { timeout: 60_000 });
    await expect(check.cardCount('card-all')).toHaveText('12');
    await expect(check.cardCount('card-ready')).toHaveText('1');
    await expect(check.cardCount('card-review')).toHaveText('7');
    await expect(check.cardCount('card-ask')).toHaveText('4');
    await expect(check.pageLead).toContainText('sample_packing_list.xlsx');
    await expect(check.pageLead).toContainText('12 lines');
    // the API's order: ask shipper (1, 4, 7, 9), review (2, 5, 6, 8, 10, 11, 12), ready (3)
    const order = await page.getByTestId('line-row').evaluateAll((rows) =>
      rows.map((line) => [line.getAttribute('data-line-no'), line.getAttribute('data-route')]),
    );
    // data-route is the API's route (feature 039's contracts/ui.md §3.2, Table: "Each row carries data-line-no and
    // data-route (API)"), which is store.effective_route(line) (feature 035's contracts/api.md §5): ask_shipper,
    // review or auto_accept; line 10 has the route auto_accept and stands among the review lines by its status
    expect(order).toEqual([
      ['1', 'ask_shipper'], ['4', 'ask_shipper'], ['7', 'ask_shipper'], ['9', 'ask_shipper'],
      ['2', 'review'], ['5', 'review'], ['6', 'review'], ['8', 'review'], ['10', 'auto_accept'], ['11', 'review'], ['12', 'review'],
      ['3', 'auto_accept'],
    ]);
  });

  test('4. shows progress and disables the running-check controls [FR-012] [FR-014] [SC-007]', async ({ page }) => {
    await setDelay({ step: 1.5 });
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.tabUpload.click();
    await check.loadSampleButton.click();
    const started = page.waitForResponse(
      (response) => response.url().endsWith('/api/session/checks/sample') && response.request().method() === 'POST',
    );
    await check.checkAllButton.click();
    const { job_id: job } = await (await started).json();
    await expect(check.progress).toContainText(/ s/, { timeout: 10_000 });
    await expect(check.downloadCsv).toBeDisabled();
    await expect(check.acceptAll).toHaveCount(0);
    await expect(page.getByTestId('download-reason')).toHaveText('Wait for the running check');
    // each finished step appears within two seconds of finishing (feature 039's SC-007: "During a check, a finished
    // step shows on screen within two seconds"): the two seconds run from the moment the API's job lists the step
    // among its steps (feature 035's contracts/api.md §4), not from the step before it, whose own 1.5 s they would
    // otherwise include; within them at least that many steps show, since the screen, read once a second, may show the
    // next step too before the two seconds end
    for (const finished of [1, 2, 3]) {
      await expect
        .poll(async () => ((await (await apiGet(page, `/session/jobs/${job}`)).json()).steps ?? []).length, {
          intervals: [50],
          timeout: 10_000,
        })
        .toBeGreaterThanOrEqual(finished);
      await expect
        .poll(() => page.getByTestId('progress-step').count(), { intervals: [50], timeout: 2_000 })
        .toBeGreaterThanOrEqual(finished);
    }
    const checking = page.locator('[data-testid="line-row"]').filter({ has: page.locator('[data-look="checking"]') }).first();
    await expect(checking).toBeVisible();
    await expect(checking.getByRole('button')).toHaveCount(0);
    await setDelay({ step: 0 });
    await expect(check.progress).toHaveCount(0, { timeout: 60_000 });
  });

  test('5. asks before replacing a checked shipment and Cancel keeps it [FR-010]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.checkSample();
    await expect(page.getByTestId('line-row')).toHaveCount(12, { timeout: 60_000 });
    await check.tabUpload.click();
    await check.uploadInput.setInputFiles({ name: 'other.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
    await check.checkAllButton.click();
    const confirm = page.getByTestId('replace-confirm');
    await expect(confirm).toContainText('Replace it with other.csv?');
    await expect(confirm).toContainText('12 lines: 0 accepted, 1 ready to accept, 11 needing action.');
    await expect(confirm.getByRole('button', { name: 'Download CSV first' })).toBeVisible();
    await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await expect(confirm.getByRole('button', { name: 'Replace' })).toBeVisible();
    await expect(check.cardCount('card-all')).toHaveText('12');
    await page.getByTestId('replace-cancel').click();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByTestId('line-row')).toHaveCount(12);
  });

  test('6. replaces the shipment only on Replace [FR-010] [FR-028]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.checkSample();
    await expect(page.getByTestId('line-row')).toHaveCount(12, { timeout: 60_000 });
    await check.tabUpload.click();
    // a packing list of the two descriptions: the parser takes a row as the header only when at least two known
    // column names match (feature 001's contracts/tools.md §1.1), and the API's check of an uploaded file reads it
    // with that parser (feature 035's contracts/api.md §3), so the file names a quantity beside the description
    await check.uploadInput.setInputFiles({
      name: 'other.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('description,quantity\nCeramic coffee mugs,10\nWooden chopsticks,20\n'),
    });
    await check.checkAllButton.click();
    await expect(page.getByTestId('replace-confirm')).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('replace-csv').click()]);
    expect(download.suggestedFilename()).toMatch(/^cargolint_HOL-2026-10-0472_\d{8}-\d{4}\.csv$/);
    await expect(page.getByTestId('replace-confirm')).toBeVisible();
    await page.getByTestId('replace-yes').click();
    await expect(page.getByTestId('line-row')).toHaveCount(2, { timeout: 60_000 });
    await expect(page.getByTestId('replace-confirm')).toHaveCount(0);
  });

  test('7. shows the API\'s file refusals beside the upload [FR-008] [FR-037]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.tabUpload.click();
    await check.uploadInput.setInputFiles({ name: 'notes.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await check.checkAllButton.click();
    await expect(check.uploadError).toHaveText("unsupported file type '.docx' — use XLSX, CSV, PDF, JPG or PNG");
    await expect(check.linesTable).toHaveCount(0);
    await check.uploadInput.setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(21_000_000, 65) });
    await check.checkAllButton.click();
    await expect(check.uploadError).toHaveText('the file is 21.0 MB; the limit is 21 MB', { timeout: 30_000 });
    await expect(check.linesTable).toHaveCount(0);
  });

  test('8. accepts either size sentence for a 25 MB upload [FR-008]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.tabUpload.click();
    await check.uploadInput.setInputFiles({ name: 'huge.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(25 * 1024 * 1024, 66) });
    await check.checkAllButton.click();
    await expect(check.uploadError).toHaveText(
      /^(The file is too large to check\.|The file could not be sent\. It may be over the upload limit\.)$/,
      { timeout: 60_000 },
    );
    await expect(page.getByTestId('api-unreachable')).toHaveCount(0);
  });

  test('9. queues a typed line behind the running check [FR-011] [FR-012]', async ({ page }) => {
    await setDelay({ step: 1.0 });
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.tabUpload.click();
    await check.loadSampleButton.click();
    await check.checkAllButton.click();
    await expect(check.progress).toBeVisible();
    await checkLines(page, 'Ceramic coffee mugs');
    await expect(check.queueEntry).toContainText('Ceramic coffee mugs');
    await expect(check.queueEntry).toContainText('Waits for the running check');
    await setDelay({ step: 0 });
    await expect(page.getByTestId('line-row')).toHaveCount(13, { timeout: 60_000 });
    await expect(check.queueEntry).toHaveCount(0, { timeout: 30_000 });
    await expect(check.progress).toHaveCount(0, { timeout: 30_000 });
  });

  test('10. fills the goods box from a Try example without sending [FR-007]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    const posts: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/api/session/checks')) posts.push(request.url());
    });
    await page.getByTestId('try-chip').first().click();
    await expect(check.goodsBox).toHaveValue('不锈钢真空保温杯，750毫升');
    expect(posts).toEqual([]);
  });

  test('11. refuses empty and over-limit descriptions and keeps the text [FR-007]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    // an empty box is not sent: "Check lines" is disabled
    await expect(check.checkLinesButton).toBeDisabled();
    const long = 'x'.repeat(301);
    await check.goodsBox.fill(long);
    await check.checkLinesButton.click();
    await expect(page.getByTestId('goods-error')).toBeVisible();
    await expect(check.goodsBox).toHaveValue(long);
    await expect(check.linesTable).toHaveCount(0);
    const many = Array.from({ length: 201 }, (_, i) => `line ${String(i + 1).padStart(3, '0')}`).join('\n');
    await check.goodsBox.fill(many);
    await check.checkLinesButton.click();
    await expect(page.getByTestId('goods-error')).toBeVisible();
    await expect(check.goodsBox).toHaveValue(many);
    await expect(check.linesTable).toHaveCount(0);
  });

  test('12. opens a single typed line when its check ends [FR-015]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await checkLines(page, 'Ceramic coffee mugs');
    await expect(row(page, 1)).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    await expect(page.getByTestId('detail-head')).toContainText('Line 1 · 1 line');
  });

  test('13. shows the origin picker beside the check button in both tabs [FR-009]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    // each code shows as "{code} · {English name}" (feature 039's contracts/ui.md §3.1, Origin picker)
    await expect(page.getByRole('combobox', { name: 'Origin' }).first()).toHaveValue('CN · China');
    // each tab has its own picker and caption, and only the open tab's shows
    await expect(check.snapshotCaption.filter({ visible: true })).toHaveText(/^TARIC snapshot \d{4}-\d{2}-\d{2} · EBTI rulings/);
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [tab, button] of [['tab-goods', 'check-lines'], ['tab-upload', 'check-all']] as const) {
        await page.getByTestId(tab).click();
        // the places are measured once the switch has ended: for a moment after the click the other tab's panel
        // still shows, and the first picker shown would be that panel's
        await expect(page.getByTestId('origin-picker').filter({ visible: true })).toHaveCount(1);
        const place = await page.evaluate((id) => {
          const visible = (el: Element) => el.getClientRects().length > 0;
          const picker = [...document.querySelectorAll('[data-testid="origin-picker"]')].find(visible)!.getBoundingClientRect();
          const target = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
          return { right: target.left >= picker.right, sameRow: target.top < picker.bottom && target.bottom > picker.top };
        }, button);
        expect(place, `${button} at ${width} px`).toEqual({ right: true, sameRow: true });
      }
    }
    await expect(page.getByTestId('origin-picker').getByRole('option', { name: /\(last used\)/ })).toHaveCount(0);
  });

  test('14. shows the permanent notice and the one-per-line placeholder [FR-007]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await check.goto();
    await expect(page.getByTestId('notice-line')).toHaveText(NOTICE_LINE);
    await expect(check.goodsBox).toHaveAttribute('placeholder', GOODS_PLACEHOLDER);
    await expect(check.goodsBox).not.toHaveAttribute('placeholder', /shipper's message/);
    // the switchable feature-011 notice is not offered (spec exception)
    await expect(page.getByRole('button', { name: /Before you upload/i })).toHaveCount(0);
  });
});

test.describe('The line panel (US2)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
  });

  test('15. opens a review line with its summary and four blocks [FR-016] [FR-017] [FR-018]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(2);
    await expect(panel.head).toContainText('Line 2 · 12 lines');
    await expect(panel.head.getByTestId('status-chip')).toHaveText('Review');
    await expect(panel.description).toContainText('LED');
    await expect(panel.levelBoxes).toHaveCount(5);
    // the label is matched whole: "Subheading" holds "heading"
    for (const label of ['Chapter', 'Heading', 'Subheading', 'EU CN', 'TARIC']) {
      await expect(
        page.locator('[data-testid="level-box"]').filter({ has: page.getByText(label, { exact: true }) }),
      ).toHaveCount(1);
    }
    expect(await panel.decidedLevels()).toEqual(['false', 'false', 'false', 'false', 'false']);
    await expect(page.getByText(LEGEND)).toBeVisible();
    await expect(panel.copyCode).toBeVisible();
    const jumps = ['1 Description', '2 HS-6 candidates', '3 Similar rulings', '4 Tariff'];
    for (const [i, label] of jumps.entries()) await expect(panel.jump((i + 1) as 1 | 2 | 3 | 4)).toHaveText(label);
    for (const block of [panel.block1, panel.block2, panel.block3, panel.block4]) await expect(block).toBeVisible();
    await expect(panel.accept).toBeVisible();
    await expect(panel.askShipper).toBeVisible();
    await expect(panel.deleteLine).toBeVisible();
  });

  test('16. shows solid and dashed levels and copies the code digits [FR-017]', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const check = new CheckShipmentPage(page);
    // openLine only clicks the row, so the level boxes are read until the opened line's panel shows them
    const ready = await check.openLine(3);
    await expect.poll(() => ready.decidedLevels()).toEqual(['true', 'true', 'true', 'true', 'true']);
    await expect(ready.copyCode).toHaveText('Copy 9617 00 00 00');
    await ready.copyCode.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('9617000000');
    const review = await check.openLine(2);
    await expect.poll(() => review.decidedLevels()).toEqual(['false', 'false', 'false', 'false', 'false']);
  });

  test('18. accepts a typed HS-6 and sends the code in the field [FR-020] [FR-023]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(2);
    await panel.otherCode.getByRole('radio').check();
    await panel.otherCode.getByRole('textbox').fill('8543.70');
    await expect(panel.block4).toContainText('8543 70 00');
    await expect(panel.accept).toHaveText('Accept 8543 70');
    await expect(row(page, 2)).toContainText('8543.70');
    await expect(row(page, 2)).toHaveAttribute('data-route', 'review');
    await panel.otherCode.getByRole('textbox').fill('8452.90');
    const decision = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/api/session/lines/2/decision'),
    );
    await panel.accept.click();
    expect((await decision).postDataJSON()).toEqual({ level: 'hs6', code: '8452.90' });
  });

  test('19. picks and confirms a TARIC-10 subdivision [FR-022] [FR-023]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(10);
    await expect(panel.taricRows).toHaveCount(9);
    await expect(page.getByTestId('anti-dumping').filter({ hasNotText: /^none$/ })).toHaveCount(3);
    await expect(page.locator('[data-testid="taric-row"] [data-testid="pick"][aria-pressed="true"]')).toHaveCount(1);
    // the plan names the fifth subdivision; the rows carry no accessible name or stable label, so the index picks it
    const other = panel.taricRows.nth(4);
    const code = await other.getAttribute('data-value');
    await other.getByTestId('pick').click();
    await expect(other.getByTestId('pick')).toHaveText('Picked');
    await expect(panel.accept).toContainText(code!.slice(0, 4));
    await panel.accept.click();
    await expect.poll(() => decidedLevels(page), { timeout: 15_000 }).toEqual(['true', 'true', 'true', 'true', 'true']);
    await expect(panel.decidedLine).toContainText('confirmed by you');
  });

  test('20. accepts a Ready auto-completed line [FR-022] [FR-023] [SC-007]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(3);
    await expect(panel.decidedLine).toContainText('auto-completed');
    await panel.accept.click();
    await expect(panel.head.getByTestId('status-chip')).toHaveText('Accepted', { timeout: 1_000 });
    await expect(row(page, 3).getByTestId('status-chip')).toHaveText('Accepted');
  });

  test('21. locks an ICS2 line and shows the API\'s reasons [FR-023] [FR-025]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(1);
    await expect(panel.accept).toBeDisabled();
    await expect(panel.askShipper).toBeDisabled();
    await expect(panel.actionReason).toContainText("Locked: ICS2 unacceptable term 'parts'");
    await expect(panel.actionReason).toContainText('This line asks the shipper already');
    await expect(panel.question).toBeVisible();
    await expect(panel.copyQuestion).toBeVisible();
  });

  test('22. changes the decided CN-8 and re-runs TARIC [FR-022] [FR-023]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(10);
    await panel.accept.click();
    await expect.poll(() => decidedLevels(page), { timeout: 15_000 }).toEqual(['true', 'true', 'true', 'true', 'true']);
    await panel.changeLevel.getByRole('button', { name: 'CN-8' }).click();
    await expect(panel.cn8Rows.first()).toBeVisible();
    const another = panel.cn8Rows.filter({ has: page.locator('[data-testid="pick"][aria-pressed="false"]') }).first();
    const code = await another.getAttribute('data-value');
    await another.getByTestId('pick').click();
    await panel.accept.click();
    const cn = page.locator('[data-testid="level-box"][data-level="EU CN"]');
    await expect(cn).toHaveAttribute('data-decided', 'true', { timeout: 15_000 });
    await expect(cn).toContainText(code!.slice(6, 8), { timeout: 15_000 });
    await expect(panel.taricRows.first()).toContainText(`${code!.slice(0, 4)} ${code!.slice(4, 6)} ${code!.slice(6, 8)}`, {
      timeout: 15_000,
    });
  });

  test('23. accepts all ready lines [FR-013]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    await expect(check.acceptAll).toHaveText(/Accept all 1 ready/);
    await check.acceptAll.click();
    await expect(row(page, 3).getByTestId('status-chip')).toHaveText('Accepted');
    await expect(check.acceptAll).toHaveCount(0);
  });

  test('24. asks the shipper from a review line [FR-023] [FR-027]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(5);
    await expect(check.emailCard).toContainText('4 questions ready for the shipper');
    await panel.askShipper.click();
    await expect(row(page, 5).getByTestId('status-chip')).toHaveText('Ask shipper');
    await expect(panel.question).toBeVisible();
    await expect(check.cardCount('card-ask')).toHaveText('5');
  });

  test('25. refuses a malformed typed HS-6 without changing the line [FR-023]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(6);
    const response = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/session/lines/6/decision'),
    );
    await panel.otherCode.getByRole('radio').check();
    await panel.otherCode.getByRole('textbox').fill('9503');
    await expect(panel.accept).toHaveText('Accept 9503');
    await panel.accept.click();
    expect((await response).status()).toBe(409);
    await expect(panel.notConfirmed).toHaveText("Not confirmed: '9503' is not an HS-6 code; type it as 8452.90");
    await expect(row(page, 6).getByTestId('status-chip')).toHaveText('Review');
  });

  test('28. jumps inside the panel and keeps the foot fixed [FR-018]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(2);
    await panel.jump(4).click();
    await expect(panel.block4).toBeInViewport();
    await expect(panel.accept).toBeVisible();
    await expect(panel.askShipper).toBeVisible();
    await expect(panel.deleteLine).toBeVisible();
  });

  test('29. shows a failed Accept\'s sentence and re-reads the line [FR-037]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(3);
    // line 3 is ready, and "Accept" on a ready line sends the plain acceptance (feature 039's contracts/ui.md §4,
    // "Accept" sends what the API names: accept_ready), POST /session/lines/{n}/accept (feature 035's
    // contracts/api.md §7)
    await page.route('**/api/session/lines/3/accept', (route) => route.abort('failed'));
    await panel.accept.click();
    // an action's failed request shows its sentence at its control, by itself, in the place of "Not confirmed"
    // (feature 039's contracts/ui.md §4, Foot; §2, A request that failed: request-failed is the box of a read)
    await expect(page.getByTestId('not-confirmed')).toHaveText('The request failed: no answer came back.');
    // the front end re-reads the line, so no control is left looking successful
    await expect(row(page, 3).getByTestId('status-chip')).not.toHaveText('Accepted');
    await page.unroute('**/api/session/lines/3/accept');
  });
});

test.describe('Edits, replies and deletion (US3)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
  });

  test('26. deletes a line after its confirm and updates every surface [FR-024]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(3);
    await panel.deleteLine.click();
    await expect(panel.deleteConfirm).toContainText(
      'Delete line 3? It leaves the table and the CSV export. The audit trail keeps the deletion and its time.',
    );
    await expect(panel.deleteCancel).toBeVisible();
    await expect(panel.deleteYes).toBeVisible();
    await panel.deleteCancel.click();
    await expect(panel.deleteConfirm).toHaveCount(0);
    await expect(page.getByTestId('line-row')).toHaveCount(12);
    await panel.deleteLine.click();
    await panel.deleteYes.click();
    await expect(page.getByTestId('line-row')).toHaveCount(11);
    await expect(check.cardCount('card-all')).toHaveText('11');
    await expect(check.cardCount('card-ready')).toHaveText('0');
    await check.openLine(12);
    await expect(page.getByTestId('detail-head')).toContainText('Line 12 · 11 lines');
    const [download] = await Promise.all([page.waitForEvent('download'), check.downloadCsv.click()]);
    const csv = await readFile((await download.path())!, 'utf8');
    expect(csv.trim().split('\n')).toHaveLength(12);
  });

  test('27. disables a covered line\'s controls with the API\'s reason [FR-025]', async ({ page }) => {
    await setDelay({ step: 2 });
    await checkLines(page, 'Ceramic coffee mugs');
    const check = new CheckShipmentPage(page);
    await expect(check.progress).toBeVisible();
    const panel = await check.openLine(7);
    await expect(panel.head.getByTestId('status-chip')).toHaveText('Ask shipper');
    for (const control of [
      panel.editDescription,
      panel.recheck,
      panel.replyBox,
      panel.applyReply,
      panel.deleteLine,
      panel.accept,
      panel.askShipper,
    ]) {
      await expect(control).toBeDisabled();
    }
    await expect(panel.replyReason).toHaveText('a job is running on this line');
    await setDelay({ step: 0 });
    await expect(check.progress).toHaveCount(0, { timeout: 60_000 });
  });

  test('32. re-checks an edited line into review [FR-026]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(1);
    await panel.editDescription.fill('Brake pads for bicycles, steel');
    const response = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/session/lines/1/recheck'),
    );
    await panel.recheck.click();
    expect((await response).status()).toBe(202);
    await expect(row(page, 1).getByTestId('status-chip')).toHaveText('Review', { timeout: 30_000 });
    await expect(row(page, 1)).toHaveAttribute('data-route', 'review');
  });

  test('33. refuses an empty description re-check [FR-026]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(2);
    await panel.editDescription.fill('');
    let sent = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/session/lines/2/recheck')) sent++;
    });
    await panel.recheck.click();
    await expect(panel.recheckError).toHaveText('Write the goods description first.');
    // the front end sends the field's text and shows the API's refusal at the field (feature 039's FR-026): the
    // refusal is the API's, so one request goes
    expect(sent).toBe(1);
    await expect(row(page, 2).getByTestId('status-chip')).toHaveText('Review');
  });

  test('34. re-checks one line from the shipper\'s reply [FR-016] [FR-026]', async ({ page }) => {
    const before = await page.getByTestId('line-row').evaluateAll((rows) =>
      rows.filter((line) => line.getAttribute('data-line-no') !== '4').map((line) => line.textContent),
    );
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(4);
    await panel.replyBox.fill('steel bobbin cases for industrial sewing machines');
    await panel.applyReply.click();
    await expect(panel.replyFields).toHaveText(
      "From the shipper's reply — material: steel · part: bobbin cases · use: industrial sewing machines",
      { timeout: 30_000 },
    );
    await expect(row(page, 4).getByTestId('status-chip')).not.toHaveText('Ask shipper');
    const after = await page.getByTestId('line-row').evaluateAll((rows) =>
      rows.filter((line) => line.getAttribute('data-line-no') !== '4').map((line) => line.textContent),
    );
    expect(after).toEqual(before);
  });

  test('35. disables the reply while another line\'s job runs [FR-026]', async ({ page }) => {
    await setDelay({ call: 2 });
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(2);
    await panel.editDescription.fill('Ceramic dinner plates');
    await panel.recheck.click();
    await expect(check.progress).toBeVisible();
    const other = await check.openLine(9);
    await expect(other.applyReply).toBeDisabled();
    await expect(other.replyReason).toHaveText('Wait for the running check');
    await expect(other.editDescription).toBeEnabled();
    await setDelay({ call: 0 });
    await expect(check.progress).toHaveCount(0, { timeout: 60_000 });
  });
});

test.describe('Origin, email and CSV (US4)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
  });

  test('36. re-applies the tariff on an origin change [FR-009]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const input = page.getByRole('combobox', { name: 'Origin' }).first();
    await input.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('United States');
    await page.getByRole('option', { name: 'US · United States' }).click();
    await expect(page.getByText(/^Origin US — TARIC rules re-applied to \d+ lines?, no model call$/)).toBeVisible();
    await expect(page.getByTestId('line-row').first()).toContainText('US');
    const panel = await check.openLine(10);
    await expect(panel.block4).toContainText('Origin US');
  });

  test('37. keeps the origin for the next shipment [FR-009]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    // this scenario needs no shipment: drop the one the shared setup checked and start the tab empty again
    const dropped = await sessionRef(page);
    if (dropped) await deleteSession(dropped);
    await page.reload();
    await expect(page.getByTestId('empty-state')).toBeVisible();
    const input = page.getByRole('combobox', { name: 'Origin' }).first();
    await input.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('United States');
    await page.getByRole('option', { name: 'US · United States' }).click();
    await expect(page.getByText('Origin US kept for the next shipment')).toBeVisible();
    // the next shipment opens with origin US
    await check.checkLines('Ceramic coffee mugs');
    await expect(page.getByTestId('line-row')).toHaveCount(1, { timeout: 30_000 });
    await expect(page.getByTestId('line-row').first()).toContainText('US');
  });

  test('38. shows and copies the email in English and Chinese [FR-027] [FR-039]', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const check = new CheckShipmentPage(page);
    await expect(check.emailCard).toContainText('4 questions ready for the shipper');
    const english = (await page.getByTestId('email-text').textContent()) ?? '';
    await page.getByRole('button', { name: '中文' }).click();
    await expect(page.getByTestId('email-text')).toHaveText(/[一-鿿]/);
    const chinese = (await page.getByTestId('email-text').textContent()) ?? '';
    expect(chinese).not.toBe(english);
    await page.getByTestId('email-copy').click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replace(/\r\n/g, '\n')).toBe(chinese);
  });

  test('39. hides the email card when no line asks the shipper [FR-027]', async ({ page }) => {
    const dropped = await sessionRef(page);
    if (dropped) await deleteSession(dropped);
    await page.goto('/');
    await checkLines(page, 'Ceramic coffee mugs');
    await expect(page.getByTestId('line-row')).toHaveCount(1, { timeout: 30_000 });
    await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('email-card')).toHaveCount(0);
  });

  test('40. downloads the API\'s CSV from the page and the confirm [FR-028]', async ({ page }) => {
    const check = new CheckShipmentPage(page);
    const ref = await sessionRef(page);
    const response = await page.request.get('/api/session/export.csv', { headers: { 'X-CargoLint-Session': ref! } });
    const disposition = response.headers()['content-disposition'] ?? '';
    const encoded = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1] ?? '';
    const expected = { name: decodeURIComponent(encoded), bytes: await response.body() };
    const [download] = await Promise.all([page.waitForEvent('download'), check.downloadCsv.click()]);
    expect(download.suggestedFilename()).toBe(expected.name);
    expect(await readFile((await download.path())!)).toEqual(expected.bytes);
    await check.tabUpload.click();
    await check.loadSampleButton.click();
    await check.checkAllButton.click();
    await expect(page.getByTestId('replace-confirm')).toBeVisible();
    const [again] = await Promise.all([page.waitForEvent('download'), page.getByTestId('replace-csv').click()]);
    expect(again.suggestedFilename()).toMatch(/^cargolint_HOL-2026-10-0472_\d{8}-\d{4}\.csv$/);
  });
});

test.describe('Admin (US5)', () => {
  test('41. shows the Admin sections, the threshold, the floor and the switch [FR-029] [FR-030]', async ({ page }) => {
    const admin = new AdminPage(page);
    await admin.goto();
    await expect(admin.heading).toContainText("For the operator. The clerk's work happens on Check shipment.");
    for (const section of ['Rules', 'Data', 'Cost', 'Quality']) {
      await expect(admin.nav.getByRole('button', { name: section })).toBeVisible();
    }
    // 040/FR-012: the side list offers "Ask the agent" (the author's answer 6b of 2026-12-19)
    await expect(admin.nav.getByRole('button', { name: /Ask the agent/i })).toHaveCount(1);
    await expect(admin.rulesThreshold).toContainText('85');
    await expect(admin.rulesThreshold.getByRole('slider')).toBeVisible();
    await expect(admin.rulesFloor).toContainText('95');
    await expect(admin.rulesFloor.getByRole('slider')).toHaveCount(0);
    await expect(admin.rulesHybrid.getByRole('switch')).toBeChecked();
  });

  test('42. keeps a threshold change and routes lines by the API [FR-030]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    await expect(check.header).not.toContainText('Admin');
    const admin = new AdminPage(page);
    await admin.goto();
    const slider = admin.rulesThreshold.getByRole('slider');
    await slider.focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await expect(admin.rulesThreshold).toContainText('90');
    await expect.poll(async () => (await (await apiGet(page, '/session/rules')).json()).threshold).toBe(90);
    await page.getByTestId('nav-check').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('line-row')).toHaveCount(12);
    const routes = (await (await apiGet(page, '/session/lines')).json()).lines.map((line: { line_no: number; route: string }) => [
      String(line.line_no),
      line.route,
    ]);
    const shown = await page.getByTestId('line-row').evaluateAll((rows) =>
      rows.map((line) => [line.getAttribute('data-line-no'), line.getAttribute('data-route')]),
    );
    expect(shown).toEqual(routes);
    await admin.goto();
    await expect(admin.rulesThreshold).toContainText('90');
  });

  test('43. writes the hybrid switch through the API [FR-030]', async ({ page }) => {
    const admin = new AdminPage(page);
    await admin.goto();
    const hybrid = admin.rulesHybrid.getByRole('switch');
    await expect(hybrid).toBeChecked();
    await hybrid.click();
    await expect(hybrid).not.toBeChecked();
    await expect.poll(async () => (await (await apiGet(page, '/session/rules')).json()).hybrid).toBe(false);
    await page.reload();
    await expect(admin.rulesHybrid.getByRole('switch')).not.toBeChecked();
  });

  test('44. shows the API\'s data statements and the disabled Refresh [FR-031]', async ({ page }) => {
    const admin = new AdminPage(page);
    await admin.goto();
    await admin.section('Data');
    const data = await (await apiGet(page, '/admin/data')).json();
    await expect(admin.dataCards).toHaveCount(4);
    for (const statement of [data.rulings, data.taric, data.model, data.knowledge_base]) {
      await expect(page.getByText(statement)).toBeVisible();
    }
    await expect(admin.refreshLater).toBeDisabled();
  });

  test('45. shows the shipment\'s and session\'s cost in euros [FR-032]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const admin = new AdminPage(page);
    await admin.goto();
    await admin.section('Cost');
    const cost = await (await apiGet(page, '/session/cost')).json();
    await expect(admin.costShipment).toContainText(String(cost.shipment.lines));
    await expect(admin.costShipment).toContainText(cost.shipment.total_tokens.toLocaleString('en-US'));
    await expect(admin.costShipment).toContainText('€');
    await expect(admin.costSession).toContainText('€');
    await expect(page.getByText(/charged/i)).toHaveCount(0);
  });

  test('46. shows the quality rows and exports the audit trail [FR-033]', async ({ page }) => {
    const admin = new AdminPage(page);
    await admin.goto();
    await admin.section('Quality');
    await expect(admin.exportAudit).toBeDisabled();
    await page.goto('/');
    await checkSample(page);
    await admin.goto();
    await admin.section('Quality');
    const audit = await apiGet(page, '/session/audit.csv');
    const [download] = await Promise.all([page.waitForEvent('download'), admin.exportAudit.click()]);
    expect(download.suggestedFilename()).toMatch(/^cargolint_audit_HOL-2026-10-0472_\d{8}-\d{4}\.csv$/);
    expect(await readFile((await download.path())!)).toEqual(await audit.body());
    const tableOrEmpty = admin.qualityTable.or(admin.qualityEmpty);
    await expect(tableOrEmpty).toBeVisible();
  });

  test('47. navigates between the screens without losing the shipment [FR-001]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    const cards = ['card-all', 'card-ready', 'card-review', 'card-ask'] as const;
    const before = {
      cards: await Promise.all(cards.map((id) => page.getByTestId(id).textContent())),
      rows: await page.getByTestId('line-row').evaluateAll((rows) =>
        rows.map((line) => [line.getAttribute('data-line-no'), line.getAttribute('data-route')]),
      ),
    };
    await expect(check.header).not.toContainText('Admin');
    const admin = new AdminPage(page);
    await admin.goto();
    await expect(admin.navAdmin).toHaveAttribute('aria-current', 'page');
    await admin.navCheck.click();
    await expect(page.getByTestId('line-row')).toHaveCount(12);
    expect({
      cards: await Promise.all(cards.map((id) => page.getByTestId(id).textContent())),
      rows: await page.getByTestId('line-row').evaluateAll((rows) =>
        rows.map((line) => [line.getAttribute('data-line-no'), line.getAttribute('data-route')]),
      ),
    }).toEqual(before);
  });
});

test.describe('Guard, session and hostile text (US6)', () => {
  test('48. gates the UI with a memory-only password [FR-003] [SC-010]', async ({ page, context }) => {
    const password = 'guard-pass-039';
    const addresses: string[] = [];
    page.on('request', (request) => addresses.push(request.url()));
    await setGate(password);
    const gate = new GatePage(page);
    const check = new CheckShipmentPage(page);
    await page.goto('/');
    await expect(gate.gate).toBeVisible();
    await expect(check.header).toHaveCount(0);
    await gate.enter('wrong');
    await expect(gate.error).toHaveText('Wrong password.');
    await gate.enter(password);
    await expect(page.getByTestId('check-screen')).toBeVisible();
    await checkLines(page, 'Ceramic coffee mugs');
    await expect(page.getByTestId('line-row')).toHaveCount(1, { timeout: 30_000 });
    await page.goto('/admin');
    await expect(gate.gate).toBeVisible();
    await gate.enter(password);
    await expect(page.getByTestId('admin-screen')).toBeVisible();
    await page.getByTestId('nav-check').click();
    await expect(page.getByTestId('line-row')).toHaveCount(1);
    const ref = await sessionRef(page);
    expect(ref).toMatch(/^[0-9a-f]{32}$/);
    const kept = await page.evaluate(async () => ({
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
      cookies: document.cookie,
      databases: JSON.stringify(await indexedDB.databases()),
      caches: JSON.stringify(await caches.keys()),
    }));
    expect([kept.local, kept.cookies, kept.databases, kept.caches]).toEqual(['{}', '', '[]', '[]']);
    expect(await context.cookies()).toEqual([]);
    expect(kept.session).not.toContain(password);
    expect(page.url()).not.toContain(password);
    expect(addresses.filter((address) => address.includes(password) || address.includes(ref!))).toEqual([]);
    await setGate(null);
  });

  test('49. recovers from a lost session and keeps the unsent input [FR-004]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    await page.getByTestId('tab-goods').click();
    await page.getByTestId('goods-box').fill('Wooden chopsticks');
    const before = await sessionRef(page);
    await deleteSession(before!);
    await row(page, 2).getByRole('button').first().click();
    // the notice holds its sentence and the "Dismiss" button (feature 039's contracts/ui.md §2, Session lost), so the
    // sentence is read from the notice's text, not from the button's label
    await expect(page.getByTestId('session-lost').getByText(/^The session was lost/)).toHaveText(
      'The session was lost because the API was restarted. The earlier shipment is gone; this is a new session.',
    );
    await expect(page.getByTestId('empty-state')).toBeVisible();
    await expect(page.getByTestId('line-row')).toHaveCount(0);
    await expect(page.getByTestId('detail-panel')).toHaveCount(0);
    expect(await sessionRef(page)).not.toBe(before);
    await expect(page.getByTestId('goods-box')).toHaveValue('Wooden chopsticks');
  });

  test('50. keeps the shipment through a reload [FR-004]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const ref = await sessionRef(page);
    await page.reload();
    await expect(page.getByTestId('line-row')).toHaveCount(12);
    expect(await sessionRef(page)).toBe(ref);
    await expect(page.getByTestId('session-lost')).toHaveCount(0);
  });

  test('51. renders hostile text as text everywhere [FR-036] [SC-006]', async ({ page }) => {
    const markup = '<img src=x onerror=alert(1)> plastic box';
    let dialogs = 0;
    page.on('dialog', async (dialog) => {
      dialogs++;
      await dialog.dismiss();
    });
    const check = new CheckShipmentPage(page);
    await check.goto();
    await checkLines(page, markup);
    await expect(page.getByTestId('line-row')).toHaveCount(1, { timeout: 30_000 });
    await expect(row(page, 1)).toContainText(markup);
    const panel = await check.openLine(1);
    await expect(panel.panel).toContainText(markup);
    expect(await page.locator('main img').count()).toBe(0);
    expect(dialogs).toBe(0);
  });

  test('52. sends only same-origin requests [FR-006] [SC-008]', async ({ page }) => {
    // the request guard (react-fixtures.ts) fails the test when a browser request leaves the page's origin; this
    // test drives the main flows so the recorder sees every kind of request.
    const check = new CheckShipmentPage(page);
    await check.goto();
    await checkLines(page, 'Ceramic coffee mugs');
    await expect(page.getByTestId('line-row')).toHaveCount(1, { timeout: 30_000 });
    const panel = await check.openLine(1);
    await expect(panel.panel).toBeVisible();
    const health = await page.request.get('/api/health');
    expect(health.status()).toBe(200);
    expect(new URL(health.url()).origin).toBe(new URL(page.url()).origin);
  });

  test('54. is keyboard operable with focus taken and returned [FR-038]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(3);
    await panel.deleteLine.focus();
    await expect(panel.deleteLine).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(panel.deleteConfirm).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel.deleteConfirm).toHaveCount(0);
    await expect(panel.deleteLine).toBeFocused();
  });

  test('55. reports a failed clipboard copy [FR-017]', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('denied')), readText: () => Promise.resolve('') },
        configurable: true,
      });
    });
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(3);
    await panel.copyCode.click();
    // the sentence: feature 039's contracts/ui.md §2, Short messages; the digits, to select by hand: the box
    // copy-failed of feature 039's web/src/features/detail/Summary.tsx, pinned by its component test Summary.test.tsx;
    // feature 039's FR-017 names which digits
    await expect(page.getByTestId('copy-failed')).toHaveText(
      'Copying failed. Select the text and copy it by hand. 9617000000',
    );
    await expect(panel.copyCode).toBeVisible();
  });

  test('56. omits the mockup-only elements and footer [FR-002]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    await check.openLine(3);
    for (const text of ['Understood as', 'Key fact', 'Mockup · sample lines and figures']) {
      await expect(page.getByText(text)).toHaveCount(0);
    }
    // the Origin column repeats the shipment's single origin in every row; the cells have no test IDs of their own,
    // so the fifth column (copy.ts COL_ORIGIN) is read positionally as a last resort
    const origins = await page.getByTestId('line-row').evaluateAll((rows) =>
      rows.map((line) => line.querySelectorAll('td')[4]?.textContent?.trim()),
    );
    expect(new Set(origins)).toEqual(new Set(['CN']));
  });

  test('57. reflows the panel under the table in a narrow window [FR-002]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    await check.openLine(1);
    for (const width of [1440, 1280, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(check.linesTable).toBeVisible();
      await expect(page.getByTestId('detail-panel')).toBeVisible();
      const origin = check.linesTable.locator('th').last();
      await expect(origin).toHaveText('Origin');
      if (width === 1024) {
        // with the panel open, the "Origin" header ends in "…" in a window narrower than about 1120 px (feature 039's
        // contracts/ui.md §6, the author's answer of 2026-12-12)
        await expect
          .poll(() => origin.evaluate((th) => th.scrollWidth > th.clientWidth && getComputedStyle(th).textOverflow), {
            message: `Origin at ${width} px`,
          })
          .toBe('ellipsis');
      } else {
        await expect.poll(() => origin.evaluate((th) => th.scrollWidth - th.clientWidth), { message: `Origin at ${width} px` })
          .toBeLessThanOrEqual(0);
      }
    }
  });
});
