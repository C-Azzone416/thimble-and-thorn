import { test, expect } from '@playwright/test';
import { newRun } from '../src/game/run';

for (const size of [{ width: 1280, height: 720 }, { width: 2956, height: 1644 }]) {
  for (const kind of ['trader', 'lostFound'] as const) {
    test(`${kind} map fits at ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size);
      const run = newRun(21);
      const node = run.map.find(n => n.kind === kind) ?? run.map[1];
      run.path = [node.id];
      run.screen = kind === 'trader'
        ? { type: 'trader', nodeId: node.id, stock: [], removed: false }
        : { type: 'lostFound', nodeId: node.id, choices: [] };
      await page.goto('/');
      await page.evaluate(value => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), run);
      await page.reload();
      await page.getByRole('button', { name: 'Continue run' }).click();
      const before = await page.evaluate(() => localStorage.getItem('thimble-and-thorn/run'));
      await page.getByRole('button', { name: 'View map' }).click();
      const dialog = page.getByRole('dialog', { name: 'Map', exact: true });
      const close = dialog.getByRole('button', { name: 'Close' });
      await expect(close).toBeVisible();
      await expect(dialog.getByText('Map only. Choose your next stop after you leave.')).toBeVisible();
      expect(await dialog.locator('.view-map-panel').evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      const box = await close.boundingBox();
      expect(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height).toBeTruthy();
      await expect(dialog.locator('.map-node[role="button"]')).toHaveCount(0);
      await page.screenshot({ path: `docs/screenshots/view-map/${kind}-${size.width}.png` });
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('thimble-and-thorn/run'))).toBe(before);
    });
  }
}
