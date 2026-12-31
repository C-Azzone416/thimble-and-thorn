import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FightScreen } from '../../ui/FightScreen';
import { RestScreen } from '../../ui/StopScreens';
import { litRows, playbackFrame, turnSummary, unitNames } from '../../ui/playback';
import { forecastTurn } from '../../ui/forecast';
import { balanceStats } from '../balance';
import { botRun } from '../bot';
import { CARDS, STARTING_DECK, cardDef } from '../cards';
import { ENCOUNTERS, ENEMIES, NINE_LIVES_HEALTH, POUNCE_DAMAGE, SLIPPERY_MAX, SNAP_DAMAGE, SWIPE_DAMAGE, TOLL_DAMAGE, enemyDef } from '../enemies';
import { cannotPlayReason, createAlly, endTurn, foeIntents, isHidden, moveAlly, playCard, startFight } from '../fight';
import { ENEMY_TRAIT_HELP, TRAIT_NAMES } from '../keywords';
import { HOUSE_BOSSES, generateMap } from '../mapgen';
import { Rng } from '../rng';
import {
  AREAS, POUCH_OFFER, bossName, chooseNode, enterNextArea, entryHealAmount, fightAction, loadRun, newHouseRun, newRun, newWildwoodRun, nextChoices, type RunState,
} from '../run';
import { LAYERS, type Ally, type CardInstance, type FightState, type Foe, type Layer } from '../types';

// The scenarios of docs/act-3/design.md, run against the product code.

const card = (defId: string, uid = defId): CardInstance => ({ uid, defId, upgraded: false });
const ally = (defId: string, layer: Layer, slot = 0, over: Partial<Ally> = {}): Ally => ({ ...createAlly(`a-${defId}-${layer}${slot}`, card(defId, `${defId}-${layer}${slot}`), layer, slot), ...over });
const foe = (defId: string, layer: Layer, slot = 0, over: Partial<Foe> = {}): Foe => {
  const { attack, health } = enemyDef(defId);
  return { uid: `${defId}-${layer}${slot}`, defId, layer, slot, attack, health, maxHealth: health, snared: false, ...over };
};
/** A fight in the house with exactly these units. A far-off tough Stalk keeps it going. */
function board(foes: Foe[], allies: Ally[] = [], over: Partial<FightState> = {}): FightState {
  const state = startFight({ deck: [], encounterId: 'brokenWindow', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
  return { ...state, foes, allies, acorns: 10, ...over };
}
const keeper = (layer: Layer = 'roots') => foe('stalk', layer, 2, { health: 90, maxHealth: 90 });
const kinds = (state: FightState) => state.lastTurnEvents!.map(e => e.kind);
const byId = (state: FightState, uid: string) => state.foes.find(f => f.uid === uid);
/** Wins the current fight at once through a real card play. */
function winFight(run: RunState): RunState {
  const ready = structuredClone(run);
  ready.fight!.foes = [foe('stalk', 'undergrowth', 0, { health: 1 })];
  ready.fight!.hand = [card('thrownAcorn', 'finisher')];
  ready.fight!.acorns = 1;
  return fightAction(ready, { type: 'play', handIndex: 0, target: { foeUid: ready.fight!.foes[0].uid } });
}
function atBoss(run: RunState): RunState {
  const boss = run.map.find(n => n.kind === 'boss')!;
  const before = run.map.find(n => n.next?.includes(boss.id))!;
  return chooseNode({ ...run, path: [before.id], screen: { type: 'map' } }, boss.id);
}

describe('the run', () => {
  it('Beating Mother Morel leads to Act 3', () => {
    const fight = atBoss({ ...newWildwoodRun(5), acornPouch: true, burdock: { health: 9, maxHealth: 24 } });
    expect(fight.fight!.encounterId).toBe('morelsRing');
    const won = winFight(fight);
    expect(won.screen.type).toBe('transition');
    expect(entryHealAmount(won)).toBe(4);
    const house = enterNextArea(loadRun(JSON.stringify(won))!);
    expect(house.area).toBe('The Old House');
    expect(AREAS.house.act).toBe(3);
    expect(house.screen.type).toBe('map');
    expect(house.fight).toBeNull();
    expect(house.path).toEqual([]);
    expect([house.deck, house.hazelnuts, house.acornPouch]).toEqual([won.deck, won.hazelnuts, true]);
    expect(house.burdock).toEqual({ health: 13, maxHealth: 24 });
    expect(nextChoices(house).map(n => n.encounterId)).toEqual(['brokenWindow']);
    expect(bossName(house)).toBe('Cinder');
  });

  it('always finds a trader in the house, even after a Wildwood that had one', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const run: RunState = { ...newWildwoodRun(seed), screen: { type: 'transition' } };
      expect(run.map.some(n => n.kind === 'trader')).toBe(true);
      expect(enterNextArea(run).map.some(n => n.kind === 'trader')).toBe(true);
    }
  });

  it('Beating Cinder wins the run', () => {
    const fight = atBoss(newHouseRun(5));
    expect(fight.fight!.encounterId).toBe('cindersHearth');
    expect(winFight(fight).screen.type).toBe('victory');
  });

  it('declines a save waiting to leave the last area', () => {
    const run = { ...newHouseRun(5), screen: { type: 'transition' as const } };
    expect(() => enterNextArea(run)).toThrow('Not ready to leave this area.');
    expect(loadRun(JSON.stringify(run))).toBeNull();
  });

  it('A saved Act 3 fight resumes', () => {
    let webbed = 0, marked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const points: RunState[] = [];
      const end = botRun(newHouseRun(seed), 2000, undefined, (_, after) => {
        if (after.screen.type !== 'fight') return;
        const web = after.fight!.allies.some(a => a.webbed), mark = after.fight!.foes.some(f => f.mark);
        if (web) webbed++;
        if (mark) marked++;
        if ((web || mark) && points.length < 3) points.push(after);
      });
      for (const point of points) {
        expect(loadRun(JSON.stringify(point))).toEqual(JSON.parse(JSON.stringify(point)));
        // The bot's own route draws start over, so compare the fight, not the rest of the run.
        const finish = (run: RunState) => { while (run.screen.type === 'fight') run = fightAction(run, { type: 'endTurn' }); return run; };
        expect(JSON.stringify(finish(loadRun(JSON.stringify(point))!))).toBe(JSON.stringify(finish(point)));
      }
      expect(['victory', 'defeat']).toContain(end.screen.type);
    }
    expect(webbed).toBeGreaterThan(0);
    expect(marked).toBeGreaterThan(0);
  });

  it('A saved Act 3 fight resumes just after a pot spider stayed hidden', () => {
    const start = atBoss(newHouseRun(5));
    start.fight!.foes = [foe('potSpider', 'undergrowth', 0), keeper()];
    start.fight!.allies = [ally('hob', 'canopy')];
    const run = fightAction(start, { type: 'endTurn' });
    expect(kinds(run.fight!)).toContain('lurk');
    const loaded = loadRun(JSON.stringify(run))!;
    expect(loaded).toEqual(JSON.parse(JSON.stringify(run)));
    expect(fightAction(loaded, { type: 'endTurn' }).fight).toEqual(fightAction(run, { type: 'endTurn' }).fight);
  });

  it('declines damaged house fields in a saved fight', () => {
    const run = atBoss(newHouseRun(5));
    run.fight!.allies = [ally('hob', 'undergrowth', 0, { webbed: true })];
    run.fight!.foes[0] = { ...run.fight!.foes[0], mark: 'undergrowth', returned: true };
    expect(loadRun(JSON.stringify(run))).not.toBeNull();
    for (const damage of [
      (r: any) => { r.fight.allies[0].webbed = 'yes'; },
      (r: any) => { r.fight.foes[0].mark = 'attic'; },
      (r: any) => { r.fight.foes[0].returned = 1; },
    ]) {
      const bad = structuredClone(run);
      damage(bad);
      expect(loadRun(JSON.stringify(bad))).toBeNull();
    }
  });
});

