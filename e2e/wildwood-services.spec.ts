import { expect, test, type Page } from '@playwright/test';
import { TIME_NAMES } from '../src/game/types';
import { oldWildwoodRun } from '../src/game/__tests__/oldMaps';

async function checkDecision(page: Page, time: string) {
  await expect(page.locator('.map-key-note')).toBeVisible();
  await expect(page.locator('.map-key-note')).toContainText('restore up to 8 health, improve a card, or remove one free');
  await expect(page.locator('.key-risky')).toHaveText(`Risky · Sunken hollow (${time}) · extra fight · uncommon card · on win · up to 3 health · 16 hazelnuts`);
  const metrics = await page.evaluate(() => {
    const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const hollow = document.querySelector('[data-node="c3r1"]')!;
    const size = (sel: string) => {
      const text = hollow.querySelector<SVGTextElement>(sel)!;
      return parseFloat(getComputedStyle(text).fontSize) * text.getScreenCTM()!.d;
    };
    const plate = box('.node-plate');
    const reed = box('[data-node="c3r2"] .avail-ring, [data-node="c3r2"] .node-disc');
    const key = document.querySelector('.key-risky')!;
    return {
      name: size('.node-label'), detail: size('.node-sub'), equivalent: parseFloat(getComputedStyle(key).fontSize),
      keyBottom: box('.map-key').bottom, plateBottom: plate.bottom, reedTop: reed.top,
      labelsCovered: [...hollow.querySelectorAll('text')].every(text => {
        const r = text.getBoundingClientRect();
        return r.left >= plate.left && r.right <= plate.right && r.top >= plate.top && r.bottom <= plate.bottom;
      }),
    };
  });
  expect(metrics.name).toBeGreaterThanOrEqual(12);
  expect(metrics.detail).toBeGreaterThan(0);
  expect(metrics.equivalent).toBeGreaterThanOrEqual(12);
  expect(metrics.keyBottom).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(metrics.labelsCovered).toBe(true);
  expect(metrics.plateBottom).toBeLessThan(metrics.reedTop);
}

for (const [width, height] of [[1280, 600], [1440, 900], [1280, 720]]) {
  for (const lane of [0, 1]) {
    test(`Wildwood seed 7, ${lane ? 'reeds' : 'boardwalk'} at ${width}×${height} preserves route context`, async ({ page }) => {
      const run = oldWildwoodRun(7);
      run.path = ['c0r0', `c1r${lane}`];
      const time = TIME_NAMES[run.map.find(n => n.id === 'c3r1')!.time];
      const save = () => page.evaluate(() => localStorage.getItem('thimble-and-thorn/debug-wildwood'));
      await page.setViewportSize({ width, height });
      await page.addInitScript(data => localStorage.setItem('thimble-and-thorn/debug-wildwood', JSON.stringify(data)), run);
      await page.goto('/?start=wildwood&seed=7');
      const skipped = page.locator(`[data-node="c2r${1 - lane}"].skipped, [data-node="c3r${2 - 2 * lane}"].skipped`);
      await expect(skipped).toHaveCount(2);
      await page.locator(`[data-node="c2r${lane}"].can`).click();
      const view = page.getByRole('button', { name: 'View map' });
      await expect.poll(save).toContain(`"nodeId":"c2r${lane}"`);
      const before = await save();
      await view.click();
      await expect(page.locator('.map-node[role="button"]')).toHaveCount(0);
      await expect(skipped).toHaveCount(2);
      await page.evaluate(() => document.fonts.ready);
      await checkDecision(page, time);
      await page.keyboard.press('Escape');
      await expect(view).toBeFocused();
      expect(await save()).toBe(before);
      await page.getByRole('button', { name: lane ? 'Skip card: gain 2 hazelnuts' : 'Move on' }).click();
      await expect(page.locator('[data-node="c3r1"].can')).toHaveCount(1);
      await expect(page.locator(`[data-node="c3r${2 * lane}"].can`)).toHaveCount(1);
      await checkDecision(page, time);
      if (process.env.WILDWOOD_SHOTS) await page.screenshot({ path: `captures/wildwood-art/decision-${lane}-${width}x${height}.png` });
      await page.addStyleTag({ content: '.map-screen { --body: Arial, sans-serif }' });
      await checkDecision(page, time);
    });
  }
}
