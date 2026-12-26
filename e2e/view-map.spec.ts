import { test, expect } from '@playwright/test';
import { newRun, newWildwoodRun } from '../src/game/run';

for (const [width, height] of [[1280, 600], [1280, 720], [2956, 1644]]) {
  for (const kind of ['trader', 'lostFound'] as const) {
    test(`${kind} map contains Tab and returns focus at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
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
      const opener = page.getByRole('button', { name: 'View map' });
      const dialog = page.getByRole('dialog', { name: 'Map', exact: true });
      const close = dialog.getByRole('button', { name: 'Close' });
      await opener.click();
      await expect(close).toBeFocused();
      for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        await expect(close).toBeFocused();
      }
      await close.click();
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
      await opener.press('Enter');
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
      await opener.click();
      await page.mouse.click(1, 1); // Existing outside-click dismissal.
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}

for (const size of [{ width: 1280, height: 720 }, { width: 2956, height: 1644 }]) {
  for (const kind of ['trader', 'lostFound'] as const) {
    test(`${kind} map fits at ${size.width}`, async ({ page }, testInfo) => {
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
      await page.screenshot({ path: testInfo.outputPath(`${kind}-${size.width}.png`) });
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('thimble-and-thorn/run'))).toBe(before);
    });
  }
}

test('Trader stock stays untouched and focus returns after viewing the map', async ({ page }) => {
  const run = newRun(21);
  const node = run.map.find(n => n.kind === 'trader')!;
  run.path = [node.id];
  run.hazelnuts = 100;
  run.screen = { type: 'trader', nodeId: node.id, stock: [{ kind: 'pouch', price: 1, sold: false }], removed: false };
  await page.goto('/');
  await page.evaluate(value => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), run);
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  const before = JSON.parse((await page.evaluate(() => localStorage.getItem('thimble-and-thorn/run'))) !);
  const buy = page.locator('.pouch-offer .card-action');
  const box = (await buy.boundingBox())!;
  const viewMap = page.getByRole('button', { name: 'View map' });
  await viewMap.click();
  const close = page.getByRole('dialog', { name: 'Map' }).getByRole('button', { name: 'Close' });
  await expect(close).toBeFocused();
  // Native modal inertness blocks focus without adding an inert attribute.
  await buy.evaluate(el => (el as HTMLElement).focus());
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  if (await close.isVisible()) await close.click();
  await expect(viewMap).toBeFocused();
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('thimble-and-thorn/run'))) !)).toEqual(before);
  await viewMap.click();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  if (await close.isVisible()) await close.click();
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('thimble-and-thorn/run'))) !)).toEqual(before);
  await viewMap.click();
  await page.keyboard.press('Escape');
  await expect(viewMap).toBeFocused();
});

for (const start of [newRun, newWildwoodRun]) {
  const run = start(21);
  test(`${run.area} read-only map scrolls by keyboard at 200% desktop layout zoom`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const node = run.map.find(n => n.kind === 'trader')!;
    run.path = [node.id];
    run.screen = { type: 'trader', nodeId: node.id, stock: [], removed: false };
    await page.goto('/');
    await page.evaluate(value => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), run);
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    // Zoom after entering the run: same CSS viewport as 1280x720 at 200%.
    await page.setViewportSize({ width: 640, height: 360 });
    const opener = page.getByRole('button', { name: 'View map' });
    const dialog = page.getByRole('dialog', { name: 'Map', exact: true });
    const close = dialog.getByRole('button', { name: 'Close' });
    const frame = dialog.getByRole('region', { name: `Scrollable map of ${run.area}` });
    await opener.click();
    await expect(close).toBeFocused();
    expect(await frame.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.keyboard.press('Tab');
    await expect(frame).toBeFocused();
    const before = await frame.evaluate(el => el.scrollLeft);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => frame.evaluate(el => el.scrollLeft)).toBeGreaterThan(before);
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(frame).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await page.setViewportSize({ width: 1280, height: 720 });
    await opener.click();
    const wideFrame = dialog.locator('.map-frame');
    await expect.poll(() => wideFrame.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(wideFrame).not.toHaveAttribute('tabindex', '0');
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
  });
}
