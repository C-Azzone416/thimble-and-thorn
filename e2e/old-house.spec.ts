import { expect, test, type Page } from '@playwright/test';
import { chooseNode, newHouseRun, nextChoices, type RunState } from '../src/game/run';
import { enemyDef } from '../src/game/enemies';
import { createAlly } from '../src/game/fight';
import { card, SIZES } from './support';

const KEY = 'thimble-and-thorn/debug-house';

async function show(page: Page, run: RunState) {
  await page.addInitScript(([key, raw]) => localStorage.setItem(key, raw), [KEY, JSON.stringify(run)]);
  await page.goto('/?start=house');
  await page.evaluate(() => document.fonts.ready);
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => {
    const el = document.scrollingElement!;
    return [el.scrollWidth - innerWidth, el.scrollHeight - innerHeight].map(n => Math.max(0, n));
  })).toEqual([0, 0]);
}

for (const [width, height] of SIZES) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } });

  test('the house map names its act and its stops, and its first stop opens a fight', async ({ page }) => {
    await page.goto('/?start=house&seed=7');
    await expect(page.locator('.map-intro h2')).toHaveText('Act 3 The Old House');
    await expect(page.locator('.map-intro p')).toContainText('stand between Burdock and Cinder');
    await expect(page.locator('.map-svg image')).toHaveAttribute('href', /svg/);
    await noOverflow(page);
    await page.locator('.map-node.can').click();
    await expect(page.locator('.fight-title .eyebrow')).toHaveText('Act 3 · The Old House');
    await expect(page.locator('.plaque b')).toHaveText(['Canopy', 'Undergrowth', 'Roots']);
    await expect(page.locator('.plaque small')).toHaveText(['Cobwebs in the rafters', 'Ferns and moss through the floor', 'Under the floorboards']);
    // Every enemy has a picture.
    expect(await page.locator('.tok.foe img').evaluateAll(imgs => imgs.every(i => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  });

  test('a mousetrap springs on the first creature played into its row, and says so', async ({ page }) => {
    const start = newHouseRun(7);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const trap = { defId: 'mousetrap', layer: 'undergrowth' as const, attack: 0, health: 6, maxHealth: 6, snared: false };
    run.fight!.foes = [{ ...trap, uid: 'trap', slot: 0 }, { ...run.fight!.foes[0], uid: 'other', layer: 'roots', slot: 0 }];
    run.fight!.hand = [card('pebble', 'pebble-card')];
    await show(page, run);
    await expect(page.locator('#intent-trap')).toHaveText('Snaps at first to enter · 4');
    await page.locator('.hand button.card').click({ position: { x: 18, y: 18 } });
    await page.getByRole('button', { name: 'Undergrowth, front, valid target' }).click();
    await expect(page.locator('.info-line')).toContainText('Mousetrap snaps on Pebble for 3. The trap is spent.');
    await expect(page.locator('[data-uid="trap"]')).toHaveCount(0);
    await noOverflow(page);
  });

  test('a pot spider is hidden until a creature stands in its row, and a trick is not wasted on it', async ({ page }) => {
    const start = newHouseRun(7);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const spider = enemyDef('potSpider');
    run.fight!.foes = [{ uid: 'pot', defId: 'potSpider', layer: 'undergrowth', slot: 0, attack: spider.attack, health: spider.health, maxHealth: spider.health, snared: false }];
    run.fight!.hand = [card('thrownAcorn', 'acorn-card'), card('fennick', 'fennick-card'), card('struckMatch', 'match-card')];
    await show(page, run);
    const pot = page.locator('[data-uid="pot"]');
    await expect(pot).toHaveAccessibleName(/Traits: Hidden/);
    await expect(pot.locator('.kw').first()).toHaveText('Hidden');
    await page.locator('.hand button.card').first().click({ position: { x: 18, y: 18 } });
    await pot.click();
    await expect(page.locator('.info-line')).toContainText('Pot spider is hidden. Put a creature in its row first.');
    await page.locator('.hand button.card').nth(2).click({ position: { x: 18, y: 18 } });
    await expect(pot).toHaveAccessibleName(/invalid target/);
    await pot.click();
    await expect(page.locator('.info-line')).toContainText('Pot spider is hidden. Put a creature in its row first.');
    await expect(page.locator('.hand button.card')).toHaveCount(3);
    await page.locator('.hand button.card').nth(1).click({ position: { x: 18, y: 18 } });
    await page.getByRole('button', { name: 'Undergrowth, front, valid target' }).click();
    await expect(pot).toHaveAccessibleName(/Traits: Lurk/);
    await page.locator('.hand button.card').first().click({ position: { x: 18, y: 18 } });
    await pot.click();
    await expect(pot.locator('.hp')).toHaveText(String(spider.health - 3));
    await noOverflow(page);
  });

  test('Cinder marks a row, then her intent names the pounce, and a webbed creature says so', async ({ page }) => {
    const start = newHouseRun(7);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const cat = enemyDef('cinder');
    run.fight!.encounterId = 'cindersHearth';
    run.fight!.foes = [{ uid: 'cat', defId: 'cinder', layer: 'undergrowth', slot: 0, attack: cat.attack, health: 30, maxHealth: cat.health, snared: false }];
    run.fight!.allies = [{ ...createAlly('hob', card('hob', 'hob-card'), 'roots', 0), webbed: true }, createAlly('pebble', card('pebble', 'pebble-card'), 'roots', 1)];
    await show(page, run);
    await expect(page.locator('[data-uid="hob"]')).toContainText('Webbed');
    await expect(page.locator('#intent-cat')).toHaveText('Marks Roots · no attack Pounces there next turn');
    await page.locator('.end-turn').click();
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.locator('.rowlbl.is-marked')).toContainText('Pounces here');
    await expect(page.locator('#intent-cat')).toContainText('Pounces on Roots');
    await noOverflow(page);
    // The sign on the marked row stays inside its row.
    const [sign, row] = await Promise.all([page.locator('.rowlbl.is-marked .plaque').boundingBox(), page.locator('[data-uid="hob"]').boundingBox()]);
    expect(sign!.height).toBeLessThanOrEqual(row!.height + 6);
  });

  test('a new run after starting in the house starts in the house again, with the seed typed', async ({ page }) => {
    await page.goto('/?start=house&seed=7');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.locator('#seed').fill('61');
    await page.getByRole('button', { name: 'Start a new run' }).click();
    await page.getByRole('button', { name: 'Replace run' }).click();
    await expect(page.locator('.map-intro h2')).toHaveText('Act 3 The Old House');
    await expect(page.locator('.seed')).toHaveText('Seed 61');
  });

  test('every house enemy shows its whole name', async ({ page }) => {
    const start = newHouseRun(7);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const ids = ['webSpider', 'potSpider', 'clothesMoth', 'silverfish', 'houseRat', 'deathwatch', 'mousetrap', 'cinder'];
    run.fight!.foes = ids.map((defId, i) => {
      const def = enemyDef(defId);
      return { uid: defId, defId, layer: (['canopy', 'undergrowth', 'roots'] as const)[i % 3], slot: Math.floor(i / 3), attack: def.attack, health: def.health, maxHealth: def.health, snared: false };
    });
    await show(page, run);
    await expect(page.locator('.tok.foe .tok-name')).toHaveCount(ids.length);
    expect(await page.locator('.tok.foe .tok-name').evaluateAll(names => names.filter(n => n.scrollWidth > n.clientWidth).map(n => n.textContent))).toEqual([]);
  });
});
