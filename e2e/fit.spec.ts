import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';
import { createAlly } from '../src/game/fight';

const sizes = [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440], [3440, 1440], [1280, 600], [390, 844], [360, 740]];
const key = 'thimble-and-thorn/run';

function fixture(): RunState {
  const run = newRun(21);
  const fightRun = chooseNode(run, nextChoices(run)[0].id);
  const fight = fightRun.fight!;
  const card = fight.drawPile.shift()!;
  fight.allies.push(createAlly('fit-ally', card, 'canopy', 0));
  return fightRun;
}

async function load(page: Page, run: RunState) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
}

async function noHorizontalOverflow(page: Page) {
  const size = await page.evaluate(() => ({ width: document.scrollingElement!.scrollWidth, viewport: innerWidth }));
  expect(size.width).toBeLessThanOrEqual(size.viewport + 1);
}

async function cardTextFits(page: Page, fullText: boolean) {
  const errors = await page.locator('.card .text').evaluateAll((texts, full) => texts.flatMap((text) => {
    const el = text as HTMLElement;
    const inner = el.closest('.inner')!;
    const rect = el.getBoundingClientRect();
    const bounds = inner.getBoundingClientRect();
    const style = getComputedStyle(el);
    return el.scrollHeight > el.clientHeight + 1 || (full && (rect.bottom > bounds.bottom + 1 || el.scrollWidth > el.clientWidth + 1 || style.textOverflow === 'ellipsis')) ? [el.textContent] : [];
  }), fullText);
  expect(errors).toEqual([]);
}

async function fightFits(page: Page, playback = false) {
  await noHorizontalOverflow(page);
  const metrics = await page.evaluate((playing) => {
    const selectors = ['.board-rows', '.den', playing ? '.playback-caption' : '.hand', '.end-turn'];
    const boxes = selectors.map(s => {
      const r = document.querySelector(s)!.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    });
    const inside = boxes.every(r => r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1);
    const overlap = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1));
    return { height: document.scrollingElement!.scrollHeight, viewport: innerHeight, inside, overlap, boxes };
  }, playback);
  expect(metrics.height, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.inside, JSON.stringify(metrics)).toBe(true);
  expect(metrics.overlap, JSON.stringify(metrics)).toBe(false);
  if (!playback) await cardTextFits(page, page.viewportSize()!.width >= 1280 && page.viewportSize()!.height >= 900);
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: fight, playback, reward and map`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T00:00:00Z'));
    const run = fixture();
    await load(page, run);
    await expect(page.locator('.tok.ally')).toBeVisible();
    await expect(page.locator('.tok.foe .intent').first()).toHaveText(/Strikes/);
    await expect(page.locator('.hand .card')).toHaveCount(5);
    await fightFits(page);
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await page.clock.fastForward(450);
    await expect(page.locator('.playback-caption')).toBeVisible();
    await fightFits(page, true);

    const reward = structuredClone(run);
    reward.fight = null;
    reward.screen = { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 };
    await load(page, reward);
    await expect(page.getByRole('heading', { name: 'Choose a card for your deck' })).toBeVisible();
    await noHorizontalOverflow(page);
    await cardTextFits(page, true);

    const map = structuredClone(run);
    map.fight = null;
    map.screen = { type: 'map' };
    await load(page, map);
    await expect(page.locator('.map-svg')).toBeVisible();
    await noHorizontalOverflow(page);
  });
}
