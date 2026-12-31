import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { chooseNode, nextChoices, type RunState } from '../src/game/run';
import { createAlly } from '../src/game/fight';
import { effectiveDef } from '../src/game/cards';
import type { Layer } from '../src/game/types';
import { card, firstFight, loadRunWithFonts as load } from './support';
import { oldRun } from '../src/game/__tests__/oldMaps';

// v1 is desktop only (docs/decisions.md)
const sizes = [[1280, 720], [1440, 900], [1536, 864], [1920, 1080], [2560, 1440], [2956, 1644], [3440, 1440], [1280, 600]];
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

function fixture(): RunState {
  const run = oldRun(21);
  const fightRun = chooseNode(run, nextChoices(run)[0].id);
  const fight = fightRun.fight!;
  fight.hand = ['tansy', 'fennick', 'pebble', 'pinLance', 'dewfall'].map((id, i) => card(id, `hand-${i}`));
  const placements: [string, Layer, number][] = [['tansy', 'canopy', 0], ['fennick', 'canopy', 1], ['sloe', 'undergrowth', 0], ['hob', 'undergrowth', 1], ['pebble', 'roots', 0], ['wick', 'roots', 1]];
  fight.allies = placements.map(([id, layer, slot], i) => createAlly(`ally-${i}`, card(id, `card-${i}`), layer, slot));
  fight.allies[0].gear = card('pinLance', 'gear');
  fight.allies[4].burrowed = { uid: 'burrowed', card: card('delve', 'burrowed-card') };
  const layers: Layer[] = ['canopy', 'canopy', 'undergrowth', 'undergrowth', 'roots', 'roots'];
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
  const metrics = await page.evaluate((_playing) => {
    const selectors = ['.board-rows', '.den', '.info-line', '.hand', '.end-turn'];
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


for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  test(`ally keywords and home marker fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, fixture());
    await expect(page.locator('.tok.ally .home-attack').first()).toBeVisible();
    if (height > 600) await expect(page.locator('.tok.ally .tok-kw span').first()).toBeVisible();
    await expect(page.locator('.tok.ally .tok-kw .home')).toHaveCount(0);
    await tokenContentsFit(page);
    const errors = await page.locator('.tok.ally:has(.home-attack)').evaluateAll(tokens => tokens.flatMap(token => {
      const marker = token.querySelector('.home-attack')!, attack = token.querySelector('.atk')!;
      const m = marker.getBoundingClientRect(), a = attack.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(marker);
      const textHeight = range.getBoundingClientRect().height;
      const top = document.elementFromPoint((m.left + m.right) / 2, (m.top + m.bottom) / 2);
      return m.left < a.right - 1 || m.left - a.right > 6 || textHeight < 10 || !(top === marker || marker.contains(top)) ? [token.getAttribute('aria-label')] : [];
    }));
    expect(errors).toEqual([]);
  });
}

test('hand cost digits are readable', async ({ page }) => {
  for (const height of [600, 720]) {
    await page.setViewportSize({ width: 1280, height });
    await load(page, fixture());
    const digits = page.locator('.hand .card .acorn text');
    expect(await digits.count()).toBeGreaterThan(0);
    const measurements = await digits.evaluateAll(elements => elements.map(element => {
      const text = element.getBoundingClientRect();
      const badge = element.closest('svg')!.getBoundingClientRect();
      return {
        height: text.height,
        inside: text.left >= badge.left && text.right <= badge.right &&
          text.top >= badge.top && text.bottom <= badge.bottom,
      };
    }));
    for (const measurement of measurements) {
      expect(measurement.height).toBeGreaterThanOrEqual(18);
      expect(measurement.inside).toBe(true);
    }
  }
});

test('fight typography and cards scale with the board', async ({ page }) => {
  let baseline: { token: number; fonts: number[]; card: number } | undefined;
  for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2560, 1440], [2956, 1644]]) {
    await page.setViewportSize({ width, height });
    const run = fixture();
    run.fight!.allies[2].gear = { uid: 'cloak', defId: 'woolCloak', upgraded: false };
    await load(page, run);
    if (height >= 720) await cardTextFits(page, true, true);
    const board = (await page.locator('.board-rows').boundingBox())!.height;
    await page.getByRole('button', { name: /^Sloe,/ }).click();
    expect.soft((await page.locator('.board-rows').boundingBox())!.height, `selection at ${width}x${height}`).toBeCloseTo(board, 0);
    const metrics = await page.evaluate(() => ({
      token: document.querySelector('.tok.foe')!.getBoundingClientRect().width,
      fonts: ['.tok.foe .tok-name', '.tok.foe .intent', '.tok.foe .tok-stats > span', '.tok.ally .tok-name', '.tok.ally .tok-kw span'].map(s => parseFloat(getComputedStyle(document.querySelector(s)!).fontSize)),
      card: document.querySelector('.hand .card')!.getBoundingClientRect().height,
    }));
    if (width === 1920) {
      baseline = metrics;
      for (const font of metrics.fonts) expect.soft(font, 'token font at 1920').toBeGreaterThanOrEqual(11);
    } else if (width > 1920 && baseline) {
      for (let i = 0; i < metrics.fonts.length; i++) {
        expect.soft(metrics.fonts[i] / baseline.fonts[i], `token font ${i} at ${width}`).toBeGreaterThanOrEqual(metrics.token / baseline.token - 0.05);
      }
      expect.soft(metrics.card, `hand card at ${width}`).toBeGreaterThan(baseline.card);
    }
  }
});

test('1280x600: detail actions stay visible while reading and hand text is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const run = fixture();
  run.fight!.allies[2].gear = { uid: 'cloak', defId: 'woolCloak', upgraded: false };
  await load(page, run);
  const card = page.locator('.hand .card:not(.is-disabled)').first();
  const text = effectiveDef(run.fight!.hand[0]).text;
  expect(await card.getAttribute('title')).toContain(text);
  await card.click();
  await expect(page.locator('.info-line')).toContainText(text);
  await page.getByRole('button', { name: /^Sloe,/ }).click();
  const detail = page.locator('.info-line');
  await expect(detail.getByRole('button', { name: /Scurry to/ }).first()).toBeVisible();
  const scrolled = await detail.locator('.detail-copy').evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
  expect(scrolled).toBeGreaterThan(0);
  const clipped = await detail.evaluate(el => {
    const box = el.getBoundingClientRect();
    return [...el.querySelectorAll('button')].filter(button => {
      const r = button.getBoundingClientRect();
      return r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.right > box.right + 1 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth;
    }).map(button => button.textContent);
  });
  expect(clipped).toEqual([]);
});

test('token chips remain visible as the viewport grows', async ({ page }) => {
  const tierSizes = [[1280, 720], [1536, 864], [1920, 1080], [2560, 1440], [2956, 1644]];
  let previous: string[][] = [];
  let previousSize = '';
  for (const [width, height] of tierSizes) {
    await page.setViewportSize({ width, height });
    await load(page, fixture());
    await expect(page.locator('.tok')).toHaveCount(12);
    if (width === 1280 && height === 720 && process.env.PLUS_LABELS_SCREENSHOT) await page.screenshot({ path: process.env.PLUS_LABELS_SCREENSHOT });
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
      await expect.soft(page.locator('.tok.ally .tok-gear').first(), `named gear at ${size}`).toHaveText('Pin Lance');
      await expect.soft(page.locator('.tok.ally .tok-gear').first()).toBeVisible();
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
    const cardClipping = await page.locator('.hand').evaluate(hand => {
      const bounds = hand.getBoundingClientRect();
      return [...hand.querySelectorAll('.card')].flatMap(card => {
        const rect = card.getBoundingClientRect();
        const tag = card.querySelector('.name small')!.getBoundingClientRect();
        const inner = card.querySelector('.inner')!.getBoundingClientRect();
        return rect.left < bounds.left - 1 || rect.right > bounds.right + 1 || tag.right > inner.right + 1 ? [card.textContent] : [];
      });
    });
    expect.soft(cardClipping).toEqual([]);
    const clippedBadges = await page.locator('.hand .card .name small').evaluateAll(badges => badges.flatMap(b => {
      const rect = b.getBoundingClientRect();
      const card = b.closest('.card')!.getBoundingClientRect();
      const inner = b.closest('.inner')!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(b);
      const text = range.getBoundingClientRect();
      const clipped = b.scrollWidth > b.clientWidth + 1 || rect.left < card.left - 1 || rect.right > card.right + 1 || rect.top < card.top - 1 || rect.bottom > card.bottom + 1 || rect.right > inner.right + 1 || (getComputedStyle(b).fontSize !== '0px' && (text.left < inner.left - 1 || text.right > inner.right + 1));
      return clipped ? [b.textContent] : [];
    }));
    expect.soft(clippedBadges, 'hand badges').toEqual([]);
    if (width === 2560 || width === 2956) {
      const artHeights = await page.locator('.hand .card .art').evaluateAll(arts => arts.map(a => a.getBoundingClientRect().height));
      for (const artHeight of artHeights) expect.soft(artHeight, 'hand art height').toBeGreaterThanOrEqual(60);
    }
    await page.locator('.tok.ally').first().click();
    await fightFits(page);
    await fightFits(page);
    // The expanded log must not obscure the board, den, hand, or turn controls.
    await expect(page.locator('.log')).toHaveAttribute('open', '');
    const logOverlaps = await page.evaluate(() => {
      const log = document.querySelector('.log')!.getBoundingClientRect();
      return ['.board', '.den', '.hand', '.piles', '.phone-turn-bar'].filter(selector => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return log.left < rect.right && log.right > rect.left && log.top < rect.bottom && log.bottom > rect.top;
      });
    });
    expect(logOverlaps).toEqual([]);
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
    await expect(page.getByRole('button', { name: 'Fast-forward' })).toBeVisible();
    await page.clock.fastForward(450);
    await expect(page.locator('.turn-phase')).toBeVisible();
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
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await load(page, fixture());
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.getByRole('button', { name: 'Fast-forward' })).toBeVisible();
  await page.keyboard.down('Space');
  await expect(page.getByRole('button', { name: 'End turn' })).not.toBeFocused();
  await page.keyboard.up('Space');
  await expect(page.getByRole('button', { name: 'End turn' })).toBeFocused();
});

// Desktop non-fight screens should use the available space without hiding actions or card copy.
const desktopSizes = [[1280, 600], [1440, 900], [1920, 1080], [2560, 1440], [2956, 1644]];
const stops: { name: string; screen: RunState['screen']; action: string }[] = [
  { name: 'map', screen: { type: 'map' }, action: '.map-node.can' },
  { name: 'reward', screen: { type: 'reward', nodeId: 'c0r0', choices: ['delve', 'thimbleHelm', 'dewfall'], hazelnuts: 6 }, action: '.stop > button' },
  { name: 'rest', screen: { type: 'rest', nodeId: 'c0r0' }, action: '.stop-actions .primary' },
  { name: 'trader', screen: { type: 'trader', nodeId: 'c0r0', stock: [{ kind: 'card', defId: 'delve', price: 3, sold: false }, { kind: 'card', defId: 'dewfall', price: 3, sold: false }], removed: false }, action: '.stop-actions .primary' },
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
    await expect(page.locator('.title .eyebrow')).toHaveText(`A woodland roguelike deckbuilder · Version ${version}`);
    await desktopFit(page, '.title', '.title .lede', '.title-actions .primary', width);
  });
  for (const stop of stops) {
    test(`desktop ${width}x${height}: ${stop.name} and deck`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const run: RunState = oldRun(21);
      run.screen = stop.screen;
      await load(page, run);
      await desktopFit(page, stop.name === 'map' ? '.map-screen' : '.stop', stop.name === 'map' ? '.map-intro p' : '.stop-lede', stop.action, width);
      if (width >= 2560) {
        if (stop.name !== 'map') {
          const metrics = await page.locator('.stop').evaluate(el => ({
            height: el.lastElementChild!.getBoundingClientRect().bottom - el.firstElementChild!.getBoundingClientRect().top,
            headingTop: el.querySelector('h2')!.getBoundingClientRect().top,
            headingFont: parseFloat(getComputedStyle(el.querySelector('h2')!).fontSize),
            bodyFont: parseFloat(getComputedStyle(el.querySelector('.stop-lede')!).fontSize),
            buttonHeight: el.querySelector('button')!.getBoundingClientRect().height,
            width: el.getBoundingClientRect().width,
          }));
          if (['reward', 'trader', 'lost and found'].includes(stop.name)) {
            expect.soft(metrics.height / height, 'content height').toBeGreaterThanOrEqual(0.6);
          } else {
            expect.soft(metrics.headingFont, 'heading font').toBeGreaterThanOrEqual(64);
            expect.soft(metrics.bodyFont, 'body font').toBeGreaterThanOrEqual(22);
            expect.soft(metrics.buttonHeight, 'button height').toBeGreaterThanOrEqual(56);
            expect.soft(metrics.width / width, 'content width').toBeGreaterThanOrEqual(0.55);
          }
          expect.soft(metrics.headingTop / height, 'heading top').toBeLessThanOrEqual(0.25);
        } else if (width === 2956) {
          const map = await page.locator('.map-ground').evaluate(el => {
            const rect = el.getBoundingClientRect();
            return { width: rect.width, ratio: rect.width / rect.height, intrinsicRatio: Number(el.getAttribute('width')) / Number(el.getAttribute('height')) };
          });
          expect.soft(map.width / width, 'map width').toBeGreaterThanOrEqual(0.85);
          expect.soft(map.ratio, 'map proportions').toBeCloseTo(map.intrinsicRatio, 1);
        }
        const headerSize = await page.locator('.run-bar .stat-pill').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize));
        expect(headerSize).toBeGreaterThanOrEqual(width === 2560 ? 19 : 22);
      }
      if (stop.name === 'trader') {
        const overlaps = await page.locator('.card-note').evaluateAll(notes => notes.filter(note => {
          const tag = note.getBoundingClientRect();
          const card = note.closest('.card')!.getBoundingClientRect();
          return tag.top < card.bottom - 1;
        }).map(note => note.textContent));
        expect(overlaps).toEqual([]);
      }
      if (process.env.FIT_SCREENSHOT_DIR && ['reward', 'rest', 'defeat', 'map'].includes(stop.name)) await page.screenshot({ path: `${process.env.FIT_SCREENSHOT_DIR}/${stop.name}-${width}x${height}.png` });
      await page.getByRole('button', { name: /^Deck/ }).click();
      await expect(page.getByRole('dialog', { name: 'Your deck' })).toBeVisible();
      await desktopFit(page, '.overlay-panel', '.overlay-head h2', '.overlay-head button', width);
    });
  }
}

// Route map (#52): a fork with mixed times and an open night stop fits, with every open stop marked.
// Map frame (.map-svg) box on develop at a695ea2, so the key redesign cannot move or resize the art.
const mapOnDevelop: Record<string, { x: number; y: number; width: number; height: number }> = {
  '1280x600': { x: 38.40625, y: 141.859375, width: 1078.125, height: 345 },
  '1280x720': { x: 38.40625, y: 194.34375, width: 1203.1875, height: 385.015625 },
  '1920x1080': { x: 57.59375, y: 244.125, width: 1804.796875, height: 577.53125 },
  '2956x1644': { x: 178, y: 330.125, width: 2600, height: 832 },
};
for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  test(`${width}x${height}: route map stops and legend fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const run = oldRun(21);
    const times: Record<string, RunState['map'][number]['time']> = { c1r0: 'night', c1r1: 'dawn', c2r0: 'day', c2r1: 'dusk', c3r0: 'dawn', c3r1: 'dusk' };
    for (const node of run.map) node.time = times[node.id] ?? node.time;
    run.map.find(node => node.id === 'c2r1')!.kind = 'rest';
    run.path = ['c0r0'];
    run.screen = { type: 'map' };
    await load(page, run);
    await expect(page.locator('.map-node')).toHaveCount(run.map.length);
    await noHorizontalOverflow(page);
    const result = await page.evaluate(() => {
      const inView = (r: DOMRect) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const nodes = [...document.querySelectorAll<SVGGElement>('.map-node')];
      const frame = document.querySelector('.map-svg')!.getBoundingClientRect();
      const legend = document.querySelector('.map-key')!.getBoundingClientRect();
      const svg = document.querySelector('.map-svg')!.getBoundingClientRect();
      const clipped = [...document.querySelectorAll<HTMLElement>('.map-key, .map-key *')].filter(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline').map(el => el.className || el.tagName);
      const keyBoxes = [...document.querySelectorAll('.map-key li, .map-key h4, .map-key-note')].map(el => el.getBoundingClientRect()).filter(r => r.width > 0);
      const cols = [...document.querySelectorAll('.map-key-stops, .map-key-side')].map(el => el.getBoundingClientRect());
      const groups = [...document.querySelectorAll('.map-key-side .map-key-group')].map(el => el.getBoundingClientRect());
      const parts = nodes.flatMap(n => [...n.querySelectorAll('.node-disc, .node-label, .node-time, .avail-ring')].map(el => ({ id: n.dataset.node, el: el.getAttribute('class'), r: el.getBoundingClientRect() })));
      return {
        outside: parts.filter(p => !inView(p.r) || p.r.left < frame.left || p.r.right > frame.right || p.r.top < frame.top || p.r.bottom > frame.bottom).map(p => `${p.id} ${p.el}`),
        overlaps: parts.flatMap((a, i) => parts.slice(i + 1).filter(b => b.id !== a.id && overlap(a.r, b.r)).map(b => `${a.id} ${a.el} / ${b.id} ${b.el}`)),
        legendInView: inView(legend) && legend.top >= frame.bottom,
        keyContentInside: keyBoxes.every(r => r.left >= legend.left - 1 && r.right <= legend.right + 1 && r.top >= legend.top - 1 && r.bottom <= legend.bottom + 1),
        clipped,
        twoColumns: cols.length === 2 && cols[1].left >= cols[0].right - 1 && Math.abs(cols[0].top - cols[1].top) < 2,
        stacked: cols.length === 2 && cols[1].top >= cols[0].bottom - 1,
        groupsSeparate: groups.length === 2 && groups[1].top >= groups[0].bottom - 1,
        threeAcross: (() => { const g = [...document.querySelectorAll('.map-key-group')].map(el => el.getBoundingClientRect()); return g.length === 3 && g.every((r, i) => i === 0 || (r.left >= g[i - 1].right - 1 && Math.abs(r.top - g[0].top) < 2)); })(),
        svg: { x: svg.x, y: svg.y, width: svg.width, height: svg.height },
        title: document.querySelector('.map-key-title')?.textContent,
        headings: [...document.querySelectorAll('.map-key h4')].map(h => h.textContent),
        open: nodes.filter(n => n.classList.contains('can')).map(n => ({ id: n.dataset.node, ring: !!n.querySelector('.avail-ring'), cursor: getComputedStyle(n).cursor })),
      };
    });
    expect(result.outside).toEqual([]);
    expect(result.overlaps).toEqual([]);
    expect(result.legendInView).toBe(true);
    expect(result.keyContentInside).toBe(true);
    expect(result.clipped).toEqual([]);
    expect(result.title).toBe('Map key');
    expect(result.headings).toEqual(['Stops', 'Time of day', 'Route status']);
    if (width >= 1800) {
      // Wide screens: three even key columns in one band.
      expect(result.threeAcross).toBe(true);
    } else {
      expect(result.groupsSeparate).toBe(true);
      expect(result.twoColumns).toBe(true);
    }
    const expected = mapOnDevelop[`${width}x${height}`];
    for (const k of ['y', 'width', 'height'] as const) expect(result.svg[k], `map ${k}`).toBeCloseTo(expected[k], 0);
    // The map is centred: its left and right margins match (no one-sided gutter).
    expect(Math.abs(result.svg.x - (width - result.svg.x - result.svg.width)), `map x ${result.svg.x}`).toBeLessThanOrEqual(2);
    expect(result.open).toEqual([{ id: 'c1r0', ring: true, cursor: 'pointer' }, { id: 'c1r1', ring: true, cursor: 'pointer' }]);
    await expect(page.locator('.map-node[data-node="c1r0"]')).toHaveClass(/\bt-night\b/);
    if (process.env.FIT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FIT_SCREENSHOT_DIR}/route-map-${width}x${height}.png` });
  });
}

for (const [width, height] of [[1280, 720], [1920, 1080]]) {
  test(`${width}x${height}: combat log follows playback and the latest event`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T00:00:00Z'));
    const run = fixture();
    run.fight!.log = Array.from({ length: 20 }, (_, i) => `Earlier combat event ${i + 1}.`);
    await load(page, run);
    await page.getByRole('button', { name: 'End turn' }).click();
    await page.clock.fastForward(450);
    const visible = async (selector: string) => page.locator(selector).evaluate(el => {
      const box = el.getBoundingClientRect(), area = el.closest('ol')!.getBoundingClientRect();
      return box.top >= area.top - 1 && box.bottom <= area.bottom + 1 && box.top >= 0 && box.bottom <= innerHeight + 1;
    });
    await expect(page.locator('.log .current-event')).toHaveCount(1);
    await expect.poll(() => visible('.log .current-event')).toBe(true);
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect.poll(() => visible('.log li:last-child')).toBe(true);
  });
}

for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]]) {
  test(`${width}x${height}: ally details and action buttons fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const run = fixture();
    run.fight!.allies[2].gear = { uid: 'cloak', defId: 'woolCloak', upgraded: false };
    await load(page, run);
    for (const name of ['Tansy', 'Sloe']) {
      await page.getByRole('button', { name: new RegExp(`^${name},`) }).click();
      const detail = page.locator('.info-line');
      await expect(detail.getByRole('button', { name: /Scurry to/ }).first()).toBeVisible();
      const metrics = await detail.evaluate(el => {
        const panel = el.getBoundingClientRect();
        return {
          scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
          clippedButtons: [...el.querySelectorAll('button')].filter(button => {
            const b = button.getBoundingClientRect();
            return b.top < panel.top - 1 || b.bottom > panel.bottom + 1 || b.left < panel.left - 1 || b.right > panel.right + 1 || b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth;
          }).map(b => b.textContent),
        };
      });
      expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
      expect(metrics.clippedButtons).toEqual([]);
      await fightFits(page);
    }
  });
}

for (const [width, height] of [[1280, 600], [1440, 900], [1920, 1080], [2956, 1644]]) {
  test(`${width}x${height}: help controls fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, fixture());
    const help = page.getByRole('button', { name: 'Help', exact: true });
    await expect(help).toBeVisible();
    const a = (await help.boundingBox())!;
    const b = (await page.getByRole('button', { name: 'End turn' }).boundingBox())!;
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.y).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width).toBeLessThanOrEqual(width);
    expect(a.y + a.height).toBeLessThanOrEqual(height);
    expect(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height).toBe(true);
    await help.click();
    const dialog = page.getByRole('dialog', { name: 'Help' });
    await expect(dialog).toBeVisible();
    if (width === 1280 && height === 600) {
      const panelBounds = (await dialog.locator('.help-panel').boundingBox())!;
      const fixedItems = [dialog.getByRole('button', { name: 'Close' }), dialog.getByLabel('Turn hint')];
      for (const item of fixedItems) {
        const rect = (await item.boundingBox())!;
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width);
        expect(rect.y + rect.height).toBeLessThanOrEqual(height);
        expect(rect.y).toBeGreaterThanOrEqual(panelBounds.y);
        expect(rect.y + rect.height).toBeLessThanOrEqual(panelBounds.y + panelBounds.height);
      }
      await dialog.locator('.help-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
      for (const item of fixedItems) {
        const rect = (await item.boundingBox())!;
        expect(rect.y).toBeGreaterThanOrEqual(panelBounds.y);
        expect(rect.y + rect.height).toBeLessThanOrEqual(panelBounds.y + panelBounds.height);
      }
      await dialog.locator('.help-scroll').evaluate(el => { el.scrollTop = 0; });
      if (process.env.HELP_SCREENSHOT) await page.screenshot({ path: process.env.HELP_SCREENSHOT });
    }
    const box = (await dialog.locator('.help-panel').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
}

// A flex item can fit inside the den while its text paints over the next item.
// Measure each line, including wrapped explanations, before scrolling or focusing.
async function expectDenFits(page: Page) {
  const errors = await page.locator('.den').evaluate(den => {
    const bounds = den.getBoundingClientRect();
    const parts: { selector: string; rect: DOMRect }[] = [];
    const issues: string[] = [];
    for (const selector of ['.den-line b', '.den-hp', '.threat', '.health-carry', '#keeper-explanation', '.keeper-help .btn']) {
      const el = den.querySelector(selector);
      if (!el) {
        if (selector !== '.health-carry') issues.push('missing ' + selector);
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(el);
      if (!range.getBoundingClientRect().width) issues.push('empty ' + selector);
      for (const rect of range.getClientRects()) {
        if (!rect.width) continue;
        parts.push({ selector, rect });
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (!el.contains(hit)) issues.push('covered ' + selector);
      }
    }
    for (const selector of ['.hpbar', '.den-portrait', '.keeper-help .btn']) {
      parts.push({ selector, rect: den.querySelector(selector)!.getBoundingClientRect() });
    }
    parts.forEach(({ selector, rect: a }, i) => {
      if (a.left < bounds.left - 1 || a.right > bounds.right + 1 || a.top < bounds.top - 1 || a.bottom > bounds.bottom + 1) {
        issues.push('outside den ' + selector);
      }
      for (const { selector: other, rect: b } of parts.slice(i + 1)) {
        if (selector !== other && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
          issues.push(selector + ' overlaps ' + other);
        }
      }
    });
    return issues;
  });
  expect(errors).toEqual([]);
}

test('den text stays separate from Hedge-keeper as available space and ability state change', async ({ page }) => {
  const run = firstFight(21);
  await load(page, run);
  const keeper = page.getByRole('button', { name: /Hedge-keeper/ });
  await expect(keeper).toBeDisabled();
  await expect(page.locator('.threat')).toHaveText('−4 incoming');
  for (const [width, height, root] of [[1100, 610, 16], [960, 540, 20], [1152, 648, 20], [1280, 600, 20], [1280, 720, 20]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(size => { document.documentElement.style.fontSize = size + 'px'; }, root);
    await test.step(`${width}x${height} at ${root}px`, () => expectDenFits(page));
  }
  const board = await page.locator('.board-rows').boundingBox();
  const creature = run.fight!.hand.find(c => effectiveDef(c).kind === 'creature')!;
  await page.locator('.hand .card').filter({ hasText: effectiveDef(creature).name }).first().click();
  await page.locator('.slot.is-open').first().click();
  await expect(keeper).toBeEnabled();
  await expectDenFits(page);
  expect(await page.locator('.board-rows').boundingBox()).toEqual(board);
  await keeper.click();
  await page.locator('.tok.ally').click();
  await expect(keeper).toHaveText('Hedge-keeper used');
  expect(await page.locator('.board-rows').boundingBox()).toEqual(board);
  await expectDenFits(page);

  run.burdock.health = run.fight!.burdock.health = 3;
  await load(page, run);
  await page.addStyleTag({ content: 'html { font-size: 20px; }' });
  await expect(page.locator('.threat')).toHaveText('−3 lethal');
  await expect(page.locator('.health-carry')).toBeVisible();
  await expectDenFits(page);
});

for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080]]) {
  test(`health carry and projection fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const run = fixture();
    await load(page, run);
    await expect(page.locator('.health-carry')).toHaveCount(0);
    run.fightsWon = 1;
    const secondNode = run.map.find(node => node.col === 1)!;
    run.path = [run.map.find(node => node.col === 0)!.id, secondNode.id];
    run.screen = { type: 'fight', nodeId: secondNode.id };
    run.fight!.encounterId = secondNode.encounterId!;
    run.burdock.health = 19;
    run.fight!.burdock.health = 19;
    run.fight!.allies = [];
    await load(page, run);
    await expect(page.locator('.health-carry')).toBeVisible();
    await expect(page.locator('.hp-ghost')).toBeVisible();
    if (width === 1280 && height === 720) expect((await page.locator('.board-rows').boundingBox())!.height).toBeGreaterThanOrEqual(336); // develop: 296px
    const errors = await page.locator('.den').evaluate(den => {
      const bounds = den.getBoundingClientRect();
      return [...den.querySelectorAll('.den-line, .hpbar, .health-carry, .keeper-help')].filter(el => {
        const r = el.getBoundingClientRect();
        return r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1 || el.scrollWidth > el.clientWidth + 1;
      }).map(el => el.className);
    });
    expect(errors).toEqual([]);
    const overlap = await page.locator('.den').evaluate(den => {
      const elements = [...den.querySelectorAll('.den-body, .keeper-help, .den-portrait')];
      return elements.some((el, i) => elements.slice(i + 1).some(other => {
        const a = el.getBoundingClientRect(), b = other.getBoundingClientRect();
        return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      }));
    });
    expect(overlap).toBe(false);
    if (process.env.FIT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FIT_SCREENSHOT_DIR}/den-${width}x${height}.png` });
    if (width === 1280 && height === 720) {
      const firstTurn = await page.locator('.board-rows').boundingBox();
      run.fight!.turn = 2;
      await load(page, run);
      await expect(page.locator('.health-carry')).toHaveCount(0);
      const secondTurn = await page.locator('.board-rows').boundingBox();
      expect(secondTurn!.y).toBe(firstTurn!.y);
      expect(secondTurn!.height).toBe(firstTurn!.height);
    }
  });
}

for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  test(`${width}x${height}: populated mini cards and pinned preview fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, fixture());
    await expect(page.locator('.tok')).toHaveCount(12);
    if (width === 1280 && height === 720 && process.env.PLUS_LABELS_SCREENSHOT) await page.screenshot({ path: process.env.PLUS_LABELS_SCREENSHOT });
    await tokenContentsFit(page);
    const errors = await page.locator('.tok').evaluateAll(tokens => tokens.flatMap(token => {
      const slot = token.closest('.inspect-slot')!.getBoundingClientRect();
      return ['.tok-name', '.tok-stats > .atk', '.tok-stats > .hp'].flatMap(selector => {
        const el = token.querySelector(selector) as HTMLElement | null;
        if (!el) return [selector + ' missing'];
        const r = el.getBoundingClientRect();
        return !el.textContent?.trim() || r.width <= 0 || r.height <= 0 || r.left < slot.left - 1 || r.right > slot.right + 1 || r.top < slot.top - 1 || r.bottom > slot.bottom + 1 || el.scrollWidth > el.clientWidth + 1 ? [selector + ' outside or clipped'] : [];
      });
    }));
    expect(errors).toEqual([]);
    const pinOverlaps = await page.locator('.inspect-slot').evaluateAll(slots => slots.flatMap(slot => {
      const pin = slot.querySelector('.inspect-pin')!.getBoundingClientRect();
      return [...slot.querySelectorAll('.tok-name, .tok-stats > .atk, .tok-stats > .hp')].flatMap(el => {
        const r = el.getBoundingClientRect();
        return pin.left < r.right && pin.right > r.left && pin.top < r.bottom && pin.bottom > r.top ? [el.className] : [];
      });
    }));
    expect(pinOverlaps).toEqual([]);
    const clippedChips = await page.locator('.tok .tok-kw span, .tok .tok-more').evaluateAll(chips => chips.flatMap(chip => {
      const el = chip as HTMLElement;
      const bounds = el.getBoundingClientRect();
      return bounds.width > 0 && bounds.height > 0 && getComputedStyle(el).visibility === 'visible' && el.scrollWidth > el.clientWidth + 1
        ? [`${el.textContent}: ${el.scrollWidth} > ${el.clientWidth}`] : [];
    }));
    expect(clippedChips).toEqual([]);
    for (const selector of ['.board-rows', '.hand', '.end-turn']) {
      await expect(page.locator(selector)).toBeVisible();
      const box = (await page.locator(selector).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    }
    await expect(page.locator('.end-turn')).toBeEnabled();
    await expect(page.locator('.hand .card:not(.is-disabled)').first()).toBeEnabled();
    const pin = page.getByRole('button', { name: 'Inspect Tansy' });
    await pin.click();
    const panel = page.getByRole('region', { name: 'Unit preview' });
    await expect(panel).toBeVisible();
    const p = (await panel.boundingBox())!, u = (await pin.locator('..').boundingBox())!;
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x + p.width).toBeLessThanOrEqual(width + 1);
    expect(p.y + p.height).toBeLessThanOrEqual(height + 1);
    expect(p.x >= u.x + u.width || p.x + p.width <= u.x || p.y >= u.y + u.height || p.y + p.height <= u.y).toBe(true);
    await panel.getByRole('button', { name: 'Close' }).click();
  });
}

