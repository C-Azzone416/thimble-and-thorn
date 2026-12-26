import { expect, test, type Page } from '@playwright/test';
import { newRun } from '../src/game/run';

const saveKey = 'thimble-and-thorn/run';

async function openTitle(page: Page, saved: boolean) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => {
    if (run) localStorage.setItem(key, JSON.stringify(run));
    else localStorage.removeItem(key);
  }, { key: saveKey, run: saved ? newRun(21) : null });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
}

test('640x360: Continue accepts a pointer click with a saved run', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await openTitle(page, true);
  await page.getByRole('button', { name: 'Continue run' }).click({ timeout: 5000 });
  await expect(page.locator('.map-screen')).toBeVisible();
});

for (const [width, height] of [[640, 360], [960, 540], [1280, 600], [1280, 720], [1440, 900], [1536, 864], [1920, 1080], [2560, 1440], [2956, 1644], [3440, 1440]]) {
  test(`${width}x${height}: title button centres receive pointer events`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const saved of [false, true]) {
      await openTitle(page, saved);
      const buttons = page.locator('.title-actions button');
      await expect(buttons).toHaveCount(saved ? 3 : 2);
      for (let i = 0; i < await buttons.count(); i++) {
        const button = buttons.nth(i);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeVisible();
        await expect(button).toBeEnabled();
        await expect(button).toBeInViewport({ ratio: 1 });
        expect(await button.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return hit !== null && (hit === el || el.contains(hit));
        })).toBe(true);
      }
    }
  });
}
