import { expect, test } from '@playwright/test';
import { chooseNode, newRun } from '../src/game/run';

const HINT = 'Enemies are in the understory and forest floor rows.';

for (const [width, height] of [[1280, 600], [1280, 720], [2956, 1644]]) {
  test(`first fight names the enemy rows while placing at ${width}x${height}`, async ({ page }) => {
    const run = chooseNode(newRun(21), 'c0r0');
    const fight = run.fight!;
    const pool = fight.hand.concat(fight.drawPile);
    const tansy = pool.find(card => card.defId === 'tansy')!;
    fight.hand = [tansy];
    fight.drawPile = pool.filter(card => card !== tansy);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(value => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), run);
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await page.evaluate(() => document.fonts.ready);
    const hint = page.locator('.row-hint');
    await expect(hint).toHaveText(HINT);
    await page.locator('.hand .card').first().click();
    await expect(page.locator('.info-line')).toContainText('Choose a spot');
    await expect(hint).toBeVisible();
    // The added sentence must not push the placement message out of the info line.
    expect(await page.locator('.info-line').evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    // Placement stays legal in a row with no enemies.
    await page.getByRole('button', { name: /^Canopy, .*valid target/ }).first().click();
    await expect(page.locator('.info-line')).not.toContainText('Choose a spot');
  });
}
