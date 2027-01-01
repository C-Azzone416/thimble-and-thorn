import { describe, expect, it } from 'vitest';
import { CARDS } from '../cards';
import { botRun } from '../bot';
import {
  HEDGE_MEND, chooseNode, loadRun, newRun, newWildwoodRun, buy, removeCard, takeCard, fightAction,
  type RunState, type Screen,
} from '../run';

type Stock = Extract<Screen, { type: 'trader' }>['stock'];
const mendOffer = (price: number): Stock => [{ kind: 'card', defId: HEDGE_MEND, price, sold: false }];

function atTrader(run: RunState, stock: Stock, health = run.burdock.maxHealth): RunState {
  run.screen = { type: 'trader', nodeId: run.map[0].id, stock, removed: false };
  run.map[0].time = 'day';
  run.burdock.health = health;
  run.hazelnuts = 100;
  return run;
}

/** Every distinct kind of offer and its price across many seeded trader visits. */
function offeredPrices(start: (seed: number) => RunState) {
  const seen: Record<string, Set<number>> = {};
  for (let seed = 1; seed <= 300; seed++) {
    const run = start(seed);
    run.map = [{ id: 'c0r0', col: 0, kind: 'trader', time: 'day' }];
    const screen = chooseNode(run, 'c0r0').screen;
    if (screen.type !== 'trader') throw new Error('Expected a trader');
    for (const item of screen.stock) {
      const key = item.kind === 'pouch' ? 'pouch' : item.defId === HEDGE_MEND ? 'mend'
        : CARDS[item.defId].kind === 'gear' ? 'gear' : CARDS[item.defId].rarity;
      (seen[key] ??= new Set()).add(item.price);
    }
  }
  return Object.fromEntries(Object.entries(seen).map(([key, prices]) => [key, [...prices]]));
}

describe('trader prices', () => {
  it('uses approved Hedge prices, with Hedge Mend at 12', () => {
    expect(offeredPrices(newRun)).toEqual({ common: [10], gear: [12], uncommon: [16], mend: [12], pouch: [20] });
  });

  it('charges more in the Wildwood', () => {
    expect(offeredPrices(newWildwoodRun)).toEqual({ common: [20], gear: [24], uncommon: [28], mend: [22], pouch: [35] });
  });

  it.each([['Hedge', newRun, 8], ['Wildwood', newWildwoodRun, 8]] as const)('removes a card for the %s price', (_, start, price) => {
    const run = atTrader(start(3), []);
    run.hazelnuts = price - 1;
    expect(() => removeCard(run, run.deck[0].uid)).toThrow('Not enough hazelnuts.');
    run.hazelnuts = price;
    expect(removeCard(run, run.deck[0].uid).hazelnuts).toBe(0);
  });

  it('keeps the prices stored in a saved trader screen', () => {
    const run = atTrader(newWildwoodRun(3), [{ kind: 'card', defId: 'wick', price: 6, sold: false }]);
    const loaded = loadRun(JSON.stringify(run))!;
    expect(buy(loaded, 0).hazelnuts).toBe(94);
  });
});

describe('Hedge Mend', () => {
  it.each([[10, 15], [22, 24]])('heals from %i to %i once and never joins the deck', (health, healed) => {
    const run = atTrader(newRun(3), mendOffer(12), health);
    const after = buy(run, 0);
    expect(after.burdock.health).toBe(healed);
    expect(after.hazelnuts).toBe(88);
    expect(after.deck).toEqual(run.deck);
    expect(after.nextCardUid).toBe(run.nextCardUid);
    expect(() => buy(after, 0)).toThrow('Already sold.');
  });

  it('cannot be bought at full health', () => {
    expect(() => buy(atTrader(newRun(3), mendOffer(12)), 0)).toThrow('Burdock is already at full health.');
  });

  it('is never a card reward, in either area', () => {
    for (const start of [newRun, newWildwoodRun]) for (let seed = 1; seed <= 200; seed++) {
      let run = chooseNode(start(seed), 'c0r0');
      const fight = run.fight!;
      fight.foes = [{ ...fight.foes[0], health: 1 }];
      fight.hand = [{ uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
      run = fightAction(run, { type: 'play', handIndex: 0, target: { foeUid: fight.foes[0].uid } });
      if (run.screen.type !== 'reward') throw new Error('Expected a reward');
      expect(run.screen.choices).not.toContain(HEDGE_MEND);
    }
  });

  it('still loads and takes a saved reward that offers it, as a playable card', () => {
    const run = newRun(3);
    run.path = ['c0r0'];
    run.screen = { type: 'reward', nodeId: 'c0r0', choices: [HEDGE_MEND], hazelnuts: 10 };
    const taken = takeCard(loadRun(JSON.stringify(run))!, HEDGE_MEND);
    expect(taken.deck.at(-1)!.defId).toBe(HEDGE_MEND);
    expect(loadRun(JSON.stringify(taken))).not.toBeNull();
  });

  it('heals at once from a saved trader screen, at the stored price', () => {
    const run = atTrader(newRun(3), mendOffer(6), 10);
    const after = buy(loadRun(JSON.stringify(run))!, 0);
    expect([after.burdock.health, after.hazelnuts, after.deck.length]).toEqual([15, 94, run.deck.length]);
  });

  it('is bought by the bot only when the whole heal is useful', () => {
    expect(botRun(atTrader(newRun(3), mendOffer(12), 24), 1).burdock.health).toBe(24);
    expect(botRun(atTrader(newRun(3), mendOffer(12), 20), 1).hazelnuts).toBe(100);
    expect(botRun(atTrader(newRun(3), mendOffer(12), 10), 1).burdock.health).toBe(15);
  });
});
