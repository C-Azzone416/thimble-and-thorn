import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';
import { loadRunWithFonts } from './support';

async function load(page: Page, run: RunState) {
  await loadRunWithFonts(page, run);
}

for (const [width, height] of [[1280, 600], [1440, 900]]) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } });
test('full health explains rest and offers improvement', async ({ page }, testInfo) => {
  const run = newRun(21);
  run.screen = { type: 'rest', nodeId: 'c0r0' };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('Burdock is at full health. Improve a card or remove one free instead.');
  await expect(page.locator('.stop-lede')).not.toContainText('The button shows the exact amount this stop gives.');
  await expect(page.locator('.stop-lede')).toContainText('Ordinary fights do not heal Burdock');
  await expect(page.getByRole('button', { name: 'Rest: already at full health' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Improve a card' })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('rest.png') });
});

test('injured rest explains the healing amount', async ({ page }) => {
  const run = newRun(21);
  run.burdock.health--;
  run.screen = { type: 'rest', nodeId: 'c0r0' };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('The button shows the exact amount this stop gives.');
  await expect(page.locator('.stop-lede')).toContainText('Heal, improve one card, or remove one card free.');
  await expect(page.locator('.stop-lede')).not.toContainText('Burdock is at full health. Improve a card or remove one free instead.');
  await expect(page.getByRole('button', { name: 'Rest: heal 1' })).toBeEnabled();
});

test('reward explains the payout and recovery', async ({ page }, testInfo) => {
  const run = newRun(21);
  run.screen = { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('You gather 6 hazelnuts.');
  await expect(page.locator('.stop-lede')).toContainText('Hazelnuts are run money for the trader');
  await expect(page.locator('.stop-lede')).toContainText('Ordinary fights do not heal Burdock');
  await page.screenshot({ path: testInfo.outputPath('reward.png') });
});


test('Help capitalizes the Snatch explanation', async ({ page }, testInfo) => {
  const run = newRun(21);
  await load(page, chooseNode(run, nextChoices(run)[0].id));
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('dialog', { name: 'Help' }).locator('dd').filter({ hasText: 'When it strikes a creature that survives' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('help.png') });
});

});
