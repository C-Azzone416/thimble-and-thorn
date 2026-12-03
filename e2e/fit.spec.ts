import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';
import { createAlly } from '../src/game/fight';
import type { Layer } from '../src/game/types';

const sizes = [[1280, 720], [1440, 900], [1536, 864], [1920, 1080], [2560, 1440], [2956, 1644], [3440, 1440], [1280, 600], [390, 844], [360, 740]];
const key = 'thimble-and-thorn/run';

function fixture(): RunState {
  const run = newRun(21);
  const fightRun = chooseNode(run, nextChoices(run)[0].id);
  const fight = fightRun.fight!;
  const card = (defId: string, uid: string) => ({ uid, defId, upgraded: false });
  fight.hand = ['tansy', 'sloe', 'pebble', 'pinLance', 'dewfall'].map((id, i) => card(id, `hand-${i}`));
  const placements: [string, Layer, number][] = [['tansy', 'canopy', 0], ['fennick', 'canopy', 1], ['sloe', 'understory', 0], ['hob', 'floor', 0], ['pebble', 'roots', 0], ['wick', 'roots', 1]];
  fight.allies = placements.map(([id, layer, slot], i) => createAlly(`ally-${i}`, card(id, `card-${i}`), layer, slot));
  fight.allies[0].gear = card('pinLance', 'gear');
  fight.allies[4].burrowed = { uid: 'burrowed', card: card('delve', 'burrowed-card') };
  const layers: Layer[] = ['canopy', 'canopy', 'understory', 'floor', 'roots', 'roots'];
  fight.foes = layers.map((layer, i) => ({ uid: `foe-${i}`, defId: 'bindweed', layer, attack: 2, health: 6, maxHealth: 6, snared: false }));
  return fightRun;
}

// Every displayed token label and badge stays inside its token and avoids every other label and badge.
async function tokenContentsFit(page: Page) {
  const errors = await page.locator('.tok').evaluateAll(tokens => tokens.flatMap(token => {
    const bounds = token.getBoundingClientRect();
    const visible = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none'; };
    const labels = [...token.querySelectorAll('.tok-name, .tok-sub:not(:has(.gear)), .gear, .intent, .burrow-badge, .tok-kw span')].filter(visible);
    const stats = [...token.querySelectorAll('.tok-stats > span')].filter(visible);
    const items = [...labels, ...stats];
    const rect = (el: Element) => {
      const box = el.getBoundingClientRect(), range = document.createRange();
      const node = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (node) range.selectNodeContents(node); else range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      return { left: box.left, right: box.right, top: Math.min(box.top, text.top), bottom: Math.max(box.bottom, text.bottom) };
    };
    const intersects = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    return items.flatMap((el, i) => {
      const r = rect(el);
      const outside = r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1;
      const other = items.find((other, j) => j > i && intersects(r, rect(other)));
      return outside || other ? [`${token.getAttribute('aria-label')}: ${el.className} outside=${outside} overlaps=${other?.className}`] : [];
    });
  }));
  expect(errors).toEqual([]);
}

async function load(page: Page, run: RunState) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function noHorizontalOverflow(page: Page) {
  const size = await page.evaluate(() => ({ width: document.scrollingElement!.scrollWidth, viewport: innerWidth }));
  expect(size.width).toBeLessThanOrEqual(size.viewport + 1);
}

