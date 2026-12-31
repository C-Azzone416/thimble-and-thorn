import { expect, test, type Page } from '@playwright/test';
import { botTurn } from '../src/game/bot';
import { openSlots } from '../src/game/fight';
import {
  HEDGE_MEND, POUCH_OFFER, STOP_NAMES, buy, chooseNode, enterNextArea, fightAction, leaveStop,
  newRun, nextChoices, pricesFor, removeCard, restHeal, restUpgrade, takeCard, type FightAction, type RunState,
} from '../src/game/run';
import { LAYERS } from '../src/game/types';
import { SAVE_KEY as key } from './support';

test.use({ viewport: { width: 1280, height: 720 } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// Storage is read-only to this driver. Wait for a durable checkpoint before reloading or moving on.
async function checkpoint(page: Page, run: RunState) {
  const persisted = expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), key),
    { intervals: [15, 50, 100], message: `Seed ${run.seed} · ${run.area} · ${run.screen.type} · ${run.path.at(-1) ?? 'start'}` });
  if (run.screen.type === 'victory' || run.screen.type === 'defeat') await persisted.toBeNull();
  else {
    // Saves leave out the test-only run log.
    await persisted.toMatchObject(JSON.parse(JSON.stringify({ ...run, log: undefined })));
    expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).not.toHaveProperty('log');
  }
}

async function resume(page: Page, run: RunState) {
  await checkpoint(page, run);
  await page.reload();
  await button(page, 'Continue run').click();
  await expect(page.locator('.stage')).toBeVisible();
  await checkpoint(page, run);
}

async function begin(page: Page, seed: number) {
  await page.locator('#seed').fill(String(seed));
  await button(page, 'Begin a run').click();
  const run = newRun(seed);
  await checkpoint(page, run);
  return run;
}

async function commitOffer(page: Page, index: number) {
  const card = page.locator('.offer .card').nth(index);
  await card.waitFor();
  const action = card.locator('button.card-action');
  if (await action.count()) await action.click();
  else await card.click({ position: { x: 22, y: 30 } });
}

async function viewMap(page: Page) {
  await button(page, 'View map').click();
  await expect(page.getByRole('dialog', { name: 'Map' })).toBeVisible();
  await button(page, 'Close').click();
}

async function shop(page: Page, run: RunState, thinDeck: boolean) {
  if (run.screen.type !== 'trader') throw new Error('Trader expected');
  await viewMap(page);
  // Buy the pouch first, then affordable cards in display order, keeping back enough to remove a card.
  const offers = run.screen.stock.map((item, i) => ({ item, i }));
  offers.sort((a, b) => Number(b.item.kind === 'pouch') - Number(a.item.kind === 'pouch'));
  let bought = 0;
  for (const { item, i } of offers) {
    if (item.price > run.hazelnuts - (thinDeck ? pricesFor(run).remove : 0)) continue;
    if (item.kind === 'card' && item.defId === HEDGE_MEND && run.burdock.health >= run.burdock.maxHealth) continue;
    await commitOffer(page, i);
    run = buy(run, i);
    if (++bought === 1) await resume(page, run);
    else await checkpoint(page, run);
  }
  expect(bought).toBeGreaterThan(0);
  if (thinDeck) {
    await page.getByRole('button', { name: /Remove a card from your deck/ }).click();
    await commitOffer(page, 0);
    run = removeCard(run, run.deck[0].uid);
    await resume(page, run);
    await expect(button(page, 'Card already removed')).toBeDisabled();
  }
  await button(page, 'Move on').click();
  return leaveStop(run);
}

