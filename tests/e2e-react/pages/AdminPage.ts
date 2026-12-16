import { type Locator, type Page } from '@playwright/test';

// The operator's screen of the React UI (web/src/features/admin): the heading, the four sections and their cards.
export class AdminPage {
  readonly screen: Locator;
  readonly heading: Locator;
  readonly nav: Locator;
  readonly navCheck: Locator;
  readonly navAdmin: Locator;
  readonly rulesThreshold: Locator;
  readonly rulesFloor: Locator;
  readonly rulesHybrid: Locator;
  readonly dataCards: Locator;
  readonly refreshLater: Locator;
  readonly costShipment: Locator;
  readonly costSession: Locator;
  readonly qualityTable: Locator;
  readonly qualityEmpty: Locator;
  readonly exportAudit: Locator;

  constructor(readonly page: Page) {
    this.screen = page.getByTestId('admin-screen');
    this.heading = page.getByTestId('admin-heading');
    this.nav = page.getByTestId('admin-nav');
    this.navCheck = page.getByTestId('nav-check');
    this.navAdmin = page.getByTestId('nav-admin');
    this.rulesThreshold = page.getByTestId('rules-threshold');
    this.rulesFloor = page.getByTestId('rules-floor');
    this.rulesHybrid = page.getByTestId('rules-hybrid');
    this.dataCards = page.getByTestId('data-card');
    this.refreshLater = page.getByTestId('refresh-later');
    this.costShipment = page.getByTestId('cost-shipment');
    this.costSession = page.getByTestId('cost-session');
    this.qualityTable = page.getByTestId('quality-table');
    this.qualityEmpty = page.getByTestId('quality-empty');
    this.exportAudit = page.getByTestId('export-audit');
  }

  async goto(): Promise<void> {
    await this.page.goto('/admin');
  }

  async section(name: 'Rules' | 'Data' | 'Cost' | 'Quality'): Promise<void> {
    await this.nav.getByRole('button', { name }).click();
  }
}
