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
