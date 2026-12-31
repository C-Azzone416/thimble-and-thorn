// Shared types for the rules engine. Nothing in src/game touches the DOM.

export const LAYERS = ['canopy', 'understory', 'floor', 'roots'] as const;
export type Layer = (typeof LAYERS)[number];

export const LAYER_NAMES: Record<Layer, string> = {
  canopy: 'Canopy',
  understory: 'Understory',
  floor: 'Forest floor',
  roots: 'Roots',
};

/** The same four rows inside the Old House. Rules and saves use the ids, never these names. */
export const HOUSE_LAYER_NAMES: Record<Layer, string> = {
  canopy: 'Rafters',
  understory: 'Shelves',
  floor: 'Floorboards',
  roots: 'Cellar',
};

export const TIMES = ['dawn', 'day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES)[number];

export const TIME_NAMES: Record<TimeOfDay, string> = {
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
  night: 'Night',
};

/** Spots per side in each row. Spot 0 is the front, nearest the enemies. */
export const ROW_SLOTS = 3;

type CardKind = 'creature' | 'gear' | 'trick';

/** Keywords that live on creatures (printed or granted by gear). */
export type Keyword =
  | 'burrow'
  | 'den' // +1 attack for each other ally in its row
  | 'scurry' // once per turn, may move to a neighbouring row
  | 'prickly' // deals 1 damage back to whatever strikes it
  | 'thickSkin' // takes 1 less damage from each hit
  | 'pierce' // extra damage carries on to the next enemy in the row
  | 'volley'; // shoots past the enemy front and strikes the enemy at the back of the row

type TrickEffect =
  | { type: 'healAlly'; amount: number; dawnRow?: boolean }
  | { type: 'damageEnemy'; amount: number }
  | { type: 'damageRow'; amount: number; layer: Layer }
  | { type: 'damageCrowdedRears'; amount: number }
  | { type: 'draw'; amount: number }
  | { type: 'rallyRow'; amount: number }
  | { type: 'snare' }
  | { type: 'mendBurdock'; amount: number }
  | { type: 'guardAlly' }
  | { type: 'damageFoeRow'; amount: number };

type PlayEffect = { type: 'draw'; amount: number } | { type: 'damageLayers'; amount: number; layers: Layer[] } | { type: 'damageRear'; amount: number } | { type: 'rallyRow'; amount: number };

export interface CardDef {
  id: string;
  name: string;
  kind: CardKind;
  cost: number;
  /** Who or what it is: "Wren", "Found thing". */
  species: string;
  text: string;
  flavor?: string;
  /** start = only in the starting deck; common/uncommon = can be drafted. */
  rarity: 'start' | 'common' | 'uncommon';
  art?: string;
  area?: 'wildwood' | 'house';
  // creatures
  /** Home layer: the creature can stand in any layer, but gets +1 attack here. */
  layer?: Layer;
  attack?: number;
  health?: number;
  keywords?: Keyword[];
  wake?: { time: TimeOfDay; attack: number };
  onPlay?: PlayEffect;
  // gear
  gear?: { attack?: number; health?: number; guard?: number; keywords?: Keyword[] };
  // tricks
  trick?: TrickEffect;
}

/** One physical card in the player's deck. */
export interface CardInstance {
  uid: string;
  defId: string;
  upgraded: boolean;
}

type EnemyTrait = 'creeping' | 'snatch' | 'captain' | 'hoard' | 'braced' | 'spores' | 'regrow'
  | 'web' | 'flutter' | 'slippery' | 'skitter' | 'toll' | 'snap' | 'prowl' | 'nineLives';

export interface EnemyDef {
  id: string;
  name: string;
  species: string;
  attack: number;
  health: number;
  traits: EnemyTrait[];
  text: string;
  boss?: boolean;
  neverStrikes?: boolean;
}

export interface Encounter {
  id: string;
  name: string;
  enemies: { defId: string; layer: Layer; slot?: 0 | 1 | 2 }[];
  hazelnuts: number;
  boss?: boolean;
  rewardPool?: string[];
  rewardLabel?: string;
  /** Burdock heals up to this much on winning, instead of the usual amount. */
  winHeal?: number;
  /** Fought indoors: the rows show the house's names. */
  house?: boolean;
}

export interface Ally {
  uid: string;
  card: CardInstance;
  layer: Layer;
  /** Spot in the row: 0 is the front (nearest the enemies), ROW_SLOTS - 1 is the back. */
  slot: number;
  baseAttack: number;
  health: number;
  maxHealth: number;
  guard: number;
  gear: CardInstance | null;
  burrowed?: { uid: string; card: CardInstance } | null;
  /** Fight-long bonus from tricks like Rally Call. */
  bonusAttack: number;
  movedThisTurn: boolean;
  /** Caught by a Web: misses its next attack. Absent when free. */
  webbed?: boolean;
}

export interface Foe {
  uid: string;
  defId: string;
  layer: Layer;
  /** Initial spot, when an encounter specifies positions. Older fights may omit it. */
  slot?: number;
  attack: number;
  health: number;
  maxHealth: number;
  snared: boolean;
  /** Prowl: the row this foe will pounce on next. */
  mark?: Layer;
  /** Nine lives: it has already come back once. */
  returned?: boolean;
}

type FightStatus = 'player' | 'won' | 'lost';

export interface TurnEvent {
  kind: 'emerge' | 'strike' | 'prickly' | 'guard' | 'snare' | 'knockout' | 'drivenOff' | 'advance' | 'clear' | 'snatch' | 'hoard' | 'growth' | 'summon' | 'fall' | 'turn' | 'braced' | 'spores' | 'regrow'
    | 'web' | 'webbed' | 'slippery' | 'skitter' | 'toll' | 'stalk' | 'pounce' | 'nineLives';
  source: string | null;
  target: string | null;
  /** Signed health change, including overkill and health lost when gear is removed. */
  amount?: number;
  /** Value displayed for the event, when one exists. */
  shown?: number;
  text: string;
}

export interface FightState {
  rng: number;
  encounterId: string;
  time: TimeOfDay;
  turn: number;
  acorns: number;
  maxAcorns: number;
  handSize: number;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  allies: Ally[];
  foes: Foe[];
  burdock: { health: number; maxHealth: number; abilityUsed: boolean };
  enemyTurns: number;
  nextUid: number;
  status: FightStatus;
  log: string[];
  lastTurnEvents?: TurnEvent[];
}
