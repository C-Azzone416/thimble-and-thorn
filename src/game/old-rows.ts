import { effectiveDef } from './cards';
import { enemyDef } from './enemies';
import { LAYERS, LAYER_NAMES, ROW_SLOTS, type Ally, type FightState, type Foe, type Layer } from './types';

// Up to 0.4.0 and in early Act 3 builds a fight had four rows. The two middle ones became the Undergrowth,
// which holds three a side, so a fight saved then can bring six from each side to three spots.
// The rule, for both sides:
//   1. Canopy and Roots keep their places.
//   2. The middle rows share the Undergrowth: a boss first, then front before back, Understory before Forest floor.
//      Each keeps its own spot if it is free, or takes the nearest one.
//   3. Whoever is left goes to the row beyond: Understory up to the Canopy, Forest floor down to the Roots, or the
//      other of the two when that is full.
//   4. Three rows hold nine a side. Creatures beyond that go back to the hand with everything they carried;
//      enemies beyond that leave, weakest first and never a boss.
// Nothing happens silently: the combat log names everyone who changed rows, went back to the hand or left.

export const OLD_LAYERS = ['canopy', 'understory', 'floor', 'roots'] as const;
type OldLayer = (typeof OLD_LAYERS)[number];
const isMiddle = (layer: string): layer is 'understory' | 'floor' => layer === 'understory' || layer === 'floor';
const OUTER = { understory: ['canopy', 'roots'], floor: ['roots', 'canopy'] } as const;

interface Rows { allies: { layer: string }[]; foes: { layer: string; mark?: string }[] }
/** True for a fight that puts anyone, or Cinder's next pounce, in a row that no longer exists. */
export const hasOldRows = (fight: Rows) =>
  [...fight.allies, ...fight.foes].some(u => isMiddle(u.layer)) || fight.foes.some(f => f.mark !== undefined && isMiddle(f.mark));

type Unit = Ally | Foe;
type Placed<T extends Unit> = { unit: T; from: OldLayer; spot: number };

function place<T extends Unit>(units: T[], isBoss: (unit: T) => boolean) {
  // An older fight can leave out an enemy's spot. Its order in the row says where it stands.
  const seen: Partial<Record<OldLayer, number>> = {};
  const all = units.map((unit): Placed<T> => {
    const from = unit.layer as OldLayer, order = seen[from] ?? 0;
    seen[from] = order + 1;
    return { unit, from, spot: unit.slot ?? order };
  });
  const taken = new Map<Layer, Set<number>>(LAYERS.map(layer => [layer, new Set()]));
  const take = (p: Placed<T>, layer: Layer) => {
    const free = Array.from({ length: ROW_SLOTS }, (_, i) => i).filter(i => !taken.get(layer)!.has(i));
    if (!free.length) return false;
    p.unit.slot = free.sort((a, b) => Math.abs(a - p.spot) - Math.abs(b - p.spot) || a - b)[0];
    p.unit.layer = layer;
    taken.get(layer)!.add(p.unit.slot);
    return true;
  };
  const middle: Placed<T>[] = [];
  for (const p of all) if (isMiddle(p.from)) middle.push(p); else take(p, p.from);
  middle.sort((a, b) => Number(isBoss(b.unit)) - Number(isBoss(a.unit)) || a.spot - b.spot || OLD_LAYERS.indexOf(a.from) - OLD_LAYERS.indexOf(b.from));
  const beyond = middle.filter(p => !take(p, 'undergrowth'));
  const homeless = beyond.filter(p => !OUTER[p.from as 'understory' | 'floor'].some(layer => take(p, layer)));
  return { moved: beyond.filter(p => !homeless.includes(p)).map(p => p.unit), homeless: homeless.map(p => p.unit) };
}

/** Moves a valid four-row fight onto the three rows, in place. */
export function fitThreeRows(fight: FightState) {
  const creature = (ally: Ally) => effectiveDef(ally.card).name, foeName = (foe: Foe) => enemyDef(foe.defId).name;
  const makesRoom = (name: string, layer: Layer) => `${name} makes room and moves to the ${LAYER_NAMES[layer].toLowerCase()}.`;
  const lines = ['Understory and Forest floor are now one row, the undergrowth.'];

  const allies = place(fight.allies, () => false);
  lines.push(...allies.moved.map(a => makesRoom(creature(a), a.layer)));
  for (const ally of allies.homeless) {
    const carried = [ally.gear, ally.burrowed?.card].flatMap(card => card ? [card] : []);
    fight.hand.push(ally.card, ...carried);
    lines.push(`No spot is left for ${creature(ally)}. It goes back to your hand${carried.length ? ` with ${carried.map(card => effectiveDef(card).name).join(' and ')}` : ''}.`);
  }
  fight.allies = fight.allies.filter(a => !allies.homeless.includes(a));

  const boss = (foe: Foe) => enemyDef(foe.defId).boss === true;
  const surplus = fight.foes.filter(f => !boss(f)).sort((a, b) => a.health - b.health).slice(0, Math.max(0, fight.foes.length - LAYERS.length * ROW_SLOTS));
  fight.foes = fight.foes.filter(f => !surplus.includes(f));
  lines.push(...place(fight.foes, boss).moved.map(f => makesRoom(foeName(f), f.layer)));
  lines.push(...surplus.map(f => `No spot is left for ${foeName(f)}. It slips away.`));
  for (const foe of fight.foes) if (foe.mark && isMiddle(foe.mark)) foe.mark = 'undergrowth';
  // Enemies without a spot of their own fall back on list order, so the list follows the rows.
  fight.foes.sort((a, b) => a.slot! - b.slot!);
  fight.log.push(...lines);
}
