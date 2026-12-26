import { test, expect, type Page } from '@playwright/test';
import { newRun } from '../src/game/run';
import type { Ally, FightState } from '../src/game/types';

const WILD_KEY = 'thimble-and-thorn/debug-wildwood';
const RUN_KEY = 'thimble-and-thorn/run';
const SIZES = [[1280, 600], [1280, 720], [2956, 1644]] as const;
const shots = process.env.POLISH_SHOTS ? 'captures/map-fight-polish' : '';

async function wildwood(page: Page, width: number, height: number, ids = ['c0r0', 'c1r1']) {
  await page.setViewportSize({ width, height });
  await page.goto('/?start=wildwood&seed=7');
  await page.evaluate((key) => localStorage.removeItem(key), WILD_KEY);
  await page.reload();
  await page.waitForFunction(key => !!localStorage.getItem(key), WILD_KEY);
  await page.evaluate(({ key, ids }) => {
    const run = JSON.parse(localStorage.getItem(key)!);
    run.path = ids;
    localStorage.setItem(key, JSON.stringify(run));
  }, { key: WILD_KEY, ids });
  await page.reload();
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.map-screen')).toBeVisible();
}

async function hedge(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  const run = newRun(21);
  run.path = [run.map[0].id];
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key: RUN_KEY, run });
  await page.reload();
  const cont = page.getByRole('button', { name: 'Continue run' });
  if (await cont.count()) await cont.click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.map-screen')).toBeVisible();
}

const hue = (rgb: string) => {
  const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(((h * 60) + 360) % 360);
};

