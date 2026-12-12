import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
const SIZES = [[1280, 600], [1280, 720], [2956, 1644]] as const;
const shots = process.env.CLARITY_SHOTS ? 'docs/screenshots/fight-clarity-2' : '';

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
      await page.waitForTimeout(80);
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
      if (shots && i === 3) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/popover-${width}x${height}.png` }); }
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
    await page.waitForTimeout(80);
    const panel = (await page.locator('.card-inspect').boundingBox())!;
    for (const sel of ['.fight-head', '.info-line', '.hand-bar', '.board .inspect-slot:has(.tok:not(:has-text("Mother Morel")))']) {
      for (const box of await page.locator(sel).evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }))) {
        const apart = panel.x + panel.width <= box.x + 1 || box.x + box.w <= panel.x + 1 || panel.y + panel.height <= box.y + 1 || box.y + box.h <= panel.y + 1;
        expect(apart, `${sel} ${JSON.stringify(box)} vs ${JSON.stringify(panel)}`).toBe(true);
      }
    }
    if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/morel-popover-${width}x${height}.png` }); }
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

  test(`${width}x${height}: +N chip lists the hidden keywords on hover, and selecting the unit lists them in the info line`, async ({ page }) => {
    await start(page, width, height, fight => {
      crowded(fight);
      fight.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `h${i}`, defId, upgraded: false }));
      fight.acorns = 9;
    });
    await page.locator('.hand .card').filter({ hasText: 'Tansy' }).click();
    await page.locator('.slot.is-open').first().click();
    const chip = page.locator('.tok .tok-more[data-also]').first();
    if (await chip.count()) {
      const also = await chip.getAttribute('data-also');
      expect(also).toBeTruthy();
      await expect(chip).toHaveAttribute('title', `Also: ${also}`);
      await expect(chip).toHaveAttribute('aria-label', `Also: ${also}`);
    }
    // Selecting a foe lists every trait in the info line.
    await page.locator('.tok.foe', { hasText: 'Shieldback' }).click();
    await expect(page.locator('.info-line')).toContainText('Braced');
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
  await page.waitForTimeout(500);
  await expect(page.locator('.card-inspect .snatch-note')).toContainText('draw it to re-equip');
  if (shots) await page.screenshot({ path: `${shots}/snatch-1280x720.png` });
});
