import { test, expect } from '@playwright/test';
import { newRun, type RunState } from '../src/game/run';
import type { StoredRun } from './legacy-save';

const key = 'thimble-and-thorn/run';

async function load(page: import('@playwright/test').Page, run: StoredRun) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

test('trader card names stay whole at 1280x720', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const run: StoredRun = newRun(21);
  run.screen = { type: 'trader', nodeId: 'c0r0', stock: [{ defId: 'thistledown', price: 3, sold: false }, { defId: 'delve', price: 3, sold: false }], removed: false };
  await load(page, run);
  const names = page.locator('.offer .card .name');
  await expect(names).toHaveCount(2);
  await expect(names.first()).toContainText('Thistledown');
  expect(await names.evaluateAll(rows => rows.every(row => {
    const card = row.closest('.card')!.getBoundingClientRect();
    const name = row.querySelector(':scope > span:first-child')!;
    const box = name.getBoundingClientRect();
    return name.scrollWidth <= name.clientWidth + 1 && box.left >= card.left && box.right <= card.right && box.top >= card.top && box.bottom <= card.bottom;
  }))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('trader-thistledown-1280x720.png') });
});

function transitionRun(health: number): RunState {
  const run = newRun(21);
  run.burdock.health = health;
  run.screen = { type: 'transition' };
  return run;
}

test('Wildwood transition shows the health change before and after', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await load(page, transitionRun(2));
  const line = page.locator('.stop.end p').nth(1);
  await expect(line).toHaveText('Burdock rests before the deep woods: 2 → 8 health (+6)');
  await page.screenshot({ path: testInfo.outputPath('transition-wildwood-heal-1280x720.png') });
});

test('Wildwood transition at full health says so', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const run = transitionRun(24);
  await load(page, run);
  await expect(page.locator('.stop.end p').nth(1)).toHaveText('Burdock is rested and ready.');
});

test('Rest copy says heals up to 8 and the button shows the capped amount', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const run = newRun(21);
  run.burdock.health = 20;
  run.screen = { type: 'rest', nodeId: 'c0r0' };
  await load(page, run);
  await expect(page.locator('.stop-lede')).toContainText('and up to 8 at a rest stop');
  await expect(page.getByRole('button', { name: 'Rest: heal 4' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('rest-capped-1280x720.png') });
});
