import { expect, test } from '@playwright/test';
import { newRun } from '../src/game/run';

// Screenshots of the Wildwood and Hedge maps for the legibility pass. Run with MAP_SHOTS=1.
const WILD_KEY = 'thimble-and-thorn/debug-wildwood';
const HEDGE_KEY = 'thimble-and-thorn/run';
const shots = process.env.MAP_SHOTS === '1';
const sizes = [[1280, 720], [1280, 600], [2956, 1644]] as const;

const stops = [
  ['trader', ['c0r0', 'c1r0', 'c2r0']],
  ['sunken-hollow', ['c0r0', 'c1r1', 'c2r1', 'c3r1']],
] as const;

for (const [w, h] of sizes) {
  for (const [name, ids] of stops) {
    test(`Wildwood map at ${name} ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/?start=wildwood&seed=7');
      await page.evaluate((key) => localStorage.removeItem(key), WILD_KEY);
      await page.reload();
      await page.waitForFunction(key => !!localStorage.getItem(key), WILD_KEY);
      await page.evaluate(({ key, ids }) => {
        const run = JSON.parse(localStorage.getItem(key)!);
        run.path = ids;
        localStorage.setItem(key, JSON.stringify(run));
      }, { key: WILD_KEY, ids: [...ids] });
      await page.reload();
      const cont = page.getByRole('button', { name: 'Continue run' });
      if (await cont.count()) await cont.click();
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('.map-screen')).toBeVisible();
      if (shots) await page.screenshot({ path: `test-results/screenshots/map-legibility/wildwood-${name}-${w}x${h}.png` });
    });
  }
}

test('Hedge map', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  const run = newRun(21);
  run.path = [run.map[0].id];
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key: HEDGE_KEY, run });
  await page.reload();
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.map-screen')).toBeVisible();
  if (shots) await page.screenshot({ path: 'test-results/screenshots/map-legibility/hedge-1280x720.png' });
});
