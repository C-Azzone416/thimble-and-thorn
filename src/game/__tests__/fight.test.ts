import { describe, expect, it } from 'vitest';
import { allyAttack, cannotPlayReason, endTurn, foeIntents, isHome, moveAlly, playCard, startFight, useBurdock } from '../fight';
import { KEYWORD_HELP } from '../keywords';
import type { CardInstance, FightState } from '../types';

let n = 0;
const card = (defId: string, upgraded = false): CardInstance => ({ uid: `t${++n}`, defId, upgraded });

function fightWithHand(defIds: string[], encounterId = 'creep', time: FightState['time'] = 'day'): FightState {
  const state = startFight({ deck: [card('forage')], encounterId, time, burdockHealth: 24, burdockMax: 24, seed: 1 });
  return { ...state, hand: defIds.map((id) => card(id)), drawPile: Array.from({ length: 10 }, () => card('forage')), discard: [] };
}

describe('starting a fight', () => {
  it('draws a hand, sets acorns and places the enemies', () => {
    const deck = Array.from({ length: 10 }, (_, i) => card(i % 2 ? 'tansy' : 'hob'));
    const s = startFight({ deck, encounterId: 'creep', time: 'dawn', burdockHealth: 20, burdockMax: 24, seed: 3 });
    expect(s.hand).toHaveLength(5);
    expect(s.drawPile).toHaveLength(5);
    expect(s.acorns).toBe(3);
    expect(s.foes.map((f) => f.layer)).toEqual(['undergrowth', 'roots']);
    expect(s.burdock.health).toBe(20);
  });

  it('shuffles the same deck the same way for the same seed', () => {
    const deck = ['tansy', 'sloe', 'hob', 'pebble', 'fennick', 'dewfall', 'pinLance'].map((id) => card(id));
    const a = startFight({ deck, encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 99 });
    const b = startFight({ deck, encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 99 });
    expect(a.hand.map((c) => c.uid)).toEqual(b.hand.map((c) => c.uid));
  });
});

