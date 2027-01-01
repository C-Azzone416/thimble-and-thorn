import { describe, expect, it } from 'vitest';
import { botRun, botTurn } from '../bot';
import { ENCOUNTERS } from '../enemies';
import { chooseNode, fightAction, newRun, nextChoices, POUCH_OFFER } from '../run';

describe('bot strategy', () => {
  it('chooses routes by policy without using the game RNG for random selection', () => {
    const run = newRun(17);
    const fights = Object.values(ENCOUNTERS).filter(e => !e.boss && e.hazelnuts > 0).sort((a, b) => a.hazelnuts - b.hazelnuts);
    run.map = [
      { id: 'low', col: 0, kind: 'fight', time: 'dawn', encounterId: fights[0].id },
      { id: 'stop', col: 0, kind: 'rest', time: 'dawn' },
      { id: 'high', col: 0, kind: 'fight', time: 'dawn', encounterId: fights.at(-1)!.id },
    ];
    const step = (route: 'first' | 'safe' | 'risky' | 'random') => botRun(run, 1, undefined, undefined, undefined, 'both', { route });
    expect(step('first').path.at(-1)).toBe('low');
    expect(step('safe').path.at(-1)).toBe('stop');
    expect(step('risky').path.at(-1)).toBe('high');
    const random = step('random');
    expect(step('random')).toEqual(random);
    expect(random).toEqual(chooseNode(run, random.path.at(-1)!));
  });

  it('commits only real planner actions: rollouts do not mutate input or emit callbacks', () => {
    const start = newRun(17);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const saved = structuredClone(run);
    let replay = run, turns = 0;
    const end = botTurn(run, () => turns++, (_, __, action) => { replay = fightAction(replay, action); }, { player: 'lookahead' });
    expect(run).toEqual(saved);
    expect(replay).toEqual(end);
    expect(turns).toBe(1);
    expect(botTurn(run, undefined, undefined, { player: 'lookahead' })).toEqual(end);
  });

  it('takes Sunken hollow and then chooses salvage over another fight', () => {
    const run = newRun(17);
    run.map = [
      { id: 'rest', col: 0, kind: 'rest', time: 'dawn' },
      { id: 'sunken', col: 0, kind: 'fight', time: 'dawn', encounterId: 'sunkenHollow' },
      { id: 'fight', col: 1, kind: 'fight', time: 'dawn', encounterId: 'creep' },
      { id: 'salvage', col: 1, kind: 'lostFound', time: 'dawn' },
    ];
    const strategy = { route: 'sunken-only' as const };
    expect(botRun(run, 1, undefined, undefined, undefined, 'both', strategy).path.at(-1)).toBe('sunken');
    run.path = ['sunken'];
    expect(botRun(run, 1, undefined, undefined, undefined, 'both', strategy).path.at(-1)).toBe('salvage');
  });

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
