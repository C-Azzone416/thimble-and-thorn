import { HOUSE_LAYER_NAMES, LAYER_NAMES, type EnemyDef, type Encounter, type Layer } from './types';

export const SUNKEN_HOLLOW_HEAL = 8;
const PANTRY_HEAL = 8;
/** Toll, Snap, Prowl and Nine lives numbers, shared by the rules, the card text and the forecast. */
export const SLIPPERY_MAX = 2;
export const TOLL_EVERY = 3;
export const TOLL_DAMAGE = 3;
export const SNAP_DAMAGE = 4;
export const POUNCE_DAMAGE = 6;
export const SWIPE_DAMAGE = 2;
export const NINE_LIVES_HEALTH = 18;

// The Hedge's enemies: things that choke the hedge, and things that pick it clean.

export const ENEMIES: Record<string, EnemyDef> = {
  bindweed: {
    id: 'bindweed', name: 'Bindweed', species: 'Tangle', attack: 2, health: 6, traits: ['creeping'],
    text: 'Creeping: grows +1 health after each enemy turn.',
  },
  magpie: {
    id: 'magpie', name: 'Magpie', species: 'Scavenger', attack: 3, health: 4, traits: ['snatch'],
    text: 'Snatch: when it strikes a creature with gear, it knocks the gear loose to your discard pile.',
  },
  barnRat: {
    id: 'barnRat', name: 'Barn rat', species: 'Raider', attack: 3, health: 3, traits: [],
    text: 'Hungry and bold.',
  },
  weasel: { id: 'weasel', name: 'Weasel', species: 'Weasel', attack: 3, health: 3, traits: [], text: 'Quick and fierce.' },
  shieldback: { id: 'shieldback', name: 'Shieldback', species: 'Stag beetle', attack: 2, health: 7, traits: ['braced'], text: 'Braced: takes 1 less damage from each hit.' },
  puffcap: { id: 'puffcap', name: 'Puffcap', species: 'Fungus', attack: 0, health: 4, traits: ['spores'], neverStrikes: true, text: 'Never strikes. Spores: after each enemy turn, deal 1 damage to the front creature in its row, or Burdock if empty.' },
  stalk: { id: 'stalk', name: 'Stalk', species: 'Fungus', attack: 0, health: 5, traits: [], neverStrikes: true, text: 'Never strikes.' },
  motherMorel: { id: 'motherMorel', name: 'Mother Morel', species: 'Fungus', attack: 0, health: 18, traits: ['regrow'], boss: true, neverStrikes: true, text: 'Never strikes. Regrow: every third turn, grow a Stalk in front if none stands there, then release spores into every occupied row.' },
  glint: {
    id: 'glint', name: 'Glint', species: 'Magpie captain', attack: 3, health: 25, traits: ['snatch', 'captain', 'hoard'], boss: true,
    text: 'Snatch. Hoard: +1 attack each time a magpie snatches gear. Every third turn, calls a magpie into the row with the most room.',
  },
  // The Old House: each asks something the first two areas did not.
  webSpider: { id: 'webSpider', name: 'Web spider', species: 'House spider', attack: 2, health: 7, traits: ['web'], text: 'Web: a creature it strikes misses its next attack.' },
  clothesMoth: { id: 'clothesMoth', name: 'Clothes moth', species: 'Moth', attack: 2, health: 5, traits: ['flutter'], text: 'Flutter: strikes the creature at the back of its row, not the front.' },
  silverfish: { id: 'silverfish', name: 'Silverfish', species: 'Silverfish', attack: 2, health: 6, traits: ['slippery'], text: `Slippery: takes at most ${SLIPPERY_MAX} damage from each hit.` },
  houseRat: { id: 'houseRat', name: 'House rat', species: 'Raider', attack: 3, health: 6, traits: ['skitter'], text: 'Skitter: after each enemy turn, moves to the row with the fewest of your creatures.' },
  deathwatch: { id: 'deathwatch', name: 'Deathwatch', species: 'Mantel clock beetle', attack: 0, health: 8, traits: ['toll'], neverStrikes: true, text: `Never strikes. Toll: every third turn, deals ${TOLL_DAMAGE} damage straight to Burdock.` },
  mousetrap: { id: 'mousetrap', name: 'Mousetrap', species: 'Old iron', attack: 0, health: 6, traits: ['snap'], neverStrikes: true, text: `Never strikes. Snap: the first creature to enter its row takes ${SNAP_DAMAGE} damage, and the trap is spent.` },
  cinder: {
    id: 'cinder', name: 'Cinder', species: 'House cat', attack: POUNCE_DAMAGE, health: 38, traits: ['prowl', 'nineLives'], boss: true,
    text: `Prowl: stalks your fullest row, pounces there next turn, then swipes every row. Nine lives: the first time she is beaten, she springs up again with ${NINE_LIVES_HEALTH} health.`,
  },
};

