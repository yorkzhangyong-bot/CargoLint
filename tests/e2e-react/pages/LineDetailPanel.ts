import { type Locator, type Page, expect } from '@playwright/test';

// One line's panel of the React UI (web/src/features/detail): the head, the five level boxes, the four evidence
// blocks and the fixed foot with Accept, Ask shipper and Delete line.
export class LineDetailPanel {
  readonly panel: Locator;
  readonly head: Locator;
  readonly description: Locator;
  readonly status: Locator;
  readonly levelBoxes: Locator;
  readonly decidedLine: Locator;
  readonly legend: Locator;
  readonly copyCode: Locator;
  readonly copyQuestion: Locator;
  readonly block1: Locator;
  readonly block2: Locator;
  readonly block3: Locator;
  readonly block4: Locator;
  readonly editDescription: Locator;
  readonly recheck: Locator;
  readonly recheckError: Locator;
  readonly replyBox: Locator;
  readonly applyReply: Locator;
  readonly replyReason: Locator;
  readonly replyFields: Locator;
  readonly question: Locator;
  readonly accept: Locator;
  readonly askShipper: Locator;
  readonly actionReason: Locator;
  readonly notConfirmed: Locator;
  readonly deleteLine: Locator;
  readonly deleteConfirm: Locator;
  readonly deleteYes: Locator;
  readonly deleteCancel: Locator;
  readonly otherCode: Locator;
  readonly changeLevel: Locator;
  readonly taricRows: Locator;
  readonly cn8Rows: Locator;

  constructor(readonly page: Page, readonly lineNo: number) {
    this.panel = page.getByTestId('detail-panel');
    this.head = page.getByTestId('detail-head');
    this.description = page.getByTestId('detail-description');
    this.status = page.getByTestId('detail-status');
    this.levelBoxes = page.getByTestId('level-box');
    this.decidedLine = page.getByTestId('decided');
    this.legend = page.getByText('Solid: decided · dashed: still to pick');
    this.copyCode = page.getByTestId('copy-code');
    this.copyQuestion = page.getByTestId('copy-question');
    this.block1 = page.getByTestId('block-1');
    this.block2 = page.getByTestId('block-2');
    this.block3 = page.getByTestId('block-3');
    this.block4 = page.getByTestId('block-4');
    this.editDescription = page.getByTestId('edit-description');
    this.recheck = page.getByTestId('recheck');
    this.recheckError = page.getByTestId('recheck-error');
    this.replyBox = page.getByTestId('reply-box');
    this.applyReply = page.getByTestId('apply-reply');
    this.replyReason = page.getByTestId('reply-reason');
    this.replyFields = page.getByTestId('reply-fields');
    this.question = page.getByTestId('question');
    this.accept = page.getByTestId('accept');
    this.askShipper = page.getByTestId('ask-shipper');
    this.actionReason = page.getByTestId('action-reason');
    this.notConfirmed = page.getByTestId('not-confirmed');
    this.deleteLine = page.getByTestId('delete-line');
    this.deleteConfirm = page.getByTestId('delete-confirm');
    this.deleteYes = page.getByTestId('delete-yes');
    this.deleteCancel = page.getByTestId('delete-cancel');
    this.otherCode = page.getByTestId('other-code');
    this.changeLevel = page.getByTestId('change-level');
    this.taricRows = page.getByTestId('taric-row');
    this.cn8Rows = page.getByTestId('cn8-row');
  }

  async waitForOpen(): Promise<void> {
    await expect(this.head).toContainText(`Line ${this.lineNo} ·`);
  }

  /** The five level boxes' data-decided values, in Chapter…TARIC order. */
  async decidedLevels(): Promise<string[]> {
    return this.levelBoxes.evaluateAll((all) => all.map((box) => box.getAttribute('data-decided') ?? ''));
  }

  jump(n: 1 | 2 | 3 | 4): Locator {
    return this.page.getByTestId(`jump-${n}`);
  }
}
