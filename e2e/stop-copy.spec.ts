import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';

async function load(page: Page, run: RunState) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

test('full health explains rest and offers improvement', async ({ page }, testInfo) => {
  const run = newRun(21);
  run.screen = { type: 'rest', nodeId: 'c0r0' };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('Burdock is at full health. You can improve a card instead.');
  await expect(page.locator('.stop-lede')).not.toContainText('The button shows the exact amount this stop gives.');
  await expect(page.locator('.stop-lede')).toContainText('Burdock recovers up to 1 health after a normal fight');
  await expect(page.getByRole('button', { name: 'Rest: already at full health' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Improve a card' })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('rest-1280x720.png') });
});

test('injured rest explains the healing amount', async ({ page }) => {
  const run = newRun(21);
  run.burdock.health--;
  run.screen = { type: 'rest', nodeId: 'c0r0' };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('The button shows the exact amount this stop gives.');
  await expect(page.locator('.stop-lede')).toContainText('Rest, or spend the time improving one card.');
  await expect(page.locator('.stop-lede')).not.toContainText('Burdock is at full health. You can improve a card instead.');
  await expect(page.getByRole('button', { name: 'Rest: heal 1' })).toBeEnabled();
});

test('reward explains the payout and recovery', async ({ page }, testInfo) => {
  const run = newRun(21);
  run.screen = { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('You gather 6 hazelnuts.');
  await expect(page.locator('.stop-lede')).toContainText('Hazelnuts are run money for the trader');
  await expect(page.locator('.stop-lede')).toContainText('Burdock recovers up to 1 health after a normal fight');
  await page.screenshot({ path: testInfo.outputPath('reward-1280x720.png') });
});


test('Help capitalizes the Snatch explanation', async ({ page }, testInfo) => {
  const run = newRun(21);
  await load(page, chooseNode(run, nextChoices(run)[0].id));
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('dialog', { name: 'Help' }).locator('dd').filter({ hasText: 'When it strikes a creature that survives' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('help-1280x720.png') });
});
