import { expect, test } from '@playwright/test';
import { newRun } from '../src/game/run';

const shots = process.env.WETLAND_SHOTS === '1';
const dir = 'captures/wetland';
const sizes = [{ width: 1280, height: 720 }, { width: 2956, height: 1644 }];
const debugKey = 'thimble-and-thorn/debug-wildwood';

for (const size of sizes) {
  test(`Wildwood map uses the wetland background at ${size.width}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/?start=wildwood&seed=7');
    await page.evaluate((key) => localStorage.removeItem(key), debugKey);
    await page.reload();
    await expect(page.locator('.map-svg image')).toHaveAttribute('href', /map-wildwood/);
    await page.evaluate(() => document.fonts.ready);
    if (shots) await page.screenshot({ path: `${dir}/wildwood-map-${size.width}x${size.height}.png` });
    await page.locator('.map-node.can').first().click();
    await expect(page.locator('.board-grid.board-rows')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (shots) await page.screenshot({ path: `${dir}/wildwood-fight-${size.width}x${size.height}.png` });
  });

  test(`Hedge map keeps the woodland background at ${size.width}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.evaluate((value) => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), newRun(21));
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await expect(page.locator('.map-svg image')).toHaveAttribute('href', /map-woodland/);
    await page.evaluate(() => document.fonts.ready);
    if (shots) await page.screenshot({ path: `${dir}/hedge-map-${size.width}x${size.height}.png` });
  });
}

test('Wildwood map fits at 1280x600 and shows lanes, labels and the risky stop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/?start=wildwood&seed=7');
  await page.evaluate((key) => localStorage.removeItem(key), debugKey);
  await page.reload();
  await expect(page.locator('.map-svg')).toHaveAttribute('viewBox', '0 0 1000 360');
  await expect(page.locator('.map-path.lane-boardwalk').first()).toBeAttached();
  await expect(page.locator('.map-path.lane-reed').first()).toBeAttached();
  await expect(page.locator('.map-path.lane-cross').first()).toBeAttached();
  await expect(page.locator('.lane-labels')).toContainText('Boardwalk');
  await expect(page.locator('.map-node[data-node="c3r1"] .node-sub')).toHaveText(['extra fight · uncommon card', 'on win · up to 8 health · 16 hazelnuts']);
  await expect(page.locator('.map-intro p')).toContainText('2–4 fights, depending on your route');
  await expect(page.locator('.map-path')).toHaveCount(16);
  await page.evaluate(() => document.fonts.ready);
  if (shots) await page.screenshot({ path: `${dir}/wildwood-map-1280x600.png` });
  const box = await page.locator('.map-frame').boundingBox();
  expect(box && box.width > 0 && box.height > 0).toBeTruthy();
  expect(await page.locator('.map-frame').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});
