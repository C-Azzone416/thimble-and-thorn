import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
const SIZES = [[1280, 600], [1280, 720], [2956, 1644]] as const;
const shots = process.env.CLARITY_SHOTS ? 'captures/fight-clarity-2' : '';

type FightOf = NonNullable<ReturnType<typeof chooseNode>['fight']>;

async function start(page: Page, width: number, height: number, setup: (fight: FightOf) => void) {
  await page.setViewportSize({ width, height });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  setup(run.fight!);
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

// Let React update the preview and its placement after moving directly between units.
const settleHover = (page: Page) => page.evaluate(() => new Promise<void>(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
));

/** Six allies and six foes; Tansy carries Pin Lance and a guard, so her keywords overflow her token. */
const fullBoard = (fight: FightOf) => {
  const card = (defId: string, uid: string) => ({ uid, defId, upgraded: false });
  const ally = (uid: string, defId: string, layer: 'canopy' | 'understory' | 'floor' | 'roots', slot: number, health: number, base: number) =>
    ({ uid, card: card(defId, `c-${uid}`), layer, slot, health, maxHealth: health, guard: 0, gear: null, bonusAttack: 0, movedThisTurn: false, baseAttack: base, burrowed: null });
  const allies = [ally('a0', 'tansy', 'canopy', 2, 2, 2), ally('a1', 'fennick', 'canopy', 1, 2, 1), ally('a2', 'sloe', 'understory', 2, 3, 3), ally('a3', 'hob', 'floor', 2, 4, 2), ally('a4', 'pebble', 'roots', 2, 6, 1), ally('a5', 'wick', 'roots', 1, 2, 2)];
  allies[0].gear = card('pinLance', 'g0') as never;
  allies[0].guard = 1;
  fight.allies = allies as never;
  const base = fight.foes[0];
  const foe = (uid: string, defId: string, layer: 'canopy' | 'understory' | 'floor' | 'roots', slot: number, health = 6) => ({ ...base, uid, defId, layer, slot, attack: 2, health, maxHealth: health });
  fight.foes = [foe('f0', 'bindweed', 'canopy', 0), foe('f1', 'shieldback', 'understory', 0, 7), foe('f2', 'bindweed', 'understory', 1), foe('f3', 'bindweed', 'floor', 0), foe('f4', 'bindweed', 'roots', 0), foe('f5', 'bindweed', 'roots', 1)];
  fight.hand = ['tansy', 'sloe'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false }));
  fight.acorns = 3;
};

const crowded = (fight: FightOf) => {
  const base = fight.foes[0];
  const foe = (uid: string, defId: string, layer: 'canopy' | 'understory' | 'floor' | 'roots', slot: number, health = 6) => ({ ...base, uid, defId, layer, slot, attack: 2, health, maxHealth: health });
  fight.foes = [foe('f1', 'shieldback', 'understory', 0, 7), foe('f2', 'bindweed', 'understory', 1), foe('f3', 'puffcap', 'understory', 2), foe('f4', 'bindweed', 'floor', 0), foe('f5', 'bindweed', 'floor', 1)];
  fight.hand = ['tansy', 'sloe', 'pebble', 'pinLance'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false }));
  fight.acorns = 2;
};

