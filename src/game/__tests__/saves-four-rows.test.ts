import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { enemyDef } from '../enemies';
import { createAlly } from '../fight';
import { loadRun, type RunState } from '../run';
import { LAYERS, ROW_SLOTS, type FightState } from '../types';
import oldSaves from './saves-0.4.0.json';
import areaSaves from './saves-both-areas.json';
import crowdedSaves from './saves-four-rows.json';
import houseSaves from './saves-old-house.json';

// Fights once had four rows. The Understory and the Forest floor are now one row, the Undergrowth, with room for
// three a side, so up to six from each side have to find a spot. Every save here was written by the old rules
// themselves (scripts/generate-historical-saves.mjs); a test that adds to one says so.
const genuine = [...crowdedSaves, ...oldSaves, ...areaSaves, ...houseSaves].map(s => [`${s.build}, seed ${s.seed}, ${s.screen}`, s.raw] as const);
const MIDDLE = ['understory', 'floor'];

type Old = { layer: string; slot?: number; [key: string]: any };
const read = (raw: string) => JSON.parse(raw) as any;
const load = (save: unknown) => loadRun(JSON.stringify(save))!;
/** Every card the player owns in a fight, wherever it is. */
const cards = (f: any) => [...f.drawPile, ...f.hand, ...f.discard,
  ...f.allies.flatMap((a: any) => [a.card, a.gear, a.burrowed?.card].filter(Boolean))].map((c: any) => JSON.stringify([c.uid, c.defId, c.upgraded])).sort();
const without = ({ layer: _l, slot: _s, ...unit }: any) => unit;
const byUid = (units: any[]) => units.map(without).sort((a, b) => a.uid.localeCompare(b.uid));
const row = (units: { layer: string; slot?: number; uid: string }[], layer: string) => units.filter(u => u.layer === layer).sort((a, b) => a.slot! - b.slot!).map(u => u.uid);

function expectFits(f: FightState) {
  for (const side of [f.allies, f.foes]) for (const layer of LAYERS) {
    const slots = side.filter(u => u.layer === layer).map(u => u.slot);
    expect(slots.length).toBeLessThanOrEqual(ROW_SLOTS);
    expect(new Set(slots).size).toBe(slots.length);
  }
  expect([...f.allies, ...f.foes].every(u => LAYERS.includes(u.layer))).toBe(true);
}

/** A genuine crowded fight with its sides replaced, for boards that legal play rarely reaches. */
function crowded(allies: Old[] | null, foes: Old[] | null, area = 'The Wildwood') {
  const save = read(crowdedSaves.find(s => s.build === '5463f61-crowded' && read(s.raw).area === area)!.raw);
  if (allies) save.fight.allies = allies;
  if (foes) save.fight.foes = foes;
  return save;
}
const creature = (defId: string, layer: string, slot: number, extra = {}): Old =>
  ({ ...createAlly(`${defId}-${layer}${slot}`, { uid: `card-${layer}${slot}`, defId, upgraded: false }, 'canopy', slot), layer, ...extra });
const enemy = (defId: string, layer: string, slot?: number, extra = {}): Old => {
  const def = enemyDef(defId);
  return { uid: `${defId}-${layer}${slot ?? ''}`, defId, layer, ...(slot === undefined ? {} : { slot }), attack: def.attack, health: def.health, maxHealth: def.health, snared: false, ...extra };
};
const spots = [0, 1, 2];

