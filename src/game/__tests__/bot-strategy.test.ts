import { describe, expect, it } from 'vitest';
import { botRun, botTurn } from '../bot';
import { chooseNode, newRun, nextChoices, POUCH_OFFER } from '../run';

describe('bot strategy', () => {
  it('takes a pouch when requested and skips it when forbidden', () => {
    const run = newRun(1);
    run.screen = { type: 'lostFound', nodeId: 'test', choices: ['pinLance', POUCH_OFFER] };
    expect(botRun(run, 1, undefined, undefined, undefined, 'both', { pouch: 'take' }).acornPouch).toBe(true);
    run.screen.choices = [POUCH_OFFER, 'pinLance'];
    const without = botRun(run, 1, undefined, undefined, undefined, 'both', { pouch: 'never' });
    expect(without.acornPouch).toBe(false);
    expect(without.deck.at(-1)?.defId).toBe('pinLance');
  });

  it('skips Volley rewards and purchases, and buys an affordable pouch first', () => {
    const run = newRun(1);
    run.screen = { type: 'reward', nodeId: 'test', hazelnuts: 0, choices: ['hush', 'sorrel', 'wick'] };
    expect(botRun(run, 1, undefined, undefined, undefined, 'both', { volley: 'never' }).deck.at(-1)?.defId).toBe('wick');
    run.hazelnuts = 100;
    run.screen = { type: 'trader', nodeId: 'test', removed: false, stock: [
      { kind: 'card', defId: 'hazelSling', price: 1, sold: false },
      { kind: 'pouch', price: 1, sold: false },
      { kind: 'card', defId: 'wick', price: 1, sold: false },
    ] };
    expect(botRun(run, 1, undefined, undefined, undefined, 'both', { pouch: 'take' }).acornPouch).toBe(true);
    const without = botRun(run, 1, undefined, undefined, undefined, 'both', { volley: 'never', pouch: 'never' });
    expect(without.deck.at(-1)?.defId).toBe('wick');
  });

  it('does not play Volley cards already in its deck', () => {
    const start = newRun(1);
    const run = chooseNode(start, nextChoices(start)[0].id);
    run.fight!.hand = [{ uid: 'test', defId: 'tansy', upgraded: false }];
    const actions: string[] = [];
    botTurn(run, undefined, (before, after) => {
      if (before.hand.length > after.hand.length) actions.push(before.hand[0].defId);
    }, { volley: 'never' });
    expect(actions).not.toContain('tansy');
  });
});
