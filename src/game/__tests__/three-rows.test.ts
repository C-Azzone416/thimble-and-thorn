import { describe, expect, it } from 'vitest';
import { CARDS } from '../cards';
import { ENCOUNTERS, SWIPE_DAMAGE, enemyDef } from '../enemies';
import { allyAttack, canMove, createAlly, endTurn, isHome, moveAlly, playCard, startFight } from '../fight';
import { LAYERS, ROW_SLOTS, type Ally, type CardInstance, type FightState, type Foe, type Layer } from '../types';

// The rules that change when the Understory and the Forest floor become one row, the Undergrowth.

const card = (defId: string, uid = defId): CardInstance => ({ uid, defId, upgraded: false });
const ally = (defId: string, layer: Layer, slot = 0): Ally => createAlly(`a-${defId}-${layer}${slot}`, card(defId, `${defId}-${layer}${slot}`), layer, slot);
const foe = (defId: string, layer: Layer, slot = 0, over: Partial<Foe> = {}): Foe => {
  const { attack, health } = enemyDef(defId);
  return { uid: `${defId}-${layer}${slot}`, defId, layer, slot, attack, health, maxHealth: health, snared: false, ...over };
};
const board = (foes: Foe[], allies: Ally[] = [], over: Partial<FightState> = {}): FightState => ({
  ...startFight({ deck: [], encounterId: 'cindersHearth', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 }), foes, allies, acorns: 10, ...over,
});
const homes = (layer: Layer) => Object.values(CARDS).filter(c => c.layer === layer).map(c => c.id).sort();

describe('three rows', () => {
  it('Given the three rows, when creatures are sorted by home, then no row holds more than seven of the nineteen', () => {
    expect(LAYERS).toEqual(['canopy', 'undergrowth', 'roots']);
    expect(homes('canopy')).toEqual(['fennick', 'hush', 'quill', 'rowan', 'tansy', 'umber', 'wick']);
    expect(homes('undergrowth')).toEqual(['bracken', 'crickle', 'fern', 'hob', 'sloe', 'thistledown']);
    expect(homes('roots')).toEqual(['ash', 'clover', 'delve', 'moss', 'pebble', 'sorrel']);
  });

  it('Given a creature whose home moved, when it stands in its new home, then it gets the +1 and loses it elsewhere', () => {
    for (const [id, home] of [['fennick', 'canopy'], ['rowan', 'canopy'], ['ash', 'roots'], ['clover', 'roots'], ['sorrel', 'roots']] as const) {
      const at = (layer: Layer) => { const a = ally(id, layer); return [isHome(a), allyAttack(board([], [a]), a)]; };
      const attack = CARDS[id].attack!;
      expect(at(home), id).toEqual([true, attack + 1]);
      expect(at('undergrowth'), id).toEqual([false, attack]);
    }
  });

  it('Given a Scurry creature, when it moves, then the Undergrowth reaches both other rows and the outer rows only the Undergrowth', () => {
    const reach = (from: Layer) => { const a = ally('wick', from); return LAYERS.filter(to => canMove(board([foe('stalk', 'roots')], [a]), a.uid, to)); };
    expect([reach('canopy'), reach('undergrowth'), reach('roots')]).toEqual([['undergrowth'], ['canopy', 'roots'], ['undergrowth']]);
  });

  it('Given enemies in every fight, when it starts, then each stands in one of the three rows with at most three to a row', () => {
    for (const encounter of Object.values(ENCOUNTERS)) {
      const { foes } = startFight({ deck: [], encounterId: encounter.id, time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
      expect(foes).toHaveLength(encounter.enemies.length);
      for (const f of foes) expect(LAYERS, encounter.id).toContain(f.layer);
      for (const layer of LAYERS) expect(foes.filter(f => f.layer === layer).length, `${encounter.id} ${layer}`).toBeLessThanOrEqual(ROW_SLOTS);
    }
  });

  it('Given a house rat, when the enemy turn ends, then it goes to the emptiest of the three rows', () => {
    const rat = foe('houseRat', 'canopy', 0, { health: 50 });
    const next = endTurn(board([rat], [ally('pebble', 'canopy'), ally('hob', 'canopy', 1), ally('hob', 'undergrowth')]));
    expect(next.foes[0].layer).toBe('roots');
  });

  it('Given Cinder, when she stalks a full Undergrowth, then she marks it, pounces there, and swipes once in each of the three rows', () => {
    const tough = (layer: Layer, slot = 0): Ally => ({ ...ally('fennick', layer, slot), health: 40, maxHealth: 40 });
    const cat = foe('cinder', 'canopy', 0, { health: 500, maxHealth: 500 });
    const stalked = endTurn(board([cat], [tough('canopy'), tough('undergrowth'), tough('undergrowth', 1), tough('roots')]));
    expect(stalked.foes[0].mark).toBe('undergrowth');
    const pounced = endTurn(stalked);
    expect(pounced.foes[0].layer).toBe('undergrowth');
    const swiped = endTurn(pounced);
    const lost = (uid: string) => pounced.allies.find(a => a.uid === uid)!.health - swiped.allies.find(a => a.uid === uid)!.health;
    expect(swiped.allies.map(a => lost(a.uid))).toEqual([SWIPE_DAMAGE, SWIPE_DAMAGE, 0, SWIPE_DAMAGE]);
    expect(swiped.burdock.health).toBe(24);
  });

  it('Given a stalking Cinder, when she is snared, then the marked Undergrowth is safe and the mark goes', () => {
    const cat = foe('cinder', 'canopy', 0, { health: 500, mark: 'undergrowth' });
    const snared = playCard(board([cat], [ally('hob', 'undergrowth')], { enemyTurns: 1, hand: [card('brambleSnare')] }), 0, { foeUid: cat.uid });
    const next = endTurn(snared);
    expect(next.foes[0]).toMatchObject({ layer: 'canopy' });
    expect(next.foes[0].mark).toBeUndefined();
    expect(next.allies[0].health).toBe(4);
  });

  it('Given enemies in all rows, when Delve or Gust is played, then Delve hits the Roots and Undergrowth and Gust the Canopy', () => {
    const start = () => board(LAYERS.map(layer => foe('stalk', layer)), [], { hand: [card('delve'), card('gust')] });
    expect(playCard(start(), 0).foes.map(f => f.health)).toEqual([5, 4, 4]);
    expect(playCard(start(), 1).foes.map(f => f.health)).toEqual([3, 5, 5]);
    expect(CARDS.delve.text).toContain('in the roots and the undergrowth');
  });

  it('Given Delve burrowed under a Scurry host, when the host moves to the Undergrowth and falls, then Delve comes out there', () => {
    const host = ally('wick', 'canopy');
    const tucked = playCard(board([foe('barnRat', 'undergrowth', 0, { health: 90 })], [host], { hand: [card('delve')] }), 0, { allyUid: host.uid });
    const next = endTurn(moveAlly(tucked, host.uid, 'undergrowth'));
    expect(next.allies.map(a => [a.card.defId, a.layer])).toEqual([['delve', 'undergrowth']]);
  });
});
