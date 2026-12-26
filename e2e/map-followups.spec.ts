import { expect, test } from '@playwright/test';

// Wildwood map follow-ups (#126 items 6-8). Screenshots are written when MAP_SHOTS=1.
const WILD_KEY = 'thimble-and-thorn/debug-wildwood';
const shots = process.env.MAP_SHOTS === '1';
const sizes = [[1280, 720], [1280, 600], [2956, 1644]] as const;

// Sunken hollow (c3r1) visited, or skipped because the route turned to Dry platform (c3r0).
const cases = [
  ['visited', ['c0r0', 'c1r1', 'c2r1', 'c3r1']],
  ['skipped', ['c0r0', 'c1r0', 'c2r0', 'c3r0']],
] as const;

async function openWildwood(page: import('@playwright/test').Page, w: number, h: number, path: readonly string[]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?start=wildwood&seed=7');
  await page.evaluate((key) => localStorage.removeItem(key), WILD_KEY);
  await page.reload();
  await page.waitForFunction(key => !!localStorage.getItem(key), WILD_KEY);
  await page.evaluate(({ key, ids }) => {
    const run = JSON.parse(localStorage.getItem(key)!);
    run.path = ids;
    localStorage.setItem(key, JSON.stringify(run));
  }, { key: WILD_KEY, ids: [...path] });
  await page.reload();
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.map-screen')).toBeVisible();
}

// Route dots that fall inside a stop's label box must be hidden under its plate (an opaque box drawn above the route lines).
// Returns how many sampled dots are inside the label box, and how many of those are not covered by an opaque plate.
function routeDotsUnderLabel(page: import('@playwright/test').Page, nodeId: string) {
  return page.evaluate((id) => {
    const node = document.querySelector(`[data-node="${id}"]`)!;
    const plate = node.querySelector<SVGRectElement>('.node-plate')!;
    const plateBox = plate.getBoundingClientRect();
    const texts = [...node.querySelectorAll('text')].map((t) => t.getBoundingClientRect()).filter((r) => r.width > 0);
    const labelBox = { left: Math.min(...texts.map((r) => r.left)), right: Math.max(...texts.map((r) => r.right)), top: Math.min(...texts.map((r) => r.top)), bottom: Math.max(...texts.map((r) => r.bottom)) };
    const covered = labelBox.left >= plateBox.left && labelBox.right <= plateBox.right && labelBox.top >= plateBox.top && labelBox.bottom <= plateBox.bottom;
    const alpha = Number(getComputedStyle(plate).fillOpacity);
    let inside = 0, exposed = 0;
    for (const path of document.querySelectorAll<SVGPathElement>('.map-path .trail-line')) {
      const len = path.getTotalLength();
      const ctm = path.getScreenCTM()!;
      for (let i = 0; i <= 200; i++) {
        const p = path.getPointAtLength((i / 200) * len).matrixTransform(ctm);
        if (!(p.x > labelBox.left && p.x < labelBox.right && p.y > labelBox.top && p.y < labelBox.bottom)) continue;
        inside++;
        // The plate is drawn above every route line (later in the DOM), so a dot inside its box is hidden.
        if (!(p.x >= plateBox.left && p.x <= plateBox.right && p.y >= plateBox.top && p.y <= plateBox.bottom)) exposed++;
      }
    }
    return { covered, alpha, inside, exposed };
  }, nodeId);
}

for (const [w, h] of sizes) {
  for (const [name, path] of cases) {
    test(`Sunken hollow ${name} at ${w}x${h}`, async ({ page }) => {
      await openWildwood(page, w, h, path);
      if (shots) await page.screenshot({ path: `test-results/screenshots/map-followups/wildwood-sunken-${name}-${w}x${h}.png` });
      const dots = await routeDotsUnderLabel(page, 'c3r1');
      expect(dots.covered).toBe(true);
      expect(dots.alpha).toBeGreaterThanOrEqual(0.8);
      expect(dots.exposed).toBe(0);
    });
  }
}

test('Sunken hollow label fades like the other skipped stops', async ({ page }) => {
  await openWildwood(page, 1280, 720, cases[1][1]);
  const opacity = (id: string) => page.locator(`[data-node="${id}"] .node-label`).evaluate((el) => getComputedStyle(el).opacity);
  expect(await opacity('c3r1')).toBe(await opacity('c1r1'));
  expect(await opacity('c3r1')).not.toBe('1');
});

test('Wildwood map key is visible without scrolling at 1280x720', async ({ page }) => {
  await openWildwood(page, 1280, 720, cases[0][1]);
  const bottom = await page.locator('.map-key').evaluate((el) => el.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(720);
  if (shots) await page.screenshot({ path: 'test-results/screenshots/map-followups/wildwood-key-1280x720.png', fullPage: false });
});