test('a hover preview does not intercept another token click', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await load(page, fixture());
  await page.getByRole('button', { name: /^Tansy,/ }).hover();
  await expect(page.getByRole('region', { name: 'Unit preview' })).toBeVisible();
  const foe = page.getByRole('button', { name: /^Bindweed,/ }).first();
  await foe.click();
  await expect(foe).toHaveClass(/is-selected/);
});

for (const key of ['Enter', 'Space']) {
  test(`${key} pins inspect without changing the selected card, Escape closes`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await load(page, fixture());
    const card = page.locator('.hand .card:not(.is-disabled)').first();
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    const token = page.getByRole('button', { name: /^Tansy,/ });
    const originalClass = await token.getAttribute('class');
    const pin = page.getByRole('button', { name: 'Inspect Tansy' });
    await pin.focus();
    await page.keyboard.press(key);
    await expect(page.locator('.card-inspect.is-pinned')).toBeVisible();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(token).toHaveAttribute('class', originalClass!);
    await page.keyboard.press('Escape');
    await expect(page.locator('.card-inspect.is-pinned')).toHaveCount(0);
    await expect(card).toHaveAttribute('aria-pressed', 'true');
  });
}

for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  test(`named gear ribbons fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const run = fixture();
    run.fight!.allies[1].layer = 'undergrowth';
    run.fight!.allies[1].slot = 2;
    run.fight!.allies[1].gear = { uid: 'gear-f', defId: 'pinLance', upgraded: false };
    run.fight!.allies[3].gear = { uid: 'gear-h', defId: 'thimbleHelm', upgraded: false };
    await load(page, run);
    for (const name of ['Fennick', 'Hob']) {
      const slot = page.getByRole('button', { name: new RegExp(`^${name},`) }).locator('..');
      const label = slot.locator('.tok-gear');
      await expect(label).toBeVisible();
      await expect(label).toHaveText(name === 'Fennick' ? 'Pin Lance' : 'Thimble Helm');
      const errors = await slot.evaluate(slot => {
        const gear = slot.querySelector('.tok-gear') as HTMLElement;
        const helmet = gear.getBoundingClientRect();
        const token = slot.querySelector('.tok')!.getBoundingClientRect();
        const clippedGear = gear.scrollWidth > gear.clientWidth + 1 || gear.scrollHeight > gear.clientHeight + 1 || helmet.left < token.left - 1 || helmet.right > token.right + 1 || helmet.top < token.top - 1 || helmet.bottom > token.bottom + 1;
        const items = [...slot.querySelectorAll('.tok-name, .tok-kw span, .atk, .hp, .home-attack, .inspect-pin')];
        const intersects = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const marker = slot.querySelector('.home-attack')!, attack = slot.querySelector('.atk')!;
        const m = marker.getBoundingClientRect(), a = attack.getBoundingClientRect();
        const obstacles = [...slot.querySelectorAll('.tok-name, .hp, .inspect-pin')];
        const portrait = slot.querySelector('.tok-art')!.getBoundingClientRect();
        return { clippedGear, helmet: items.filter(el => intersects(helmet, el.getBoundingClientRect())).map(el => el.className), gap: m.left - a.right, font: [getComputedStyle(marker).fontSize, getComputedStyle(attack).fontSize], obstacles: [...obstacles.filter(el => intersects(m, el.getBoundingClientRect())).map(el => el.className), ...(intersects(m, portrait) ? ['portrait'] : [])] };
      });
      expect(errors.clippedGear).toBe(false);
      expect(errors.helmet).toEqual([]);
      expect(errors.obstacles).toEqual([]);
      expect(errors.gap).toBeGreaterThanOrEqual(-1);
      expect(errors.gap).toBeLessThanOrEqual(6);
      expect(parseFloat(errors.font[0])).toBeLessThanOrEqual(parseFloat(errors.font[1]));
    }
  });
}

for (const height of [600, 720]) {
  test(`equipped ally content clears inspect at 1280x${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height }); await load(page, fixture());
    const slot = page.getByRole('button', { name: /^Tansy,/ }).locator('..');
    const errors = await slot.evaluate(slot => {
      const pin = slot.querySelector('.inspect-pin')!.getBoundingClientRect();
      return [...slot.querySelectorAll('.tok-name, .tok-kw span, .gear-icon, .atk, .hp, .home-attack')].flatMap(node => {
        const el = node as HTMLElement, r = el.getBoundingClientRect();
        if (!r.width || !r.height) return [];
        return el.scrollWidth > el.clientWidth + 1 || (r.left < pin.right && r.right > pin.left && r.top < pin.bottom && r.bottom > pin.top) ? [el.className] : [];
      });
    });
    expect(errors).toEqual([]);
  });
}