describe('A run saved with four rows', () => {
  it('has genuine saves with five and six creatures in the two middle rows, from 0.4.0 and from Act 3', () => {
    const counts = crowdedSaves.map(s => [s.build, read(s.raw).fight.allies.filter((a: Old) => MIDDLE.includes(a.layer)).length]);
    for (const build of ['0.4.0-crowded', '5463f61-crowded']) expect(counts).toContainEqual([build, 6]);
    expect(new Set(crowdedSaves.map(s => read(s.raw).area)).size).toBe(3);
  });

  it.each(genuine)('Given %s, when it is loaded, then the run, every creature, its gear and every enemy are kept', (_name, raw) => {
    const before = read(raw), run = loadRun(raw)!;
    expect(run).not.toBeNull();
    for (const key of ['seed', 'area', 'deck', 'burdock', 'hazelnuts', 'acornPouch', 'path', 'map', 'screen', 'fightsWon'] as const) expect(run[key], key).toEqual(before[key] ?? run[key]);
    expect(cards(run.fight)).toEqual(cards(before.fight));
    expect(byUid(run.fight!.allies)).toEqual(byUid(before.fight.allies));
    expect(byUid(run.fight!.foes)).toEqual(byUid(before.fight.foes.map((f: any) => MIDDLE.includes(f.mark) ? { ...f, mark: 'undergrowth' } : f)));
    for (const key of ['turn', 'acorns', 'hand', 'drawPile', 'discard', 'burdock', 'rng', 'enemyTurns', 'status'] as const) expect(run.fight![key], key).toEqual(before.fight[key]);
    expectFits(run.fight!);
  });

  it.each(genuine)('Given %s, when it is loaded, saved and loaded again, then nothing changes the second time', (_name, raw) => {
    const run = loadRun(raw)!;
    expect(load(run)).toEqual(JSON.parse(JSON.stringify(run)));
  });

  it.each(genuine)('Given %s, when it is played on, then it reaches an end and can be won', (_name, raw) => {
    const run = loadRun(raw)!;
    expect(['victory', 'defeat']).toContain(botRun(run).screen.type);
    const strong: RunState = structuredClone(run);
    strong.burdock = { health: 900, maxHealth: 900 };
    strong.fight!.burdock = { ...strong.fight!.burdock, health: 900, maxHealth: 900 };
    expect(botRun(strong, 20_000).screen.type).toBe('victory');
  });
});

