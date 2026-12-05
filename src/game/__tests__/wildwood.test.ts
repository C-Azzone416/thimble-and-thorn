import { describe, expect, it } from 'vitest';
import { attribution, playbackFrame, turnSummary } from '../../ui/playback';
import { cardDef, draftableCards, effectiveDef } from '../cards';
import { enemyDef } from '../enemies';
import { createAlly, endTurn, foeIntents, playCard, startFight } from '../fight';
import type { CardInstance, FightState, Foe, Layer } from '../types';

const card = (defId: string): CardInstance => ({ uid: defId, defId, upgraded: false });
const foe = (defId: string, layer: Layer, uid = defId): Foe => {
  const d = enemyDef(defId);
  return { uid, defId, layer, attack: d.attack, health: d.health, maxHealth: d.health, snared: false };
};
function fight(hand: string[] = []): FightState {
  const state = startFight({ deck: [], encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
  return { ...state, hand: hand.map(card), foes: [], acorns: 10 };
}

describe('Wildwood content', () => {
  it('defines forest cards without art and excludes them from Hedge rewards', () => {
    for (const id of ['moss', 'fern', 'quill', 'rowan', 'windfall']) {
      expect(cardDef(id)).toMatchObject({ area: 'wildwood' });
      expect(cardDef(id).art).toBeUndefined();
      expect(draftableCards().some(c => c.id === id)).toBe(false);
    }
    expect(cardDef('moss')).toMatchObject({ cost: 1, layer: 'roots', attack: 1, health: 4, keywords: ['thickSkin'] });
    expect(cardDef('fern')).toMatchObject({ cost: 0, layer: 'understory', attack: 1, health: 1, keywords: ['scurry'] });
    expect(cardDef('rowan')).toMatchObject({ cost: 3, layer: 'floor', attack: 3, health: 4, keywords: ['pierce'] });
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
  it('Puffcap never strikes and spores hit the front creature or Burdock in an empty row', () => {
    let s = fight();
    s.foes = [foe('puffcap', 'floor'), foe('stalk', 'roots')];
    s.allies = [createAlly('rear', card('hob'), 'floor', 2), createAlly('front', card('hob'), 'floor', 0)];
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
      s.foes = [foe('shieldback', 'canopy'), foe('puffcap', 'floor'), foe('motherMorel', 'roots')];
      const threat = foeIntents(s).filter(i => i.target === 'burdock').reduce((sum, i) => sum + i.damage, 0);
      expect(threat).toBe(3);
      expect(s.burdock.health - endTurn(s).burdock.health).toBe(threat);
    }
  });
  it('Regrow acts every third enemy turn, adds a front Stalk and spores occupied rows only', () => {
    let s = fight();
    s.foes = [foe('motherMorel', 'understory')];
    s.allies = [createAlly('ally', card('hob'), 'floor', 0)];
    s.allies[0].baseAttack = -1;
    s = endTurn(s); s = endTurn(s);
    expect(s.foes.map(f => f.defId)).toEqual(['motherMorel']);
    s = endTurn(s);
    expect(s.foes.map(f => f.defId)).toEqual(['stalk', 'motherMorel']);
    expect(s.allies[0].health).toBe(3);
    expect(s.burdock.health).toBe(24);
    expect(s.lastTurnEvents).toContainEqual(expect.objectContaining({ kind: 'regrow', source: 'motherMorel', target: s.foes[0].uid }));
    s.enemyTurns = 5;
    s = endTurn(s);
    expect(s.foes.filter(f => f.defId === 'stalk')).toHaveLength(1);
  });
  it('replays and attributes regrowth and spores', () => {
    const before = fight();
    before.enemyTurns = 2;
    before.foes = [foe('motherMorel', 'understory')];
    before.allies = [createAlly('ally', card('hob'), 'floor', 0)];
    before.allies[0].baseAttack = -1;
    const after = endTurn(before);
    const regrowIndex = after.lastTurnEvents!.findIndex(e => e.kind === 'regrow');
    const spores = after.lastTurnEvents!.find(e => e.kind === 'spores')!;
    expect(playbackFrame({ before, after, index: regrowIndex + 1 }).foes.map(f => f.defId)).toEqual(['stalk', 'motherMorel']);
    expect(attribution(spores)).toMatchObject({ source: 'motherMorel', target: 'ally', motion: false });
    expect(turnSummary(before, after).map(line => line.text)).toContain('Mother Morel grows a Stalk');
  });
  it('Quill damages the rear enemy in its chosen row only', () => {
    let s = fight(['quill']);
    s.foes = [foe('weasel', 'floor', 'front'), foe('weasel', 'floor', 'rear'), foe('weasel', 'canopy')];
    s = playCard(s, 0, { layer: 'floor' });
    expect(s.foes.map(f => f.health)).toEqual([3, 2, 3]);
  });
  it('Windfall hits only the rear enemy of each crowded row', () => {
    let s = fight(['windfall']);
    s.foes = [foe('weasel', 'floor', 'f1'), foe('shieldback', 'floor', 'f2'), foe('weasel', 'roots', 'r1'), foe('weasel', 'canopy', 'c1'), foe('weasel', 'canopy', 'c2')];
    s = playCard(s, 0);
    expect(s.foes.map(f => f.health)).toEqual([3, 6, 3, 3, 1]);
  });
});
