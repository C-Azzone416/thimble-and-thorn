import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newHouseRun, newRun, newWildwoodRun, nextChoices, type RunState } from '../src/game/run';
import { createAlly } from '../src/game/fight';
import type { Layer } from '../src/game/types';
import { card, firstFight, loadRunWithFonts } from './support';

// Played mini cards on a full board: keyword row, info icon, and attack/HP outside the drawn portrait.
const sizes = [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]] as const;
const baseline = 'e2e/fixtures/board-grid-develop.json';

function fullBoard(): RunState {
  const run = newRun(21);
  const fightRun = chooseNode(run, nextChoices(run)[0].id);
  const fight = fightRun.fight!;
  // Every ally spot filled: long names, 0, 1 and several keywords, gear-granted keywords.
  const placements: [string, Layer, number][] = [
    ['tansy', 'canopy', 0], ['hush', 'canopy', 1], ['wick', 'canopy', 2],
    ['fennick', 'undergrowth', 0], ['thistledown', 'undergrowth', 1], ['sloe', 'undergrowth', 2],
    ['pebble', 'roots', 0], ['hob', 'roots', 1], ['fennick', 'roots', 2],
  ];
  fight.allies = placements.map(([id, layer, slot], i) => createAlly(`ally-${i}`, card(id, `card-${i}`), layer, slot));
  const [tansy, , , fennick, thistle, , pebble, hob, fennick2] = fight.allies;
  tansy.gear = card('buttonShield', 'g-0'); // Scurry, Volley, Dawn-wake + Thick skin: the most names on one card
  fennick.gear = card('pinLance', 'g-3'); // gear-granted Pierce only
  hob.gear = card('thimbleHelm', 'g-6');
  hob.guard = 1;
  thistle.gear = card('woolCloak', 'g-4');
  pebble.burrowed = { uid: 'burrowed', card: card('delve', 'burrowed-card') };
  fennick2.health = 21; fennick2.maxHealth = 24; fennick2.bonusAttack = 9;
  hob.health = 23; hob.maxHealth = 23;
  const layers: Layer[] = ['canopy', 'undergrowth', 'roots'];
  const ids = ['glint', 'magpie', 'barnRat'];
  fight.foes = layers.flatMap((layer, r) => ids.map((defId, i) => ({
    uid: `foe-${r}-${i}`, defId: r === 0 || defId !== 'glint' ? defId : 'bindweed', layer,
    attack: defId === 'glint' ? 12 : 3, health: defId === 'glint' ? 25 : 4, maxHealth: defId === 'glint' ? 25 : 4, snared: false,
  })));
  return fightRun;
}

async function load(page: Page, run: RunState, fakeClock = false) {
  await loadRunWithFonts(page, run);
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

// Size of the portrait box on the first enemy card of each name.
async function enemyPortraits(page: Page) {
  return page.locator('.board .tok.foe').evaluateAll(tokens => {
    const out: Record<string, [number, number]> = {};
    for (const token of tokens) {
      const name = token.getAttribute('aria-label')!.split(',')[0];
      const art = token.querySelector('.tok-art');
      if (!art || out[name]) continue;
      const box = art.getBoundingClientRect();
      out[name] = [Math.round(box.width * 10) / 10, Math.round(box.height * 10) / 10];
    }
    return out;
  });
}

test('record the board grid', async ({ page }) => {
  test.skip(process.env.CARD_LAYOUT !== 'baseline', 'Set CARD_LAYOUT=baseline to record a deliberate change.');
  const out: Record<string, unknown> = {};
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await load(page, fullBoard());
    out[`${width}x${height}`] = { ...await gridMetrics(page), portraits: await enemyPortraits(page) };
  }
  writeFileSync(baseline, JSON.stringify(out, null, 1));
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
    // Attack, +1, HP and the name stay off the portrait, which fills its box and shows the whole creature.
    const img = token.querySelector<HTMLImageElement>('.mini-card-portrait');
    if (img) {
      const drawn = token.querySelector('.tok-art')!.getBoundingClientRect(), picture = img.getBoundingClientRect();
      if (picture.left > drawn.left + 1 || picture.right < drawn.right - 1 || picture.bottom < drawn.bottom - 1) errors.push(`${name}: the picture leaves part of its box empty`);
      if (Math.abs(picture.width / picture.height - 4 / 3) > .02) errors.push(`${name}: the picture is stretched`);
      const edge = (side: string) => picture.left + picture.width * Number(getComputedStyle(token.querySelector('.tok-art')!).getPropertyValue(side));
      const from = edge('--from'), to = edge('--to'), ally = token.classList.contains('ally'), whole = to - from <= drawn.width + 1;
      if ((whole || !ally) && from < drawn.left - 1 || (whole || ally) && to > drawn.right + 1) errors.push(`${name}: its face, tail or what it holds is cut off`);
      if (drawn.width < 20 || drawn.height < 20) errors.push(`${name}: portrait drawn too small ${drawn.width}x${drawn.height}`);
      for (const [label, r] of parts) if (['atk', '+1', 'hp', 'name'].includes(label) && hit(r, drawn)) errors.push(`${name}: ${label} over the portrait`);
    }
    const pin = slot.querySelector('.inspect-pin')!.getBoundingClientRect();
    if (pin.width < 24 || pin.height < 24) errors.push(`${name}: i hit area ${pin.width}x${pin.height}`);
    return errors;
  }));
}

