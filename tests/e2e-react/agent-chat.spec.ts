// Feature 040's browser tests: "Ask the agent" on the React Admin screen, against the offline API (spec US3 to US5;
// specs/040-admin-agent-chat/contracts/ui.md). The offline API scripts the agent: a question gets one fixed answer with
// no tool call (QUESTION_ANSWER in tests/web/offline_api.py), and pasted descriptions and a pasted reply get a pointer
// with no job, so no model is called and no key is needed. The file's last test reads that from the offline API
// itself (SC-007).
//
// The React suite's rules hold (README.md): `test` comes from the fixture file, no fixed sleep, no wait above 60 s, no
// try around an assertion. A time limit that is itself the requirement stands in the assertion: one second for an
// action that needs no model, two seconds for a finished step (spec SC-003).
import type { Page } from '@playwright/test';

import { AdminPage } from './pages/AdminPage';
import { CheckShipmentPage } from './pages/CheckShipmentPage';
import { API, checkLines, checkSample, expect, sessionRef, setDelay, test } from './react-fixtures';

export const FEATURE = '040';

const QUESTION = 'Why is line 2 in review?';
const QUESTION_ANSWER = "This is the offline API's scripted answer; no model was called.";
const WAIT = 'Wait for the running check';
const WELCOME =
  'I catch cargo descriptions customs will reject before you file ICS2, suggest HS-6 codes with reasoning and a precedent, and route every line: auto-accept, human review or ask the shipper. Check a file or a line on the shipment page; ask me about it here.';
const POINTER_LINES =
  'To check goods descriptions, use Check shipment: type them into the goods box, one per line, or upload the file.';
const POINTER_REPLY = "To apply a shipper's reply, use Check shipment: paste it into the reply box of its line.";

/** A read of the API for the tab's session, as the page reads it. */
async function apiGet(page: Page, path: string) {
  const ref = await sessionRef(page);
  return page.request.get(`/api${path}`, { headers: ref ? { 'X-CargoLint-Session': ref } : {} });
}

/** The Admin screen with "Ask the agent" open. */
async function openChat(page: Page): Promise<AdminPage> {
  const admin = new AdminPage(page);
  await admin.goto();
  await admin.section('Ask the agent');
  await expect(admin.agentChat).toBeVisible();
  return admin;
}

/** The clerk's entries and the agent's, in the conversation's order. */
function clerk(admin: AdminPage) {
  return admin.agentChat.locator('[data-testid="chat-entry"][data-role="user"]');
}

function agent(admin: AdminPage, kind: string) {
  return admin.agentChat.locator(`[data-testid="chat-entry"][data-role="assistant"][data-kind="${kind}"]`);
}

