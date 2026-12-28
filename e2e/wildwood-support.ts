import { expect, type Page } from '@playwright/test';
import { oldWildwoodRun } from '../src/game/__tests__/oldMaps';
import { DEBUG_SAVE_KEY, setRunAndReload } from './support';

export async function resetWildwood(page: Page) {
  await page.goto('/?start=wildwood&seed=7');
  // These specs cover the fixed layout that saved runs keep; random maps are covered in map-random.
  await setRunAndReload(page, oldWildwoodRun(7), DEBUG_SAVE_KEY);
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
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
