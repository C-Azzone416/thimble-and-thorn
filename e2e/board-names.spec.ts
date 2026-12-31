import { expect, test, type Page } from '@playwright/test';
import { CARDS, effectiveDef } from '../src/game/cards';
import { ENEMIES } from '../src/game/enemies';
import { createAlly } from '../src/game/fight';
import { chooseNode, newHouseRun, newRun, newWildwoodRun, nextChoices, type RunState } from '../src/game/run';
import { LAYERS, type Ally, type Foe } from '../src/game/types';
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
  const covers = [...slot.querySelectorAll('.inspect-pin-glyph, .tok-art, .tok-stats > span')].filter(seen);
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