test.describe('Ask the agent (US3)', () => {
  // FR-018: kept test 41 of react-ui.spec.ts asserts the same button since this feature (its line 695, the author's
  // answer 6b of 2026-12-19); every other kept test runs unchanged beside this file
  test('offers "Ask the agent" as the fifth section, with the welcome and the input [FR-012] [FR-013] [FR-018]', async ({ page }) => {
    const admin = new AdminPage(page);
    await admin.goto();
    await expect(admin.nav.getByRole('button')).toHaveText(['Rules', 'Data', 'Cost', 'Quality', 'Ask the agent']);
    await expect(admin.agentChat).toHaveCount(0);
    await admin.section('Ask the agent');
    await expect(admin.nav.getByRole('button', { name: 'Ask the agent' })).toHaveAttribute('aria-current', 'true');
    const welcome = page.getByTestId('chat-welcome');
    await expect(welcome).toHaveText(WELCOME);
    await expect(welcome.locator('strong')).toHaveText(['auto-accept', 'human review', 'ask the shipper']);
    await expect(page.getByTestId('chat-quick-action')).toContainText('Which terms does customs reject?');
    await expect(admin.chatGo).toHaveText('Go');
    await expect(admin.chatEntries).toHaveCount(0);
    await expect(admin.chatInput).toHaveAttribute('aria-label', 'Message the agent');
    await expect(admin.chatInput).toHaveAttribute('placeholder', 'Ask about a line…');
    await expect(admin.chatSend).toHaveText('Send');
    await expect(admin.chatSend).toBeDisabled();
    await admin.chatInput.fill('   ');
    await expect(admin.chatSend).toBeDisabled();
    await admin.chatInput.fill('x');
    await expect(admin.chatSend).toBeEnabled();
  });

  test('answers a question on the checked sample when its job ends [FR-013] [FR-014] [SC-003]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const admin = await openChat(page);
    await expect(page.getByTestId('chat-welcome')).toHaveText('Ask about any line.');
    await admin.chatInput.fill(QUESTION);
    await admin.chatInput.press('Enter');
    await expect(clerk(admin).last()).toHaveText(QUESTION);
    const answer = agent(admin, 'question');
    await expect(answer.getByTestId('chat-text')).toHaveText(QUESTION_ANSWER, { timeout: 30_000 });
    await expect(admin.chatProgress).toHaveCount(0);
    await expect(admin.chatInput).toHaveValue('');
    await expect(admin.chatInput).toBeEnabled();
    // oldest first: the sample's entry and record, then the question and its answer
    await expect(admin.chatEntries.last()).toHaveAttribute('data-kind', 'question');
    await expect(admin.chatEntries.first()).toContainText('Check the packing list for HOL-2026-10-0472.');
  });

  test('disables the text area, Send and Go with the reason while a check runs [FR-014]', async ({ page }) => {
    await setDelay({ step: 1, call: 0 });
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.tabUpload.click();
    await check.loadSampleButton.click();
    await check.checkAllButton.click();
    await expect(check.progress).toBeVisible();
    const admin = await openChat(page);
    await expect(admin.chatInput).toBeDisabled();
    await expect(admin.chatSend).toBeDisabled();
    await expect(admin.chatGo).toBeDisabled();
    await expect(admin.chatReason).toHaveText(WAIT);
    await expect(admin.chatProgress).toBeVisible();
    await setDelay({ step: 0, call: 0 });
    await expect(admin.chatInput).toBeEnabled({ timeout: 60_000 });
    await expect(admin.chatReason).toHaveCount(0);
    await expect(admin.chatProgress).toHaveCount(0);
    await expect(admin.chatGo).toBeEnabled();
  });

  test('points pasted descriptions and a pasted reply to Check shipment within a second [FR-005] [FR-014] [SC-003]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const admin = await openChat(page);
    const pointers = agent(admin, 'pointer');
    await admin.chatInput.fill('Wooden chopsticks\nPlastic toy cars');
    await admin.chatSend.click();
    await expect(pointers).toHaveText([POINTER_LINES], { timeout: 1_000 });
    await expect(admin.chatProgress).toHaveCount(0);
    await expect(clerk(admin).last()).toContainText('[Goods descriptions pasted]');
    const pasted = clerk(admin).last().getByTestId('chat-pasted');
    expect(await pasted.evaluate((element) => element.textContent)).toBe('Wooden chopsticks\nPlastic toy cars');
    await expect(pasted).toHaveCSS('white-space', 'pre-wrap'); // the line break shows
    await expect(admin.chatInput).toHaveValue('');
    await admin.chatInput.fill('line 3 is steel bobbin cases for industrial sewing machines');
    await admin.chatInput.press('Enter');
    await expect(pointers).toHaveText([POINTER_LINES, POINTER_REPLY], { timeout: 1_000 });
    await expect(admin.chatProgress).toHaveCount(0);
    await expect(clerk(admin).last()).toContainText('[Shipper reply pasted]');
    await expect(clerk(admin).last()).toContainText('line 3 is steel bobbin cases for industrial sewing machines');
    // neither message started a job or changed a line: the shipment is as the sample's check left it
    await admin.navCheck.click();
    await expect(page.getByTestId('line-row')).toHaveCount(12);
    await expect(page.getByTestId('progress')).toHaveCount(0);
  });

  test('refuses a question over 1,500 characters under the input and keeps the text [FR-004] [FR-014] [SC-003]', async ({ page }) => {
    const admin = await openChat(page);
    const long = `Why is this line in review? ${'x'.repeat(1501 - 28)}`;
    expect(long).toHaveLength(1501);
    await admin.chatInput.fill(long);
    await admin.chatInput.press('Enter');
    await expect(admin.chatRefusal).toHaveText('a question is at most 1500 characters', { timeout: 1_000 });
    await expect(admin.chatInput).toHaveValue(long);
    await expect(admin.chatEntries).toHaveCount(0);
    await expect(admin.chatProgress).toHaveCount(0);
  });

  test('shows a question with markup as text [FR-013] [SC-005]', async ({ page }) => {
    const markup = '<img src=x onerror=alert(1)> **why** is line 2 in review?';
    let dialogs = 0;
    page.on('dialog', async (dialog) => {
      dialogs++;
      await dialog.dismiss();
    });
    const admin = await openChat(page);
    await admin.chatInput.fill(markup);
    await admin.chatSend.click();
    await expect(clerk(admin)).toHaveText([markup]);
    await expect(agent(admin, 'question').getByTestId('chat-text')).toHaveText(QUESTION_ANSWER, { timeout: 30_000 });
    expect(await admin.agentChat.locator('img, script').count()).toBe(0);
    expect(await clerk(admin).locator('strong, em').count()).toBe(0);
    expect(dialogs).toBe(0);
  });

  test('shows a running question on Check shipment too, in the progress row [FR-014]', async ({ page }) => {
    await setDelay({ step: 3, call: 0 });
    const admin = await openChat(page);
    await admin.chatInput.fill(QUESTION);
    await admin.chatInput.press('Enter');
    await expect(admin.chatProgress).toContainText('Thinking');
    await expect(admin.chatInput).toBeDisabled();
    await expect(admin.chatReason).toHaveText(WAIT);
    await admin.navCheck.click();
    const check = new CheckShipmentPage(page);
    await expect(check.progress).toContainText('Thinking');
    await setDelay({ step: 0, call: 0 });
    await expect(check.progress).toHaveCount(0, { timeout: 60_000 });
    const back = await openChat(page);
    await expect(agent(back, 'question').getByTestId('chat-text')).toHaveText(QUESTION_ANSWER);
    await expect(back.chatInput).toBeEnabled();
  });
});