describe('the map', () => {
  it('The same seed gives the same map', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const map = generateMap('house', new Rng(seed), true);
      expect(generateMap('house', new Rng(seed), true)).toEqual(map);
      const fights = map.filter(n => n.kind === 'fight').map(n => n.encounterId!);
      expect(new Set(fights).size).toBe(fights.length);
      expect(map[0].encounterId).toBe('brokenWindow');
      expect(HOUSE_BOSSES).toContain(map.at(-1)!.encounterId);
      expect(map.some(n => n.kind === 'trader')).toBe(true);
      expect(map.every(n => !n.encounterId || ENCOUNTERS[n.encounterId].house)).toBe(true);
    }
  });

  it('offers the risky pantry on some maps, always with a way round, and every other fight somewhere', () => {
    const seen = new Set<string>();
    let pantries = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const map = generateMap('house', new Rng(seed), true);
      map.forEach(n => n.encounterId && seen.add(n.encounterId));
      if (!map.some(n => n.encounterId === 'lockedPantry')) continue;
      pantries++;
      const reaches = (id: string): boolean => {
        const node = map.find(n => n.id === id)!;
        return node.encounterId !== 'lockedPantry' && (node.kind === 'boss' || node.next!.some(reaches));
      };
      expect(reaches(map[0].id)).toBe(true);
    }
    expect(pantries).toBeGreaterThan(40);
    expect([...seen].sort()).toEqual(Object.values(ENCOUNTERS).filter(e => e.house).map(e => e.id).sort());
  });
});