describe('playing cards', () => {
  it('puts creatures in their own layer and spends acorns', () => {
    const s = playCard(fightWithHand(['sloe']), 0);
    expect(s.allies[0].layer).toBe('undergrowth');
    expect(s.acorns).toBe(1);
  });

  it('refuses cards you cannot afford', () => {
    const s = { ...fightWithHand(['sloe']), acorns: 1 };
    expect(cannotPlayReason(s, 0)).toMatch(/acorns/);
  });

  it('refuses a fourth creature in a full row', () => {
    let s = { ...fightWithHand(['fennick', 'fennick', 'fennick', 'fennick']), acorns: 10 };
    s = playCard(s, 0);
    s = playCard(s, 0);
    s = playCard(s, 0);
    expect(cannotPlayReason(s, 0)).toMatch(/full/);
  });

  it('gear needs a creature without gear and adds its stats', () => {
    let s = { ...fightWithHand(['hob', 'pinLance', 'thimbleHelm']), acorns: 10 };
    expect(cannotPlayReason(s, 1)).toMatch(/creatures/);
    s = playCard(s, 0);
    const hob = s.allies[0];
    s = playCard(s, 0, { allyUid: hob.uid });
    // 2 + 2 from the lance + 1 for standing at home
    expect(allyAttack(s, s.allies[0])).toBe(5);
    expect(cannotPlayReason(s, 0, { allyUid: hob.uid })).toMatch(/already/);
  });

  it('Den counts the other creatures in the row', () => {
    let s = { ...fightWithHand(['sloe', 'fennick', 'fennick']), acorns: 10 };
    s = playCard(s, 0);
    expect(allyAttack(s, s.allies[0])).toBe(4);
    s = playCard(s, 0, { layer: 'undergrowth' });
    s = playCard(s, 0, { layer: 'undergrowth' });
    expect(allyAttack(s, s.allies[0])).toBe(6);
  });

  it('Wake bonuses apply only at their time of day', () => {
    const dusk = playCard(fightWithHand(['sloe'], 'creep', 'dusk'), 0);
    const dawn = playCard(fightWithHand(['sloe'], 'creep', 'dawn'), 0);
    expect(allyAttack(dusk, dusk.allies[0])).toBe(6);
    expect(allyAttack(dawn, dawn.allies[0])).toBe(4);
  });

  it('Thrown Acorn damages and can drive off an enemy', () => {
    let s = { ...fightWithHand(['thrownAcorn', 'thrownAcorn']), acorns: 10 };
    const target = s.foes[0];
    s = playCard(s, 0, { foeUid: target.uid });
    expect(s.foes.find((f) => f.uid === target.uid)?.health).toBe(3);
    s = playCard(s, 0, { foeUid: target.uid });
    expect(s.foes.find((f) => f.uid === target.uid)).toBeUndefined();
  });

  it('upgraded creatures are stronger', () => {
    const s = startFight({ deck: [card('hob', true)], encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
    const played = playCard(s, 0);
    expect(played.allies[0].maxHealth).toBe(5);
    expect(allyAttack(played, played.allies[0])).toBe(4);
  });
});

describe('ending the turn', () => {
  it('accepts an old save without turn events and replaces events on each turn', () => {
    const old = JSON.parse(JSON.stringify(fightWithHand([]))) as FightState;
    delete old.lastTurnEvents;
    const first = endTurn(old);
    expect(first.lastTurnEvents?.length).toBeGreaterThan(0);
    const second = endTurn(first);
    expect(second.lastTurnEvents).toBeDefined();
    expect(old.lastTurnEvents).toBeUndefined();
  });

  it('records guard, prickles, strikes and growth with their original log text', () => {
    let s = { ...fightWithHand(['hob', 'thimbleHelm']), acorns: 10 };
    s = playCard(s, 0);
    s = playCard(s, 0, { allyUid: s.allies[0].uid });
    const before = s;
    s = endTurn(s);
    for (const kind of ['strike', 'guard', 'prickly', 'growth', 'turn']) {
      expect(s.lastTurnEvents?.some(e => e.kind === kind)).toBe(true);
    }
    expect(s.lastTurnEvents!.find(e => e.kind === 'growth')?.text).toBe('Bindweed grows.');
    expect(s.lastTurnEvents!.map(e => e.text)).toEqual(s.log.slice(before.log.length));
  });

  it('records snare, knockout and Burdock falling', () => {
    let s = playCard(fightWithHand(['fennick'], 'barnRats'), 0, { layer: 'undergrowth' });
    s.foes[0].snared = true;
    s.allies[0].health = 1;
    s.burdock.health = 1;
    s = endTurn(s);
    for (const kind of ['snare', 'knockout', 'fall']) expect(s.lastTurnEvents?.some(e => e.kind === kind)).toBe(true);
  });

  it('records enemies driven off and the clear outcome', () => {
    let s = playCard(fightWithHand(['sloe'], 'creep'), 0);
    s.foes = [s.foes[0]];
    s.foes[0].health = 1;
    s = endTurn(s);
    for (const kind of ['drivenOff', 'clear']) expect(s.lastTurnEvents?.some(e => e.kind === kind)).toBe(true);
  });

  it('records the new front foe only when a front is driven off and a foe remains', () => {
    let s = playCard(fightWithHand(['sloe'], 'creep'), 0);
    const front = { ...s.foes[0], uid: 'front', layer: 'undergrowth' as const, health: 1 };
    const back = { ...front, uid: 'back', health: 20, maxHealth: 20 };
    s.foes = [front, back];
    const before = s;
    s = endTurn(s);
    const advance = s.lastTurnEvents!.find(e => e.kind === 'advance');
    expect(advance).toEqual({ kind: 'advance', source: 'back', target: 'back', text: 'Bindweed steps up to the front of the undergrowth.' });
    expect(s.lastTurnEvents!.findIndex(e => e.kind === 'drivenOff')).toBeLessThan(s.lastTurnEvents!.indexOf(advance!));
    expect(s.lastTurnEvents!.map(e => e.text)).toEqual(s.log.slice(before.log.length));

    const emptyRow = endTurn({ ...before, foes: [front] });
    expect(emptyRow.lastTurnEvents!.some(e => e.kind === 'advance')).toBe(false);
  });

  it('does not advance the front when a back foe is removed', () => {
    let s = playCard(fightWithHand(['tansy'], 'creep'), 0);
    const front = { ...s.foes[0], uid: 'front', layer: 'canopy' as const, health: 20, maxHealth: 20 };
    s.foes = [front, { ...front, uid: 'back', health: 1 }];
    s = endTurn(s);
    expect(s.lastTurnEvents!.some(e => e.kind === 'advance')).toBe(false);
  });

  it('records gear snatched, hoarding and a summon', () => {
    let s = { ...fightWithHand(['tansy', 'thimbleHelm'], 'glintsHoard'), acorns: 10, enemyTurns: 2 };
    s = playCard(s, 0);
    s = playCard(s, 0, { allyUid: s.allies[0].uid });
    s.allies[0].guard = 0;
    s.allies[0].health = 20;
    s = endTurn(s);
    for (const kind of ['snatch', 'hoard', 'summon']) expect(s.lastTurnEvents?.some(e => e.kind === kind)).toBe(true);
  });

  it('creatures strike their own row first', () => {
    let s = fightWithHand(['sloe']);
    s = playCard(s, 0);
    s = endTurn(s);
    const weed = s.foes.find((f) => f.layer === 'undergrowth')!;
    // 6 health - 4 damage (3 + 1 at home), then +1 from creeping
    expect(weed.health).toBe(3);
  });

  it('unopposed enemies reach Burdock, and blocked ones hit the front creature', () => {
    let s = fightWithHand(['hob']);
    s = playCard(s, 0);
    expect(foeIntents(s).map((i) => i.targetName).sort()).toEqual(['Burdock', 'Hob']);
    s = endTurn(s);
    expect(s.burdock.health).toBe(22);
    // Hob takes 2 and pricks back for 1
    expect(s.allies[0].health).toBe(2);
  });

  it('a creature in an empty row strikes the nearest row with enemies', () => {
    let s = fightWithHand(['tansy']);
    s = playCard(s, 0);
    s = endTurn(s);
    const weed = s.foes.find((f) => f.layer === 'undergrowth')!;
    // Tansy (2 + 1 at home in the canopy) hits the undergrowth: 6 - 3 + 1 creeping
    expect(weed.health).toBe(4);
  });

  it('Pierce carries extra damage to the next enemy', () => {
    // Hob away from home in the canopy: 2 + 2 from the lance = 4 attack
    let s = { ...fightWithHand(['hob', 'pinLance', 'thrownAcorn'], 'magpieRaid'), acorns: 10 };
    s = playCard(s, 0, { layer: 'canopy' });
    s = playCard(s, 0, { allyUid: s.allies[0].uid });
    const [first, second] = s.foes.filter((f) => f.layer === 'canopy');
    s = playCard(s, 0, { foeUid: first.uid }); // front magpie: 4 - 3 = 1 left
    s = endTurn(s);
    // 1 finishes the front magpie, the other 3 carry on to the next one (4 - 3 = 1),
    // and Hob's prickles finish it when it strikes back
    expect(s.foes.find((f) => f.uid === first.uid)).toBeUndefined();
    expect(s.foes.find((f) => f.uid === second.uid)).toBeUndefined();
    expect(s.log.some((l) => l.includes('prickles'))).toBe(true);
  });

  it('Thimble Helm turns aside the first hit', () => {
    let s = { ...fightWithHand(['hob', 'thimbleHelm']), acorns: 10 };
    s = playCard(s, 0);
    s = playCard(s, 0, { allyUid: s.allies[0].uid });
    s = endTurn(s);
    expect(s.allies[0].health).toBe(7);
  });

  it('magpies snatch gear into the discard pile', () => {
    let s = { ...fightWithHand(['tansy', 'thimbleHelm'], 'magpieRaid'), acorns: 10 };
    s = playCard(s, 0);
    s = playCard(s, 0, { allyUid: s.allies[0].uid });
    s = endTurn(s);
    // first magpie is turned aside by the helm, second one hits and snatches it
    const tansy = s.allies.find((a) => a.card.defId === 'tansy');
    if (tansy) expect(tansy.gear).toBeNull();
    expect([...s.discard, ...s.hand, ...s.drawPile].some((c) => c.defId === 'thimbleHelm')).toBe(true);
  });

  it('draws a new hand and refills acorns', () => {
    let s = fightWithHand(['hob']);
    s = playCard(s, 0);
    s = endTurn(s);
    expect(s.turn).toBe(2);
    expect(s.acorns).toBe(3);
    expect(s.hand).toHaveLength(5);
  });

  it('Burdock falling loses the fight', () => {
    let s = { ...fightWithHand([], 'barnRats'), burdock: { health: 5, maxHealth: 24, abilityUsed: false } };
    s = endTurn(s);
    expect(s.status).toBe('lost');
  });
});

describe('other actions', () => {
  it('Scurry moves a creature once per turn to a neighbouring row', () => {
    let s = fightWithHand(['tansy']);
    s = playCard(s, 0);
    const uid = s.allies[0].uid;
    expect(() => moveAlly(s, uid, 'roots')).toThrow();
    s = moveAlly(s, uid, 'undergrowth');
    expect(s.allies[0].layer).toBe('undergrowth');
    expect(() => moveAlly(s, uid, 'roots')).toThrow();
  });

  it('Burdock can steady one creature per fight', () => {
    let s = fightWithHand(['hob']);
    s = playCard(s, 0);
    s = useBurdock(s, s.allies[0].uid);
    expect(s.allies[0].maxHealth).toBe(6);
    expect(() => useBurdock(s, s.allies[0].uid)).toThrow();
  });

  it('never mutates the state it was given', () => {
    const s = fightWithHand(['hob']);
    const before = JSON.stringify(s);
    endTurn(playCard(s, 0));
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('placing creatures', () => {
  it('can stand in any layer and gets +1 attack only at home', () => {
    let s = { ...fightWithHand(['hob', 'hob']), acorns: 10 };
    s = playCard(s, 0, { layer: 'canopy' });
    s = playCard(s, 0);
    const away = s.allies.find((a) => a.layer === 'canopy')!;
    const home = s.allies.find((a) => a.layer === 'undergrowth')!;
    expect(isHome(away)).toBe(false);
    expect(allyAttack(s, away)).toBe(2);
    expect(allyAttack(s, home)).toBe(3);
  });

  it('takes the front spot unless told otherwise, and refuses a taken spot', () => {
    let s = { ...fightWithHand(['fennick', 'fennick', 'fennick']), acorns: 10 };
    s = playCard(s, 0);
    expect(s.allies[0].slot).toBe(0);
    s = playCard(s, 0, { slot: 2 });
    expect(s.allies[1].slot).toBe(2);
    expect(cannotPlayReason(s, 0, { slot: 2 })).toMatch(/taken/);
    s = playCard(s, 0);
    expect(s.allies[2].slot).toBe(1);
  });

  it('enemies strike whoever stands at the front of their row', () => {
    let s = { ...fightWithHand(['fennick', 'hob']), acorns: 10 };
    s = playCard(s, 0, { layer: 'undergrowth', slot: 2 });
    s = playCard(s, 0, { slot: 0 });
    const hob = s.allies.find((a) => a.card.defId === 'hob')!;
    expect(foeIntents(s).find((i) => i.target === hob.uid)).toBeTruthy();
    s = endTurn(s);
    const fennick = s.allies.find((a) => a.card.defId === 'fennick')!;
    expect(fennick.health).toBe(fennick.maxHealth);
  });

  it('Volley shoots past the front enemy to the one at the back', () => {
    let s = { ...fightWithHand(['tansy'], 'magpieRaid'), acorns: 10 };
    const row = s.foes.filter((f) => f.layer === 'canopy');
    expect(row.length).toBeGreaterThan(1);
    const [front, back] = [row[0], row[row.length - 1]];
    s = playCard(s, 0);
    s = endTurn(s);
    expect(s.foes.find((f) => f.uid === front.uid)?.health).toBe(front.health);
    expect(s.foes.find((f) => f.uid === back.uid)?.health ?? 0).toBeLessThan(back.health);
  });

  it('Scurry can pick the spot in the next row', () => {
    let s = { ...fightWithHand(['tansy']), acorns: 10 };
    s = playCard(s, 0);
    s = moveAlly(s, s.allies[0].uid, 'undergrowth', 2);
    expect(s.allies[0]).toMatchObject({ layer: 'undergrowth', slot: 2 });
  });
});

describe('Burrow', () => {
  function tucked(host = 'hob', encounter = 'creep', time: FightState['time'] = 'day') {
    let s = { ...fightWithHand([host, 'delve', 'delve', 'dewfall', 'pinLance'], encounter, time), acorns: 20 };
    s = playCard(s, 0);
    const uid = s.allies[0].uid;
    s = playCard(s, 0, { allyUid: uid });
    return s;
  }

  it('tucks under an ally and rejects occupied, wrong-row and nested hosts', () => {
    const s = tucked();
    const host = s.allies[0];
    expect(host.burrowed?.card.defId).toBe('delve');
    expect(s.allies).toHaveLength(1);
    expect(cannotPlayReason(s, 0, { allyUid: host.uid })).toMatch(/already/);
    const empty = structuredClone(s);
    delete empty.allies[0].burrowed;
    expect(cannotPlayReason(empty, 0, { allyUid: host.uid, layer: 'roots' })).toMatch(/row/);
    expect(cannotPlayReason(s, 0, { allyUid: host.burrowed!.uid })).toBeTruthy();
    expect(cannotPlayReason(s, 2, { allyUid: host.burrowed!.uid })).toBeTruthy();
  });

  it('can go under an ally in any row and still deals its on-play damage, as the glossary and card say', () => {
    let s = { ...fightWithHand(['tansy', 'delve']), acorns: 20 };
    s = playCard(s, 0);
    const host = s.allies[0];
    expect(host.layer).toBe('canopy');
    const before = s.foes.map(f => [f.layer, f.health]);
    s = playCard(s, 0, { allyUid: host.uid });
    expect(s.allies[0].burrowed?.card.defId).toBe('delve');
    expect(s.foes.map(f => [f.layer, f.health])).toEqual(before.map(([layer, health]) => [layer, layer === 'canopy' ? health : Number(health) - 1]));
    expect(KEYWORD_HELP.burrow).toContain('under an ally in any row');
  });

  it('does not strike, get hit, count for Den, or receive a row heal', () => {
    let s = tucked('sloe', 'creep', 'dawn');
    const host = s.allies[0];
    const hidden = host.burrowed!;
    host.health = 1;
    expect(allyAttack(s, host)).toBe(4);
    s = playCard(s, 1, { allyUid: host.uid });
    expect(s.allies[0].health).toBe(3);
    expect(s.allies[0].burrowed).toEqual(hidden);
    s = endTurn(s);
    expect(s.lastTurnEvents!.some(e => e.source === hidden.uid)).toBe(false);
    expect(s.lastTurnEvents!.some(e => e.target === hidden.uid)).toBe(false);
  });

  it('emerges on knockout and can be hit by a later foe', () => {
    let s = tucked('tansy', 'magpieRaid');
    const host = s.allies[0];
    const hidden = host.burrowed!;
    host.health = 1;
    host.baseAttack = 0;
    s.foes.forEach(f => { f.health = 20; f.attack = 1; });
    s = endTurn(s);
    const emerged = s.allies.find(a => a.uid === hidden.uid)!;
    expect(emerged).toMatchObject({ layer: host.layer, slot: host.slot, movedThisTurn: false, health: 4 });
    expect(s.lastTurnEvents!.find(e => e.kind === 'emerge')).toMatchObject({ source: host.uid, target: hidden.uid, amount: 5 });
    expect(s.lastTurnEvents!.some(e => e.kind === 'strike' && e.target === hidden.uid)).toBe(true);
    expect(s.lastTurnEvents!.some(e => e.kind === 'strike' && e.source === hidden.uid)).toBe(false);
  });

  it('moves with a Scurry host', () => {
    let s = tucked('tansy');
    const uid = s.allies[0].uid;
    s = moveAlly(s, uid, 'undergrowth', 2);
    expect(s.allies[0].burrowed).toEqual({ uid: s.allies[0].burrowed!.uid, card: s.allies[0].burrowed!.card });
  });

  it('applies home and wake bonuses after emergence', () => {
    let s = tucked('hob', 'creep', 'dusk');
    const host = s.allies[0];
    const hidden = host.burrowed!;
    hidden.card.defId = 'sloe';
    host.layer = 'undergrowth';
    host.health = 1;
    host.baseAttack = 0;
    s.foes.forEach(f => { f.health = 30; f.attack = 2; });
    s = endTurn(s);
    const emerged = s.allies.find(a => a.uid === hidden.uid)!;
    expect(allyAttack(s, emerged)).toBe(6);
    expect(emerged.movedThisTurn).toBe(false);
  });

  it('accepts an old save with no burrowed field', () => {
    let s = playCard(fightWithHand(['hob']), 0);
    delete s.allies[0].burrowed;
    s = endTurn(JSON.parse(JSON.stringify(s)));
    expect(s.allies[0].card.defId).toBe('hob');
  });
});
