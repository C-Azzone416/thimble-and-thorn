import { expect, test } from '@playwright/test';
import { createAlly } from '../src/game/fight';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

for (const height of [600, 720]) {
  test(`1280x${height}: the combat log explains reduced hits without moving the layout`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const initial = newRun(21);
    const run = chooseNode(initial, nextChoices(initial)[0].id);
    const fight = run.fight!;
    fight.allies = [createAlly('moss', { uid: 'moss-card', defId: 'moss', upgraded: false }, 'roots', 0)];
    fight.foes = [{ ...fight.foes[0], uid: 'shieldback', defId: 'shieldback', layer: 'roots', slot: 0, attack: 2, health: 7, maxHealth: 7, snared: false }];
    await page.goto('/');
    await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await page.evaluate(() => document.fonts.ready);
    const before = await page.locator('.info-line').boundingBox();
    const boardBefore = await page.locator('.board-rows').boundingBox();
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.getByRole('button', { name: 'End turn' })).toBeEnabled();
    const after = await page.locator('.info-line').boundingBox();
    const boardAfter = await page.locator('.board-rows').boundingBox();
    expect(after).toEqual(before);
    expect(boardAfter).toEqual(boardBefore);
    await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
    const log = page.getByRole('dialog', { name: 'Combat log' });
    await expect(log).toContainText('Shieldback braces against the hit. Braced: 1 less damage.');
    await expect(log).toContainText('Shieldback strikes Moss for 1. Thick skin: 1 less damage.');
  });
}

test('a saved fight with older combat log lines still renders', async ({ page }) => {
  const initial = newRun(21);
  const run = chooseNode(initial, nextChoices(initial)[0].id);
  run.fight!.log = ['Shieldback braces against the hit.', 'Shieldback strikes Moss for 1.'];
  await page.goto('/');
  await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
  const log = page.getByRole('dialog', { name: 'Combat log' });
  await expect(log).toContainText('Shieldback braces against the hit.');
  await expect(log).toContainText('Shieldback strikes Moss for 1.');
});