// Replay only decisions from the bot. Every hand, placement, and enemy phase comes through the UI.
async function fight(page: Page, run: RunState, reduced: boolean) {
  await expect(page.locator('.fight-help')).toContainText('Play creatures');
  await expect(page.locator('.turn-summary, .playback-log')).toHaveCount(0);
  while (run.screen.type === 'fight') {
    const actions: FightAction[] = [];
    botTurn(run, undefined, (_before, _after, action) => actions.push(action));
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      const before = run.fight!;
      run = fightAction(run, action);
      if (action.type === 'endTurn') {
        await page.locator('.end-turn').click();
        await button(page, 'Fast-forward').click();
        if (reduced) {
          await expect(page.locator('.turn-summary')).toContainText(run.fight!.status === 'won' ? 'The way is clear' : 'This turn');
          await expect(page.locator('.log.playback-log')).toHaveCount(1);
        }
        if (run.screen.type !== 'fight') await button(page, 'Continue').click();
      } else if (action.type === 'burdock') {
        await page.locator('.keeper-help button').click();
        await page.locator(`[data-uid="${action.allyUid}"]`).click();
      } else if (action.type === 'play') {
        await page.locator('.hand button.card').nth(action.handIndex).click({ position: { x: 18, y: 18 } });
        const target = action.target;
        const uid = target?.allyUid ?? target?.foeUid;
        if (uid) await page.locator(`[data-uid="${uid}"]`).click();
        if (target?.layer) {
          // Each ally row is rendered back to front.
          const spots = LAYERS.flatMap(layer => openSlots(before, layer).reverse().map(slot => ({ layer, slot })));
          const index = spots.findIndex(s => s.layer === target.layer && s.slot === target.slot);
          expect(index).toBeGreaterThanOrEqual(0);
          await page.locator('button.slot.is-open').nth(index).click();
        }
      } else throw new Error('Unexpected bot movement');
      await checkpoint(page, run);
    }
  }
  return run;
}

async function summary(page: Page, run: RunState) {
  const route = run.path.map(id => STOP_NAMES[run.map.find(n => n.id === id)!.kind]);
  await expect(page.locator('.run-summary li b')).toHaveText([
    String(run.fightsWon), `${run.deck.length} cards`, String(run.hazelnuts), route.join(' → '),
  ]);
  await expect(page.locator('.run-summary .route span')).toHaveText(`Route through ${run.area}`);
}

async function visit(page: Page, run: RunState, stop: string, variant: boolean) {
  const choices = nextChoices(run);
  const available = page.locator('.map-node.can[role=button]');
  expect(choices.length).toBeGreaterThan(0);
  await expect(available).toHaveCount(choices.length);
  const index = choices.findIndex(n => n.id === stop);
  expect(index, `Reachable stop: ${stop}`).toBeGreaterThanOrEqual(0);
  await available.nth(index).click();
  run = chooseNode(run, choices[index].id);
  await checkpoint(page, run);
  if (run.screen.type === 'fight') run = await fight(page, run, variant);
  const screen = run.screen;
  if (screen.type === 'reward' || screen.type === 'lostFound') {
    const opener = run.area === 'The Hedge' && run.path.length === 1;
    if (opener && variant) {
      // Do not reload here. The opener's final recap must be cleared by Continue itself.
      await button(page, 'Skip card: gain 2 hazelnuts').click();
      return takeCard(run, null);
    }
    if (opener) await resume(page, run);
    if (screen.type === 'lostFound') await viewMap(page);
    const pick = screen.choices.includes(POUCH_OFFER) ? POUCH_OFFER : screen.choices[0];
    await commitOffer(page, screen.choices.indexOf(pick));
    return takeCard(run, pick);
  }
  if (screen.type === 'trader') return shop(page, run, variant);
  if (screen.type === 'rest') {
    if (run.area === 'The Hedge') {
      await button(page, 'Improve a card').click();
      await commitOffer(page, 0);
      return restUpgrade(run, run.deck.find(c => !c.upgraded)!.uid);
    }
    await page.locator('.stop-actions .primary').click();
    return restHeal(run);
  }
  if (screen.type === 'transition') {
    await expect(page.locator('.stop.end h2')).toHaveText(run.area === 'The Hedge' ? 'Into the Wildwood' : 'Into the Old House');
    await summary(page, run);
    await button(page, 'Continue').click();
    return enterNextArea(run);
  }
  return run;
}

