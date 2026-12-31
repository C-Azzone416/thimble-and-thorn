import { expect, test, type Page } from '@playwright/test';
import { CARDS, effectiveDef } from '../src/game/cards';
import { ENEMIES } from '../src/game/enemies';
import { createAlly } from '../src/game/fight';
import { chooseNode, newHouseRun, newRun, newWildwoodRun, nextChoices, type RunState } from '../src/game/run';
import { LAYERS, LAYER_NAMES, type Ally, type Foe } from '../src/game/types';
import { loadRunWithFonts } from './support';

// Every creature and enemy in the game, nine a side, carrying as much text as a card can hold.
const place = (i: number) => ({ layer: LAYERS[i % 3], slot: Math.floor(i / 3) });
const boards = <T,>(all: T[]) => Array.from({ length: Math.ceil(all.length / 9) }, (_, i) => all.slice(i * 9, i * 9 + 9));
const foes = boards(Object.values(ENEMIES).sort((a, b) => b.name.length - a.name.length)).map(side => side.map((def, i): Foe =>
  ({ uid: `foe-${i}`, defId: def.id, ...place(i), attack: def.attack, health: def.health, maxHealth: def.health, snared: false })));
const gear = Object.values(CARDS).filter(c => c.kind === 'gear').sort((a, b) => b.name.length - a.name.length);
const allies = boards(Object.values(CARDS).filter(c => c.kind === 'creature')).map(side => side.map((def, i): Ally => {
  const ally = createAlly(`ally-${i}`, { uid: `card-${i}`, defId: def.id, upgraded: true }, place(i).layer, place(i).slot);
  ally.gear = { uid: `gear-${i}`, defId: gear[i % gear.length].id, upgraded: true };
  if (i % 2) ally.webbed = true; else ally.guard = 2;
  if (i % 3 === 0) ally.burrowed = { uid: `under-${i}`, card: { uid: `under-card-${i}`, defId: 'delve', upgraded: true } };
  return ally;
}));

/** Text on a card that is shortened, folded away, clipped by a box around it, or lying under something else. */
const cutOff = (page: Page) => page.locator('.board .inspect-slot').evaluateAll(slots => slots.flatMap(slot => {
  const token = slot.querySelector('.tok')!, name = token.querySelector('.tok-name')!.textContent;
  const seen = (el: Element) => getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0;
  const lines = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return [...range.getClientRects()].filter(r => r.width > 0); };
  const covers = [...slot.querySelectorAll('.inspect-pin-glyph, .shield-tag, .tok-art, .tok-stats > span')].filter(seen);
  const errors: string[] = [];
  for (const el of token.querySelectorAll('.tok-name, .tok-kw > .kw, .tok-kw > .tok-more, .tok-gear, .intent')) {
    if (el.matches('.tok-more-measure')) continue;
    const say = (what: string) => errors.push(`${name}: "${el.textContent}" ${what}`);
    if (el.matches('.tok-more, .is-folded')) { say('is folded away'); continue; }
    if (!seen(el)) { say('is not shown'); continue; }
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis') say('ends in "..."');
    for (const line of lines(el)) {
      for (let box: Element | null = el; box && box !== slot; box = box.parentElement) {
        if (box !== token && getComputedStyle(box).overflow === 'visible') continue;
        const r = box.getBoundingClientRect();
        // Letters reach a little past their line, so only the width is held to the pixel.
        if (line.left < r.left - 1 || line.right > r.right + 1 || line.top < r.top - 3 || line.bottom > r.bottom + 3) { say(`is cut off by .${box.classList[0]}`); break; }
      }
      for (const cover of covers) {
        // The gear ribbon lies over the foot of the portrait, on its own dark strip.
        if (el.matches('.tok-gear') && cover.matches('.tok-art')) continue;
        const r = cover.getBoundingClientRect();
        if (line.left < r.right - 1 && line.right > r.left + 1 && line.top < r.bottom - 2 && line.bottom > r.top + 2) say(`runs under .${cover.classList[0]}`);
      }
    }
  }
  return errors;
}));

for (const [width, height] of [[1440, 900], [1280, 600], [1280, 720], [2956, 1644]]) for (const [act, start] of [newRun, newWildwoodRun, newHouseRun].entries()) {
  test(`${width}x${height}, act ${act + 1}: every name, rule and next move on the board is shown in full`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const map = start(7);
    for (let board = 0; board < Math.max(foes.length, allies.length); board++) {
      const run: RunState = chooseNode(map, nextChoices(map)[0].id), fight = run.fight!;
      fight.allies = allies[board % allies.length];
      fight.foes = foes[board % foes.length];
      await loadRunWithFonts(page, run);
      const names = [...fight.allies.map(a => effectiveDef(a.card).name), ...fight.foes.map(f => ENEMIES[f.defId].name)];
      expect((await page.locator('.board .tok-name').allTextContents()).sort()).toEqual(names.sort());
      await expect.poll(() => cutOff(page), `board ${board + 1}`).toEqual([]);
    }
  });
}

