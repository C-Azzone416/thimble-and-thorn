import { describe, expect, it } from 'vitest';
import { botRun, botTurn } from '../bot';
import { balanceStats } from '../balance';
import { POST_FIGHT_HEAL, chooseNode, fightAction, loadRun, newRun, nextChoices, restUpgrade, takeCard } from '../run';
import { CARDS, effectiveDef, STARTING_DECK } from '../cards';
import { canMove, cannotPlayReason, endTurn, foeIntents, moveAlly, playCard, startFight, targetKindFor, useBurdock, type Target } from '../fight';
import { Rng } from '../rng';
import { LAYERS, ROW_SLOTS } from '../types';
import type { FightState } from '../types';

const allCards = (state: FightState) => [
  ...state.drawPile, ...state.hand, ...state.discard,
  ...state.allies.flatMap(a => [a.card, ...(a.gear ? [a.gear] : []), ...(a.burrowed ? [a.burrowed.card] : [])]),
].map(card => card.uid).sort();

function verifyState(before: FightState, after: FightState) {
  const cards = allCards(after);
  expect(new Set(cards).size).toBe(cards.length);
  expect(cards).toEqual(allCards(before));
  const slots = after.allies.map(a => `${a.layer}:${a.slot}`);
  expect(new Set(slots).size).toBe(slots.length);
  const uids = [...after.allies.flatMap(a => [a.uid, ...(a.burrowed ? [a.burrowed.uid] : [])]), ...after.foes.map(f => f.uid)];
  expect(new Set(uids).size).toBe(uids.length);
  expect(after.allies.every(a => a.health > 0)).toBe(true);
  for (const ally of after.allies) {
    if (ally.burrowed) expect(Object.keys(ally.burrowed).sort()).toEqual(['card', 'uid']);
  }
}

function verifyEventLog(before: FightState, after: FightState) {
  const lines = after.lastTurnEvents!.map(e => e.text).filter(Boolean);
  // The fight log keeps only its final 40 lines.
  expect(after.log).toEqual([...before.log, ...lines].slice(-40));
  const kinds: [RegExp, string][] = [
    [/ digs out of /, 'emerge'], [/ strikes | reaches Burdock for /, 'strike'],
    [/ braces against the hit/, 'braced'], [/ spores (?:hit|reach) /, 'spores'], [/ grows a Stalk/, 'regrow'],
    [/faceful of prickles/, 'prickly'], [/guard turns aside/, 'guard'],
    [/struggles in the snare/, 'snare'], [/is knocked out/, 'knockout'],
    [/is driven off/, 'drivenOff'], [/ steps up to the front of /, 'advance'], [/^The way is clear/, 'clear'],
    [/ snatches the /, 'snatch'], [/ grows bolder/, 'hoard'], [/ grows\.$/, 'growth'],
    [/ calls a magpie /, 'summon'], [/^Burdock falls/, 'fall'], [/^Turn \d+/, 'turn'],
  ];
  const loggedKinds = lines.map(line => kinds.find(([pattern]) => pattern.test(line))?.[1]);
  expect(loggedKinds).toEqual(after.lastTurnEvents!.filter(e => e.text).map(e => e.kind));
}

