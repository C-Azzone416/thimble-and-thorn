import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { newRun } from '../src/game/run';
import { Lane } from '../src/ui/wetlandRoutes';

const shots = process.env.WETLAND_SHOTS === '1';
const dir = 'test-results/screenshots/wetland';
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

test('map background slots sheet', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const map = readFileSync('src/art/map-wildwood.svg', 'base64');
  const slots = [[0, 180], [1, 80], [1, 280], [2, 80], [2, 280], [3, 80], [3, 180], [3, 280], [4, 80], [4, 280], [5, 180]]
    .map(([c, y]) => `<circle cx="${70 + 172 * c}" cy="${y}" r="45" fill="none" stroke="#e0a84e" stroke-width="1" stroke-dasharray="3 3"/><circle cx="${70 + 172 * c}" cy="${y}" r="21" fill="#f8edc6" stroke="#4e3b2a" stroke-width="2"/>`).join('');
  await page.setContent(`<body style="margin:0;background:#141b17;color:#dfc896;font:14px Georgia,serif;padding:20px"><h3>map-wildwood.svg (1000x360) with the 11 node slots and their 45px clear circles</h3>
<svg viewBox="0 0 1000 360" width="1200" height="432"><image href="data:image/svg+xml;base64,${map}" width="1000" height="360"/>${slots}</svg>`);
  if (shots) await page.screenshot({ path: `${dir}/map-slots.png` });
});

test('route style sheet', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const run = newRun(21);
  const lane = (style: 'trail' | 'boardwalk' | 'reed', state: string, y: number) =>
    createElement('g', { className: `map-path ${state}`, transform: `translate(0 ${y})` }, createElement(Lane, { style, x1: 90, y1: 0, x2: 295, y2: 60, bend: 90 }));
  const rows = (['trail', 'boardwalk', 'reed'] as const).flatMap((style, i) =>
    ['', 'open', 'taken'].map((state, j) => createElement('g', { key: `${style}${state}`, transform: `translate(${j * 300} ${40 + i * 90})` }, lane(style, state, 0))));
  const svg = renderToStaticMarkup(createElement('svg', { viewBox: '0 0 900 320', width: 1200, height: 427 },
    createElement('image', { href: 'MAP', x: 0, y: 0, width: 900, height: 320, preserveAspectRatio: 'none' }), ...rows));
  const css = readFileSync('src/styles.css', 'utf8');
  const map = readFileSync('src/art/map-wildwood.svg', 'base64');
  await page.setContent(`<style>${css}body{margin:0;background:#141b17;color:#dfc896;font:14px Georgia,serif;padding:20px}</style>
<h3>Route styles on the Wildwood map: plain trail / BOARDWALK / reed-lined LOW; columns: idle, open (gold), taken</h3>${svg.replace('href="MAP"', `href="data:image/svg+xml;base64,${map}"`)}`);
  if (shots) await page.screenshot({ path: `${dir}/route-styles.png` });
});