describe('the enemies', () => {
  it('Web: a struck creature misses its next attack, then attacks again', () => {
    const start = board([foe('webSpider', 'undergrowth', 0, { health: 50 }), keeper()], [ally('hob', 'undergrowth', 0, { health: 20, maxHealth: 20 })]);
    const first = endTurn(start);
    expect(first.allies[0].webbed).toBe(true);
    const spider = byId(first, 'webSpider-undergrowth0')!;
    const second = endTurn({ ...first, foes: [{ ...spider, snared: true }, first.foes[1]] });
    expect(second.lastTurnEvents!.filter(e => e.kind === 'strike')).toEqual([]);
    expect(kinds(second)).toContain('webbed');
    expect(second.allies[0].webbed).toBeUndefined();
    expect(endTurn(second).lastTurnEvents!.some(e => e.kind === 'strike' && e.source === start.allies[0].uid)).toBe(true);
  });

  it('Web: a guarded hit does not web', () => {
    const next = endTurn(board([foe('webSpider', 'undergrowth'), keeper()], [ally('pebble', 'undergrowth', 0, { guard: 1 })]));
    expect(next.allies[0].webbed).toBeUndefined();
  });

  it('Flutter: strikes the back creature of its row', () => {
    const start = board([foe('clothesMoth', 'undergrowth', 0, { health: 50 }), keeper()], [ally('pebble', 'undergrowth', 0), ally('hob', 'undergrowth', 2)]);
    expect(foeIntents(start)[0].targetName).toBe('Hob');
    const next = endTurn(start);
    expect(next.allies.map(a => a.health)).toEqual([6, 2]);
  });

  it('Slippery: a hit costs at most 2 health, and a small one its full amount', () => {
    const start = board([foe('silverfish', 'undergrowth')], [], { hand: [card('thrownAcorn')] });
    const uid = start.foes[0].uid;
    expect(playCard(start, 0, { foeUid: uid }).foes[0].health).toBe(6 - SLIPPERY_MAX);
    const struck = endTurn(board([foe('silverfish', 'undergrowth')], [ally('fennick', 'roots')]));
    expect(struck.foes[0].health).toBe(5);
  });

  it('Lurk: nothing hurts it from another row, and the log says why', () => {
    const start = board([foe('potSpider', 'undergrowth'), foe('silverfish', 'undergrowth', 1)], [ally('hob', 'canopy', 0, { baseAttack: 9 })], { hand: [card('struckMatch'), card('thrownAcorn')] });
    const spider = (state: FightState) => byId(state, 'potSpider-undergrowth0')!.health;
    const full = spider(start);
    const burned = playCard(start, 0, { foeUid: 'silverfish-undergrowth1' });
    expect([spider(burned), byId(burned, 'silverfish-undergrowth1')!.health]).toEqual([full, 4]);
    expect(burned.log).toContain('Pot spider stays in its pot. Lurk: no damage.');
    // A trick aimed at it is refused, so the card is not wasted.
    expect(cannotPlayReason(start, 1, { foeUid: 'potSpider-undergrowth0' })).toBe('Pot spider is hidden. Put a creature in its row first.');
    expect(cannotPlayReason(start, 1, { foeUid: 'silverfish-undergrowth1' })).toBeNull();
    const struck = endTurn(start);
    expect(spider(struck)).toBe(full);
    expect(struck.lastTurnEvents!.slice(0, 2)).toMatchObject([{ kind: 'lurk', target: 'potSpider-undergrowth0' }, { kind: 'strike', shown: 0 }]);
  });

  it('Lurk: no damage trick is spent when all it would hit is hidden', () => {
    const hidden = 'Pot spider is hidden. Put a creature in its row first.';
    const pot = foe('potSpider', 'canopy', 1), front = foe('silverfish', 'canopy', 0), other = foe('silverfish', 'undergrowth');
    const hand = Object.values(CARDS).filter(c => ['damageEnemy', 'damageFoeRow', 'damageRow', 'damageCrowdedRears'].includes(c.trick?.type ?? '')).map(c => card(c.id));
    expect(hand.map(c => c.defId).sort()).toEqual(['gust', 'struckMatch', 'thrownAcorn', 'windfall']);
    const why = (id: string, foes: Foe[], allies: Ally[] = [], foeUid = pot.uid) => {
      const state = board(foes, allies, { hand });
      const index = hand.findIndex(c => c.defId === id);
      const reason = cannotPlayReason(state, index, { foeUid });
      if (reason) expect(() => playCard(state, index, { foeUid })).toThrow(reason);
      return reason;
    };
    // Aimed at the spider: refused, alone in its row or not. Aimed at a neighbour, a match still burns the row.
    for (const id of ['thrownAcorn', 'struckMatch']) {
      expect(why(id, [pot, other])).toBe(hidden);
      expect(why(id, [front, pot])).toBe(hidden);
      expect(why(id, [front, pot], [], front.uid)).toBeNull();
      expect(why(id, [pot, other], [ally('hob', 'canopy')])).toBeNull();
    }
    // Not aimed: refused only when every enemy it would reach is hidden.
    expect(why('gust', [pot, other])).toBe(hidden);
    expect(why('gust', [front, pot])).toBeNull();
    expect(why('gust', [other])).toBeNull();
    expect(why('windfall', [front, pot])).toBe(hidden);
    expect(why('windfall', [front, pot, other, foe('silverfish', 'undergrowth', 1)])).toBeNull();
    expect(why('windfall', [pot, other])).toBeNull();
    for (const id of ['gust', 'windfall']) expect(why(id, [front, pot], [ally('hob', 'canopy')])).toBeNull();
    // A snare still holds it, and a creature that hits its own row as it arrives opens the pot first.
    expect(cannotPlayReason(board([pot], [], { hand: [card('brambleSnare')] }), 0, { foeUid: pot.uid })).toBeNull();
    expect(playCard(board([pot], [], { hand: [card('quill')] }), 0, { layer: 'canopy' }).foes[0].health).toBe(pot.health - 1);
  });

  it('Lurk: a creature in its row opens it to every hit, until the last one there is knocked out', () => {
    const start = board([foe('potSpider', 'undergrowth', 0, { health: 50 }), keeper()], [ally('wick', 'canopy'), ally('hob', 'canopy', 0, { baseAttack: 5 })], { hand: [card('thrownAcorn'), card('fennick')] });
    const spider = (state: FightState) => byId(state, 'potSpider-undergrowth0')!.health;
    for (const open of [moveAlly(start, start.allies[0].uid, 'undergrowth'), playCard(start, 1, { layer: 'undergrowth' })]) {
      const hit = playCard(open, 0, { foeUid: 'potSpider-undergrowth0' });
      expect(spider(hit)).toBe(50 - 3);
      expect(spider(endTurn(hit))).toBeLessThanOrEqual(50 - 3 - 5);
    }
    const alone = endTurn(board([foe('potSpider', 'undergrowth', 0, { health: 50, attack: 9 }), keeper()], [ally('hob', 'undergrowth', 0, { baseAttack: 1 })], { hand: [card('thrownAcorn')], drawPile: [card('thrownAcorn', 'next')] }));
    expect([alone.allies.length, isHidden(alone, alone.foes[0])]).toEqual([0, true]);
  });

  it('Lurk: works whichever row it stands in, and its strike still lands', () => {
    for (const layer of LAYERS) {
      expect(endTurn(board([foe('potSpider', layer), keeper()])).burdock.health).toBe(24 - ENEMIES.potSpider.attack);
      expect(isHidden(board([foe('potSpider', layer)], [ally('hob', layer)]), foe('potSpider', layer))).toBe(false);
    }
  });

  it('spiders stand in most of the house fights, and both kinds are met', () => {
    const house = Object.values(ENCOUNTERS).filter(e => e.house);
    const withSpider = house.filter(e => e.enemies.some(x => /Spider$/.test(x.defId)));
    expect(withSpider.length).toBeGreaterThan(house.length / 2);
    for (const id of ['webSpider', 'potSpider']) expect(house.filter(e => e.enemies.some(x => x.defId === id)).length).toBeGreaterThanOrEqual(3);
  });

  it('Skitter: moves to the row with the fewest of your creatures, and otherwise stays', () => {
    const start = board([foe('houseRat', 'undergrowth', 0, { health: 50 })], [ally('pebble', 'undergrowth'), ally('hob', 'canopy')]);
    const next = endTurn(start);
    expect(next.foes[0]).toMatchObject({ layer: 'roots', slot: 0 });
    expect(endTurn(next).foes[0].layer).toBe('roots');
  });

  it('Skitter: picks the emptiest row when several have fewer of your creatures', () => {
    const crowd = [...[0, 1, 2].map(slot => ally('pebble', 'undergrowth', slot)), ...[0, 1].map(slot => ally('hob', 'canopy', slot)), ally('hob', 'roots')];
    expect(endTurn(board([foe('houseRat', 'undergrowth', 0, { health: 90 })], crowd)).foes[0].layer).toBe('roots');
  });

  it('Skitter: never enters a full row', () => {
    const full = [0, 1, 2].map(slot => foe('stalk', 'roots', slot, { health: 90 }));
    const rat = foe('houseRat', 'canopy', 0, { health: 50 });
    const crowd = [ally('pebble', 'canopy'), ally('hob', 'canopy', 1), ally('hob', 'undergrowth')];
    expect(byId(endTurn(board([rat, ...full], crowd)), rat.uid)!.layer).toBe('undergrowth');
  });

  it('Toll: every third enemy turn it hurts Burdock through any number of blockers', () => {
    let state = board([foe('deathwatch', 'undergrowth', 0, { health: 90, maxHealth: 90 })], LAYERS.map(layer => ally('pebble', layer)));
    const health = [];
    for (let turn = 0; turn < 6; turn++) { state = endTurn(state); health.push(state.burdock.health); }
    expect(health).toEqual([24, 24, 24 - TOLL_DAMAGE, 24 - TOLL_DAMAGE, 24 - TOLL_DAMAGE, 24 - 2 * TOLL_DAMAGE]);
    const last = endTurn(board([foe('deathwatch', 'undergrowth')], [], { enemyTurns: 2, burdock: { health: TOLL_DAMAGE, maxHealth: 24, abilityUsed: false } }));
    expect(last.status).toBe('lost');
  });

  it('Snap: the first creature played or moved into the row springs the trap', () => {
    const traps = () => [foe('mousetrap', 'undergrowth'), keeper()];
    const played = playCard(board(traps(), [], { hand: [card('pebble')] }), 0, { layer: 'undergrowth', slot: 1 });
    expect(played.allies[0].health).toBe(6 - (SNAP_DAMAGE - 1)); // Thick skin
    expect(played.foes.map(f => f.defId)).toEqual(['stalk']);
    const killed = playCard(board(traps(), [], { hand: [card('fennick')] }), 0, { layer: 'undergrowth', slot: 1 });
    expect(killed.allies).toEqual([]);
    expect(killed.discard.map(c => c.defId)).toEqual(['fennick']);
    const runner = ally('wick', 'canopy', 0, { guard: 1 });
    const moved = moveAlly(board(traps(), [runner]), runner.uid, 'undergrowth');
    expect(moved.allies[0]).toMatchObject({ health: 2, guard: 0, layer: 'undergrowth' });
    expect(moved.foes.map(f => f.defId)).toEqual(['stalk']);
    const elsewhere = playCard(board(traps(), [], { hand: [card('pebble')] }), 0, { layer: 'roots', slot: 0 });
    expect(elsewhere.foes).toHaveLength(2);
  });

  it('Snap: burrowing under another creature does not spring it, and the last trap can win the fight', () => {
    const host = ally('hob', 'undergrowth');
    const tucked = playCard(board([foe('mousetrap', 'undergrowth', 0, { health: 9 })], [host], { hand: [card('delve')] }), 0, { allyUid: host.uid });
    expect(tucked.foes).toHaveLength(1);
    expect(playCard(board([foe('mousetrap', 'undergrowth')], [], { hand: [card('pebble')] }), 0, { layer: 'undergrowth' }).status).toBe('won');
  });
});