test('seed 1 reduced motion leaves the opener recap behind at the next fight', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const map = await visit(page, await begin(page, 1), 'c0r0', true);
  await checkpoint(page, map);
  await visit(page, map, 'c1r1', true);
});

// Pinned routes and totals make this independent of future route-selection changes in the bot.
// Maps come from the seed, so a route is a list of stop ids; each area's ids follow the last one's boss.
// Without `victory` or `defeat`, a journey ends on arriving at the Old House.
// Seeds are chosen for the outcome they reach; re-search them when maps, prices or rewards change.
const route = (ids: string) => ids.split(' ');
const journeys = [
  // All three acts, to the end of the run.
  { seed: 1, stops: route('c0r0 c1r1 c2r0 c3r2 c4r0 c0r0 c1r1 c2r1 c3r1 c4r1 c5r0 c0r0 c1r1 c2r2 c3r2 c4r1 c5r0'), totals: [12, 23, 72], victory: true },
  { seed: 1, stops: route('c0r0 c1r0 c2r0 c3r1 c4r0 c0r0 c1r1 c2r1 c3r2 c4r1 c5r0'), totals: [8, 17, 33] },
  { seed: 2, stops: route('c0r0 c1r0 c2r0 c3r0 c4r0 c0r0 c1r0 c2r0 c3r1 c4r1 c5r0'), totals: [8, 17, 28] },
  // Through Sunken hollow.
  { seed: 2, stops: route('c0r0 c1r0 c2r1 c3r1 c4r0 c0r0 c1r0 c2r0 c3r1 c4r1 c5r0'), totals: [7, 19, 42] },
  { seed: 3, stops: route('c0r0 c1r0 c2r0 c3r1 c4r0'), totals: [4, 14, 48], defeat: 'Glint' },
  { seed: 7, stops: route('c0r0 c1r1 c2r1 c3r1 c4r0 c0r0 c1r1 c2r1 c3r1 c4r0'), totals: [6, 17, 58], defeat: 'Spore ring' },
  { seed: 2, stops: route('c0r0 c1r0 c2r0 c3r0 c4r0 c0r0 c1r0 c2r0 c3r0 c4r0 c5r0'), totals: [8, 16, 1], variant: true },
];

for (const [i, { seed, stops, totals, defeat, victory, variant = false }] of journeys.entries()) {
  test(`journey ${i + 1}: seed ${seed} from title to ${defeat ? 'defeat' : victory ? 'victory' : 'the Old House'}${variant ? ' with reduced motion, skipped reward and removal' : ''}`, async ({ page }) => {
    test.setTimeout(victory ? 150_000 : 90_000);
    if (variant) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    let run = await begin(page, seed);
    for (const stop of stops) {
      run = await test.step(stop, () => visit(page, run, stop, variant));
      await checkpoint(page, run);
    }
    expect(run.screen.type).toBe(defeat ? 'defeat' : victory ? 'victory' : 'map');
    expect([run.fightsWon, run.deck.length, run.hazelnuts]).toEqual(totals);
    if (!defeat && !victory) {
      await expect(page.locator('.map-intro h2')).toHaveText('Act 3 The Old House');
      await expect(page.locator('.map-node.can')).toHaveCount(1);
      return;
    }
    await expect(page.locator('.stop.end h2')).toHaveText(defeat ? 'Burdock falls' : 'The Old House is quiet!');
    if (defeat) await expect(page.locator('.stop.end .stop-lede')).toContainText(defeat);
    await summary(page, run);
    await button(page, 'View deck').click();
    await expect(page.getByRole('dialog', { name: 'Your deck' }).locator('h2')).toContainText(`${run.deck.length} cards`);
    await button(page, 'Close').click();
    await button(page, 'Back to the start').click();
    await expect(button(page, 'Continue run')).toHaveCount(0);
    await begin(page, 42);
    await expect(page.locator('.map-node.can')).toHaveCount(1);
  });
}