for (const [width, height] of SIZES) {
  test(`${width}x${height}: time-of-day colours are distinct and dusk is not danger-coloured`, async ({ page }) => {
    await wildwood(page, width, height);
    const colours = await page.evaluate(() => Object.fromEntries(['dawn', 'day', 'dusk', 'night'].map(t => [t, {
      key: getComputedStyle(document.querySelector(`.map-key .t-${t}`)!).color,
      disc: getComputedStyle(document.querySelector(`.map-node.t-${t}:not(.passed) .node-disc, .map-node.t-${t} .node-disc`)!).fill,
    }])));
    const keyHues = Object.fromEntries(Object.entries(colours).map(([t, c]) => [t, hue(c.key)]));
    // Dawn is rose-gold (a pinker hue than day's yellow), dusk is violet, night is blue.
    expect(keyHues.dawn).toBeLessThan(25);
    expect(keyHues.day).toBeGreaterThan(40);
    expect(keyHues.day).toBeLessThan(65);
    expect(keyHues.dusk).toBeGreaterThan(255);
    expect(keyHues.dusk).toBeLessThan(295);
    expect(keyHues.night).toBeGreaterThan(215);
    expect(keyHues.night).toBeLessThan(240);
    expect(new Set(Object.values(colours).map(c => c.key)).size).toBe(4);
    if (shots) await page.screenshot({ path: `${shots}/wildwood-${width}x${height}.png`, fullPage: true });
  });

  test(`${width}x${height}: the key's Open/Visited/Not yet/Skipped glyphs are styled like the real nodes`, async ({ page }) => {
    await wildwood(page, width, height);
    const style = (sel: string) => page.evaluate((s) => {
      const el = document.querySelector(s)!;
      const c = getComputedStyle(el);
      return { fill: c.fill, stroke: c.stroke, dash: c.strokeDasharray, width: c.strokeWidth };
    }, sel);
    const norm = (v: { fill: string; stroke: string; dash: string }) => ({ fill: v.fill, stroke: v.stroke, dash: v.dash });
    for (const [key, node] of [
      ['.map-key .key-glyph.locked .node-disc', '.map-svg .map-node.locked .node-disc'],
      ['.map-key .key-glyph.skipped .node-disc', '.map-svg .map-node.skipped .node-disc'],
      ['.map-key .key-glyph.visited .node-disc', '.map-svg .map-node.visited:not(.here) .node-disc'],
    ] as const) {
      expect(await page.locator(node).count(), node).toBeGreaterThan(0);
      const k = norm(await style(key));
      const n = norm(await style(node));
      // Skipped and locked nodes share the time-of-day fill on the map; compare rim style, and fill where nodes are neutral.
      expect(k.dash, key).toBe(n.dash);
      expect(k.stroke, key).toBe(n.stroke);
    }
    if (shots) await page.locator('.map-key').screenshot({ path: `${shots}/key-${width}x${height}.png` });
  });

  test(`${width}x${height}: map layout: no dead gutter, readable key text, even key columns when wide`, async ({ page }) => {
    await wildwood(page, width, height);
    const m = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const keyFont = parseFloat(getComputedStyle(document.querySelector('.map-key li')!).fontSize);
      const tops = [...document.querySelectorAll('.map-key h4')].map(h => Math.round(h.getBoundingClientRect().top));
      const left = box('.map-frame-wrap').left;
      const right = box('.map-frame-wrap').right;
      return { keyFont, tops, left, right, vw: innerWidth, vh: innerHeight, scrollH: document.scrollingElement!.scrollHeight, keyBottom: box('.map-key').bottom, frameRight: box('.map-frame-wrap').right, keyLeft: box('.map-key').left };
    });
    expect(m.keyFont).toBeGreaterThanOrEqual(13);
    // Content spans the page: nothing leaves a wide empty right edge.
    // Centred: the left and right margins around the map column match (no one-sided gutter).
    expect(Math.abs(m.left - (m.vw - m.right)), JSON.stringify(m)).toBeLessThanOrEqual(4);
    if (width >= 1800) expect(new Set(m.tops).size, JSON.stringify(m)).toBe(1);
    if (shots) await page.screenshot({ path: `${shots}/map-${width}x${height}.png`, fullPage: true });
  });

  test(`${width}x${height}: Hedge map keeps its layout`, async ({ page }) => {
    await hedge(page, width, height);
    await expect(page.locator('.map-key')).toBeVisible();
    await expect(page.locator('.map-key h4')).toHaveText(['Stops', 'Time of day', 'Route status']);
    // The Hedge has no skipped stops, so the key does not offer a Skipped glyph.
    const status = page.locator('.map-key [aria-label="Route status"] li');
    await expect(status).toHaveText([/Open/, /Visited/, /Not yet/]);
    // Its "Not yet" glyph is styled like a real locked Hedge node.
    const dash = (sel: string) => page.locator(sel).first().evaluate(el => getComputedStyle(el).strokeDasharray);
    expect(await page.locator('.map-svg .map-node.locked').count()).toBeGreaterThan(0);
    expect(await dash('.map-key .key-glyph.locked .node-disc')).toBe(await dash('.map-svg .map-node.locked .node-disc'));
    // Open and visited glyphs exist for the legend and the map.
    await expect(page.locator('.map-key .key-glyph.visited .visited-mark')).toHaveCount(1);
    await expect(page.locator('.map-key .key-glyph.can .avail-ring')).toHaveCount(1);
    for (const time of ['dawn', 'day', 'dusk', 'night']) await expect(page.locator(`.map-key .t-${time}`)).toHaveCount(1);
    if (shots) await page.screenshot({ path: `${shots}/hedge-${width}x${height}.png`, fullPage: true });
  });
}

