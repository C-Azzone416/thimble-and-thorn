import { expect, test, type Page } from '@playwright/test';
import { endTurn, playCard } from '../src/game/fight';
import type { FightState, Layer } from '../src/game/types';
import { chooseNode, fightAction, type RunState } from '../src/game/run';
import { turnSummary } from '../src/ui/playback';
import { firstFight, loadRunWithFonts, SAVE_KEY as saveKey } from './support';
import { oldRun } from '../src/game/__tests__/oldMaps';

const HINT = 'Enemies are in the undergrowth and roots rows.';

async function resume(page: Page, width: number, height: number, run: RunState) {
  await page.setViewportSize({ width, height });
  await loadRunWithFonts(page, run);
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

for (const [width, height] of [[1280, 600], [1440, 900], [1280, 720], [2956, 1644]]) {
  test(`first fight names the enemy rows while placing at ${width}x${height}`, async ({ page }) => {
    const run = chooseNode(oldRun(21), 'c0r0');
    const fight = run.fight!;
    const pool = fight.hand.concat(fight.drawPile);
    const tansy = pool.find(card => card.defId === 'tansy')!;
    fight.hand = [tansy];
    fight.drawPile = pool.filter(card => card !== tansy);
    await page.setViewportSize({ width, height });
    await loadRunWithFonts(page, run);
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
  const run = chooseNode(oldRun(21), 'c0r0');
  const pool = run.fight!.hand.concat(run.fight!.drawPile);
  const take = (id: string) => pool.splice(pool.findIndex(card => card.defId === id), 1)[0];
  let fight: FightState = { ...run.fight!, hand: [take('tansy'), take('fennick')], drawPile: [], discard: [], acorns: 9 };
  fight = playCard(fight, 0, { layer: 'roots' });
  fight = playCard(fight, 0, { layer: 'undergrowth' });
  for (const ally of fight.allies) ally.health = 1;
  // The next draw: the other starter creatures, then one knocked-out card reshuffled.
  run.fight = { ...fight, hand: [], discard: [], drawPile: ['sloe', 'fennick', 'pebble', 'hob'].map(take) };
  return run;
}

for (const [width, height] of [[1280, 600], [1440, 900], [1280, 720]]) {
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

// Legal opening with two knockouts and enough events to fill two recap lines.
function crowdedOpening() {
  let run = firstFight(68);
  const play = (id: string, layer: Layer, slot = 0) => {
    const handIndex = run.fight!.hand.findIndex(card => card.defId === id);
    expect(handIndex, id).toBeGreaterThanOrEqual(0);
    run = fightAction(run, { type: 'play', handIndex, target: { layer, slot } });
  };
  play('hob', 'undergrowth');
  run = fightAction(run, { type: 'endTurn' });
  play('fennick', 'roots');
  play('fennick', 'roots', 1);
  play('tansy', 'canopy');
  return run;
}

test('a busy recap keeps its newest entries in view below the hint and knockouts after resizing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const run = crowdedOpening();
  const fight = run.fight!;
  const entries = turnSummary(fight, endTurn(fight)).map(line => line.text);
  await resume(page, 1280, 600, run);
  await page.locator('.end-turn').click();
  await page.getByRole('button', { name: 'Fast-forward' }).click();
  await expect(page.locator('.ko-note')).toBeVisible();
  await expect(page.locator('.row-hint')).toHaveClass('row-hint');

  const summary = page.locator('.turn-summary');
  const visible = summary.locator('span:not(.summary-more)');
  const check = async (height: number, lines: number) => {
    await page.setViewportSize({ width: 1280, height });
    await expect.poll(() => summary.evaluate(el => {
      if (!(el instanceof HTMLElement)) throw new Error('Expected an HTML turn summary');
      const box = el.parentElement!.getBoundingClientRect();
      const items = Array.from(el.children, child => child.getBoundingClientRect());
      const fits = items.every(r => r.top >= box.top - 1 && r.bottom <= box.bottom + 1 &&
        r.left >= box.left - 1 && r.right <= box.right + 1);
      return fits ? Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)) : 0;
    })).toBe(lines);
    const shown = await visible.allTextContents();
    await expect(summary.locator('.summary-more')).toHaveCount(shown.length < entries.length ? 1 : 0);
    expect(shown.length).toBeGreaterThanOrEqual(2);
    expect(shown.at(-1)).toBe('Bindweed grows');
    expect(shown).toEqual(entries.slice(-shown.length));
    return shown.length;
  };
  const short = await check(600, 1);
  expect(short).toBeLessThan(entries.length);
  expect(await check(681, 2)).toBe(entries.length);
  expect(await check(680, 1)).toBe(short);
});

test('the hint is gone after a real first win, also after reload', async ({ page }) => {
  const run = chooseNode(oldRun(21), 'c0r0');
  const fight = run.fight!;
  const pool = fight.hand.concat(fight.drawPile);
  const acorn = pool.find(card => card.defId === 'thrownAcorn')!;
  fight.hand = [acorn];
  fight.drawPile = pool.filter(card => card !== acorn);
  fight.foes = fight.foes.filter(foe => foe.layer === 'undergrowth').map(foe => ({ ...foe, health: 1 }));
  await resume(page, 1280, 720, run);
  const hint = page.locator('.row-hint');
  await expect(hint).toHaveText('Enemies are in the undergrowth row.');

  await page.locator('.hand button.card').click();
  await page.getByRole('button', { name: /^Bindweed, Undergrowth.*valid target/ }).click();
  await page.getByRole('button', { name: 'Skip card: gain 2 hazelnuts' }).click();
  await page.locator('.map-node.can[role=button]').first().click();
  await expect(page.locator('.end-turn')).toBeVisible();
  await expect(hint).toHaveCount(0);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).fightsWon, saveKey)).toBe(1);
  // The map save already has fightsWon 1, so also wait for this fight's autosave before reloading.
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).screen.type, saveKey)).toBe('fight');

  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.end-turn')).toBeVisible();
  await expect(hint).toHaveCount(0);
});
