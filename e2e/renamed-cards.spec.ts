import { expect, test } from '@playwright/test';
import saves from '../src/game/__tests__/saves-0.4.0.json' with { type: 'json' };
import { loadRunWithFonts, SAVE_KEY } from './support';

const saved = (screen: string) => JSON.parse(saves.find(save => save.screen === screen)!.raw);
const oldNames = /Thistledown|Dewfall/;

test('a fight saved in 0.4.0 continues with Sedge on the board, Morning Dew in hand and no old names', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await loadRunWithFonts(page, saved('fight'));
  const sedge = page.getByRole('button', { name: /^Sedge,/ });
  await expect(sedge).toBeVisible();
  await expect(sedge.locator('.tok-name')).toHaveText('Sedge');
  await expect(page.locator('.hand .card .name', { hasText: 'Morning Dew' })).toBeVisible();
  await expect(page.locator('.log')).toContainText('Sedge strikes Barn rat for 1.');
  await expect(page.locator('body')).not.toContainText(oldNames);
  for (const enemy of await page.locator('.board .tok.foe').all()) await expect(enemy.locator('img')).toHaveCount(1);
});

test('a reward saved in 0.4.0 offers Sedge, and taking it autosaves the card under its old id', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await loadRunWithFonts(page, saved('reward'));
  await expect(page.locator('body')).not.toContainText(oldNames);
  await page.locator('.offer .card', { hasText: 'Sedge' }).click();
  await expect.poll(() => page.evaluate(key => {
    const run = JSON.parse(localStorage.getItem(key)!);
    return [run.screen.type, run.deck.at(-1).defId, run.deck.some((card: { defId: string }) => card.defId === 'dewfall')];
  }, SAVE_KEY)).toEqual(['map', 'thistledown', true]);
});