async function cardTextFits(page: Page, fullText: boolean, soft = false) {
  const errors = await page.locator('.card .text').evaluateAll((texts, full) => texts.flatMap((text) => {
    const el = text as HTMLElement;
    const inner = el.closest('.inner')!;
    const rect = el.getBoundingClientRect();
    const bounds = inner.getBoundingClientRect();
    const style = getComputedStyle(el);
    return el.scrollHeight > el.clientHeight + 1 || (full && (rect.bottom > bounds.bottom + 1 || el.scrollWidth > el.clientWidth + 1 || style.textOverflow === 'ellipsis')) ? [el.textContent] : [];
  }), fullText);
  (soft ? expect.soft(errors) : expect(errors)).toEqual([]);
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

test('token chips remain visible as the viewport grows', async ({ page }) => {
  const tierSizes = [[1280, 720], [1536, 864], [1920, 1080], [2560, 1440], [2956, 1644]];
  let previous: string[][] = [];
  let previousSize = '';
  for (const [width, height] of tierSizes) {
    await page.setViewportSize({ width, height });
    await load(page, fixture());
    await expect(page.locator('.tok')).toHaveCount(12);
    const chips = await page.locator('.tok').evaluateAll(tokens => tokens.map(token => {
      const visible = (el: Element) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility === 'visible';
      };
      return [...token.querySelectorAll('.tok-sub, .tok-kw span, .intent, .burrow-badge')]
        .filter(visible).map(el => `${el.className}:${el.textContent?.trim()}`);
    }));
    const size = `${width}x${height}`;
    for (let i = 0; i < previous.length; i++) {
      expect.soft(chips[i], `token ${i}: chips from ${previousSize} must remain at ${size}`).toEqual(expect.arrayContaining(previous[i]));
    }
    if (width >= 1920) {
      await expect.soft(page.locator('.tok.ally').filter({ has: page.locator('.gear') }).locator('.gear'), `gear at ${size}`).toBeVisible();
    }
    previous = chips;
    previousSize = size;
  }
});

