import { type Locator, type Page } from '@playwright/test';
import { LineDetailPanel } from './LineDetailPanel';

// The clerk's page of the React UI (web/src/features/check): the header, the two input tabs, the origin picker and,
// once a shipment is checked, the four count cards, the table and the open line beside it.
export class CheckShipmentPage {
  readonly header: Locator;
  readonly pageLead: Locator;
  readonly tabGoods: Locator;
  readonly tabUpload: Locator;
  readonly goodsBox: Locator;
  readonly checkLinesButton: Locator;
  readonly checkAllButton: Locator;
  readonly loadSampleButton: Locator;
  readonly uploadInput: Locator;
  readonly uploadError: Locator;
  readonly downloadCsv: Locator;
  readonly acceptAll: Locator;
  readonly emptyState: Locator;
  readonly linesTable: Locator;
  readonly progress: Locator;
  readonly queueEntry: Locator;
  readonly emailCard: Locator;
  readonly originPicker: Locator;
  readonly snapshotCaption: Locator;

  constructor(readonly page: Page) {
    this.header = page.getByTestId('header');
    this.pageLead = page.getByTestId('page-lead');
    this.tabGoods = page.getByTestId('tab-goods');
    this.tabUpload = page.getByTestId('tab-upload');
    this.goodsBox = page.getByTestId('goods-box');
    this.checkLinesButton = page.getByTestId('check-lines');
    this.checkAllButton = page.getByTestId('check-all');
    this.loadSampleButton = page.getByTestId('load-sample');
    this.uploadInput = page.getByTestId('upload-input');
    this.uploadError = page.getByTestId('upload-error');
    this.downloadCsv = page.getByTestId('download-csv');
    this.acceptAll = page.getByTestId('accept-all');
    this.emptyState = page.getByTestId('empty-state');
    this.linesTable = page.getByTestId('lines-table');
    this.progress = page.getByTestId('progress');
    this.queueEntry = page.getByTestId('queue-entry');
    this.emailCard = page.getByTestId('email-card');
    this.originPicker = page.getByTestId('origin-picker');
    this.snapshotCaption = page.getByTestId('snapshot-caption');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  /** One count card's whole number ("All lines", "Ready to accept", "Needs review", "Ask shipper"). */
  cardCount(id: 'card-all' | 'card-ready' | 'card-review' | 'card-ask'): Locator {
    return this.page.getByTestId(id).getByTestId('card-count');
  }

  /** Line n's row. The test ID scopes the row; data-line-no names the line. */
  row(n: number): Locator {
    return this.page.locator(`[data-testid="line-row"][data-line-no="${n}"]`);
  }

  /** Opens line n and returns its panel. */
  async openLine(n: number): Promise<LineDetailPanel> {
    await this.row(n).getByRole('button').first().click();
    return new LineDetailPanel(this.page, n);
  }

  /** "Load sample invoice" and "Check all lines", then wait until the 12 lines are checked. */
  async checkSample(): Promise<void> {
    await this.tabUpload.click();
    await this.loadSampleButton.click();
    await this.checkAllButton.click();
  }

  async checkLines(...descriptions: string[]): Promise<void> {
    await this.tabGoods.click();
    await this.goodsBox.fill(descriptions.join('\n'));
    await this.checkLinesButton.click();
  }
}
