import { expect, test } from '@playwright/test';
import { createAlly } from '../src/game/fight';
import { firstFight, loadRunWithFonts } from './support';

for (const height of [600, 720]) {
  test(`1280x${height}: the combat log explains reduced hits without moving the layout`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const run = firstFight(21);
    const fight = run.fight!;
    fight.allies = [createAlly('moss', { uid: 'moss-card', defId: 'moss', upgraded: false }, 'roots', 0)];
    fight.foes = [{ ...fight.foes[0], uid: 'shieldback', defId: 'shieldback', layer: 'roots', slot: 0, attack: 2, health: 7, maxHealth: 7, snared: false }];
    await loadRunWithFonts(page, run);
    const before = await page.locator('.info-line').boundingBox();
    const boardBefore = await page.locator('.board-rows').boundingBox();
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.getByRole('button', { name: 'End turn' })).toBeEnabled();
    const after = await page.locator('.info-line').boundingBox();
    const boardAfter = await page.locator('.board-rows').boundingBox();
    expect(after).toEqual(before);
    expect(boardAfter).toEqual(boardBefore);
    const messages = [
      'Shieldback braces against the hit. Braced: 1 less damage.',
      'Shieldback strikes Moss for 1. Thick skin: 1 less damage.',
    ];
    // The compact log intentionally hides a partially scrolled line. A long
    // explanation must still fit in full when scrolled to its own snap point.
    for (const message of messages) {
      const line = page.locator('.log ol').getByText(message, { exact: true });
      await line.evaluate(el => el.scrollIntoView({ block: 'end' }));
      await expect(line).toBeVisible();
      await expect.poll(() => line.evaluate(el => {
        const pane = el.parentElement!.getBoundingClientRect();
        const item = el.getBoundingClientRect();
        return item.top >= pane.top - 1 && item.bottom <= pane.bottom + 1;
      })).toBe(true);
    }
    await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
    const log = page.getByRole('dialog', { name: 'Combat log' });
    for (const message of messages) await expect(log).toContainText(message);
  });
}

test('a saved fight with older combat log lines still renders', async ({ page }) => {
  const run = firstFight(21);
  run.fight!.log = ['Shieldback braces against the hit.', 'Shieldback strikes Moss for 1.'];
  await loadRunWithFonts(page, run);
  await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
  const log = page.getByRole('dialog', { name: 'Combat log' });
  await expect(log).toContainText('Shieldback braces against the hit.');
  await expect(log).toContainText('Shieldback strikes Moss for 1.');
});
