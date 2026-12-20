// Feature 040's browser tests: "Ask the agent" on the React Admin screen, against the offline API (spec US3 to US5;
// specs/040-admin-agent-chat/contracts/ui.md). The offline API scripts the agent: a question gets one fixed answer with
// no tool call (QUESTION_ANSWER in tests/web/offline_api.py), and pasted descriptions and a pasted reply get a pointer
// with no job, so no model is called and no key is needed.
//
// The React suite's rules hold (README.md): `test` comes from the fixture file, no fixed sleep, no wait above 60 s, no
// try around an assertion. A time limit that is itself the requirement stands in the assertion: one second for an
// action that needs no model, two seconds for a finished step (spec SC-003).
import type { Page } from '@playwright/test';

import { AdminPage } from './pages/AdminPage';
import { CheckShipmentPage } from './pages/CheckShipmentPage';
import { checkSample, expect, setDelay, test } from './react-fixtures';

export const FEATURE = '040';

const QUESTION = 'Why is line 2 in review?';
const QUESTION_ANSWER = "This is the offline API's scripted answer; no model was called.";
const WAIT = 'Wait for the running check';
const WELCOME =
  'I catch cargo descriptions customs will reject before you file ICS2, suggest HS-6 codes with reasoning and a precedent, and route every line: auto-accept, human review or ask the shipper. Check a file or a line on the shipment page; ask me about it here.';
const POINTER_LINES =
  'To check goods descriptions, use Check shipment: type them into the goods box, one per line, or upload the file.';
const POINTER_REPLY = "To apply a shipper's reply, use Check shipment: paste it into the reply box of its line.";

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
  test('offers "Ask the agent" as the fifth section, with the welcome and the input [FR-012] [FR-013]', async ({ page }) => {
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
