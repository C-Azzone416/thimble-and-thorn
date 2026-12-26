import { expect, type Page } from '@playwright/test';
import { DEBUG_SAVE_KEY } from './support';

export async function resetWildwood(page: Page) {
  await page.goto('/?start=wildwood&seed=7');
  await page.evaluate((key) => localStorage.removeItem(key), DEBUG_SAVE_KEY);
  await page.reload();
}

export async function openWildwoodMap(page: Page, width: number, height: number, ids: readonly string[]) {
  await page.setViewportSize({ width, height });
  await resetWildwood(page);
  await page.waitForFunction(key => !!localStorage.getItem(key), DEBUG_SAVE_KEY);
  await page.evaluate(({ key, ids }) => {
    const run = JSON.parse(localStorage.getItem(key)!);
    run.path = ids;
    localStorage.setItem(key, JSON.stringify(run));
  }, { key: DEBUG_SAVE_KEY, ids: [...ids] });
  await page.reload();
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.map-screen')).toBeVisible();
}