describe('a run through The Hedge', () => {
  function winningFight(health: number, encounterId = 'creep', seed = 1) {
    const start = newRun(seed);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const fight = run.fight!;
    run.burdock.health = fight.burdock.health = health;
    fight.encounterId = encounterId;
    fight.foes = [{ ...fight.foes[0], health: 1 }];
    fight.hand = [{ uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
    return fightAction(run, { type: 'play', handIndex: 0, target: { foeUid: fight.foes[0].uid } });
  }

  it('offers only affordable post-fight rewards', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const screen = winningFight(10, 'creep', seed).screen;
      expect(screen.type).toBe('reward');
      if (screen.type === 'reward') expect(screen.choices.every(id => CARDS[id].cost <= 3)).toBe(true);
    }
  });

  it('heals exactly the post-fight amount after a normal win', () => {
    const result = winningFight(10);
    expect(POST_FIGHT_HEAL).toBeGreaterThan(0);
    expect(result.burdock.health).toBe(10 + POST_FIGHT_HEAL);
    expect(result.screen.type === 'reward' && result.screen.healthRecovered).toBe(POST_FIGHT_HEAL);
  });

  it('caps post-fight healing at Burdock’s maximum health', () => {
    const result = winningFight(24);
    expect(result.screen.type).toBe('reward');
    expect(result.burdock.health).toBe(result.burdock.maxHealth);
    expect(result.screen.type === 'reward' && result.screen.healthRecovered).toBe(0);
  });

  it('heals up to eight health after Sunken hollow and records the actual amount', () => {
    for (const [health, recovered] of [[10, 8], [21, 3], [24, 0]]) {
      const result = winningFight(health, 'sunkenHollow');
      expect(result.burdock.health).toBe(health + recovered);
      expect(result.screen.type === 'reward' && result.screen.healthRecovered).toBe(recovered);
      expect(result.log?.at(-1)).toBe(`Burdock rests beyond Sunken hollow: +${recovered} health`);
    }
  });

  it('does not heal after a defeat', () => {
    const start = newRun(1);
    const run = chooseNode(start, nextChoices(start)[0].id);
    run.burdock.health = run.fight!.burdock.health = 1;
    const result = fightAction(run, { type: 'endTurn' });
    expect(result.screen.type).toBe('defeat');
    expect(result.burdock.health).toBe(0);
  });

  it('does not heal after a boss victory', () => {
    const result = winningFight(10, 'glintsHoard');
    expect(result.screen.type).toBe('transition');
    expect(result.burdock.health).toBe(10);
  });
  it('reports seeded balance measurements', () => {
    const stats = balanceStats();
    console.log('Balance statistics (120 runs):');
    console.table({
      'Wins / runs': `${stats.wins} / ${stats.runs} (${(100 * stats.wins / stats.runs).toFixed(1)}%)`,
      'Losses by encounter': JSON.stringify(stats.lossesByEncounter),
      'Average boss entry health': stats.avgBurdockHealthAtBoss.toFixed(2),
      'Average turns by encounter': JSON.stringify(stats.avgTurnsByEncounter),
      'Appearances by encounter': JSON.stringify(stats.appearancesByEncounter),
      'Average Burdock health lost by encounter': JSON.stringify(stats.avgBurdockLostByEncounter),
      'Hazelnuts earned': stats.hazelnutsEarned,
      'Hazelnuts spent': stats.hazelnutsSpent,
    });
    expect(stats.wins + Object.values(stats.lossesByEncounter).reduce((a, b) => a + b, 0)).toBe(stats.runs);
    // Seeded stock rolls change subsequent run RNG and the measured outcome.
    expect(stats.wins).toBe(76);
  });
  it('starts with the ten-card deck and full health', () => {
    const run = newRun(5);
    expect(run.deck.map((c) => c.defId)).toEqual(STARTING_DECK);
    expect(run.deck).toHaveLength(10);
    expect(run.burdock.health).toBe(24);
  });

  it('builds the same map from the same seed', () => {
    expect(newRun(11).map).toEqual(newRun(11).map);
  });

  it('puts exactly three fights and a boss on every path', () => {
    for (let seed = 0; seed < 25; seed++) {
      const map = newRun(seed).map;
      const cols = [0, 1, 2, 3, 4].map((c) => map.filter((n) => n.col === c));
      expect(cols[0].every((n) => n.kind === 'fight')).toBe(true);
      expect(cols[1].every((n) => n.kind === 'fight')).toBe(true);
      expect(cols[2].every((n) => ['lostFound', 'rest', 'trader'].includes(n.kind))).toBe(true);
      expect(cols[3].every((n) => n.kind === 'fight')).toBe(true);
      expect(cols[4].map((n) => n.kind)).toEqual(['boss']);
    }
  });

  it('only lets you move to the next column', () => {
    const run = newRun(3);
    expect(nextChoices(run).every((n) => n.col === 0)).toBe(true);
    expect(() => chooseNode(run, 'c4r0')).toThrow();
  });

  it('adds a drafted card and lets a rest improve one', () => {
    let run = newRun(4);
    run = { ...run, screen: { type: 'reward', nodeId: 'c0r0', choices: ['wick', 'forage', 'gust'], hazelnuts: 10 } };
    run = takeCard(run, 'wick');
    expect(run.deck).toHaveLength(11);
    run = { ...run, screen: { type: 'rest', nodeId: 'c2r0' } };
    run = restUpgrade(run, run.deck[0].uid);
    expect(run.deck[0].upgraded).toBe(true);
  });

  it('conserves cards through every bot fight action', () => {
    let actions = 0;
    let burrows = 0;
    for (let seed = 1; seed <= 120; seed++) {
      botRun(newRun(seed), 2000, undefined, undefined, (before, after) => {
        actions++;
        if (after.allies.some(a => a.burrowed)) burrows++;
        verifyState(before, after);
      });
    }
    expect(actions).toBeGreaterThan(120);
    expect(burrows).toBeGreaterThan(0);
  });

  it('preserves fight invariants during 300 seeded random legal fights', () => {
    let burrows = 0, emergences = 0, scurries = 0, gear = 0;
    const ids = ['tansy', 'wick', 'ash', 'fennick', 'hob', 'pebble', 'delve', 'delve', 'pinLance', 'thimbleHelm', 'dewfall', 'thrownAcorn'];
    const encounters = ['creep', 'magpieRaid', 'tangleThief', 'glintsHoard', 'chokedHollow', 'barnRats', 'scatteredThieves', 'brambleScreen'];
    for (let seed = 1; seed <= 300; seed++) {
      const rng = new Rng(seed);
      const deck = [...ids, ...(seed % 2 ? ['delve', 'delve', 'delve'] : [])].map((defId, i) => ({ uid: `card${i}`, defId, upgraded: false }));
      let fight = startFight({ deck, encounterId: encounters[(seed - 1) % encounters.length], time: 'day', burdockHealth: 24, burdockMax: 24, seed });
      if (seed % 2 && !fight.hand.some(c => c.defId === 'delve')) {
        const index = fight.drawPile.findIndex(c => c.defId === 'delve');
        [fight.hand[0], fight.drawPile[index]] = [fight.drawPile[index], fight.hand[0]];
      }
      let steps = 0;
      while (fight.status === 'player' && steps++ < 300) {
        const actions: { kind: string; threatened?: boolean; placement?: boolean; run: () => FightState }[] = [{ kind: 'end', run: () => endTurn(fight) }];
        for (let i = 0; i < fight.hand.length; i++) {
          const kind = targetKindFor(fight.hand[i]);
          const targets: Target[] = kind === 'none' ? [{}] : kind === 'foe' ? fight.foes.map(f => ({ foeUid: f.uid })) :
            kind === 'ally' ? fight.allies.map(a => ({ allyUid: a.uid })) : [
              ...fight.allies.map(a => ({ allyUid: a.uid })),
              ...LAYERS.flatMap(layer => Array.from({ length: ROW_SLOTS }, (_, slot) => ({ layer, slot }))) ];
          for (const target of targets) if (!cannotPlayReason(fight, i, target)) {
            actions.push({ placement: kind === 'slot' && target.layer !== undefined && fight.foes.some(f => f.layer === target.layer), threatened: foeIntents(fight).some(intent => intent.target === target.allyUid && intent.damage > 0), kind: target.allyUid && kind === 'slot' ? 'burrow' : effectiveDef(fight.hand[i]).kind === 'gear' ? 'gear' : 'play', run: () => playCard(fight, i, target) });
          }
        }
        for (const ally of fight.allies) {
          if (!fight.burdock.abilityUsed) actions.push({ kind: 'burdock', run: () => useBurdock(fight, ally.uid) });
          for (const layer of LAYERS) for (let slot = 0; slot < ROW_SLOTS; slot++) {
            if (canMove(fight, ally.uid, layer, slot)) actions.push({ kind: 'scurry', run: () => moveAlly(fight, ally.uid, layer, slot) });
          }
        }
        const before = fight;
        const burrowActions = actions.filter(a => a.kind === 'burrow');
        const threatened = burrowActions.filter(a => a.threatened);
        const placements = actions.filter(a => a.placement);
        const options = burrowActions.length && rng.next() < 0.7 ? (threatened.length ? threatened : burrowActions) :
          !fight.allies.length && placements.length ? placements : actions.filter(a => a.kind !== 'burrow');
        const action = rng.pick(options);
        fight = action.run();
        verifyState(before, fight);
        if (action.kind === 'burrow') burrows++;
        if (action.kind === 'scurry') scurries++;
        if (action.kind === 'gear') gear++;
        if (action.kind === 'end') {
          verifyEventLog(before, fight);
          emergences += fight.lastTurnEvents!.filter(e => e.kind === 'emerge').length;
        }
      }
      expect(steps).toBeLessThanOrEqual(300);
    }
    console.log(`fuzz: ${burrows} burrows, ${emergences} emergences, ${scurries} scurries, ${gear} gear equips`);
    expect(burrows).toBeGreaterThanOrEqual(150);
    expect(emergences).toBeGreaterThanOrEqual(50);
    expect(Math.min(scurries, gear)).toBeGreaterThan(0);
  });

  it('drops a corrupt empty burrow before emergence', () => {
    const run = chooseNode(newRun(1), nextChoices(newRun(1))[0].id);
    let fight = run.fight!;
    fight.hand = [{ uid: 'host', defId: 'fennick', upgraded: false }];
    fight.acorns = 10;
    fight = playCard(fight, 0, { layer: fight.foes[0].layer });
    fight.allies[0].health = 1;
    fight.allies[0].baseAttack = 0;
    fight.foes.forEach(f => { f.health = 30; f.attack = 2; });
    run.fight = fight;
    const raw = JSON.parse(JSON.stringify(run));
    raw.fight.allies[0].burrowed = {};
    const loaded = loadRun(JSON.stringify(raw))!;
    expect(loaded.fight!.allies[0].burrowed).toBeUndefined();
    const result = fightAction(loaded, { type: 'endTurn' }).fight!;
    expect(result.lastTurnEvents?.some(e => e.kind === 'emerge')).toBe(false);
  });

  it('migrates an old nested burrow save and emerges from the card', () => {
    const run = chooseNode(newRun(1), nextChoices(newRun(1))[0].id);
    let fight = run.fight!;
    fight.hand = [{ uid: 'host', defId: 'fennick', upgraded: false }, { uid: 'hidden', defId: 'delve', upgraded: true }];
    fight.acorns = 10;
    fight = playCard(fight, 0, { layer: fight.foes[0].layer });
    fight = playCard(fight, 0, { allyUid: fight.allies[0].uid });
    const host = fight.allies[0];
    const hidden = host.burrowed!;
    // Recreate the legacy full Ally, including stale fields that must not survive migration.
    Object.assign(hidden, { layer: 'roots', slot: 2, health: 1, maxHealth: 1, baseAttack: 99, gear: null });
    host.health = 1;
    host.baseAttack = 0;
    fight.foes.forEach(f => { f.health = 30; f.attack = 2; });
    run.fight = fight;
    const loaded = loadRun(JSON.stringify(run))!;
    expect(loaded.fight!.allies[0].burrowed).toEqual({ uid: hidden.uid, card: hidden.card });
    const result = fightAction(loaded, { type: 'endTurn' }).fight!;
    const emerged = result.allies.find(a => a.uid === hidden.uid)!;
    expect(emerged).toMatchObject({ uid: hidden.uid, layer: host.layer, slot: host.slot, baseAttack: 3, maxHealth: 6, health: 6 });
  });

  it('burrows under the front ally facing the greatest threat', () => {
    const run = chooseNode(newRun(1), nextChoices(newRun(1))[0].id);
    let fight = run.fight!;
    fight.hand = ['fennick', 'hob', 'tansy', 'delve'].map((defId, i) => ({ uid: `test${i}`, defId, upgraded: false }));
    fight.acorns = 20;
    fight = playCard(fight, 0, { layer: 'floor', slot: 0 });
    fight = playCard(fight, 0, { layer: 'roots', slot: 0 });
    fight = playCard(fight, 0, { layer: 'roots', slot: 1 });
    const [weak, front, back] = fight.allies;
    fight.foes = [
      { ...fight.foes[0], uid: 'threat1', layer: 'floor', attack: 1 },
      { ...fight.foes[0], uid: 'threat2', layer: 'roots', attack: 4 },
      { ...fight.foes[0], uid: 'threat3', layer: 'roots', attack: 3 },
    ];
    fight.burdock.abilityUsed = true;
    run.fight = fight;
    let selected = '';
    botTurn(run, undefined, (_before, after) => {
      if (!selected) selected = after.allies.find(a => a.burrowed)?.uid ?? '';
    });
    expect(selected).toBe(front.uid);
    expect(selected).not.toBe(weak.uid);
    expect(selected).not.toBe(back.uid);
  });

  it('retains a burrowed card in the deck after victory', () => {
    const start = newRun(1);
    const delve = { uid: 'test-delve', defId: 'delve', upgraded: false };
    start.deck.push(delve);
    const run = chooseNode(start, nextChoices(start)[0].id);
    let fight = run.fight!;
    const host = fight.hand.find(c => c.defId === 'fennick')!;
    fight.hand = [host, delve, { uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
    fight.drawPile = fight.drawPile.filter(c => c.uid !== host.uid && c.uid !== delve.uid);
    fight.acorns = 10;
    fight = playCard(fight, 0);
    fight = playCard(fight, 0, { allyUid: fight.allies[0].uid });
    fight.foes = [{ ...fight.foes[0], health: 1 }];
    run.fight = fight;
    const won = fightAction(run, { type: 'play', handIndex: 0, target: { foeUid: fight.foes[0].uid } });
    expect(won.screen.type).toBe('reward');
    expect(won.deck.filter(c => c.uid === delve.uid)).toHaveLength(1);
    expect(won.fight!.allies[0].burrowed?.card.uid).toBe(delve.uid);
  });

  it('replays health changes on every turn of seeded bot fights', () => {
    let turns = 0;
    let emergences = 0;
    const verify = (before: FightState, after: FightState) => {
      turns++;
      verifyEventLog(before, after);
      const health = new Map<string, number>([
        ['burdock', before.burdock.health],
        ...before.allies.map((a): [string, number] => [a.uid, a.health]),
        ...before.foes.map((f): [string, number] => [f.uid, f.health]),
      ]);
      for (const event of after.lastTurnEvents!) {
        if (event.kind === 'emerge') emergences++;
        if (event.shown !== undefined && event.kind !== 'growth') expect(event.text).toMatch(new RegExp(`\\b${event.shown}\\b`));
        if (event.amount !== undefined && event.target) {
          health.set(event.target, (health.get(event.target) ?? 0) + event.amount);
        }
        if (event.kind === 'knockout' || event.kind === 'drivenOff') health.delete(event.target!);
      }
      expect(health.get('burdock')).toBe(after.burdock.health);
      expect([...health.keys()].sort()).toEqual(['burdock', ...after.allies.map(a => a.uid), ...after.foes.map(f => f.uid)].sort());
      for (const creature of [...after.allies, ...after.foes]) expect(health.get(creature.uid)).toBe(creature.health);
    };
    for (let seed = 1; seed <= 120; seed++) botRun(newRun(seed), 2000, verify);
    expect(turns).toBeGreaterThan(120);
    let fight = chooseNode(newRun(1), nextChoices(newRun(1))[0].id).fight!;
    fight.hand = [{ uid: 'host', defId: 'fennick', upgraded: false }, { uid: 'hidden', defId: 'delve', upgraded: false }];
    fight.acorns = 10;
    fight = playCard(fight, 0, { layer: 'floor' });
    fight = playCard(fight, 0, { allyUid: fight.allies[0].uid });
    fight.allies[0].health = 1;
    fight.foes.forEach(f => { f.health = 30; f.attack = 3; });
    verify(fight, endTurn(fight));
    expect(emergences).toBeGreaterThan(0);
  });

  it('every bot run ends in victory or defeat, never stuck', () => {
    let wins = 0;
    const runs = 120;
    for (let seed = 1; seed <= runs; seed++) {
      const end = botRun(newRun(seed));
      expect(['victory', 'defeat']).toContain(end.screen.type);
      if (end.screen.type === 'victory') wins++;
    }
    // A greedy bot should win some runs and lose some. If this drifts, the balance moved.
    console.log(`bot win rate: ${wins}/${runs}`);
    expect(wins).toBeGreaterThan(0);
  });
});
