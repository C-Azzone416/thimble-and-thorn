import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';
import { createAlly } from '../src/game/fight';
import type { Layer } from '../src/game/types';

// Played mini cards on a full board: keyword row, info icon, and attack/HP outside the drawn portrait.
const key = 'thimble-and-thorn/run';
const sizes = [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]] as const;
const shots = 'test-results/screenshots/card-layout';
const baseline = 'e2e/fixtures/board-grid-develop.json';

function fullBoard(): RunState {
  const run = newRun(21);
  const fightRun = chooseNode(run, nextChoices(run)[0].id);
  const fight = fightRun.fight!;
  const card = (defId: string, uid: string) => ({ uid, defId, upgraded: false });
  // Every ally spot filled: long names (Thistledown), 0, 1 and several keywords, gear-granted keywords.
  const placements: [string, Layer, number][] = [
    ['tansy', 'canopy', 0], ['hush', 'canopy', 1], ['wick', 'canopy', 2],
    ['fennick', 'understory', 0], ['thistledown', 'understory', 1], ['sloe', 'understory', 2],
    ['hob', 'floor', 0], ['clover', 'floor', 1], ['ash', 'floor', 2],
    ['pebble', 'roots', 0], ['delve', 'roots', 1], ['fennick', 'roots', 2],
  ];
  fight.allies = placements.map(([id, layer, slot], i) => createAlly(`ally-${i}`, card(id, `card-${i}`), layer, slot));
  const [tansy, , , fennick, thistle, , hob, , , pebble, , fennick2] = fight.allies;
  tansy.gear = card('buttonShield', 'g-0'); // Scurry, Volley + Thick skin: overflow
  fennick.gear = card('pinLance', 'g-3'); // gear-granted Pierce only
  hob.gear = card('thimbleHelm', 'g-6');
  hob.guard = 1;
  thistle.gear = card('woolCloak', 'g-4');
  pebble.burrowed = { uid: 'burrowed', card: card('delve', 'burrowed-card') };
  fennick2.health = 21; fennick2.maxHealth = 24; fennick2.bonusAttack = 9;
  hob.health = 23; hob.maxHealth = 23;
  const layers: Layer[] = ['canopy', 'understory', 'floor', 'roots'];
  const ids = ['glint', 'magpie', 'barnRat'];
  fight.foes = layers.flatMap((layer, r) => ids.map((defId, i) => ({
    uid: `foe-${r}-${i}`, defId: r === 0 || defId !== 'glint' ? defId : 'bindweed', layer,
    attack: defId === 'glint' ? 12 : 3, health: defId === 'glint' ? 25 : 4, maxHealth: defId === 'glint' ? 25 : 4, snared: false,
  })));
  return fightRun;
}

async function load(page: Page, run: RunState, fakeClock = false) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.mini-card-portrait')].every(img => img.complete));
  // Two frames: the keyword fit settles after layout.
  if (fakeClock) await page.clock.runFor(100);
  else await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function gridMetrics(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(n => Math.round(n * 10) / 10); };
    return { rows: box(document.querySelector('.board-rows')!), cells: [...document.querySelectorAll('.board-rows > *')].map(box) };
  });
}

// Drawn (contain-fitted) portrait size of the first enemy card of each name.
async function enemyPortraits(page: Page) {
  return page.locator('.board .tok.foe').evaluateAll(tokens => {
    const out: Record<string, [number, number]> = {};
    for (const token of tokens) {
      const name = token.getAttribute('aria-label')!.split(',')[0];
      const img = token.querySelector<HTMLImageElement>('.mini-card-portrait');
      if (!img || out[name]) continue;
      const box = img.getBoundingClientRect();
      const scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
      out[name] = [Math.round(img.naturalWidth * scale * 10) / 10, Math.round(img.naturalHeight * scale * 10) / 10];
    }
    return out;
  });
}

test('record the develop board grid', async ({ page }) => {
  test.skip(process.env.CARD_LAYOUT !== 'baseline', 'Set CARD_LAYOUT=baseline on develop.');
  const out: Record<string, unknown> = {};
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await load(page, fullBoard());
    out[`${width}x${height}`] = { ...await gridMetrics(page), portraits: await enemyPortraits(page) };
  }
  writeFileSync(baseline, JSON.stringify(out, null, 1));
});

test('capture card layout comparisons', async ({ page }) => {
  test.skip(!['before', 'after'].includes(process.env.CARD_LAYOUT ?? ''), 'Set CARD_LAYOUT to before or after.');
  for (const [width, height] of [[1280, 720], [2956, 1644]]) {
    await page.setViewportSize({ width, height });
    await load(page, fullBoard());
    const tag = `${process.env.CARD_LAYOUT}-${width}x${height}`;
    await page.locator('.board').screenshot({ path: `${shots}/${tag}-board.png` });
    for (const [name, nth] of [['fennick', 0], ['hob', 0], ['fennick-21hp', 1]] as const) {
      const base = name.split('-')[0];
      await page.getByRole('button', { name: new RegExp(`^${base[0].toUpperCase()}${base.slice(1)},`) }).nth(nth).locator('..').screenshot({ path: `${shots}/${tag}-${name}.png` });
    }
    await page.getByRole('button', { name: /^Glint,/ }).locator('..').screenshot({ path: `${shots}/${tag}-glint.png` });
  }
});

