import { type Locator, type Page } from '@playwright/test';

// The demo password gate of the React UI (web/src/features/gate): one password field before anything else. The
// password lives in the page's memory only; it is never written to the address, the history or any storage.
export class GatePage {
  readonly gate: Locator;
  readonly password: Locator;
  readonly continueButton: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.gate = page.getByTestId('gate');
    this.password = page.getByTestId('gate-password');
    this.continueButton = page.getByRole('button', { name: 'Continue' });
    this.error = page.getByTestId('gate-error');
  }

  async enter(password: string): Promise<void> {
    await this.password.fill(password);
    await this.continueButton.click();
  }
}