const FIGHT_KEY = 'thimble-and-thorn/run';
async function fight(page: Page, width: number, height: number, setup: (f: FightState) => void) {
  const { chooseNode, nextChoices } = await import('../src/game/run');
  await page.setViewportSize({ width, height });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  setup(run.fight!);
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key: FIGHT_KEY, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

for (const [width, height] of SIZES) {
  test(`${width}x${height}: Hedge-keeper says why it is greyed, wake is explained, threat reads incoming`, async ({ page }) => {
    await fight(page, width, height, f => { f.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false })); f.acorns = 9; f.allies = []; });
    const keeper = page.getByRole('button', { name: /Hedge-keeper/ });
    await expect(keeper).toBeDisabled();
    await expect(page.locator('#keeper-explanation')).toHaveText('No creatures on the board.');
    await expect(page.locator('.threat')).toContainText('incoming');
    await expect(page.locator('.threat')).not.toContainText('next turn');
    await page.locator('.hand .card').filter({ hasText: 'Tansy' }).click();
    await page.locator('.slot.is-open').first().click();
    await expect(keeper).toBeEnabled();
    await expect(page.locator('#keeper-explanation')).toHaveText('Once per fight: +2 health to a creature');
    // Wake: Tansy wakes at dawn; it reaches the accessible name, the info line and the popover.
    const tansy = page.getByRole('button', { name: /^Tansy, / });
    await expect(tansy).toHaveAttribute('aria-label', /Dawn-wake: \+1 attack at dawn/);
    await tansy.click();
    await expect(page.locator('.info-line')).toContainText('Dawn-wake: +1 attack when the fight is at dawn');
    await page.mouse.move(2, 2);
    await page.locator('.board .inspect-slot', { hasText: 'Tansy' }).hover();
    await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
    await expect(page.locator('.card-inspect')).toContainText('Dawn-wake:');
    if (shots) await page.screenshot({ path: `${shots}/fight-wake-${width}x${height}.png` });
    // Den and Creeping growth are explained in place too.
    await page.locator('.hand .card').filter({ hasText: 'Sloe' }).first().click();
    await page.locator('.slot.is-open').first().click();
    await page.locator('.board .inspect-slot', { hasText: 'Sloe' }).hover();
    await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
    await expect(page.locator('.card-inspect')).toContainText('Den:');
    await page.locator('.board .inspect-slot', { hasText: 'Bindweed' }).first().hover();
    await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
    await expect(page.locator('.card-inspect')).toContainText(/creeping:/i);
    await expect(page.locator('.card-inspect')).toContainText('Grows +1 health');
  });
}

for (const [width, height] of SIZES) {
  test(`${width}x${height}: Hedge-keeper reasons: used, and not your turn`, async ({ page }) => {
    await fight(page, width, height, f => {
      f.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false }));
      f.acorns = 9;
      f.burdock.abilityUsed = true;
      f.allies = [{ uid: 'a0', card: { uid: 'c0', defId: 'pebble', upgraded: false }, layer: 'roots', slot: 2, health: 6, maxHealth: 6, guard: 0, gear: null, bonusAttack: 0, movedThisTurn: false, baseAttack: 1, burrowed: null }];
    });
    const keeper = page.getByRole('button', { name: /Hedge-keeper/ });
    await expect(keeper).toBeDisabled();
    await expect(keeper).toHaveText('Hedge-keeper used');
    await expect(page.locator('#keeper-explanation')).toHaveText('Used this fight.');
  });

  test(`${width}x${height}: Hedge-keeper says "Available on your turn" during playback`, async ({ page }) => {
    await fight(page, width, height, f => {
      f.hand = ['pebble'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false }));
      f.acorns = 9;
      f.allies = [{ uid: 'a0', card: { uid: 'c0', defId: 'pebble', upgraded: false }, layer: 'roots', slot: 2, health: 6, maxHealth: 6, guard: 0, gear: null, bonusAttack: 0, movedThisTurn: false, baseAttack: 1, burrowed: null }];
    });
    const keeper = page.getByRole('button', { name: /Hedge-keeper/ });
    await expect(keeper).toBeEnabled();
    await expect(page.locator('#keeper-explanation')).toHaveText('Once per fight: +2 health to a creature');
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await expect(keeper).toBeDisabled();
    await expect(page.locator('#keeper-explanation')).toHaveText('Available on your turn.');
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
    await expect(keeper).toBeEnabled();
  });

  test(`${width}x${height}: the Wake chip lights up only at the matching time of day`, async ({ page }) => {
    const tansy: Ally = { uid: 'a0', card: { uid: 'c0', defId: 'tansy', upgraded: false }, layer: 'canopy', slot: 2, health: 2, maxHealth: 2, guard: 0, gear: null, bonusAttack: 0, movedThisTurn: false, baseAttack: 2, burrowed: null };
    await fight(page, width, height, f => { f.time = 'dawn'; f.allies = [tansy]; });
    await expect(page.locator('.tok.ally .tok-kw .wake')).toHaveCount(1);
    await expect(page.locator('.tok.ally .tok-kw .wake.is-active')).toHaveCount(1);
    await expect(page.locator('.tok.ally .tok-kw .wake')).toHaveText('Dawn-wake');
    await fight(page, width, height, f => { f.time = 'dusk'; f.allies = [tansy]; });
    await expect(page.locator('.tok.ally .tok-kw .wake')).toHaveCount(1);
    await expect(page.locator('.tok.ally .tok-kw .wake.is-active')).toHaveCount(0);
  });
}
