import { expect, test, type Page } from '@playwright/test';
import { playCard } from '../src/game/fight';
import type { FightState } from '../src/game/types';
import { chooseNode, newRun, type RunState } from '../src/game/run';

const HINT = 'Enemies are in the understory and forest floor rows.';
const saveKey = 'thimble-and-thorn/run';

async function resume(page: Page, width: number, height: number, run: RunState) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key: saveKey, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

/** Heights of the info line's content and box, with and without the hint taking space. */
const measure = (page: Page) => page.locator('.info-line').evaluate(el => {
  const hint = el.querySelector<HTMLElement>('.row-hint')!;
  const withHint = el.scrollHeight;
  hint.style.display = 'none';
  const withoutHint = el.scrollHeight;
  hint.style.display = '';
  return { withHint, withoutHint, box: el.clientHeight };
});

for (const [width, height] of [[1280, 600], [1280, 720], [2956, 1644]]) {
  test(`first fight names the enemy rows while placing at ${width}x${height}`, async ({ page }) => {
    const run = chooseNode(newRun(21), 'c0r0');
    const fight = run.fight!;
    const pool = fight.hand.concat(fight.drawPile);
    const tansy = pool.find(card => card.defId === 'tansy')!;
    fight.hand = [tansy];
    fight.drawPile = pool.filter(card => card !== tansy);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(value => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), run);
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await page.evaluate(() => document.fonts.ready);
    const hint = page.locator('.row-hint');
    await expect(hint).toHaveText(HINT);
    await page.locator('.hand .card').first().click();
    await expect(page.locator('.info-line')).toContainText('Choose a spot');
    await expect(hint).toBeVisible();
    // The added sentence must not push the placement message out of the info line.
    expect(await page.locator('.info-line').evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    // Placement stays legal in a row with no enemies.
    await page.getByRole('button', { name: /^Canopy, .*valid target/ }).first().click();
    await expect(page.locator('.info-line')).not.toContainText('Choose a spot');
  });
}

// Two creatures on one health each, so ending the turn knocks both out for real.
function twoAboutToFall() {
  const run = chooseNode(newRun(21), 'c0r0');
  const pool = run.fight!.hand.concat(run.fight!.drawPile);
  const take = (id: string) => pool.splice(pool.findIndex(card => card.defId === id), 1)[0];
  let fight: FightState = { ...run.fight!, hand: [take('tansy'), take('fennick')], drawPile: [], discard: [], acorns: 9 };
  fight = playCard(fight, 0, { layer: 'floor' });
  fight = playCard(fight, 0, { layer: 'understory' });
  for (const ally of fight.allies) ally.health = 1;
  // The next draw: the other starter creatures, then one knocked-out card reshuffled.
  run.fight = { ...fight, hand: [], discard: [], drawPile: ['sloe', 'fennick', 'pebble', 'hob'].map(take) };
  return run;
}

for (const [width, height] of [[1280, 600], [1280, 720]]) {
  test(`the hint stays in place next to knockouts and the recap at ${width}x${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await resume(page, width, height, twoAboutToFall());
    const hint = page.locator('.row-hint');
    await hint.evaluate(el => { el.dataset.sameNode = 'yes'; });
    const end = page.locator('.end-turn');
    await end.click();
    await expect(end).toBeEnabled({ timeout: 15000 });
    // Never re-added to the live region, so it is not announced again.
    await expect(hint).toHaveAttribute('data-same-node', 'yes');
    await expect(page.locator('.ko-note')).toContainText('Knocked out last turn:');

    // Reduced motion: visible at the start of the turn, as with normal motion.
    await expect(page.locator('.turn-summary')).toBeVisible();
    await expect(hint).toHaveClass('row-hint');
    const sizes = [{ state: 'recap', ...await measure(page) }];

    const cards = page.locator('.hand button.card');
    await expect(cards).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await cards.nth(i).click();
      await expect(page.locator('.info-line')).toContainText('Choose a spot');
      await expect(hint).toHaveClass('row-hint');
      sizes.push({ state: `card ${i}`, ...await measure(page) });
      await cards.nth(i).click();
    }
    console.log(`info-line ${width}x${height}: ${JSON.stringify(sizes)}`);
    for (const size of sizes) expect.soft(size.withHint, JSON.stringify(size)).toBeLessThanOrEqual(size.box);
  });
}

test('the hint is gone after a real first win, also after reload', async ({ page }) => {
  const run = chooseNode(newRun(21), 'c0r0');
  const fight = run.fight!;
  const pool = fight.hand.concat(fight.drawPile);
  const acorn = pool.find(card => card.defId === 'thrownAcorn')!;
  fight.hand = [acorn];
  fight.drawPile = pool.filter(card => card !== acorn);
  fight.foes = fight.foes.filter(foe => foe.layer === 'floor').map(foe => ({ ...foe, health: 1 }));
  await resume(page, 1280, 720, run);
  const hint = page.locator('.row-hint');
  await expect(hint).toHaveText('Enemies are in the forest floor row.');

  await page.locator('.hand button.card').click();
  await page.getByRole('button', { name: /^Bindweed, Forest floor.*valid target/ }).click();
  await page.getByRole('button', { name: 'Take nothing' }).click();
  await page.locator('.map-node.can[role=button]').first().click();
  await expect(page.locator('.end-turn')).toBeVisible();
  await expect(hint).toHaveCount(0);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).fightsWon, saveKey)).toBe(1);

  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.end-turn')).toBeVisible();
  await expect(hint).toHaveCount(0);
});
