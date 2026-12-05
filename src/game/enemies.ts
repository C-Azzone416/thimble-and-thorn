import type { EnemyDef, Encounter } from './types';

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
    rewardPool: ['quill', 'rowan', 'windfall', 'delve', 'gust', 'latchHammer'], rewardLabel: 'uncommon card', enemies: [
      { defId: 'weasel', layer: 'canopy', slot: 0 }, { defId: 'shieldback', layer: 'understory', slot: 0 },
      { defId: 'puffcap', layer: 'understory', slot: 2 }, { defId: 'weasel', layer: 'roots', slot: 0 },
    ] },
  morelsRing: { id: 'morelsRing', name: "Morel's ring", hazelnuts: 0, boss: true, enemies: [
    { defId: 'stalk', layer: 'understory', slot: 0 }, { defId: 'motherMorel', layer: 'understory', slot: 2 },
    { defId: 'weasel', layer: 'floor', slot: 0 }, { defId: 'barnRat', layer: 'roots', slot: 0 },
    { defId: 'puffcap', layer: 'roots', slot: 2 },
  ] },
};

export function enemyDef(id: string): EnemyDef {
  const def = ENEMIES[id];
  if (!def) throw new Error(`Unknown enemy ${id}`);
  return def;
}