test.describe('The session\'s work in the chat (US4)', () => {
  test('shows the sample check: its entry, its record with the counts, the list, the notes and the Sources, and no line card [FR-003] [FR-013]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const admin = await openChat(page);
    await expect(clerk(admin)).toHaveCount(1);
    await expect(clerk(admin)).toContainText('Check the packing list for HOL-2026-10-0472.');
    await expect(clerk(admin).getByTestId('chat-file')).toHaveText('sample_packing_list.xlsx');
    const record = agent(admin, 'check');
    const steps = record.getByTestId('chat-steps');
    await expect(steps.getByRole('button')).toContainText(/12 lines checked · 6 tools · \d+ s/);
    await expect(steps.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await steps.getByRole('button').click();
    await expect(steps.getByTestId('chat-step')).toHaveCount(6);
    await expect(steps.getByTestId('chat-step').first()).toContainText('parse_packing_list');
    await expect(record.getByTestId('chat-count')).toHaveText([
      /^Auto-accept\d+$/,
      /^Human review\d+$/,
      /^Ask the shipper\d+$/,
      /^CN-8 to confirm\d+$/,
      /^TARIC-10 to confirm\d+$/,
    ]);
    const needs = record.getByTestId('chat-needs-you');
    await expect(needs).toContainText('Lines that need you');
    await expect(needs.getByRole('listitem').first()).toContainText('→');
    await expect(needs.getByTestId('chat-badge').first()).not.toBeEmpty();
    const notes = record.getByTestId('chat-notes');
    await expect(notes.getByRole('button')).toContainText('Assistant notes');
    await notes.getByRole('button').click();
    await expect(notes).toContainText('All 12 lines checked.');
    const sources = record.getByTestId('chat-sources');
    await expect(sources.getByRole('button')).toContainText(/Sources · \d+ — /);
    await sources.getByRole('button').click();
    await expect(sources.getByTestId('chat-source-group').first()).toBeVisible();
    await expect(record.getByTestId('chat-cards')).toHaveCount(0);
    await expect(record.getByTestId('chat-card')).toHaveCount(0);
  });

  test('shows a typed check with its three cards open, and folds them when a question follows [FR-003] [FR-013]', async ({ page }) => {
    await page.goto('/');
    await checkLines(page, 'Ceramic coffee mugs', 'Spare parts', 'Gift');
    await expect(page.getByTestId('line-row')).toHaveCount(3, { timeout: 30_000 });
    await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 60_000 });
    const admin = await openChat(page);
    await expect(clerk(admin)).toContainText(['[3 descriptions added as lines 1–3]']);
    await expect(clerk(admin).getByTestId('chat-pasted')).toContainText('Spare parts');
    const record = agent(admin, 'check');
    await expect(record.getByTestId('chat-steps').getByRole('button')).toContainText(/3 lines checked · \d+ tools · \d+ s/);
    await expect(record.getByTestId('chat-count')).toHaveCount(5);
    const cards = record.getByTestId('chat-cards');
    await expect(cards.getByRole('button')).toHaveCount(0); // open: the latest record
    await expect(cards.getByTestId('chat-card')).toHaveCount(3);
    await expect(cards.getByTestId('chat-card').nth(0)).toContainText('Line 1 · Ceramic coffee mugs');
    await expect(cards.getByTestId('chat-card').nth(1)).toContainText('Line 2 · Spare parts');
    await expect(cards.getByTestId('chat-card').nth(2)).toContainText('Line 3 · Gift');
    await expect(cards.getByTestId('chat-card').nth(2).getByTestId('chat-badge').first()).toHaveText('Stop-word');
    await expect(cards).toContainText('Confidence is a model estimate, not a calibrated probability.');

    await admin.chatInput.fill(QUESTION);
    await admin.chatInput.press('Enter');
    const answer = agent(admin, 'question');
    await expect(answer.getByTestId('chat-text')).toHaveText(QUESTION_ANSWER, { timeout: 30_000 });
    const folded = cards.getByRole('button');
    await expect(folded).toContainText('Line results · 3');
    await expect(folded).toHaveAttribute('aria-expanded', 'false');
    await expect(cards.getByTestId('chat-card')).toHaveCount(0);
    await folded.focus();
    await page.keyboard.press('Enter');
    await expect(folded).toHaveAttribute('aria-expanded', 'true');
    await expect(cards.getByTestId('chat-card')).toHaveCount(3);
    const retrieval = answer.getByTestId('chat-retrieval');
    await expect(retrieval.getByRole('button')).toContainText('Retrieval steps · line 2');
    await retrieval.getByRole('button').click();
    await expect(retrieval.getByRole('listitem')).toHaveCount(4);
    await expect(retrieval.getByRole('listitem').first()).toContainText('Original: Spare parts');
  });

  test('shows a reply applied on Check shipment with its entry and its record [FR-003] [FR-013]', async ({ page }) => {
    await page.goto('/');
    await checkSample(page);
    const check = new CheckShipmentPage(page);
    const panel = await check.openLine(4);
    await panel.replyBox.fill('steel bobbin cases for industrial sewing machines');
    await panel.applyReply.click();
    await expect(panel.replyFields).toContainText('material: steel', { timeout: 30_000 });
    await expect(check.progress).toHaveCount(0, { timeout: 60_000 });
    const admin = await openChat(page);
    await expect(clerk(admin).last()).toContainText('[Shipper reply pasted for line 4]');
    await expect(clerk(admin).last().getByTestId('chat-pasted')).toHaveText('steel bobbin cases for industrial sewing machines');
    const record = agent(admin, 'reply_line');
    await expect(record.getByTestId('chat-steps').getByRole('button')).toContainText(/Line 4 updated from the shipper's reply · \d+ s/);
    await expect(record.getByTestId('chat-text')).toContainText('Applied to line 4');
    await expect(admin.chatEntries.last()).toHaveAttribute('data-kind', 'reply_line');
  });

  test('shows a running check\'s progress and each finished step within two seconds [FR-014] [SC-003]', async ({ page }) => {
    await setDelay({ step: 1, call: 0 });
    const check = new CheckShipmentPage(page);
    await check.goto();
    await check.tabUpload.click();
    await check.loadSampleButton.click();
    const started = page.waitForResponse(
      (response) => response.url().endsWith('/api/session/checks/sample') && response.request().method() === 'POST',
    );
    await check.checkAllButton.click();
    const { job_id: job } = await (await started).json();
    const admin = await openChat(page);
    await expect(admin.chatProgress).toContainText(/Checking/);
    await expect(admin.chatProgress).toContainText(/\d+ \/ 12 lines classified/, { timeout: 10_000 });
    await expect(admin.chatProgress.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '12');
    // SC-003: a step the API's job lists as finished shows in the chat within two seconds of that; the two seconds run
    // from the moment the job lists it, as kept test 4 measures feature 039's progress row
    for (const finished of [2, 3, 4]) {
      await expect
        .poll(async () => ((await (await apiGet(page, `/session/jobs/${job}`)).json()).steps ?? []).length, {
          intervals: [50],
          timeout: 10_000,
        })
        .toBeGreaterThanOrEqual(finished);
      await expect
        .poll(() => admin.chatProgress.getByTestId('chat-step').count(), { intervals: [50], timeout: 2_000 })
        .toBeGreaterThanOrEqual(finished);
    }
    await setDelay({ step: 0, call: 0 });
    await expect(admin.chatProgress).toHaveCount(0, { timeout: 60_000 });
    await expect(agent(admin, 'check').getByTestId('chat-steps')).toContainText(/12 lines checked · 6 tools · \d+ s/);
    await expect(admin.chatInput).toBeEnabled();
  });
});

