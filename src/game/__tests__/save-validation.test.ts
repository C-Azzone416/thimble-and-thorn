import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { FightScreen } from '../../ui/FightScreen';
import { botRun } from '../bot';
import { createAlly } from '../fight';
import { chooseNode, fightAction, loadRun, newRun, newWildwoodRun, type RunState } from '../run';

it.each([
  { label: 'shared spots', spots: [0, 0] },
  { label: 'four allies in a row', spots: [0, 1, 2, 0] },
  { label: 'mixed missing and explicit spots', spots: [undefined, undefined, undefined, 0] },
])('accepts carried-build $label and can render/play on', ({ spots }) => {
  // Constructed shapes from the reviewed 8104a91 -> 81969e5 carry case.
  const save = chooseNode(newRun(3), 'c0r0');
  save.fight!.allies = spots.map((slot, i) => {
    const ally = createAlly(`legacy-${i}`, { ...save.deck[0], uid: `legacy-card-${i}` }, 'canopy', slot ?? 0);
    if (slot === undefined) delete (ally as any).slot;
    return ally;
  });
  const raw = JSON.stringify(save), expected = JSON.parse(raw) as RunState;
  let next = 0;
  for (const ally of expected.fight!.allies) if (ally.slot === undefined) ally.slot = next++;
  const loaded = loadRun(raw);
  expect(loaded).toEqual(expected);
  expect(() => renderToString(createElement(FightScreen, { fight: loaded!.fight!, locked: false, onAction: () => {} }))).not.toThrow();
  expect(['victory', 'defeat']).toContain(botRun(loaded!).screen.type);
});

// These snapshots come from real engine actions, not hand-authored save shapes.
const genuine: RunState[] = [];
const bases = new Map<string, RunState>();
for (let seed = 1; seed <= 12; seed++) {
  for (const start of [newRun(seed), newWildwoodRun(seed)]) {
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

it('accepts genuine engine saves unchanged, across seeds, screens and both areas', () => {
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