for (const [width, height] of [[853, 480], [960, 540], [1280, 600], [1280, 720]]) {
  test(`${width}x${height}: opening combat labels and Inspect stay usable at both text sizes`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, firstFight(21));
    for (const root of [16, 20]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, root);
      const board = page.locator('.board-rows');
      await board.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await expect(board).toBeInViewport({ ratio: 1 });
      await expect(board.locator('.plaque b')).toHaveText(['Canopy', 'Undergrowth', 'Roots']);
      await expect(board.locator('.plaque small')).toHaveText(['High branches', 'Ferns and leaf litter', 'Under the soil']);
      const collisions = await board.locator('.plaque').evaluateAll(signs => signs.flatMap((sign, i) => {
        const rect = sign.getBoundingClientRect();
        const next = signs[i + 1]?.getBoundingClientRect();
        const slot = sign.parentElement!.nextElementSibling!.getBoundingClientRect();
        return (next && rect.bottom > next.top) || rect.right > slot.left ? [sign.textContent] : [];
      }));
      expect(collisions).toEqual([]);
      await expect(board.locator('.tok-name')).toHaveText(['Bindweed', 'Bindweed']);
      await expect(board.locator('.kw:not(.is-folded)')).toHaveText(['Creeping', 'Creeping']);
      await expect(board.locator('.intent')).toHaveText(['Strikes Burdock · 2', 'Strikes Burdock · 2']);
      await expect(board.locator('.tok-stats > span')).toHaveText(['2', '6', '2', '6']);
      await expect.poll(() => cardErrors(page)).toEqual([]);
      const enemy = board.locator('.tok.foe').first();
      await enemy.click();
      await expect(page.locator('.foe-intent-detail')).toContainText('Bindweed reaches Burdock for 2');
      await page.keyboard.press('Tab');
      await expect(board.locator('.inspect-pin').first()).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('.card-inspect.is-pinned')).toContainText('Now: attack 2 · health 6/6');
      await page.keyboard.press('Escape');
      await expect(page.locator('.card-inspect.is-pinned')).toHaveCount(0);
      await enemy.click();
      await page.mouse.move(0, 0);
      await page.locator('.end-turn').click({ trial: true });
      const hint = await page.locator('.fight-help').evaluate(el => {
        const text = document.createRange();
        text.selectNodeContents(el);
        return text.getBoundingClientRect().bottom;
      });
      expect((await page.locator('.turn-phase').boundingBox())!.y).toBeGreaterThanOrEqual(hint - 1);
    }
  });
}

test('853x480: a wide fallback font wraps enemy intent clear of the stats', async ({ page }) => {
  await page.setViewportSize({ width: 853, height: 480 });
  await load(page, firstFight(21));
  // Force a wider face even on systems where the default fits on one line.
  await page.addStyleTag({ content: '.board .intent { font-family: monospace; }' });
  const board = page.locator('.board-rows');
  const intents = board.locator('.intent');
  await expect(intents).toHaveText(['Strikes Burdock · 2', 'Strikes Burdock · 2']);
  for (const root of [16, 20]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, root);
    await board.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(board).toBeInViewport({ ratio: 1 });
    const lines = await intents.evaluateAll(labels => labels.map(label => {
      const text = document.createRange();
      text.selectNodeContents(label);
      return Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight));
    }));
    expect(lines, `${root}px root`).toEqual([2, 2]);
    await expect.poll(() => cardErrors(page)).toEqual([]);
  }
});