describe('Cinder', () => {
  const cinder = (over: Partial<Foe> = {}) => foe('cinder', 'undergrowth', 0, { health: 200, maxHealth: 200, ...over });

  it('announces her moves: stalks the fullest row, then pounces there, then swipes', () => {
    const allies = [ally('pebble', 'roots', 0, { health: 60, maxHealth: 60 }), ally('hob', 'roots', 1), ally('fennick', 'canopy', 0, { health: 9, maxHealth: 9 })];
    const start = board([cinder()], allies);
    expect(forecastTurn(start).intents.get(start.foes[0].uid)!.text).toBe('Marks Roots · no attack');
    const stalked = endTurn(start);
    expect(stalked.foes[0]).toMatchObject({ mark: 'roots', layer: 'undergrowth' });
    expect(stalked.allies.map(a => a.health)).toEqual([60, 4, 9]);
    const intent = forecastTurn(stalked).intents.get(start.foes[0].uid)!;
    expect(intent.text).toBe(`Pounces on Roots · ${POUNCE_DAMAGE - 1}`);
    expect(intent.detail).toContain('Next turn she swipes every row.');
    const pounced = endTurn(stalked);
    expect(pounced.foes[0]).toMatchObject({ layer: 'roots', slot: 0 });
    expect(pounced.foes[0].mark).toBeUndefined();
    expect(pounced.allies.map(a => a.health)).toEqual([60 - (POUNCE_DAMAGE - 1), 4, 9]);
    expect(forecastTurn(pounced).intents.get(start.foes[0].uid)!.text).toContain('Swipes every row');
    const swiped = endTurn(pounced);
    expect(swiped.allies.map(a => a.health)).toEqual([60 - (POUNCE_DAMAGE - 1) - (SWIPE_DAMAGE - 1), 4, 9 - SWIPE_DAMAGE]);
    expect(swiped.burdock.health).toBe(24);
    expect(forecastTurn(swiped).intents.get(start.foes[0].uid)!.text).toMatch(/^Marks /);
  });

  it('carries damage beyond the front creature on to Burdock, and all of it into an empty row', () => {
    const weak = endTurn(board([cinder({ mark: 'canopy' })], [ally('fennick', 'canopy')], { enemyTurns: 1 }));
    expect(weak.burdock.health).toBe(24 - (POUNCE_DAMAGE - 2));
    const empty = endTurn(board([cinder({ mark: 'canopy' })], [ally('hob', 'roots')], { enemyTurns: 1 }));
    expect(empty.burdock.health).toBe(24 - POUNCE_DAMAGE);
    const guarded = endTurn(board([cinder({ mark: 'canopy' })], [ally('fennick', 'canopy', 0, { guard: 1 })], { enemyTurns: 1 }));
    expect([guarded.burdock.health, guarded.allies[0].health]).toEqual([24, 2]);
  });

  it('shows the size of one hit: a pounce that carries on is not counted twice, and a swipe is per row', () => {
    const over = board([cinder({ mark: 'canopy' })], [ally('fennick', 'canopy')], { enemyTurns: 1 });
    expect(forecastTurn(over).intents.get(over.foes[0].uid)!.text).toBe(`Pounces on Canopy · ${POUNCE_DAMAGE}`);
    const swipe = board([cinder()], [ally('hob', 'canopy'), ally('hob', 'roots')], { enemyTurns: 2 });
    expect(forecastTurn(swipe).intents.get(swipe.foes[0].uid)!.text).toBe(`Swipes every row · ${SWIPE_DAMAGE}`);
  });

  it('acts once a turn even when a pounce takes her to a later row, and loses a move to a snare', () => {
    const next = endTurn(board([cinder({ layer: 'canopy', mark: 'roots' })], [ally('pebble', 'roots', 0, { health: 60, maxHealth: 60 })], { enemyTurns: 1 }));
    expect(next.lastTurnEvents!.filter(e => e.source === 'cinder-undergrowth0' && e.kind === 'strike')).toHaveLength(1);
    const snared = endTurn(board([cinder({ mark: 'roots', snared: true })], [ally('hob', 'roots')], { enemyTurns: 1 }));
    expect(kinds(snared)).not.toContain('pounce');
  });

  it('a snared pounce is lost for good: no row is marked while she swipes and then stalks', () => {
    const signs = (state: FightState) => (renderToString(createElement(FightScreen, { fight: state, locked: false, onAction: () => {} })).match(/Pounces here/g) ?? []).length;
    const text = (state: FightState) => forecastTurn(state).intents.get(state.foes[0].uid)!.text;
    const sturdy = (layer: Layer) => ally('pebble', layer, 0, { health: 60, maxHealth: 60 });
    const stalked = endTurn(board([cinder()], [sturdy('roots'), ally('hob', 'roots', 1), sturdy('canopy')], { hand: [], drawPile: [] }));
    expect([stalked.foes[0].mark, signs(stalked), text(stalked)]).toEqual(['roots', 1, `Pounces on Roots · ${POUNCE_DAMAGE - 1}`]);

    const snared = playCard({ ...stalked, hand: [card('brambleSnare')], acorns: 5 }, 0, { foeUid: stalked.foes[0].uid });
    expect([snared.foes[0].snared, signs(snared)]).toEqual([true, 0]);
    const swiping = endTurn(snared);
    expect([swiping.foes[0].mark, signs(swiping)]).toEqual([undefined, 0]);
    expect(text(swiping)).toMatch(/^Swipes every row/);
    // Playback ends in the same state, and the bot's view of a swipe names only rows she reaches.
    expect(playbackFrame({ before: snared, after: swiping, index: swiping.lastTurnEvents!.length }).foes[0].mark).toBeUndefined();
    expect(foeIntents({ ...swiping, allies: [sturdy('canopy')] }).map(i => i.target)).toEqual(['a-pebble-canopy0', 'burdock']);
    expect(foeIntents({ ...swiping, allies: [sturdy('undergrowth')] }).map(i => i.target)).toEqual(['a-pebble-undergrowth0']);
    const stalking = endTurn(swiping);
    expect([stalking.foes[0].mark, signs(stalking)]).toEqual([undefined, 0]);
    expect(text(stalking)).toMatch(/^Marks /);
    const marked = endTurn(stalking);
    expect([marked.foes[0].mark, signs(marked)]).toEqual(['roots', 1]);
  });

  it('a swipe reaches Burdock through her own empty row, and a tie is stalked in the topmost row', () => {
    const swiped = endTurn(board([cinder()], [ally('hob', 'canopy')], { enemyTurns: 2 }));
    expect([swiped.burdock.health, swiped.allies[0].health]).toEqual([24 - SWIPE_DAMAGE, 4 - SWIPE_DAMAGE]);
    expect(endTurn(board([cinder()], [ally('hob', 'roots'), ally('hob', 'undergrowth')])).foes[0].mark).toBe('undergrowth');
  });

  describe('says what she is doing, on her card and in the log', () => {
    const lines = (state: FightState) => state.lastTurnEvents!.filter(e => e.source?.startsWith('cinder')).map(e => e.text);
    const tough = (layer: Layer, over: Partial<Ally> = {}) => ally('wick', layer, 0, { health: 60, maxHealth: 60, ...over });
    const html = (state: FightState, props = {}) => renderToString(createElement(FightScreen, { fight: state, locked: false, onAction: () => {}, ...props }));
    const card = (state: FightState) => {
      const token = html(state).split(`id="foe-${state.foes[0].uid}"`)[1].split('</button>')[0];
      const words = (part: string) => part.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      return { move: words(token.slice(token.indexOf('class="intent')).split('>').slice(1).join('>').split('<span class="tok-')[0]), attack: token.match(/class="atk">(\d+)</)![1] };
    };
    const lit = (state: FightState) => (html(state).match(/row-light[^"]*/g) ?? []);

    it('Given two creatures in the Canopy, when she stalks, then the card says she marks it and does not attack, the row is outlined, and the log has no hit', () => {
      const start = board([cinder()], [tough('canopy'), ally('hob', 'canopy', 1), tough('roots')]);
      expect(card(start)).toEqual({ move: 'Marks Canopy · no attack Pounces there next turn', attack: '0' });
      expect(lit(start)).toEqual(['row-light']);
      const stalked = endTurn(start);
      expect(lines(stalked)).toEqual(['Cinder marks the canopy. She pounces there next turn.']);
      expect(lit(stalked)).toEqual(['row-light is-marked']);
      expect(litRows({ before: start, after: stalked, index: 1 + stalked.lastTurnEvents!.findIndex(e => e.kind === 'stalk') })).toEqual(['canopy']);
    });

    it('Given the Canopy is marked, when she pounces, then the card gives the row and the damage, and only that row lights up', () => {
      const start = board([cinder({ mark: 'canopy' })], [tough('canopy'), tough('roots')], { enemyTurns: 1 });
      expect(card(start)).toEqual({ move: `Pounces on Canopy · ${POUNCE_DAMAGE} Swipes every row next turn`, attack: String(POUNCE_DAMAGE) });
      const pounced = endTurn(start);
      expect(lines(pounced)).toEqual(['Cinder pounces on the canopy.', `Cinder strikes Wick for ${POUNCE_DAMAGE}.`]);
      const at = pounced.lastTurnEvents!.findIndex(e => e.kind === 'pounce');
      expect([at, at + 1, at + 2].map(index => litRows({ before: start, after: pounced, index }))).toEqual([[], ['canopy'], ['canopy']]);
      expect(litRows({ before: start, after: pounced, index: pounced.lastTurnEvents!.length })).toEqual([]);
    });

    it('Given a guard on the marked row, or nobody there, when she pounces, then the log says the guard turned her aside, or that she reached Burdock', () => {
      const guarded = endTurn(board([cinder({ mark: 'canopy' })], [tough('canopy', { guard: 1 })], { enemyTurns: 1 }));
      expect(lines(guarded)).toEqual(['Cinder pounces on the canopy.', "Wick's guard turns aside Cinder."]);
      const empty = endTurn(board([cinder({ mark: 'canopy' })], [tough('roots')], { enemyTurns: 1 }));
      expect(lines(empty)).toEqual(['Cinder pounces on the canopy.', `Cinder reaches Burdock for ${POUNCE_DAMAGE}.`]);
    });

    it('Given a guard in one row and nobody in another, when she swipes, then the log opens with the swipe, words every hit as part of it, and all three rows light up', () => {
      const start = board([cinder()], [tough('canopy', { guard: 1 }), tough('undergrowth')], { enemyTurns: 2 });
      expect(card(start)).toEqual({ move: `Swipes every row · ${SWIPE_DAMAGE} Marks a new row next turn`, attack: String(SWIPE_DAMAGE) });
      expect(lit(start)).toEqual([]);
      const swiped = endTurn(start);
      // Nobody stands in the Roots, and it is not her own row, so nothing happens there.
      expect(lines(swiped)).toEqual(['Cinder swipes every row.', "Wick's guard turns aside the swipe.", `The swipe hits Wick for ${SWIPE_DAMAGE}.`]);
      expect(turnSummary(start, swiped).map(l => l.text)).toEqual(expect.arrayContaining(['Cinder swipes every row', "Cinder's swipe → Wick (guarded)", `Cinder's swipe → Wick ${SWIPE_DAMAGE}`]));
      const at = swiped.lastTurnEvents!.findIndex(e => e.kind === 'swipe');
      expect([at + 1, at + 2, at + 3].map(index => litRows({ before: start, after: swiped, index }))).toEqual([[...LAYERS], [...LAYERS], [...LAYERS]]);
      expect(html(start, { locked: true, playedFrom: start, litRows: LAYERS }).match(/row-light is-lit/g)).toHaveLength(3);
      // Her own row is the one that lets a swipe through to Burdock.
      const open = endTurn(board([cinder()], [tough('canopy')], { enemyTurns: 2 }));
      expect(lines(open)).toEqual(['Cinder swipes every row.', `The swipe hits Wick for ${SWIPE_DAMAGE}.`, `The swipe finds the undergrowth empty and reaches Burdock for ${SWIPE_DAMAGE}.`]);
    });

    it('Given she is snared, when the turn is announced, then the card says so and still names her next move', () => {
      expect(card(board([cinder({ snared: true, mark: 'canopy' })], [tough('canopy')], { enemyTurns: 1 })).move).toBe('Snared · no attack Swipes every row next turn');
      expect(card(board([cinder({ snared: true })], [tough('canopy')])).move).toBe('Snared · no attack Pounces on her own row next turn');
    });
  });

  it('Nine lives: she comes back once, then is driven off', () => {
    const start = board([cinder({ health: 1 })], [], { hand: [card('thrownAcorn', 'one')] });
    const back = playCard(start, 0, { foeUid: start.foes[0].uid });
    expect(back.status).toBe('player');
    expect(back.foes[0]).toMatchObject({ health: NINE_LIVES_HEALTH, returned: true });
    const weak = { ...back, foes: [{ ...back.foes[0], health: 1 }], hand: [card('thrownAcorn', 'two')], acorns: 1 };
    expect(playCard(weak, 0, { foeUid: weak.foes[0].uid }).status).toBe('won');
  });
});

describe('the new cards', () => {
  const target = () => [foe('silverfish', 'undergrowth', 0), foe('webSpider', 'undergrowth', 1), foe('clothesMoth', 'canopy', 0)];
  it('Crickle rallies its whole row', () => {
    const next = playCard(board(target(), [ally('hob', 'undergrowth')], { hand: [card('crickle')] }), 0, { layer: 'undergrowth' });
    expect(next.allies.map(a => a.bonusAttack)).toEqual([1, 1]);
  });
  it('Sardine Tin turns aside two hits and Dust Sheet one more', () => {
    const start = board([keeper()], [ally('hob', 'undergrowth')], { hand: [card('sardineTin'), card('dustSheet')] });
    const next = playCard(playCard(start, 0, { allyUid: start.allies[0].uid }), 0, { allyUid: start.allies[0].uid });
    expect(next.allies[0].guard).toBe(3);
  });
  it('Struck Match burns one row only', () => {
    const start = board(target(), [], { hand: [card('struckMatch')] });
    expect(playCard(start, 0, { foeUid: start.foes[1].uid }).foes.map(f => f.health)).toEqual([4, 5, 5]);
  });
  it('are offered only in the house, as cards, finds and trader stock', () => {
    const house = new Set(Object.values(CARDS).filter(c => c.area === 'house').map(c => c.id));
    expect(house.size).toBe(5);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) botRun(newRun(seed), 2000, undefined, (_, after) => {
      const s = after.screen;
      const ids = s.type === 'reward' || s.type === 'lostFound' ? s.choices : s.type === 'trader' ? s.stock.flatMap(i => i.kind === 'card' ? [i.defId] : []) : [];
      for (const id of ids) if (id !== POUCH_OFFER && house.has(id)) { seen.add(id); expect(after.area).toBe('The Old House'); }
    });
    expect([...seen].sort()).toEqual([...house].sort());
  });
});

describe('what the player is told', () => {
  it('Rows keep one name in every act: on the signs, in the messages and in what Cinder announces', () => {
    const signs = (state: FightState) => [...renderToString(createElement(FightScreen, { fight: state, locked: false, onAction: () => {} })).matchAll(/class="plaque"><b>([^<]+)</g)].map(m => m[1]);
    const names = ['Canopy', 'Undergrowth', 'Roots'];
    for (const encounterId of ['creep', 'mossyHollow', 'cindersHearth']) expect(signs({ ...board([keeper()]), encounterId })).toEqual(names);
    const played = playCard(board([keeper()], [], { hand: [card('hob')] }), 0);
    expect(played.log.at(-1)).toBe('Hob takes the front of the undergrowth, at home.');
    LAYERS.forEach((layer, i) => {
      const stalked = endTurn(board([foe('cinder', 'undergrowth')], [ally('hob', layer)]));
      expect(stalked.lastTurnEvents!.find(e => e.kind === 'stalk')!.text).toBe(`Cinder marks the ${names[i].toLowerCase()}. She pounces there next turn.`);
      expect(forecastTurn(stalked).intents.get(stalked.foes[0].uid)!.text).toContain(`Pounces on ${names[i]} ·`);
    });
  });
  it('rests indoors in the house and under the hedge elsewhere', () => {
    const text = (run: RunState) => renderToString(createElement(RestScreen, { run, onHeal: () => {}, onUpgrade: () => {}, onRemove: () => {} }));
    expect(text(newHouseRun(1))).toContain('A warm corner out of the draught');
    expect(text(newRun(1))).toContain('A dry hollow under the hawthorn');
  });
  it('explains every trait and gives every enemy and act its own name', () => {
    for (const enemy of Object.values(ENEMIES)) for (const trait of enemy.traits) {
      expect(TRAIT_NAMES[trait]).toBeTruthy();
      expect(ENEMY_TRAIT_HELP[trait]).toBeTruthy();
    }
    const names = [...Object.values(ENEMIES), ...Object.values(ENCOUNTERS), ...Object.values(CARDS), ...Object.values(AREAS)].map(x => x.name);
    expect(new Set(names).size).toBe(names.length);
  });
  it('plays every turn back to the state the rules reached', () => {
    for (let seed = 1; seed <= 60; seed++) botRun(newHouseRun(seed), 2000, (before, after) => {
      const frame = playbackFrame({ before, after, index: after.lastTurnEvents!.length });
      const seen = (state: FightState) => ({ burdock: state.burdock.health,
        allies: state.allies.map(a => [a.uid, a.health, a.layer, a.slot, !!a.webbed, a.guard]).sort(),
        // The driven-off token of a last blow stays on screen, so compare only those still standing.
        foes: state.foes.filter(f => f.health > 0).map(f => [f.uid, f.health, f.layer, f.slot, f.mark, !!f.returned, f.snared]).sort() });
      if (after.status === 'player') expect(seen(frame)).toEqual(seen(after));
      expect(unitNames(before, after).size).toBeGreaterThan(1);
    });
  });
});

describe('balance', () => {
  it('A basic deck can finish: without house cards, without Volley, and with the starting cards alone', () => {
    for (const options of [{ houseCards: 'never' as const }, { volley: 'never' as const }]) {
      const { acts } = balanceStats(60, { areas: 'all', pouch: 'take', ...options });
      expect(acts[2].won, JSON.stringify(options)).toBeGreaterThan(0);
      expect(acts[2].won).toBeLessThan(acts[2].reached);
    }
    let wins = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const run = newHouseRun(seed);
      run.deck = STARTING_DECK.map((id, i) => ({ uid: `s${i}`, defId: id, upgraded: false }));
      expect(run.deck.every(c => cardDef(c.defId).rarity === 'start')).toBe(true);
      if (botRun(run).screen.type === 'victory') wins++;
    }
    expect(wins).toBeGreaterThan(0);
  }, 30_000);
});