describe('Fitting four rows into three', () => {
  it('Given creatures in the middle rows with room for all, when it loads, then they stand in the Undergrowth, in their own spots where they can', () => {
    const run = load(crowded([creature('hob', 'floor', 0), creature('sloe', 'understory', 2), creature('wick', 'canopy', 1)], null));
    expect(run.fight!.allies.map(a => [a.card.defId, a.layer, a.slot])).toEqual([['hob', 'undergrowth', 0], ['sloe', 'undergrowth', 2], ['wick', 'canopy', 1]]);
  });

  it('Given six creatures in the two middle rows, when it loads, then the front ones share the Undergrowth and the rest step up or down', () => {
    const run = load(crowded(MIDDLE.flatMap(layer => spots.map(slot => creature('hob', layer, slot, { health: slot + 1, bonusAttack: slot }))), null));
    const { allies } = run.fight!;
    expect(row(allies, 'undergrowth')).toEqual(['hob-understory0', 'hob-floor0', 'hob-understory1']);
    // From the Understory up to the Canopy, from the Forest floor down to the Roots.
    expect(row(allies, 'canopy')).toEqual(['hob-understory2']);
    expect(row(allies, 'roots')).toEqual(['hob-floor1', 'hob-floor2']);
    expect(run.fight!.log.slice(-4)).toEqual([
      'Understory and Forest floor are now one row, the undergrowth.',
      'Hob makes room and moves to the roots.', 'Hob makes room and moves to the canopy.', 'Hob makes room and moves to the roots.',
    ]);
  });

  it('Given a full Canopy, when the Understory has no room left, then its creature goes down to the Roots instead', () => {
    const run = load(crowded([...spots.map(s => creature('wick', 'canopy', s)), ...spots.map(s => creature('sloe', 'understory', s)), creature('hob', 'floor', 0)], null));
    expect(run.fight!.allies).toHaveLength(7);
    expect(row(run.fight!.allies, 'canopy')).toEqual(spots.map(s => `wick-canopy${s}`));
    expect(row(run.fight!.allies, 'roots')).toEqual(['sloe-understory2']);
  });

  it('Given twelve creatures in four full rows, when it loads, then nine stand and three go back to the hand with their gear and burrowed friends', () => {
    const gear = { uid: 'the-helm', defId: 'thimbleHelm', upgraded: true };
    const all = ['canopy', ...MIDDLE, 'roots'].flatMap(layer => spots.map(slot => creature('pebble', layer, slot)));
    Object.assign(all.find(a => a.uid === 'pebble-floor2')!, { gear, burrowed: { uid: 'under', card: { uid: 'the-mole', defId: 'delve', upgraded: false } } });
    const before = crowded(all, null), run = load(before);
    expect(run.fight!.allies).toHaveLength(9);
    expectFits(run.fight!);
    expect(cards(run.fight)).toEqual(cards(before.fight));
    expect(run.deck).toEqual(before.deck);
    const back = run.fight!.hand.slice(before.fight.hand.length).map(c => c.uid);
    expect(back.sort()).toEqual(['card-floor1', 'card-floor2', 'card-understory2', 'the-helm', 'the-mole']);
    expect(run.fight!.log.filter(line => line.startsWith('No spot'))).toEqual([
      'No spot is left for Pebble. It goes back to your hand.', 'No spot is left for Pebble. It goes back to your hand.',
      'No spot is left for Pebble. It goes back to your hand with Thimble Helm+ and Delve.',
    ]);
    expect(['victory', 'defeat']).toContain(botRun(run).screen.type);
  });

  it('Given both middle rows full of enemies, when it loads, then every enemy is still there with its health, and the fight can be won', () => {
    const foes = [enemy('glint', 'canopy'), ...MIDDLE.flatMap(layer => spots.map(i => enemy('magpie', layer, undefined, { uid: `${layer}${i}`, health: i + 1 })))];
    const before = crowded(null, foes, 'The Hedge'), run = load(before);
    expect(byUid(run.fight!.foes)).toEqual(byUid(foes));
    expectFits(run.fight!);
    expect(row(run.fight!.foes, 'undergrowth')).toEqual(['understory0', 'floor0', 'understory1']);
    expect(row(run.fight!.foes, 'canopy')).toEqual(['glint-canopy', 'understory2']);
    expect(row(run.fight!.foes, 'roots')).toEqual(['floor1', 'floor2']);
    expect(run.fight!.log.at(-1)).toBe('Magpie makes room and moves to the roots.');
    run.fight!.burdock.health = run.fight!.burdock.maxHealth = run.burdock.health = run.burdock.maxHealth = 900;
    expect(botRun(run, 20_000).screen.type).toBe('victory');
  });

  it('Given Mother Morel at the back behind her Stalk, when the row fills up, then she keeps her spot and stays shielded', () => {
    const run = load(crowded(null, [enemy('stalk', 'understory', 0), enemy('weasel', 'understory', 1), enemy('motherMorel', 'understory', 2), ...spots.map(s => enemy('weasel', 'floor', s))]));
    expect(row(run.fight!.foes, 'undergrowth')).toEqual(['stalk-understory0', 'weasel-floor0', 'motherMorel-understory2']);
    expect(run.fight!.foes).toHaveLength(6);
  });

  it('Given more than nine enemies, when it loads, then the weakest slip away by name and never the boss', () => {
    const foes = [enemy('glint', 'canopy', undefined, { health: 1 }), ...[1, 2].map(i => enemy('magpie', 'canopy', undefined, { uid: `c${i}` })),
      ...MIDDLE.flatMap(layer => spots.map(i => enemy('magpie', layer, undefined, { uid: `${layer}${i}`, health: layer === 'floor' && i === 1 ? 1 : 4 }))), enemy('barnRat', 'roots')];
    const run = load(crowded(null, foes, 'The Hedge'));
    expect(run.fight!.foes).toHaveLength(9);
    expect(run.fight!.foes.some(f => f.defId === 'glint')).toBe(true);
    expect(run.fight!.foes.some(f => f.uid === 'floor1')).toBe(false);
    expect(run.fight!.log).toContain('No spot is left for Magpie. It slips away.');
    expectFits(run.fight!);
  });

  it.each(MIDDLE)('Given Cinder about to pounce on the old %s, when it loads, then she pounces on the Undergrowth', mark => {
    const run = load(crowded([creature('pebble', mark, 0)], [enemy('cinder', 'floor', 0, { mark })], 'The Old House'));
    expect(run.fight!.foes[0]).toMatchObject({ layer: 'undergrowth', mark: 'undergrowth' });
  });

  it('Given combat text that names the old rows, when it loads, then it names the Undergrowth', () => {
    const save = crowded(null, null);
    save.fight.log = ['Hob takes the front of the forest floor, at home.', 'Sloe scurries to the back of the understory.', 'Hob takes the front of the roots.'];
    save.fight.lastTurnEvents = [{ kind: 'advance', source: null, target: null, text: 'Weasel steps up to the front of the forest floor.' }];
    const run = load(save);
    expect(run.fight!.log.slice(0, 3)).toEqual(['Hob takes the front of the undergrowth, at home.', 'Sloe scurries to the back of the undergrowth.', 'Hob takes the front of the roots.']);
    expect(run.fight!.lastTurnEvents![0].text).toBe('Weasel steps up to the front of the undergrowth.');
  });

  it('Given a four-row save that was never valid, when it loads, then it is still declined', () => {
    const bad: Old[][] = [
      [...spots, 3].map(i => creature('hob', 'floor', i % 3, { uid: `h${i}` })), // four in one row
      [creature('hob', 'floor', 1), creature('sloe', 'floor', 1)], // one spot, two creatures
      [creature('hob', 'floor', 0), creature('sloe', 'undergrowth', 0)], // rows from both versions
    ];
    for (const allies of bad) expect(loadRun(JSON.stringify(crowded(allies, null)))).toBeNull();
  });
});