for (const [width, height] of [[853, 480], [960, 540], [1280, 600]]) {
  test(`${width}x${height}: the longest forecast label is not cut off, with large text too`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, firstFight(21));
    const intents = page.locator('.board-rows .tok.foe .intent');
    await expect(intents).toHaveCount(2);
    for (const root of [16, 20]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, root);
      await intents.evaluateAll(labels => labels.forEach(label => { label.textContent = 'Beaten before it attacks'; }));
      await expect.poll(() => cardErrors(page), `${root}px root`).toEqual([]);
      expect(await intents.evaluateAll(labels => labels.filter(label => label.scrollWidth > label.clientWidth + 1).length)).toBe(0);
    }
  });
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: full-board mini cards fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, fullBoard());
    await expect(page.locator('.board .tok')).toHaveCount(18);
    expect(await cardErrors(page)).toEqual([]);

    // Board grid matches the recorded one.
    const expected = JSON.parse(readFileSync(baseline, 'utf8'))[`${width}x${height}`];
    const actual = await gridMetrics(page);
    expect(actual.rows).toEqual(expected.rows);
    expect(actual.cells).toEqual(expected.cells);

    // Enemy art is at least as large as recorded.
    const portraits = await enemyPortraits(page);
    for (const [name, [w, h]] of Object.entries(expected.portraits as Record<string, [number, number]>)) {
      expect(portraits[name][0], `${name} width vs recorded ${w}`).toBeGreaterThanOrEqual(w - 0.5);
      expect(portraits[name][1], `${name} height vs recorded ${h}`).toBeGreaterThanOrEqual(h - 0.5);
    }

    // Every rule name shows whole on every card, with none folded into a "+N" count.
    await expect(page.locator('.board .tok-more:not(.tok-more-measure)')).toHaveCount(0);
    await expect(page.locator('.board .kw.is-folded')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Glint,/ }).locator('.tok-kw > .kw')).toHaveText(['Snatch', 'Captain', 'Hoard']);
    await expect(page.getByRole('button', { name: /^Tansy,/ }).locator('.tok-kw > .kw')).toHaveText(['Scurry', 'Volley', 'Thick skin', 'Dawn-wake']);
    // What a creature carries is named on its card, whole.
    await expect(page.getByRole('button', { name: /^Tansy,/ }).locator('.tok-gear')).toHaveText('Button Shield');
    expect(await page.locator('.board .tok-gear').evaluateAll(tags => tags.filter(t => t.scrollWidth > t.clientWidth + 1).length)).toBe(0);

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

// Given a short window, when the hand crops the card pictures, then creature cards keep their
// heads in frame and gear and trick drawings stay centred.
test('a short hand frame shows the face on creature pictures, and the middle of item pictures', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const run = firstFight(7);
  run.fight!.hand = [card('pebble', 'crop-1'), card('pinLance', 'crop-2'), card('gust', 'crop-3'), card('crickle', 'crop-4'), card('umber', 'crop-5'), card('dustSheet', 'crop-6'), card('struckMatch', 'crop-7')];
  await loadRunWithFonts(page, run);
  const position = (name: string) => page.locator('.hand .card', { hasText: name }).locator('.art img')
    .evaluate(img => getComputedStyle(img).objectPosition);
  expect(await position('Pebble')).toBe('50% 18%');
  expect(await position('Pin Lance')).toBe('50% 50%');
  expect(await position('Gust')).toBe('50% 50%');
  expect(await position('Crickle')).toBe('50% 29%');
  expect(await position('Umber')).toBe('50% 31%');
  // The feet under the sheet and the flame are what these two pictures are about.
  expect(await position('Dust Sheet')).toBe('50% 100%');
  expect(await position('Struck Match')).toBe('50% 0%');
});

for (const [width, height] of [[1440, 900], [1280, 600]]) for (const [act, start] of [newRun, newWildwoodRun, newHouseRun].entries()) {
  test(`${width}x${height}, act ${act + 1}: Back, Middle and Front stand over their spots in every row`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const map = start(7);
    await load(page, chooseNode(map, nextChoices(map)[0].id));
    const columns = await page.evaluate(() => {
      const middle = (el: Element) => { const r = el.getBoundingClientRect(); return (r.left + r.right) / 2; };
      const spots = [...document.querySelectorAll('.board-rows > .slot, .board-rows > .inspect-slot')].map(middle);
      return { heads: [...document.querySelectorAll('.spot-head')].map(el => [el.textContent, middle(el)] as const), rows: [0, 6, 12].map(i => spots.slice(i, i + 6)) };
    });
    expect(columns.heads.map(([name]) => name)).toEqual(['Back', 'Middle', 'Front', 'Front', 'Middle', 'Back']);
    for (const row of columns.rows) {
      expect(row).toHaveLength(6);
      row.forEach((x, i) => expect(Math.abs(x - columns.heads[i][1]), columns.heads[i][0]!).toBeLessThanOrEqual(1.5));
    }
  });
}
