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
  // TODO (#99): replace these Wildwood placeholder encounters with their real content.
  mossyHollow: { id: 'mossyHollow', name: 'Mossy hollow', hazelnuts: 10, enemies: [{ defId: 'bindweed', layer: 'floor' }] },
  sporeRing: { id: 'sporeRing', name: 'Spore ring', hazelnuts: 12, enemies: [{ defId: 'bindweed', layer: 'roots' }] },
  beetleWall: { id: 'beetleWall', name: 'Beetle wall', hazelnuts: 12, enemies: [{ defId: 'barnRat', layer: 'floor' }] },
  weaselRun: { id: 'weaselRun', name: 'Weasel run', hazelnuts: 12, enemies: [{ defId: 'magpie', layer: 'canopy' }] },
  morelsRing: { id: 'morelsRing', name: "Morel's ring", hazelnuts: 0, boss: true, enemies: [{ defId: 'glint', layer: 'canopy' }] },
};

export function enemyDef(id: string): EnemyDef {
  const def = ENEMIES[id];
  if (!def) throw new Error(`Unknown enemy ${id}`);
  return def;
}