export const ENCOUNTERS: Record<string, Encounter> = {
  creep: {
    id: 'creep', name: 'Creeping bindweed', hazelnuts: 10,
    enemies: [{ defId: 'bindweed', layer: 'understory' }, { defId: 'bindweed', layer: 'floor' }],
  },
  magpieRaid: {
    id: 'magpieRaid', name: 'Magpie raid', hazelnuts: 12,
    enemies: [{ defId: 'magpie', layer: 'canopy' }, { defId: 'magpie', layer: 'canopy' }, { defId: 'barnRat', layer: 'floor' }],
  },
  barnRats: {
    id: 'barnRats', name: 'Barn rats', hazelnuts: 12,
    enemies: [{ defId: 'barnRat', layer: 'floor' }, { defId: 'barnRat', layer: 'floor' }, { defId: 'barnRat', layer: 'roots' }],
  },
  // Wide: one thief in each of three rows, so blockers must spread out. Snatch comes in through the understory.
  scatteredThieves: {
    id: 'scatteredThieves', name: 'Scattered thieves', hazelnuts: 12,
    enemies: [{ defId: 'magpie', layer: 'understory' }, { defId: 'barnRat', layer: 'floor' }, { defId: 'barnRat', layer: 'roots' }],
  },
  tangleThief: {
    id: 'tangleThief', name: 'Tangle and thief', hazelnuts: 14,
    enemies: [
      { defId: 'magpie', layer: 'canopy' }, { defId: 'bindweed', layer: 'understory' },
      { defId: 'barnRat', layer: 'floor' }, { defId: 'barnRat', layer: 'roots' },
    ],
  },
  chokedHollow: {
    id: 'chokedHollow', name: 'Choked hollow', hazelnuts: 14,
    enemies: [
      { defId: 'magpie', layer: 'canopy' }, { defId: 'bindweed', layer: 'understory' },
      { defId: 'bindweed', layer: 'floor' }, { defId: 'bindweed', layer: 'roots' },
    ],
  },
  // Deep: two magpies shelter behind bindweed on the floor, all striking the floor's front blocker.
  brambleScreen: {
    id: 'brambleScreen', name: 'Bramble screen', hazelnuts: 14,
    enemies: [
      { defId: 'bindweed', layer: 'floor' }, { defId: 'magpie', layer: 'floor' },
      { defId: 'magpie', layer: 'floor' }, { defId: 'bindweed', layer: 'roots' },
    ],
  },
  glintsHoard: {
    id: 'glintsHoard', name: "Glint's hoard", hazelnuts: 0, boss: true,
    enemies: [
      { defId: 'glint', layer: 'canopy' }, { defId: 'bindweed', layer: 'understory' },
      { defId: 'barnRat', layer: 'floor' },
    ],
  },
  mossyHollow: { id: 'mossyHollow', name: 'Mossy hollow', hazelnuts: 10, enemies: [
    { defId: 'weasel', layer: 'understory', slot: 0 }, { defId: 'weasel', layer: 'floor', slot: 0 },
  ] },
  sporeRing: { id: 'sporeRing', name: 'Spore ring', hazelnuts: 12, enemies: [
    { defId: 'shieldback', layer: 'understory', slot: 0 }, { defId: 'puffcap', layer: 'understory', slot: 2 },
    { defId: 'weasel', layer: 'floor', slot: 0 },
  ] },
  beetleWall: { id: 'beetleWall', name: 'Beetle wall', hazelnuts: 12, enemies: [
    { defId: 'shieldback', layer: 'floor', slot: 0 }, { defId: 'shieldback', layer: 'roots', slot: 0 },
    { defId: 'weasel', layer: 'understory', slot: 0 },
  ] },
  weaselRun: { id: 'weaselRun', name: 'Weasel run', hazelnuts: 12, enemies: [
    { defId: 'weasel', layer: 'canopy', slot: 0 }, { defId: 'weasel', layer: 'floor', slot: 0 },
    { defId: 'weasel', layer: 'roots', slot: 0 },
  ] },
  sunkenHollow: { id: 'sunkenHollow', name: 'Sunken hollow', hazelnuts: 16,
    rewardPool: ['quill', 'rowan', 'windfall', 'delve', 'gust', 'latchHammer'], rewardLabel: `uncommon card · up to ${SUNKEN_HOLLOW_HEAL} health`, winHeal: SUNKEN_HOLLOW_HEAL, enemies: [
      { defId: 'shieldback', layer: 'understory', slot: 0 },
      { defId: 'puffcap', layer: 'understory', slot: 2 },
    ] },
  morelsRing: { id: 'morelsRing', name: "Morel's ring", hazelnuts: 0, boss: true, enemies: [
    { defId: 'stalk', layer: 'understory', slot: 0 }, { defId: 'motherMorel', layer: 'understory', slot: 2 },
    { defId: 'weasel', layer: 'floor', slot: 0 }, { defId: 'barnRat', layer: 'roots', slot: 0 },
    { defId: 'puffcap', layer: 'roots', slot: 2 },
  ] },
  // The Old House. Every foe has a spot, so one that changes rows always lands in a clear one.
  brokenWindow: { id: 'brokenWindow', name: 'Broken window', hazelnuts: 14, house: true, enemies: [
    { defId: 'clothesMoth', layer: 'understory', slot: 0 }, { defId: 'silverfish', layer: 'floor', slot: 0 },
  ] },
  skirtingRun: { id: 'skirtingRun', name: 'Skirting run', hazelnuts: 16, house: true, enemies: [
    { defId: 'houseRat', layer: 'floor', slot: 0 }, { defId: 'houseRat', layer: 'roots', slot: 0 },
    { defId: 'mousetrap', layer: 'understory', slot: 0 },
  ] },
  mothWardrobe: { id: 'mothWardrobe', name: 'Moth wardrobe', hazelnuts: 16, house: true, enemies: [
    { defId: 'clothesMoth', layer: 'canopy', slot: 0 }, { defId: 'clothesMoth', layer: 'understory', slot: 0 },
    { defId: 'silverfish', layer: 'floor', slot: 0 },
  ] },
  cobwebStair: { id: 'cobwebStair', name: 'Cobweb stair', hazelnuts: 16, house: true, enemies: [
    { defId: 'webSpider', layer: 'canopy', slot: 0 }, { defId: 'webSpider', layer: 'floor', slot: 0 },
    { defId: 'silverfish', layer: 'roots', slot: 0 },
  ] },
  stoppedClock: { id: 'stoppedClock', name: 'Stopped clock', hazelnuts: 18, house: true, enemies: [
    { defId: 'silverfish', layer: 'understory', slot: 0 }, { defId: 'deathwatch', layer: 'understory', slot: 2 },
    { defId: 'houseRat', layer: 'floor', slot: 0 }, { defId: 'clothesMoth', layer: 'canopy', slot: 0 },
  ] },
  baitedCellar: { id: 'baitedCellar', name: 'Baited cellar', hazelnuts: 18, house: true, enemies: [
    { defId: 'mousetrap', layer: 'roots', slot: 0 }, { defId: 'webSpider', layer: 'roots', slot: 1 },
    { defId: 'houseRat', layer: 'floor', slot: 0 }, { defId: 'silverfish', layer: 'understory', slot: 0 },
  ] },
  linenChest: { id: 'linenChest', name: 'Linen chest', hazelnuts: 18, house: true, enemies: [
    { defId: 'webSpider', layer: 'understory', slot: 0 }, { defId: 'clothesMoth', layer: 'understory', slot: 1 },
    { defId: 'clothesMoth', layer: 'canopy', slot: 0 }, { defId: 'silverfish', layer: 'roots', slot: 0 },
  ] },
  lockedPantry: { id: 'lockedPantry', name: 'Locked pantry', hazelnuts: 24, house: true, winHeal: PANTRY_HEAL,
    rewardPool: ['umber', 'sardineTin', 'struckMatch', 'rowan', 'hush', 'latchHammer'], rewardLabel: `uncommon card · up to ${PANTRY_HEAL} health`, enemies: [
      { defId: 'houseRat', layer: 'floor', slot: 0 }, { defId: 'houseRat', layer: 'roots', slot: 0 },
      { defId: 'webSpider', layer: 'understory', slot: 0 }, { defId: 'deathwatch', layer: 'understory', slot: 2 },
      { defId: 'mousetrap', layer: 'canopy', slot: 0 },
    ] },
  cindersHearth: { id: 'cindersHearth', name: "Cinder's hearth", hazelnuts: 0, boss: true, house: true, enemies: [
    { defId: 'cinder', layer: 'floor', slot: 0 }, { defId: 'clothesMoth', layer: 'canopy', slot: 0 },
    { defId: 'silverfish', layer: 'roots', slot: 0 },
  ] },
};

/** What this fight calls a row. */
export function rowName(encounterId: string, layer: Layer): string {
  return (ENCOUNTERS[encounterId]?.house ? HOUSE_LAYER_NAMES : LAYER_NAMES)[layer];
}

export function enemyDef(id: string): EnemyDef {
  const def = ENEMIES[id];
  if (!def) throw new Error(`Unknown enemy ${id}`);
  return def;
}