for (const [width, height] of [[1440, 900], [1280, 600]]) test(`${width}x${height}: Mother Morel's name stays clear of her Shielded tag`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  const map = newWildwoodRun(7), run = chooseNode(map, nextChoices(map)[0].id);
  run.fight!.foes = LAYERS.flatMap((layer, row) => ['stalk', 'motherMorel'].map((defId, i): Foe =>
    ({ uid: `${defId}-${row}`, defId, layer, slot: i ? row % 2 + 1 : 0, attack: 0, health: 18, maxHealth: 18, snared: false })));
  await loadRunWithFonts(page, run);
  await expect(page.locator('.shield-tag')).toHaveCount(3);
  expect(await cutOff(page)).toEqual([]);
});

// Cinder says the most of anyone: her move now, her move next, and the row it lands on.
for (const [width, height] of [[1440, 900], [1280, 600]]) test(`${width}x${height}: Cinder's move, her next move and her row are plain in all three moves`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  const cat = ENEMIES.cinder, light = page.locator('.row-light'), intent = page.locator('#intent-cat'), attack = page.locator('[data-uid="cat"] .atk');
  const at = (layer: Ally['layer'], enemyTurns: number, marked = false): RunState => {
    const map = newHouseRun(7), run = chooseNode(map, nextChoices(map)[0].id);
    Object.assign(run.fight!, {
      encounterId: 'cindersHearth', enemyTurns,
      allies: [0, 1].map(slot => createAlly(`pebble-${slot}`, { uid: `card-${slot}`, defId: 'pebble', upgraded: false }, layer, slot)),
      foes: [{ uid: 'cat', defId: 'cinder', layer: 'undergrowth', slot: 0, attack: cat.attack, health: cat.health, maxHealth: cat.health, snared: false, ...(marked && { mark: layer }) }],
    });
    return run;
  };
  for (const layer of LAYERS) {
    const row = LAYER_NAMES[layer];
    const sign = page.locator('.rowlbl').filter({ hasText: row });
    const overRow = async () => {
      const [glow, plaque] = [(await light.boundingBox())!, (await sign.boundingBox())!];
      expect(Math.abs(glow.y + glow.height / 2 - plaque.y - plaque.height / 2), `the light is on ${row}`).toBeLessThan(4);
      // The sign, with its caption and Cinder's words on it, stays inside its own row and clear of the cards.
      const board = (await sign.locator('.plaque').boundingBox())!, card = (await page.locator('.board-rows > .slot, .board-rows > .inspect-slot').first().boundingBox())!;
      expect(board.y).toBeGreaterThanOrEqual(glow.y - 2);
      expect(board.y + board.height).toBeLessThanOrEqual(glow.y + glow.height + 2);
      expect(board.x + board.width).toBeLessThanOrEqual(card.x + 2);
    };
    await loadRunWithFonts(page, at(layer, 0));
    await expect(intent).toHaveText(`Marks ${row} · no attack Pounces there next turn`);
    await expect(attack).toHaveText('0');
    await expect(sign).toContainText('Marks this row');
    await overRow();
    expect(await cutOff(page)).toEqual([]);

    await loadRunWithFonts(page, at(layer, 1, true));
    await expect(intent).toHaveText(`Pounces on ${row} · 5 Swipes every row next turn`);
    await expect(attack).toHaveText('6');
    await expect(sign).toContainText('Pounces here');
    await expect(light).toHaveClass('row-light is-marked');
    await overRow();
    expect(await cutOff(page)).toEqual([]);
  }
  await loadRunWithFonts(page, at('canopy', 2));
  await expect(intent).toHaveText('Swipes every row · 2 Marks a new row next turn');
  await expect(attack).toHaveText('2');
  await expect(light).toHaveCount(0);
  expect(await cutOff(page)).toEqual([]);
  await page.locator('.end-turn').click();
  // All three rows light up while she swipes, without any movement here, and go dark again.
  await expect(page.locator('.row-light.is-lit')).toHaveCount(3, { timeout: 10000 });
  expect(await light.first().evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  await expect(page.locator('.log')).toContainText('Cinder swipes every row.');
  await expect(page.locator('.row-light.is-lit')).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator('.log')).toContainText('The swipe finds the undergrowth empty and reaches Burdock for 2.');
});
