import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { endTurn } from '../fight';
import { ACORN_POUCH_PRICE, buy, chooseNode, loadRun, newRun, nextChoices, restPouch } from '../run';

function atStop(kind: 'rest' | 'trader', owned = false) {
  const run = newRun(1);
  run.acornPouch = owned;
  run.map = [{ id: 'stop', col: 0, kind, time: 'day' }];
  return chooseNode(run, 'stop');
}

describe('acorn pouch', () => {
  it('takes a rest once and consumes the stop', () => {
    const rest = atStop('rest');
    const got = restPouch(rest);
    expect(got.acornPouch).toBe(true);
    expect(got.screen.type).toBe('map');
    expect(() => restPouch(got)).toThrow();
    expect(() => restPouch(atStop('rest', true))).toThrow();
  });

  it('offers one pouch only when unowned and charges for it', () => {
    const trader = atStop('trader');
    if (trader.screen.type !== 'trader') throw Error();
    const index = trader.screen.stock.findIndex(item => item.kind === 'pouch');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(trader.screen.stock[index].price).toBe(ACORN_POUCH_PRICE);
    expect(() => buy(trader, index)).toThrow();
    trader.hazelnuts = ACORN_POUCH_PRICE + 2;
    const got = buy(trader, index);
    expect(got.hazelnuts).toBe(2);
    expect(got.acornPouch).toBe(true);
    expect(got.deck).toEqual(trader.deck);
    expect(() => buy(got, index)).toThrow();
    const owned = atStop('trader', true);
    expect(owned.screen.type === 'trader' && owned.screen.stock.some(item => item.kind === 'pouch')).toBe(false);
  });

  it('starts every subsequent fight at four acorns and earlier fights at three', () => {
    let run = newRun(1);
    expect(chooseNode(run, nextChoices(run)[0].id).fight).toMatchObject({ acorns: 3, maxAcorns: 3 });
    run.screen = { type: 'rest', nodeId: 'rest' };
    run = restPouch(run);
    for (let i = 0; i < 3; i++) {
      const node = { id: `fight${i}`, col: i, kind: 'fight' as const, time: 'day' as const, encounterId: 'creep' };
      run.map = [...run.map, node];
      run = chooseNode(run, node.id);
      expect(run.fight).toMatchObject({ acorns: 4, maxAcorns: 4 });
      expect(endTurn({ ...run.fight!, acorns: 0 }).acorns).toBe(4);
      run.screen = { type: 'map' };
    }
  });

  it('migrates old run and trader stock shapes', () => {
    const old = JSON.parse(JSON.stringify(atStop('trader')));
    delete old.acornPouch;
    old.screen.stock = [{ defId: 'wick', price: 6, sold: false }];
    const loaded = loadRun(JSON.stringify(old))!;
    expect(loaded.acornPouch).toBe(false);
    expect(loaded.screen.type === 'trader' && loaded.screen.stock).toEqual([{ kind: 'card', defId: 'wick', price: 6, sold: false }]);
    loaded.hazelnuts = 6;
    expect(buy(loaded, 0).deck.at(-1)?.defId).toBe('wick');
  });

  it('bot takes the pouch unless health is at most 12 and buys it before cards', () => {
    const rest = atStop('rest');
    let took = false;
    botRun(rest, 1, undefined, (_before, after) => { took = after.acornPouch; });
    expect(took).toBe(true);
    rest.burdock.health = 12;
    const healed = botRun(rest, 1);
    expect(healed.acornPouch).toBe(false);
    expect(healed.burdock.health).toBeGreaterThan(12);
    const trader = atStop('trader');
    trader.hazelnuts = ACORN_POUCH_PRICE;
    expect(botRun(trader, 1).acornPouch).toBe(true);
  });
});
