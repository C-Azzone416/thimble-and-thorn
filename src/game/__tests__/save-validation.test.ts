import { expect, it } from 'vitest';
import { botRun } from '../bot';
import { createAlly } from '../fight';
import { buy, chooseNode, enterNextArea, fightAction, leaveStop, loadRun, newHouseRun, newRun, newWildwoodRun, nextChoices, restHeal, takeCard, type RunState } from '../run';
import realWildwood from './wildwood-9953517-save.json';

function withSpots(spots: (number | undefined)[]) {
  const save = chooseNode(newRun(3), 'c0r0');
  save.fight!.allies = spots.map((slot, i) => {
    const ally = createAlly(`a-${i}`, { ...save.deck[0], uid: `card-${i}` }, 'canopy', slot ?? 0);
    if (slot === undefined) delete (ally as Partial<typeof ally>).slot;
    return ally;
  });
  return save;
}

it.each([
  { label: 'shared spots', spots: [0, 0] },
  { label: 'four allies with distinct inferred spots', spots: [0, 1, 2, undefined] },
  { label: 'four allies without spots', spots: [undefined, undefined, undefined, undefined] },
  { label: 'a missing spot that conflicts with explicit spot 0', spots: [undefined, 0] },
  { label: 'a stored front spot before a missing spot', spots: [0, undefined] },
  { label: 'a stored middle spot between missing spots', spots: [undefined, 1, undefined] },
  { label: 'a clash after two stored spots', spots: [0, 1, undefined] },
])('declines a hand-edited ally row with $label', ({ spots }) => {
  expect(loadRun(JSON.stringify(withSpots(spots)))).toBeNull();
});

it('numbers only missing ally spots in storage order, independently in each row', () => {
  const save = withSpots([undefined, 1, 2, undefined, undefined, 2]);
  save.fight!.allies.forEach((ally, i) => { if (i % 2) ally.layer = 'roots'; });
  const loaded = loadRun(JSON.stringify(save))!;
  expect(loaded.fight!.allies.map(a => a.slot)).toEqual([0, 1, 2, 0, 1, 2]);
  expect(loadRun(JSON.stringify(loaded))).toEqual(loaded);
});

it.each([
  { name: 'Hedge', start: newRun(3), last: 'c4r0' },
  { name: 'linked Wildwood', start: newWildwoodRun(3), last: 'c5r0' },
  { name: 'old Wildwood', start: loadRun(JSON.stringify(realWildwood))!, last: 'c3r0' },
])('requires a next stop for every screen returning to the $name map', ({ start, last }) => {
  const active = chooseNode({ ...start, path: [], screen: { type: 'map' } }, 'c0r0');
  const won = { ...active.fight!, status: 'won' as const, foes: [] };
  const nodeId = 'c0r0';
  const stops: RunState[] = [
    active,
    { ...active, fight: won, screen: { type: 'reward', nodeId, choices: ['delve'], hazelnuts: 1 } },
    { ...active, fight: null, screen: { type: 'lostFound', nodeId, choices: ['delve'] } },
    { ...active, fight: null, screen: { type: 'rest', nodeId } },
    { ...active, fight: null, screen: { type: 'trader', nodeId, removed: false, stock: [] } },
    { ...active, fight: null, screen: { type: 'map' } },
  ];
  for (const stop of stops) {
    const loaded = loadRun(JSON.stringify(stop))!;
    expect(loaded, stop.screen.type).not.toBeNull();
    expect(loadRun(JSON.stringify({ ...stop, path: [last] })), stop.screen.type).toBeNull();
    let map = loaded;
    switch (loaded.screen.type) {
      case 'fight': continue;
      case 'trader': map = leaveStop(loaded); break;
      case 'rest': map = restHeal(loaded); break;
      case 'reward': case 'lostFound': map = takeCard(loaded, null); break;
    }
    expect(nextChoices(map).length).toBeGreaterThan(0);
    expect(loadRun(JSON.stringify(map))).toEqual(map);
  }
});

it.each([
  { start: newRun(3), before: 'c3r0', last: 'c4r0', end: 'transition' },
  { start: newWildwoodRun(3), before: 'c4r0', last: 'c5r0', end: 'transition' },
  { start: newHouseRun(3), before: 'c4r0', last: 'c5r0', end: 'victory' },
])('allows the last fight and its $end or defeat without a next stop', ({ start, before, last, end }) => {
  const boss = chooseNode({ ...start, path: [before] }, last);
  expect(nextChoices(boss)).toEqual([]);
  expect(loadRun(JSON.stringify(boss))).toEqual(boss);
  for (const type of [end, 'defeat']) {
    const finished = { ...boss, screen: { type }, fight: { ...boss.fight!, status: type === 'defeat' ? 'lost' : 'won' } };
    const loaded = loadRun(JSON.stringify(finished))!;
    expect(loaded).toEqual(finished);
    if (type === 'transition') expect(nextChoices(enterNextArea(loaded))).toHaveLength(1);
  }
});