for (const [width, height] of SIZES) {
  test(`${width}x${height}: hover popovers stay clear of units, header, info line and hand`, async ({ page }) => {
    await start(page, width, height, fight => {
      crowded(fight);
      // Allies in the same rows as the crowded enemies.
      fight.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false }));
      fight.acorns = 9;
    });
    for (const name of ['Tansy', 'Sloe', 'Pebble']) {
      await page.locator('.hand .card').filter({ hasText: name }).first().click();
      await page.locator('.slot.is-open').first().click();
    }
    const units = page.locator('.board .inspect-slot');
    const count = await units.count();
    expect(count).toBeGreaterThan(6);
    for (let i = 0; i < count; i++) {
      await units.nth(i).hover();
      await settleHover(page);
      await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
      const result = await page.evaluate((index) => {
        const panel = document.querySelector('.card-inspect')!.getBoundingClientRect();
        const slots = Array.from(document.querySelectorAll('.board .inspect-slot'));
        const hit = (r: DOMRect) => panel.left < r.right - 1 && panel.right > r.left + 1 && panel.top < r.bottom - 1 && panel.bottom > r.top + 1;
        const covered = slots.map((el, j) => (hit(el.getBoundingClientRect()) ? j : -1)).filter(j => j >= 0);
        const chrome = ['.fight-head', '.info-line', '.hand-bar'].filter(sel => hit(document.querySelector(sel)!.getBoundingClientRect()));
        return { index, covered, chrome, inside: panel.left >= 0 && panel.top >= 0 && panel.right <= innerWidth && panel.bottom <= innerHeight };
      }, i);
      expect(result.inside, JSON.stringify(result)).toBe(true);
      expect(result.chrome, JSON.stringify(result)).toEqual([]);
      expect(result.covered, JSON.stringify(result)).toEqual([]);
      if (shots && i === 3) { await page.screenshot({ path: `${shots}/popover-${width}x${height}.png` }); }
    }
  });

  test(`${width}x${height}: Mother Morel's popover keeps the board's key info visible`, async ({ page }) => {
    await start(page, width, height, fight => {
      const base = fight.foes[0];
      fight.foes = [
        { ...base, uid: 'stalk-1', defId: 'stalk', layer: 'understory', slot: 0, attack: 0, health: 5, maxHealth: 5 },
        { ...base, uid: 'morel-1', defId: 'motherMorel', layer: 'understory', slot: 2, attack: 0, health: 18, maxHealth: 18 },
        { ...base, uid: 'rat-1', defId: 'barnRat', layer: 'floor', slot: 0, attack: 2, health: 4, maxHealth: 4 },
      ];
    });
    await page.locator('.tok.foe', { hasText: 'Mother Morel' }).hover();
    await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
    const panel = (await page.locator('.card-inspect').boundingBox())!;
    for (const sel of ['.fight-head', '.info-line', '.hand-bar', '.board .inspect-slot:has(.tok:not(:has-text("Mother Morel")))']) {
      for (const box of await page.locator(sel).evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }))) {
        const apart = panel.x + panel.width <= box.x + 1 || box.x + box.w <= panel.x + 1 || panel.y + panel.height <= box.y + 1 || box.y + box.h <= panel.y + 1;
        expect(apart, `${sel} ${JSON.stringify(box)} vs ${JSON.stringify(panel)}`).toBe(true);
      }
    }
    if (shots) { await page.screenshot({ path: `${shots}/morel-popover-${width}x${height}.png` }); }
  });

  test(`${width}x${height}: the +N chip is explained, snatched gear is explained, costs are legible and unaffordable ones marked`, async ({ page }) => {
    await start(page, width, height, fight => {
      crowded(fight);
      fight.acorns = 1;
    });
    // Costs: the acorn count is large, 2+ cost cards are marked while 1-cost are not.
    const pool = await page.locator('.acorn-pool b').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(pool).toBeGreaterThanOrEqual(24);
    const costs = await page.locator('.hand .card .acorn').evaluateAll(els => els.map(el => ({ label: el.getAttribute('aria-label')!, bad: el.classList.contains('is-unaffordable') })));
    for (const c of costs) {
      const n = Number(/Costs (\d+)/.exec(c.label)![1]);
      expect(c.bad).toBe(n > 1);
      if (c.bad) expect(c.label).toContain('more than you have left');
    }
    const digit = await page.locator('.hand .card .acorn text').first().evaluate(el => getComputedStyle(el).fontFamily);
    expect(digit).toMatch(/Arial|Helvetica/);
    if (shots) await page.screenshot({ path: `${shots}/costs-${width}x${height}.png` });
  });

  test(`${width}x${height}: +N chip is guaranteed here, lists hidden keywords on hover and focus, and the unit's name includes them`, async ({ page }) => {
    await start(page, width, height, fullBoard);
    const tok = page.locator('.tok:has(.tok-more[data-also])').first();
    const chip = tok.locator('.tok-more[data-also]');
    await expect(chip).toHaveCount(1);
    const also = (await chip.getAttribute('data-also'))!;
    expect(also.length).toBeGreaterThan(0);
    await expect(chip).toHaveAttribute('title', `Also: ${also}`);
    // Accessible name carries every keyword, hidden ones included.
    const name = (await tok.getAttribute('aria-label'))!;
    for (const word of also.split(', ')) expect(name).toContain(word);
    for (const word of ['Scurry', 'Volley', 'Pierce', 'Guard']) expect(name).toContain(word);
    // Hover on the chip opens the unit popover, which lists every keyword, hidden ones included.
    const popover = page.locator('.card-inspect');
    await chip.hover();
    await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
    await expect(popover).toBeVisible();
    for (const word of also.split(', ')) await expect(popover).toContainText(word);
    if (shots) await page.screenshot({ path: `${shots}/chip-popover-${width}x${height}.png` });
    // Keyboard focus shows it too.
    await page.mouse.move(2, 2);
    await expect(popover).toHaveCount(0);
    await page.keyboard.press('Tab');
    await tok.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(tok).toBeFocused();
    await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
    for (const word of also.split(', ')) await expect(popover).toContainText(word);
    // Selecting a foe lists every trait in the info line.
    await page.locator('.tok.foe', { hasText: 'Shieldback' }).click();
    await expect(page.locator('.info-line')).toContainText('Braced');
  });

  test(`${width}x${height}: on a full 12-unit board the popover keeps its unit, header, info line and hand clear`, async ({ page }) => {
    await start(page, width, height, fullBoard);
    await expect(page.locator('.board .inspect-slot')).toHaveCount(12);
    const units = page.locator('.board .inspect-slot');
    for (let i = 0; i < 12; i++) {
      await units.nth(i).hover();
      await settleHover(page);
      await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
      const r = await page.evaluate((index) => {
        const panel = document.querySelector('.card-inspect')!.getBoundingClientRect();
        const hit = (el: Element) => { const b = el.getBoundingClientRect(); return panel.left < b.right - 1 && panel.right > b.left + 1 && panel.top < b.bottom - 1 && panel.bottom > b.top + 1; };
        const anchor = document.querySelectorAll('.board .inspect-slot')[index];
        return { index, anchor: hit(anchor), chrome: ['.fight-head', '.info-line', '.hand-bar'].filter(sel => hit(document.querySelector(sel)!)) };
      }, i);
      expect(r, JSON.stringify(r)).toEqual({ index: i, anchor: false, chrome: [] });
      if (shots && i === 0) { await page.screenshot({ path: `${shots}/full-board-popover-${width}x${height}.png` }); }
    }
  });
}

test('snatched gear is explained in place (badge title and popover)', async ({ page }) => {
  await start(page, 1280, 720, fight => {
    crowded(fight);
    fight.allies = [{ uid: 'ally-1', card: { uid: 'c1', defId: 'tansy', upgraded: false }, layer: 'canopy', slot: 2, health: 2, maxHealth: 2, guard: 0, gear: null, bonusAttack: 0, movedThisTurn: false, baseAttack: 6 } as never];
    fight.lastTurnEvents = [{ kind: 'snatch', source: 'f1', target: 'ally-1', text: 'Shieldback snatches the Pin Lance.' }];
  });
  const badge = page.locator('.snatch-cue');
  await expect(badge).toHaveCount(1);
  await expect(badge).toHaveAttribute('title', /Draw it to re-equip/);
  await page.locator('.tok.ally').hover();
  await expect(page.locator('.card-inspect')).toHaveCSS('opacity', '1');
  await expect(page.locator('.card-inspect .snatch-note')).toContainText('draw it to re-equip');
  if (shots) await page.screenshot({ path: `${shots}/snatch-1280x720.png` });
});