for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  test(`snatched badge fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const run = fixture();
    run.fight!.allies[0].gear = null;
    run.fight!.lastTurnEvents = [{ kind: 'snatch', source: 'gone', target: 'ally-0', text: 'Glint snatches the Pin lance.' }];
    await load(page, run);
    const slot = page.getByRole('button', { name: /^Tansy,/ }).locator('..');
    const badge = slot.locator('.snatch-cue');
    await expect(badge).toHaveText(/Snatched → deck/);
    const errors = await slot.evaluate(slot => {
      const badge = slot.querySelector('.snatch-cue') as HTMLElement;
      const token = slot.querySelector('.tok')!;
      const b = badge.getBoundingClientRect(), t = token.getBoundingClientRect();
      const overlap = [...slot.querySelectorAll('.atk, .hp, .home-attack, .tok-kw span, .tok-more, .inspect-pin')].some(el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1;
      });
      return overlap || b.left < t.left - 1 || b.right > t.right + 1 || b.top < t.top - 1 || b.bottom > t.bottom + 1 || badge.scrollWidth > badge.clientWidth + 1;
    });
    expect(errors).toBe(false);
  });
}

// Card names, short (Sedge) and long (Bottlecap Buckler), stay whole on trader and reward cards, at every desktop size.
for (const [width, height] of desktopSizes) {
  test(`desktop ${width}x${height}: long card names fit on trader and reward cards`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const trader: RunState = oldRun(21);
    trader.screen = { type: 'trader', nodeId: 'c0r0', stock: [{ kind: 'card', defId: 'thistledown', price: 3, sold: false }, { kind: 'card', defId: 'delve', price: 3, sold: false }, { kind: 'card', defId: 'bottlecapBuckler', price: 3, sold: false }], removed: false };
    await load(page, trader);
    await expect(page.locator('.offer .card .name').first()).toBeVisible();
    // The name and its layer badge each stay inside the card and inside their own row.
    const cardNames = (scope: string) => page.locator(`${scope} .card .name`).evaluateAll(rows => rows.flatMap(row => {
      const card = row.closest('.card')!.getBoundingClientRect();
      const name = row.querySelector(':scope > span:first-child')!;
      const badge = row.querySelector(':scope > small')!;
      const inside = (el: Element) => { const r = el.getBoundingClientRect(); return r.left >= card.left && r.right <= card.right - 1 && r.top >= card.top && r.bottom <= card.bottom; };
      const whole = (el: Element) => el.scrollWidth <= el.clientWidth + 1;
      const fits = whole(name) && whole(badge) && inside(name) && inside(badge);
      return fits ? [] : [`${name.textContent} / ${badge.textContent}: ${name.scrollWidth}>${name.clientWidth}, ${badge.scrollWidth}>${badge.clientWidth}`];
    }));
    expect(await cardNames('.offer'), 'trader stock').toEqual([]);
    expect(await page.locator('.offer .card .name', { hasText: 'Sedge' }).count()).toBe(1);

    const reward = oldRun(21);
    reward.screen = { type: 'reward', nodeId: 'c0r0', choices: ['thistledown', 'delve', 'dewfall'], hazelnuts: 6 };
    await load(page, reward);
    expect(await cardNames('.offer'), 'reward choices').toEqual([]);
  });
}