// These snapshots come from real engine actions, not hand-authored save shapes.
const genuine: RunState[] = [];
const bases = new Map<string, RunState>();
for (let seed = 1; seed <= 12; seed++) {
  for (const start of [newRun(seed), newWildwoodRun(seed), newHouseRun(seed)]) {
    genuine.push(start);
    botRun(start, 2000, undefined, (before, after) => {
      const label = `${before.area}/${before.screen.type}`;
      if (!bases.has(label)) { bases.set(label, before); genuine.push(before); }
      if (before.screen.type === 'fight') {
        const mid = fightAction(before, { type: 'endTurn' });
        if (mid.screen.type === 'fight' && !bases.has('mid')) { bases.set('mid', mid); genuine.push(mid); }
      }
      if (['victory', 'defeat'].includes(after.screen.type)) genuine.push(after);
    });
  }
}

it('accepts genuine engine saves unchanged, across seeds, screens and every area', () => {
  expect([...bases.keys()].some(k => k.endsWith('/trader'))).toBe(true);
  expect([...bases.keys()].some(k => k.endsWith('/rest'))).toBe(true);
  for (const save of genuine) {
    const raw = JSON.stringify(save); // Compare stored JSON, including JSON's -0 → 0 normalization.
    expect(loadRun(raw)).toEqual(JSON.parse(raw));
  }
  console.log(`GENUINE current: ${genuine.length} saves accepted unchanged`);
});

it('declines one-field damage throughout the complete save shape', () => {
  // A constructed stress shape ensures gear, burrow and event payloads are all walked.
  const rich = chooseNode(newRun(42), 'c0r0');
  const ally = createAlly('a-rich', rich.deck[0], 'canopy', 0);
  ally.gear = { uid: 'gear', defId: 'thimbleHelm', upgraded: false };
  ally.burrowed = { uid: 'hidden', card: { uid: 'burrow', defId: 'delve', upgraded: false } };
  rich.fight!.allies = [ally];
  rich.fight!.lastTurnEvents = [{ kind: 'strike', source: 'f1', target: 'a-rich', amount: -1, shown: 1, text: 'A hit.' }];
  bases.set('stress', rich);
  let declined = 0;
  // No five-level cutoff: nested card, gear, burrow and event fields are included.
  for (const base of bases.values()) {
    const visit = (value: unknown, path: (string | number)[] = []) => {
      if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
        for (const bad of [null, {}, []]) {
          if (bad === null && (path.join('.') === 'acornPouch' || /^fight\.lastTurnEvents\.\d+\.(source|target)$/.test(path.join('.')))) continue;
          const copy = structuredClone(base) as any;
          let at = copy;
          for (const key of path.slice(0, -1)) at = at[key];
          at[path.at(-1)!] = bad;
          expect(loadRun(JSON.stringify(copy)), path.join('.')).toBeNull();
          declined++;
        }
      }
      if (Array.isArray(value)) value.forEach((v, i) => {
        // Null members must never reach rendering, including non-first entries.
        const copy = structuredClone(base) as any;
        let at = copy; for (const k of path) at = at[k]; at[i] = null;
        expect(loadRun(JSON.stringify(copy)), [...path, i].join('.')).toBeNull(); declined++;
        visit(v, [...path, i]);
      });
      else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) visit(v, [...path, k]);
    };
    visit(base);
  }
  console.log(`DAMAGED: ${declined} one-field saves declined`);
});

it.each([
  ['seed', -1], ['rng', 1.5], ['burdock.health', '24'], ['hazelnuts', 1e100],
  ['deck.0.defId', 'missing'], ['deck.0.defId', 'constructor'], ['area', 'unknown'],
  ['map.0.id', 'unknown'], ['map.0.time', 'tomorrow'], ['map.0.encounterId', 'missing'],
  ['path', ['missing']], ['fight.encounterId', 'missing'], ['fight.foes.0.defId', 'missing'],
  ['fight.burdock.maxHealth', 0], ['fight.foes.0.maxHealth', 0],
  ['fight.acorns', 1e9], ['fight.turn', 0], ['fight.hand.0.upgraded', 1],
])('declines %s = %j', (path, value) => {
  const save = chooseNode(newRun(42), 'c0r0') as any;
  const keys = path.split('.'); let at = save;
  for (const key of keys.slice(0, -1)) at = at[key];
  at[keys.at(-1)!] = value;
  expect(loadRun(JSON.stringify(save))).toBeNull();
});

