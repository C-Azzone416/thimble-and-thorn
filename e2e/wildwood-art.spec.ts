import { expect, test } from '@playwright/test';
import { chooseNode, newWildwoodRun, nextChoices } from '../src/game/run';

const debugKey = 'thimble-and-thorn/debug-wildwood';
const shots = process.env.WILDWOOD_SHOTS === '1';

async function bgOf(page: import('@playwright/test').Page) {
  return page.locator('.board-grid.board-rows').evaluate((el) => getComputedStyle(el).backgroundImage);
}

test('Wildwood fight shows the Wildwood board and the new portraits', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?start=wildwood&seed=7');
  await page.evaluate((key) => localStorage.removeItem(key), debugKey);
  await page.reload();
  await page.locator('.map-node, button.node').first().click().catch(() => undefined);
  await expect(page.locator('.board-grid.board-rows')).toBeVisible();
  expect(await bgOf(page)).toContain('forest-tiers-wildwood');
  await page.evaluate(() => document.fonts.ready);
  if (shots) await page.screenshot({ path: 'test-results/screenshots/wildwood-art/fight-1280x720.png' });
});

test('Wildwood boss fight shows Mother Morel art on the Wildwood board', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const run = newWildwoodRun(7);
  const boss = run.map.find((n) => n.kind === 'boss')!;
  run.path = run.map.filter((n) => n.col < boss.col).sort((a, b) => a.col - b.col).filter((n, i, all) => all.findIndex((m) => m.col === n.col) === i).map((n) => n.id);
  const fight = chooseNode(run, boss.id);
  await page.goto('/?start=wildwood&seed=7');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key: debugKey, run: fight });
  await page.reload();
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
  const morel = page.getByRole('button', { name: /^Mother Morel,/ });
  await expect(morel).toBeVisible();
  await expect(morel.locator('img')).toHaveCount(1);
  await expect(page.locator('.fight-title .eyebrow')).toHaveText('The Wildwood');
  const name = morel.locator('.tok-name');
  await expect(name).toHaveText('Mother Morel');
  expect(await name.evaluate((el) => {
    const token = el.closest('.tok')!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 && box.top >= token.top && box.bottom <= token.bottom && box.right <= token.right;
  }), 'Mother Morel name is whole').toBe(true);
  expect(await bgOf(page)).toContain('forest-tiers-wildwood');
  await page.evaluate(() => document.fonts.ready);
  if (shots) await page.screenshot({ path: 'test-results/screenshots/wildwood-art/boss-1280x720.png' });
});