// Text, chips and stats inside each played card: clipping, collisions, and the drawn portrait.
async function cardErrors(page: Page) {
  return page.locator('.board .inspect-slot').evaluateAll(slots => slots.flatMap(slot => {
    const token = slot.querySelector('.tok')!;
    const name = token.getAttribute('aria-label')!.split(',')[0];
    const t = token.getBoundingClientRect();
    const shown = (el: Element) => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const textRect = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    const errors: string[] = [];
    const texts = [...token.querySelectorAll('.tok-name, .tok-kw > .kw, .tok-kw > .tok-more, .intent, .snatch-cue, .burrow-badge, .tok-stats > span')]
      .filter(el => shown(el) && !el.classList.contains('tok-more-measure'));
    for (const el of texts) {
      const r = textRect(el), box = el.getBoundingClientRect();
      const clip = el.closest('.tok-kw, .tok-heading') ?? token;
      if (!inside(r, t) || !inside(r, clip.getBoundingClientRect())) errors.push(`${name}: "${el.textContent}" outside its card or row`);
      if (getComputedStyle(el).display !== 'inline' && (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1) errors.push(`${name}: "${el.textContent}" clipped`);
      if (!inside(r, box) && getComputedStyle(el).display !== 'inline') errors.push(`${name}: "${el.textContent}" overflows its box`);
    }
    // The named parts must not collide with each other.
    const parts: [string, DOMRect][] = [];
    const add = (label: string, el: Element | null, text = true) => { if (el && shown(el)) parts.push([label, text ? textRect(el) : el.getBoundingClientRect()]); };
    add('name', token.querySelector('.tok-name'));
    token.querySelectorAll('.tok-kw > .kw:not(.is-folded)').forEach(el => add('keyword', el));
    add('more', token.querySelector('.tok-kw > .tok-more:not(.tok-more-measure)'));
    add('helmet', token.querySelector('.gear-icon'), false);
    add('burrow', token.querySelector('.burrow-badge'), false);
    add('intent', token.querySelector('.intent'));
    add('snatch', token.querySelector('.snatch-cue'), false);
    add('i', slot.querySelector('.inspect-pin'), false);
    add('atk', token.querySelector('.tok-stats > .atk'), false);
    add('+1', token.querySelector('.tok-stats > .home-attack'), false);
    add('hp', token.querySelector('.tok-stats > .hp'), false);
    parts.forEach(([a, ra], i) => parts.slice(i + 1).forEach(([b, rb]) => {
      if (!(a === 'keyword' && b === 'keyword') && hit(ra, rb)) errors.push(`${name}: ${a} hits ${b}`);
    }));
    // Attack, +1 and HP stay off the drawn portrait (contain-fitted image, not the element box).
    const img = token.querySelector<HTMLImageElement>('.mini-card-portrait');
    if (img) {
      const box = img.getBoundingClientRect();
      const scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      const [px, py] = getComputedStyle(img).objectPosition.split(' ').map(v => parseFloat(v) / 100);
      const drawn = new DOMRect(box.left + (box.width - w) * px, box.top + (box.height - h) * py, w, h);
      if (w < 20 || h < 20) errors.push(`${name}: portrait drawn too small ${w}x${h}`);
      for (const [label, r] of parts) if (['atk', '+1', 'hp', 'name'].includes(label) && hit(r, drawn)) errors.push(`${name}: ${label} over the portrait`);
    }
    const pin = slot.querySelector('.inspect-pin')!.getBoundingClientRect();
    if (pin.width < 24 || pin.height < 24) errors.push(`${name}: i hit area ${pin.width}x${pin.height}`);
    return errors;
  }));
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: full-board mini cards fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, fullBoard());
    await expect(page.locator('.board .tok')).toHaveCount(24);
    expect(await cardErrors(page)).toEqual([]);

    // Board grid matches develop.
    const expected = JSON.parse(readFileSync(baseline, 'utf8'))[`${width}x${height}`];
    const actual = await gridMetrics(page);
    expect(actual.rows).toEqual(expected.rows);
    expect(actual.cells).toEqual(expected.cells);

    // Enemy art is at least as large as on develop (drawn image, not the element box).
    const portraits = await enemyPortraits(page);
    for (const [name, [w, h]] of Object.entries(expected.portraits as Record<string, [number, number]>)) {
      expect(portraits[name][0], `${name} drawn width vs develop ${w}`).toBeGreaterThanOrEqual(w - 0.5);
      expect(portraits[name][1], `${name} drawn height vs develop ${h}`).toBeGreaterThanOrEqual(h - 0.5);
    }

    // Every visible "+N" count sits wholly inside its keyword row.
    const counts = await page.locator('.board .tok-kw').evaluateAll(rows => rows.flatMap(row => {
      const more = row.querySelector('.tok-more:not(.tok-more-measure)');
      if (!more) return [];
      const r = more.getBoundingClientRect(), k = row.getBoundingClientRect(), el = row as HTMLElement;
      const ok = el.scrollWidth <= el.clientWidth + 1 && r.left >= k.left - 0.5 && r.right <= k.right + 0.5 && r.width > 0;
      return [{ text: `${row.closest('.tok')!.getAttribute('aria-label')!.split(',')[0]} ${more.textContent}`, ok }];
    }));
    expect(counts.length, 'some rows overflow on this board').toBeGreaterThan(0);
    expect(counts.filter(c => !c.ok)).toEqual([]);

    // Glint's three traits: whole names plus a count that adds up, and the rest named on the count.
    const glint = await page.getByRole('button', { name: /^Glint,/ }).evaluate(tok => {
      const shown = [...tok.querySelectorAll('.tok-kw > .kw:not(.is-folded)')].map(k => k.textContent);
      const more = tok.querySelector('.tok-kw > .tok-more:not(.tok-more-measure)');
      return { shown, count: more ? Number(more.textContent!.slice(1)) : 0, label: more?.getAttribute('aria-label') ?? '' };
    });
    expect(glint.shown.length + glint.count).toBe(3);
    expect(glint.shown.length).toBeGreaterThanOrEqual(1);
    for (const trait of ['Snatch', 'Captain', 'Hoard'].slice(glint.shown.length)) expect(glint.label).toContain(trait);

    // Gear-granted keywords show by name; empty rows draw nothing.
    await expect(page.getByRole('button', { name: /^Fennick,/ }).first().locator('.tok-kw > .kw')).toHaveText(['Pierce']);
    const empty = page.getByRole('button', { name: /^Fennick,/ }).nth(1).locator('.tok-kw');
    await expect(empty.locator('*')).toHaveCount(0);
    expect(await empty.evaluate(el => getComputedStyle(el).borderStyle)).toBe('none');
    await expect(page.locator('.board .tok-sub')).toHaveCount(0);

    // Keyboard: Tab from Hob's card to its "i", Enter pins Inspect; then a click does too. No card moves.
    const boxes = () => page.locator('.board .tok').evaluateAll(ts => ts.map(t => { const r = t.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
    const before = await boxes();
    await page.getByRole('button', { name: /^Hob,/ }).focus();
    await page.keyboard.press('Tab');
    const pin = page.getByRole('button', { name: 'Inspect Hob' });
    await expect(pin).toBeFocused();
    expect(await pin.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(page.locator('.card-inspect.is-pinned')).toBeVisible();
    expect(await boxes()).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(page.locator('.card-inspect.is-pinned')).toHaveCount(0);
    await page.getByRole('button', { name: 'Inspect Glint' }).click();
    await expect(page.locator('.card-inspect.is-pinned')).toBeVisible();
    expect(await boxes()).toEqual(before);
  });
}

test('the keyword fit settles in one pass', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await load(page, fullBoard());
  const renders = await page.evaluate(async () => {
    const rows = [...document.querySelectorAll('.board .tok-kw')];
    let changes = 0;
    const observer = new MutationObserver(list => { changes += list.length; });
    rows.forEach(row => observer.observe(row, { subtree: true, childList: true, attributes: true, characterData: true }));
    await new Promise(r => setTimeout(r, 500));
    observer.disconnect();
    return changes;
  });
  expect(renders).toBe(0);
});

for (const [width, height] of sizes) {
  test(`${width}x${height}: snatch cue, selection and playback stay in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T00:00:00Z'));
    const run = fullBoard();
    run.fight!.allies[3].gear = null;
    run.fight!.lastTurnEvents = [{ kind: 'snatch', source: 'gone', target: 'ally-3', text: 'Glint snatches the Pin Lance.' }];
    await load(page, run, true);
    await expect(page.locator('.snatch-cue')).toHaveText('Snatched → deck');
    expect(await cardErrors(page)).toEqual([]);
    const foe = page.getByRole('button', { name: /^Magpie,/ }).first();
    await foe.click();
    await expect(foe).toHaveClass(/is-selected/);
    await foe.click();
    // Step through the enemy turn; every damage/heal number shows inside its card.
    await page.getByRole('button', { name: 'End turn' }).click();
    const seen: string[] = [];
    for (let i = 0; i < 30; i++) {
      await page.clock.fastForward(120);
      const numbers = await page.locator('.board .playback-number').evaluateAll(ns => ns.map(n => {
        const r = n.getBoundingClientRect(), t = n.closest('.tok')!.getBoundingClientRect();
        return { text: n.textContent!, ok: r.top >= t.top - 1 && r.bottom <= t.bottom + 1 && r.left >= t.left - 1 && r.right <= t.right + 1 && r.top >= 0 };
      }));
      for (const n of numbers) { seen.push(n.text); expect(n.ok, `playback ${n.text} outside its card`).toBe(true); }
    }
    expect(seen.length).toBeGreaterThan(0);
  });
}