test.describe('The statement and the terms (US5)', () => {
  test('answers "Go" with the terms and their table within a second, and the search narrows it [FR-008] [FR-013] [SC-003]', async ({ page }) => {
    const admin = await openChat(page);
    await admin.chatGo.click();
    const terms = agent(admin, 'terms').getByTestId('chat-terms');
    await expect(terms).toContainText('Customs rejects descriptions that are only a generic term.', { timeout: 1_000 });
    await expect(clerk(admin)).toHaveText(['Which terms does customs reject?']);
    await expect(terms.locator('em')).toHaveText(['Vague', 'Stop-word']);
    await expect(terms.getByRole('columnheader')).toHaveText(['Term', 'List', 'Source', 'Flag']);
    await expect(admin.chatProgress).toHaveCount(0);
    const rows = terms.getByTestId('chat-terms-row');
    await expect(rows.first()).toBeVisible();
    const all = await rows.count();
    expect(all).toBeGreaterThan(10);
    await expect(admin.chatTermsSearch).toHaveAttribute('aria-label', 'Search the table');
    await admin.chatTermsSearch.fill('GIFT');
    await expect(rows.first()).toContainText(/gift/i);
    const narrowed = await rows.allTextContents();
    expect(narrowed.length).toBeLessThan(all);
    expect(narrowed.filter((text) => !/gift/i.test(text))).toEqual([]);
    await admin.chatTermsSearch.fill('');
    await expect(rows).toHaveCount(all);
  });

  test('opens "What I can and cannot do" with the statement [FR-013] [FR-016]', async ({ page }) => {
    await openChat(page);
    const statement = page.getByTestId('chat-statement');
    const row = statement.getByRole('button', { name: 'What I can and cannot do' });
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    await expect(statement).not.toContainText('draft the email to the shipper');
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(statement).toContainText('draft the email to the shipper (you copy and send it)');
    await expect(statement.locator('strong')).toHaveText(['Can:', 'Cannot:']);
  });
});

test.describe('Nothing paid (US6)', () => {
  test('has called no model and holds no key after the chat\'s tests [SC-007]', async ({ page }) => {
    await openChat(page); // the suite's cleanup reads the tab's session, so the test opens the app
    const response = await fetch(`${API}/__test__/state`);
    expect(response.ok).toBe(true);
    expect(await response.json()).toEqual({ has_key: false, real_client_calls: 0 });
  });
});