for (const [width, height] of sizes) {
  test(`${width}x${height}: fight, playback, reward and map`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T00:00:00Z'));
    const run = fixture();
    await load(page, run);
    await expect(page.locator('.tok.ally')).toHaveCount(6);
    await expect(page.locator('.tok.foe')).toHaveCount(6);
    await expect(page.locator('.tok.foe .intent').first()).toHaveText(/Strikes/);
    await expect(page.locator('.hand .card')).toHaveCount(5);
    await fightFits(page);
    await page.locator('.hand .card:not(.is-disabled)').first().click();
    await tokenContentsFit(page);
    await expect(page.locator('.tok.ally .burrow-badge')).toBeVisible();
    if (width === 1280 && height === 720) {
      const boardShare = await page.evaluate(() => {
        const board = document.querySelector('.board')!.getBoundingClientRect();
        const header = document.querySelector('.fight-head')!.getBoundingClientRect();
        return board.height / (innerHeight - header.bottom);
      });
      expect(boardShare).toBeGreaterThanOrEqual(0.55);
    }
    const boardBefore = await page.locator('.board-rows').boundingBox();
    const sizesBefore = await page.locator('.fight > *, .board > *').evaluateAll(es => es.map(e => [e.className, e.getBoundingClientRect().height]));
    if (process.env.FIT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FIT_SCREENSHOT_DIR}/full-board-${width}x${height}.png` });
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await page.clock.fastForward(450);
    await expect(page.locator('.playback-caption')).toBeVisible();
    await fightFits(page, true);
    await tokenContentsFit(page);
    await expect(page.locator('.tok.ally .burrow-badge')).toBeVisible();
    const boardAfter = await page.locator('.board-rows').boundingBox();
    const sizesAfter = await page.locator('.fight > *, .board > *').evaluateAll(es => es.map(e => [e.className, e.getBoundingClientRect().height]));
    expect(Math.abs(boardBefore!.height - boardAfter!.height), JSON.stringify({ sizesBefore, sizesAfter })).toBeLessThanOrEqual(1);

    const reward = structuredClone(run);
    reward.fight = null;
    reward.screen = { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 };
    await load(page, reward);
    await expect(page.getByRole('heading', { name: 'Choose one card to add to your deck.' })).toBeVisible();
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

test('Space skip returns focus to End turn on release', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await load(page, fixture());
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await page.keyboard.down('Space');
  await expect(page.getByRole('button', { name: 'End turn' })).not.toBeFocused();
  await page.keyboard.up('Space');
  await expect(page.getByRole('button', { name: 'End turn' })).toBeFocused();
});

test('map signals overflow on each scrollable edge and brings choices into view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await load(page, newRun(21));
  const frame = page.locator('.map-frame');
  const wrap = page.locator('.map-frame-wrap');
  const dimensions = await frame.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth }));
  expect(dimensions.scroll).toBeGreaterThan(dimensions.width);
  await expect(wrap).toHaveClass(/has-right/);
  await expect.poll(() => wrap.evaluate(el => getComputedStyle(el, '::after').opacity)).toBe('1');
  const visible = await frame.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return [...el.querySelectorAll('.map-node.can')].every(node => {
      const rect = node.getBoundingClientRect();
      return rect.left >= bounds.left && rect.right <= bounds.right;
    });
  });
  expect(visible).toBe(true);
  await frame.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  await expect(wrap).toHaveClass(/has-left/);
  await expect(wrap).not.toHaveClass(/has-right/);
  await expect.poll(() => wrap.evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('1');
  await noHorizontalOverflow(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(wrap).not.toHaveClass(/has-left|has-right/);
  await noHorizontalOverflow(page);
});

// Desktop non-fight screens should use the available space without hiding actions or card copy.
const desktopSizes = [[1280, 600], [1440, 900], [1920, 1080], [2560, 1440], [2956, 1644]];
const stops: { name: string; screen: RunState['screen']; action: string }[] = [
  { name: 'map', screen: { type: 'map' }, action: '.map-node.can' },
  { name: 'reward', screen: { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 }, action: '.stop > button' },
  { name: 'rest', screen: { type: 'rest', nodeId: 'c0r0' }, action: '.stop-actions .primary' },
  { name: 'trader', screen: { type: 'trader', nodeId: 'c0r0', stock: [{ defId: 'delve', price: 3, sold: false }, { defId: 'dewfall', price: 3, sold: false }], removed: false }, action: '.stop-actions .primary' },
  { name: 'lost and found', screen: { type: 'lostFound', nodeId: 'c0r0', choices: ['thimbleHelm', 'pinLance', 'dewfall'] }, action: '.stop > button' },
  { name: 'defeat', screen: { type: 'defeat' }, action: '.stop-actions .primary' },
  { name: 'victory', screen: { type: 'victory' }, action: '.stop-actions .primary' },
];

async function desktopFit(page: Page, content: string, copy: string, action: string, width: number) {
  await noHorizontalOverflow(page);
  const metrics = await page.evaluate(({ content, copy, action }) => {
    const box = document.querySelector(content)!.getBoundingClientRect();
    const button = document.querySelector(action)!.getBoundingClientRect();
    return { share: box.width / innerWidth, font: parseFloat(getComputedStyle(document.querySelector(copy)!).fontSize), button: { left: button.left, right: button.right, top: button.top, bottom: button.bottom } };
  }, { content, copy, action });
  if (width >= 1920) expect.soft(metrics.share, 'content width').toBeGreaterThanOrEqual(0.55);
  if (width >= 1920) expect.soft(metrics.font, 'body font').toBeGreaterThanOrEqual(width === 1920 ? 15 : width === 2560 ? 16 : 17);
  expect.soft(metrics.button.top, 'action top').toBeGreaterThanOrEqual(0);
  expect.soft(metrics.button.bottom, 'action bottom').toBeLessThanOrEqual(page.viewportSize()!.height);
  expect.soft(metrics.button.left, 'action left').toBeGreaterThanOrEqual(0);
  expect.soft(metrics.button.right, 'action right').toBeLessThanOrEqual(width);
  if (await page.locator('.offer .card, .overlay-panel .card').count()) await cardTextFits(page, true, true);
}

for (const [width, height] of desktopSizes) {
  test(`desktop ${width}x${height}: title`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await desktopFit(page, '.title', '.title .lede', '.title-actions .primary', width);
  });
  for (const stop of stops) {
    test(`desktop ${width}x${height}: ${stop.name} and deck`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const run = newRun(21);
      run.screen = stop.screen;
      await load(page, run);
      await desktopFit(page, stop.name === 'map' ? '.map-screen' : '.stop', stop.name === 'map' ? '.map-intro p' : '.stop-lede', stop.action, width);
      await page.getByRole('button', { name: /^Deck/ }).click();
      await expect(page.getByRole('dialog', { name: 'Your deck' })).toBeVisible();
      await desktopFit(page, '.overlay-panel', '.overlay-head h2', '.overlay-head button', width);
    });
  }
}
