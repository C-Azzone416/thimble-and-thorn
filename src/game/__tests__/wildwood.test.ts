import { describe, expect, it } from 'vitest';
import { attribution, playbackFrame, turnSummary } from '../../ui/playback';
import { cardDef, draftableCards, effectiveDef } from '../cards';
import { ENCOUNTERS, enemyDef } from '../enemies';
import { createAlly, endTurn, foeIntents, playCard, startFight } from '../fight';
import type { CardInstance, FightState, Foe, Layer } from '../types';

const card = (defId: string): CardInstance => ({ uid: defId, defId, upgraded: false });
const foe = (defId: string, layer: Layer, uid = defId): Foe => {
  const d = enemyDef(defId);
  return { uid, defId, layer, ...(defId === 'motherMorel' ? { slot: 2 } : {}), attack: d.attack, health: d.health, maxHealth: d.health, snared: false };
};
function fight(hand: string[] = []): FightState {
  const state = startFight({ deck: [], encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
  return { ...state, hand: hand.map(card), foes: [], acorns: 10 };
}

describe('Wildwood content', () => {
  it('starts each Wildwood encounter with its specified enemies in their slots', () => {
    const cases = {
      mossyHollow: [10, ['weasel:canopy:0', 'weasel:undergrowth:0', 'weasel:roots:0']],
      sporeRing: [12, ['shieldback:undergrowth:0', 'puffcap:undergrowth:2', 'weasel:roots:0']],
      beetleWall: [12, ['shieldback:undergrowth:0', 'shieldback:roots:0', 'weasel:canopy:0']],
      weaselRun: [12, ['weasel:canopy:1', 'weasel:canopy:0', 'weasel:undergrowth:0', 'weasel:roots:0']],
      sunkenHollow: [16, ['weasel:canopy:0', 'shieldback:undergrowth:0', 'puffcap:undergrowth:2']],
      morelsRing: [0, ['stalk:undergrowth:0', 'motherMorel:undergrowth:2', 'weasel:undergrowth:1', 'weasel:canopy:0', 'barnRat:roots:0', 'puffcap:roots:2']],
    } as const;
    for (const [id, [hazelnuts, enemies]] of Object.entries(cases)) {
      const s = startFight({ deck: [], encounterId: id, time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
      expect(ENCOUNTERS[id].hazelnuts).toBe(hazelnuts);
      expect(s.foes.map(f => `${f.defId}:${f.layer}:${f.slot}`).sort()).toEqual([...enemies].sort());
    }
    expect(ENCOUNTERS.morelsRing.boss).toBe(true);
  });
  it('defines forest cards without art and excludes them from Hedge rewards', () => {
    for (const id of ['moss', 'fern', 'quill', 'rowan', 'windfall']) {
      expect(cardDef(id)).toMatchObject({ area: 'wildwood' });
      expect(cardDef(id).art).toBeUndefined();
      expect(draftableCards().some(c => c.id === id)).toBe(false);
    }
    expect(cardDef('moss')).toMatchObject({ cost: 1, layer: 'roots', attack: 1, health: 4, keywords: ['thickSkin'] });
    expect(cardDef('fern')).toMatchObject({ cost: 0, layer: 'undergrowth', attack: 1, health: 1, keywords: ['scurry'] });
    expect(cardDef('rowan')).toMatchObject({ cost: 3, layer: 'canopy', attack: 3, health: 4, keywords: ['pierce'] });
    expect(effectiveDef({ ...card('windfall'), upgraded: true }).trick).toEqual({ type: 'damageCrowdedRears', amount: 3 });
  });
  it('Braced reduces each strike and trick hit, including to zero', () => {
    let s = fight(['thrownAcorn', 'quill']);
    s.foes = [foe('shieldback', 'canopy')];
    s = playCard(s, 0, { foeUid: 'shieldback' });
    expect(s.foes[0].health).toBe(5);
    s = playCard(s, 0);
    expect(s.foes[0].health).toBe(5);
    s = endTurn(s);
    expect(s.foes[0].health).toBe(3);
    expect(s.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'braced', target: 'shieldback' }));
  });
  it('Braced absorbs prickles without a zero-damage playback line', () => {
    const before = fight();
    before.foes = [foe('shieldback', 'undergrowth')];
    before.allies = [createAlly('hob', card('hob'), 'undergrowth', 0)];
    before.allies[0].baseAttack = -1;
    const after = endTurn(before);
    expect(after.foes[0].health).toBe(7);
    expect(after.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'braced', target: 'shieldback' }));
    expect(after.lastTurnEvents!.some(e => e.kind === 'prickly')).toBe(false);
    expect(turnSummary(before, after).some(line => line.text.includes('(prickles)'))).toBe(false);
  });
  it('applies Braced to Pierce carry-over and subtracts it before damage carries on', () => {
    const initial = fight(['rowan']);
    initial.foes = [{ ...foe('weasel', 'undergrowth', 'front'), health: 1 }, foe('shieldback', 'undergrowth', 'rear')];
    const afterRear = endTurn(playCard(initial, 0));
    expect(afterRear.foes.find(f => f.uid === 'rear')?.health).toBe(5);
    expect(afterRear.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'strike', target: 'rear', amount: -2 }));
    const second = fight(['rowan']);
    second.foes = [{ ...foe('shieldback', 'undergrowth', 'front'), health: 2 }, foe('weasel', 'undergrowth', 'rear')];
    const afterFront = endTurn(playCard(second, 0));
    expect(afterFront.foes.find(f => f.uid === 'front')).toBeUndefined();
    expect(afterFront.foes.find(f => f.uid === 'rear')?.health).toBe(2);
    expect(afterFront.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'strike', target: 'rear', amount: -1 }));
  });
  it('forecasts Morel spores on regrow turns for each current front ally', () => {
    const s = fight();
    s.foes = [foe('motherMorel', 'undergrowth')];
    s.allies = [createAlly('front', card('hob'), 'undergrowth', 0), createAlly('rear', card('hob'), 'undergrowth', 2), createAlly('moss', card('moss'), 'roots', 0), createAlly('guarded', card('fern'), 'canopy', 0)];
    s.allies[3].guard = 1;
    expect(foeIntents(s).filter(i => i.kind === 'spores')).toEqual([]);
    s.enemyTurns = 2;
    const spores = foeIntents(s).filter(i => i.kind === 'spores');
    expect(spores.map(i => [i.target, i.damage])).toEqual([['guarded', 0], ['front', 1], ['moss', 0]]);
    expect(spores.every(i => i.foeUid === 'motherMorel')).toBe(true);
    expect(spores.some(i => i.target === 'burdock' || i.target === 'rear')).toBe(false);
    s.enemyTurns = 3;
    expect(foeIntents(s).filter(i => i.kind === 'spores')).toEqual([]);
  });
  it('Puffcap never strikes and spores hit the front creature or Burdock in an empty row', () => {
    let s = fight();
    s.foes = [foe('puffcap', 'undergrowth'), foe('stalk', 'roots')];
    s.allies = [createAlly('rear', card('hob'), 'undergrowth', 2), createAlly('front', card('hob'), 'undergrowth', 0)];
    s.allies.forEach(a => { a.baseAttack = -1; });
    expect(foeIntents(s)).toContainEqual(expect.objectContaining({ foeUid: 'puffcap', target: 'front', damage: 1, kind: 'spores' }));
    expect(foeIntents(s).find(i => i.foeUid === 'stalk')?.target).toBeNull();
    s = endTurn(s);
    expect(s.allies.find(a => a.uid === 'front')!.health).toBe(3);
    expect(s.allies.find(a => a.uid === 'rear')!.health).toBe(4);
    expect(s.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'spores', source: 'puffcap', target: 'front', amount: -1 }));
    s.allies = [];
    s = endTurn(s);
    expect(s.burdock.health).toBe(23);
  });
  it('forecasts Puffcap spores alongside strikes, and never forecasts Morel spores against Burdock', () => {
    for (const enemyTurns of [0, 2]) {
      const s = fight();
      s.enemyTurns = enemyTurns;
      s.foes = [foe('shieldback', 'canopy'), foe('puffcap', 'undergrowth'), foe('motherMorel', 'roots')];
      const threat = foeIntents(s).filter(i => i.target === 'burdock').reduce((sum, i) => sum + i.damage, 0);
      expect(threat).toBe(enemyDef('shieldback').attack + 1);
      expect(s.burdock.health - endTurn(s).burdock.health).toBe(threat);
    }
  });
  it('Regrow acts every third enemy turn, adds a front Stalk and spores occupied rows only', () => {
    let s = fight();
    s.foes = [foe('motherMorel', 'undergrowth')];
    s.allies = [createAlly('ally', card('hob'), 'undergrowth', 0)];
    s.allies[0].baseAttack = -1;
    s = endTurn(s); s = endTurn(s);
    expect(s.foes.map(f => f.defId)).toEqual(['motherMorel']);
    s = endTurn(s);
    expect(s.foes.map(f => [f.defId, f.slot])).toEqual([['stalk', 0], ['motherMorel', 2]]);
    expect(s.allies[0].health).toBe(3);
    expect(s.burdock.health).toBe(24);
    expect(s.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'regrow', source: 'motherMorel', target: s.foes[0].uid }));
    s.enemyTurns = 5;
    s = endTurn(s);
    expect(s.foes.filter(f => f.defId === 'stalk')).toHaveLength(1);
  });
  it('does not regrow into an occupied front slot and still releases spores', () => {
    const s = fight();
    s.enemyTurns = 2;
    s.foes = [{ ...foe('weasel', 'undergrowth'), slot: 0 }, foe('motherMorel', 'undergrowth')];
    s.allies = [createAlly('ally', card('hob'), 'undergrowth', 0)];
    s.allies[0].baseAttack = -1;
    const after = endTurn(s);
    expect(after.foes.filter(f => f.layer === 'undergrowth').map(f => [f.defId, f.slot])).toEqual([['weasel', 0], ['motherMorel', 2]]);
    expect(after.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'spores', source: 'motherMorel', target: 'ally' }));
  });
  it('replays and attributes regrowth and spores', () => {
    const before = fight();
    before.enemyTurns = 2;
    before.foes = [foe('motherMorel', 'undergrowth')];
    before.allies = [createAlly('ally', card('hob'), 'undergrowth', 0)];
    before.allies[0].baseAttack = -1;
    const after = endTurn(before);
    const regrowIndex = after.lastTurnEvents!.findIndex(e => e.kind === 'regrow');
    const spores = after.lastTurnEvents!.find(e => e.kind === 'spores')!;
    expect(playbackFrame({ before, after, index: regrowIndex + 1 }).foes.map(f => [f.defId, f.slot])).toEqual([['stalk', 0], ['motherMorel', 2]]);
    expect(attribution(spores)).toMatchObject({ source: 'motherMorel', target: 'ally', motion: false });
    expect(turnSummary(before, after).map(line => line.text)).toContain('Mother Morel grows a Stalk');
  });
  it.each([
    { attacker: 'tansy', target: 'rear', damage: 2, front: 7, rear: 2 },
    { attacker: 'hob', target: 'front', damage: 2, front: 5, rear: 4 },
  ])('$attacker targets the $target by slot even with the full row reversed', ({ attacker, target, damage, front, rear }) => {
    const before = fight();
    before.foes = [
      { ...foe('puffcap', 'undergrowth', 'rear'), slot: 2 },
      { ...foe('weasel', 'undergrowth', 'middle'), slot: 1 },
      { ...foe('shieldback', 'undergrowth', 'front'), slot: 0 },
    ];
    before.allies = [createAlly(attacker, card(attacker), 'undergrowth', 0)];
    const after = endTurn(before);
    expect(after.lastTurnEvents!.find(e => e.kind === 'strike')).toMatchObject({ source: attacker, target, amount: -damage });
    expect(after.foes.find(f => f.uid === 'front')?.health).toBe(front);
    expect(after.foes.find(f => f.uid === 'rear')?.health).toBe(rear);
  });
  it('Volley reaches Puffcap past a living Shieldback and an empty middle at Sunken hollow', () => {
    const before = startFight({ deck: [], encounterId: 'sunkenHollow', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
    before.allies = [createAlly('tansy', card('tansy'), 'undergrowth', 0)];
    const rear = before.foes.find(f => f.slot === 2)!;
    const after = endTurn(before);
    expect(after.lastTurnEvents!.find(e => e.kind === 'strike')).toMatchObject({ source: 'tansy', target: rear.uid, amount: -2 });
    expect(after.foes.find(f => f.defId === 'shieldback')).toMatchObject({ defId: 'shieldback', health: 7 });
    expect(after.foes.find(f => f.uid === rear.uid)).toMatchObject({ defId: 'puffcap', health: 2 });
  });
  it('Quill damages the rear enemy in its chosen row only', () => {
    let s = fight(['quill']);
    s.foes = [foe('weasel', 'undergrowth', 'front'), foe('weasel', 'undergrowth', 'rear'), foe('weasel', 'canopy')];
    s = playCard(s, 0, { layer: 'undergrowth' });
    expect(s.foes.map(f => f.health)).toEqual([3, 2, 3]);
  });
  it('uses explicit slots for rear targeting even if the array order changes', () => {
    const s = fight(['quill']);
    s.foes = [{ ...foe('shieldback', 'canopy', 'rear'), slot: 2 }, { ...foe('weasel', 'canopy', 'front'), slot: 0 }];
    const after = playCard(s, 0);
    expect(after.foes.find(f => f.uid === 'rear')?.health).toBe(7);
    expect(after.foes.find(f => f.uid === 'front')?.health).toBe(3);
    expect(after.log).toContain('Shieldback braces against the hit. Braced: 1 less damage.');
  });
  it('Windfall hits only the rear enemy of each crowded row', () => {
    let s = fight(['windfall']);
    s.foes = [foe('weasel', 'undergrowth', 'f1'), foe('shieldback', 'undergrowth', 'f2'), foe('weasel', 'roots', 'r1'), foe('weasel', 'canopy', 'c1'), foe('weasel', 'canopy', 'c2')];
    s = playCard(s, 0);
    expect(s.foes.map(f => f.health)).toEqual([3, 6, 3, 3, 1]);
  });
});
