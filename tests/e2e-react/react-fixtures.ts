// Shared parts of the React UI's browser tests (feature 039). The React UI reaches the API through its own server
// only (web/vite.config.ts): every browser request under /api/ is forwarded to the offline API, so the page talks to
// one origin. The helpers below call the offline API's test controls from Node, read the tab's session reference and
// check the bundled sample through the screen. Two automatic fixtures run for every test of every spec file, since each
// imports `test` from here: the request guard adds every test's browser requests and fails when one goes to an origin
// other than the page's (FR-006, SC-008), and the cleanup leaves the offline API as the test found it.
//
// The React suite (tests/e2e-react/README.md): the root playwright.config.ts runs these specs when TEST_DIR is
// tests/e2e-react, against the React UI at BASE_URL or APP_URL (the React callers set http://127.0.0.1:4173).
import { test as base, expect, type Page } from '@playwright/test';

/** The offline API's base address (its own config, web/playwright.config.ts, uses this port). */
export const API = process.env.CARGOLINT_API_URL ?? 'http://127.0.0.1:8010';

export const PASSWORD_HEADER = 'X-CargoLint-Password';
export const SESSION_HEADER = 'X-CargoLint-Session';

// The test routes sit behind the gate like every path: once a test set a password, the helpers send it.
let gatePassword: string | null = null;

async function control(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(gatePassword ? { [PASSWORD_HEADER]: gatePassword } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

/** The demo password of the offline API (null: no gate). */
export async function setGate(password: string | null): Promise<unknown> {
  const answer = await control('/__test__/gate', { password });
  gatePassword = password;
  return answer;
}

/** The delay before each step of the scripted agent and before each answer of the recorded client, in seconds. */
export function setDelay(delay: { step?: number; call?: number }): Promise<unknown> {
  return control('/__test__/delay', { step: delay.step ?? 0, call: delay.call ?? 0 });
}

/** The tab's session reference, kept only in sessionStorage (never in an address). */
export function sessionRef(page: Page): Promise<string | null> {
  return page.evaluate(() => sessionStorage.getItem('cargolint.session'));
}

/** Drops the session through the API, as a restart of the API process does. Returns the reference it held. */
export async function deleteSession(ref: string): Promise<void> {
  const response = await fetch(`${API}/session`, {
    method: 'DELETE',
    headers: {
      [SESSION_HEADER]: ref,
      ...(gatePassword ? { [PASSWORD_HEADER]: gatePassword } : {}),
    },
  });
  if (!response.ok && response.status !== 404) throw new Error(`DELETE /session: ${response.status}`);
}

/** "Load sample invoice" and "Check all lines" through the screen's own buttons, until the 12 lines are checked. */
export async function checkSample(page: Page): Promise<void> {
  await page.getByTestId('tab-upload').click();
  await page.getByTestId('load-sample').click();
  await page.getByTestId('check-all').click();
  await expect(page.getByTestId('line-row')).toHaveCount(12, { timeout: 60_000 });
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId('card-all')).toContainText('12');
}

/** Types descriptions into the goods box and presses "Check lines". */
export async function checkLines(page: Page, ...descriptions: string[]): Promise<void> {
  await page.getByTestId('tab-goods').click();
  await page.getByTestId('goods-box').fill(descriptions.join('\n'));
  await page.getByTestId('check-lines').click();
}

/** The row of line n in the table (the test ID scopes it; data-line-no names the line). */
export function row(page: Page, n: number) {
  return page.locator(`[data-testid="line-row"][data-line-no="${n}"]`);
}

/** Opens line n in the panel and waits for its head. */
export async function openLine(page: Page, n: number): Promise<void> {
  await row(page, n).getByRole('button').first().click();
  await expect(page.getByTestId('detail-head')).toContainText(`Line ${n} ·`);
}

interface SuiteFixtures {
  requestGuard: void;
  apiCleanup: void;
}

/** The suite's `test`: every spec file of tests/e2e-react imports it from here, never from @playwright/test, so that
 * both automatic fixtures run for each of its tests (tests/e2e-react/README.md, rule 3). */
export const test = base.extend<SuiteFixtures>({
  /** A page-scoped recorder that fails a test whose browser sent a request to another origin than the page's. */
  requestGuard: [
    async ({ page }, use) => {
      let origin: string | null = null;
      const foreign: string[] = [];
      page.on('request', (request) => {
        const url = request.url();
        if (url.startsWith('data:') || url.startsWith('blob:')) return;
        const at = new URL(url).origin;
        if (origin === null && request.isNavigationRequest()) origin = at;
        if (origin !== null && at !== origin) foreign.push(url);
      });
      await use();
      expect(foreign, 'requests to another origin than the page').toEqual([]);
    },
    { auto: true },
  ],
  /** After every test, a failed one too, the offline API as the test found it: the password cleared first, while this
   * module still knows it, so that the steps after it need none and a step that fails cannot leave it set for the
   * tests that follow; then the delay reset and the tab's session dropped. */
  apiCleanup: [
    async ({ page }, use) => {
      await use();
      await setGate(null);
      await setDelay({ step: 0, call: 0 });
      const ref = await sessionRef(page);
      if (ref) await deleteSession(ref);
    },
    { auto: true },
  ],
});

export { expect };
