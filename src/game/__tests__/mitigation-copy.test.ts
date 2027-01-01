import { describe, expect, it } from 'vitest';
import { createAlly, endTurn, playCard, startFight } from '../fight';
import { enemyDef } from '../enemies';
import type { CardInstance, FightState, Foe } from '../types';

const card = (defId: string): CardInstance => ({ uid: defId, defId, upgraded: false });
const foe = (defId: string): Foe => {
  const def = enemyDef(defId);
  return { uid: defId, defId, layer: 'roots', slot: 0, attack: def.attack, health: def.health, maxHealth: def.health, snared: false };
};
const fight = (enemy: string): FightState => {
  const state = startFight({ deck: [], encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
  return { ...state, allies: [createAlly('moss', card('moss'), 'roots', 0)], foes: [foe(enemy)] };
};

describe('mitigation in combat logs', () => {
  it('accounts for each point of Pierce after Braced without adding playback steps', () => {
    const state = fight('weasel');
    state.allies[0] = createAlly('hob', card('hob'), 'roots', 0);
    state.allies[0].gear = card('pinLance'); // 4 attack
    state.foes = [
      { ...foe('weasel'), health: 1 },
      { ...foe('shieldback'), slot: 1, health: 1 },
      { ...foe('bindweed'), slot: 2 },
    ];
    const after = endTurn(state);
    const strikes = after.lastTurnEvents!.filter(e => e.source === 'hob' && e.kind === 'strike');
    expect(strikes).toMatchObject([
      { target: 'weasel', amount: -4, shown: 1, text: 'Hob strikes Weasel for 1. Pierce carries 3 damage to Shieldback.' },
      { target: 'shieldback', amount: -2, shown: 1, text: 'Hob strikes Shieldback for 1. Pierce carries 1 damage to Bindweed.' },
      { target: 'bindweed', amount: -1, shown: 1, text: 'Hob strikes Bindweed for 1.' },
    ]);
    for (const hit of strikes) expect(after.log).toContain(hit.text);
  });

  it('follows Volley from the back and stops at the last enemy in the row', () => {
    const state = fight('weasel');
    state.allies[0] = createAlly('tansy', card('tansy'), 'roots', 0);
    state.allies[0].gear = card('pinLance');
    state.foes = [{ ...foe('weasel'), health: 1 }, { ...foe('magpie'), slot: 2, health: 1 },
      { ...foe('bindweed'), layer: 'undergrowth' }];
    const after = endTurn(state);
    expect(after.log).toContain('Tansy strikes Magpie for 1. Pierce carries 3 damage to Weasel.');
    expect(after.log).toContain('Tansy strikes Weasel for 1. No enemy left in this row for Pierce. 2 damage unused.');
    expect(after.lastTurnEvents!.filter(e => e.source === 'tansy' && e.kind === 'strike')).toHaveLength(2);
  });

  it('keeps ordinary overkill unchanged', () => {
    const state = fight('weasel');
    state.foes[0].health = 1;
    expect(endTurn(state).log).toContain('Moss strikes Weasel for 2.');
  });

  it('records Braced and Thick skin where their reductions happen', () => {
    const after = endTurn(fight('shieldback'));
    expect(after.log).toContain('Shieldback braces against the hit. Braced: 1 less damage.');
    expect(after.log).toContain('Shieldback strikes Moss for 1. Thick skin: 1 less damage.');
    expect(after.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'strike', target: 'moss', amount: -1, text: 'Shieldback strikes Moss for 1. Thick skin: 1 less damage.' }));
  });
  it('records Thick skin on spores, including damage reduced to zero', () => {
    const after = endTurn(fight('puffcap'));
    expect(after.log).toContain("Puffcap's spores hit Moss for 0. Thick skin: 1 less damage.");
  });
  it('keeps Guard as the explanation for a guarded hit', () => {
    const state = fight('shieldback');
    state.allies[0].guard = 1;
    const after = endTurn(state);
    expect(after.log).toContain("Moss's guard turns aside Shieldback.");
    expect(after.log.some(line => line.includes('Thick skin: 1 less damage.'))).toBe(false);
  });
  it('does not claim a reduction for an ordinary hit', () => {
    const state = fight('weasel');
    state.allies[0] = createAlly('hob', card('hob'), 'roots', 0);
    const after = endTurn(state);
    expect(after.log.some(line => line.includes('Thick skin:'))).toBe(false);
    expect(after.log.some(line => line.includes('Braced:'))).toBe(false);
  });
  it('records Braced on a trick hit outside playback', () => {
    const state = fight('shieldback');
    state.hand = [card('thrownAcorn')];
    state.acorns = 10;
    const after = playCard(state, 0, { foeUid: 'shieldback' });
    expect(after.log).toContain('Shieldback braces against the hit. Braced: 1 less damage.');
  });
});
