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

test('full health explains rest and offers improvement', async ({ page }) => {
  const run = newRun(21);
  run.screen = { type: 'rest', nodeId: 'c0r0' };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('Rest is unavailable because Burdock is at full health.');
  await expect(page.locator('.stop-lede')).toContainText('Burdock recovers up to 1 health after a normal fight');
  await expect(page.getByRole('button', { name: 'Rest: already at full health' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Improve a card' })).toBeEnabled();
  await page.screenshot({ path: 'docs/screenshots/stop-copy/rest-1280x720.png' });
});

test('reward explains the payout and recovery', async ({ page }) => {
  const run = newRun(21);
  run.screen = { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('You gather 6 hazelnuts.');
  await expect(page.locator('.stop-lede')).toContainText('Hazelnuts are run money for the trader');
  await expect(page.locator('.stop-lede')).toContainText('Burdock recovers up to 1 health after a normal fight');
  await page.screenshot({ path: 'docs/screenshots/stop-copy/reward-1280x720.png' });
});


test('Help capitalizes the Snatch explanation', async ({ page }) => {
  const run = newRun(21);
  await load(page, chooseNode(run, nextChoices(run)[0].id));
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('dialog', { name: 'Help' }).locator('dd').filter({ hasText: 'When it strikes a creature that survives' })).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/stop-copy/help-1280x720.png' });
});