it('preserves pouch sentinels, nullable equipment and the established legacy defaults', () => {
  const save = chooseNode(newRun(42), 'c0r0') as any;
  delete save.acornPouch;
  expect(loadRun(JSON.stringify(save))?.acornPouch).toBe(false);
  for (const original of genuine) {
    if (original.screen.type === 'lostFound') {
      const pouch = structuredClone(original); if (pouch.screen.type !== 'lostFound') continue;
      pouch.screen.choices.push('__pouch__');
      expect(loadRun(JSON.stringify(pouch))).toEqual(pouch);
    }
  }
});

it('declines a map that lists the same link twice', () => {
  const save = JSON.parse(JSON.stringify(newRun(7)));
  const stop = save.map.find((n: { next?: string[] }) => n.next?.length);
  stop.next.push(stop.next[0]);
  expect(loadRun(JSON.stringify(save))).toBeNull();
});

it('never reuses a card id when a saved counter lags behind the deck', () => {
  const save = JSON.parse(JSON.stringify(newRun(7)));
  save.nextCardUid = 0;
  let run = loadRun(JSON.stringify(save))!;
  run = chooseNode(run, nextChoices(run)[0].id);
  run.fight!.status = 'won';
  run.screen = { type: 'reward', nodeId: run.path[run.path.length - 1], choices: ['hedgeMend'], hazelnuts: 0 };
  run.fight = null;
  run = takeCard(run, 'hedgeMend');
  expect(new Set(run.deck.map(c => c.uid)).size).toBe(run.deck.length);
  expect(loadRun(JSON.stringify(run))).not.toBeNull();
});

it('keeps a save loadable when its counters sit at the largest safe number', () => {
  const save = JSON.parse(JSON.stringify(newRun(7)));
  save.nextCardUid = save.hazelnuts = save.fightsWon = Number.MAX_SAFE_INTEGER;
  let run = loadRun(JSON.stringify(save))!;
  run = chooseNode(run, nextChoices(run)[0].id);
  run.fight!.status = 'won';
  run.screen = { type: 'reward', nodeId: run.path[run.path.length - 1], choices: ['hedgeMend'], hazelnuts: 0 };
  run.fight = null;
  run = takeCard(run, 'hedgeMend');
  run.hazelnuts += 100;
  run.fightsWon += 1;
  expect(new Set(run.deck.map(c => c.uid)).size).toBe(run.deck.length);
  expect(loadRun(JSON.stringify(run))).not.toBeNull();
});

it.each([Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER])('buys a card after a saved card counter of %d', (counter) => {
  const save = JSON.parse(JSON.stringify(newRun(7)));
  save.nextCardUid = counter;
  save.hazelnuts = 100;
  const stop = save.map.find((n: { col: number }) => n.col > 0);
  save.screen = { type: 'trader', nodeId: stop.id, removed: false, stock: [{ kind: 'card', defId: 'wick', price: 1, sold: false }, { kind: 'card', defId: 'hush', price: 1, sold: false }] };
  let run = loadRun(JSON.stringify(save))!;
  run = buy(run, 0);
  run = buy(loadRun(JSON.stringify(run))!, 1);
  expect(new Set(run.deck.map(c => c.uid)).size).toBe(save.deck.length + 2);
  for (const c of run.deck) expect(Number.isSafeInteger(Number(c.uid.slice(1)))).toBe(true);
  expect(loadRun(JSON.stringify(run))).not.toBeNull();
});

it.each([false, true])('never reuses a unit id across a reload when a saved fight counter is above the cap (burrowed: %s)', (burrowed) => {
  const save = chooseNode(newRun(42), 'c0r0');
  const fight = save.fight!;
  fight.nextUid = Number.MAX_SAFE_INTEGER - 1;
  fight.acorns = 100;
  const plain = (n: number) => ({ uid: `play-${n}`, defId: 'hob', upgraded: false });
  fight.hand = [burrowed ? { ...plain(0), defId: 'delve' } : plain(0), plain(1)];
  if (burrowed) fight.allies = [createAlly('host', plain(2), 'roots', 0)];
  let run = loadRun(JSON.stringify(save))!;
  run = fightAction(run, { type: 'play', handIndex: 0, target: burrowed ? { allyUid: 'host' } : { layer: 'undergrowth', slot: 0 } });
  run = loadRun(JSON.stringify(run))!;
  run = fightAction(run, { type: 'play', handIndex: 0, target: { layer: 'undergrowth', slot: 1 } });
  const ids = [...run.fight!.allies.flatMap(a => a.burrowed ? [a.uid, a.burrowed.uid] : [a.uid]), ...run.fight!.foes.map(f => f.uid)];
  expect(new Set(ids).size).toBe(fight.foes.length + (burrowed ? 3 : 2));
  expect(ids).toHaveLength(fight.foes.length + (burrowed ? 3 : 2));
  expect(loadRun(JSON.stringify(run))).not.toBeNull();
});
