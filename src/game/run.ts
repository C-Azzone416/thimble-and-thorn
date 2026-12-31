import { CARDS, STARTING_DECK, draftableCards } from './cards';
import { ENCOUNTERS, SUNKEN_HOLLOW_HEAL } from './enemies';
import { ACORNS_PER_TURN, endTurn, moveAlly, playCard, startFight, useBurdock, type Target } from './fight';
import { generateMap } from './mapgen';
import { Rng } from './rng';
import { validateAndRestoreSlots } from './save-validation';
import { type CardInstance, type FightState, type Layer, type TimeOfDay } from './types';

// Run invariants:
// - Each area's map takes exactly one draw from the run's RNG.
// - The same seed produces the same two-area run, including after save and load.
// - Deck, health and hazelnuts carry over between areas.

/** Parse and migrate a saved run before it is resumed. */
export function loadRun(raw: string): RunState | null {
  try {
    const run = JSON.parse(raw) as RunState & { saveRevision?: string };
    if (!validateAndRestoreSlots(run)) return null;
    delete run.saveRevision;
    // Counters only grow in play. Keep an outsized one far enough below the largest
    // safe number that later checkpoints still load.
    const cap = (n: number) => Math.min(n, COUNTER_MAX);
    run.hazelnuts = cap(run.hazelnuts);
    run.fightsWon = cap(run.fightsWon);
    if (run.fight) {
      run.fight.turn = cap(run.fight.turn);
      run.fight.enemyTurns = cap(run.fight.enemyTurns);
      run.fight.nextUid = cap(run.fight.nextUid);
    }
    // A boss win leaves the area. Every other fight needs a route after its reward.
    const returnsToMap = ['map', 'reward', 'lostFound', 'rest', 'trader'].includes(run.screen.type) ||
      (run.screen.type === 'fight' && !ENCOUNTERS[run.fight!.encounterId].boss);
    if (returnsToMap && !nextChoices(run).length) return null;
    run.acornPouch ??= false;
    if (run.screen.type === 'trader') {
      const stock = run.screen.stock as (StockItem | { defId: string; price: number; sold: boolean; kind?: undefined })[];
      run.screen.stock = stock.map(item => item.kind ? item : { ...item, kind: 'card' });
    }
    if (run.fight) {
      for (const ally of run.fight.allies) {
        if (ally.burrowed?.card) ally.burrowed = { uid: ally.burrowed.uid, card: ally.burrowed.card };
        else delete ally.burrowed;
      }
      run.fight.log = run.fight.log.map(currentNames);
      for (const e of run.fight.lastTurnEvents ?? []) e.text = currentNames(e.text);
    }
    return run;
  } catch {
    return null;
  }
}

// Saved combat text spells out card names. These cards were renamed after 0.4.0; their ids were not.
const currentNames = (text: string) => text.replace(/\b(Thistledown|Dewfall)\b/g, old => CARDS[old.toLowerCase()].name);

const COUNTER_MAX = 1e12;
const BURDOCK_MAX = 24;
export const REST_HEAL = 8;
const WILDWOOD_HEAL = 6;
export const POST_FIGHT_HEAL = 1;
export const REMOVE_PRICE = 8;
export const ACORN_POUCH_PRICE = 20;
/** Trader prices by area. Payouts are the same in both, so only the Wildwood is dearer. */
const HEDGE_PRICES = { common: 6, gear: 7, uncommon: 9, mend: 12, remove: REMOVE_PRICE, pouch: ACORN_POUCH_PRICE };
const WILDWOOD_PRICES: typeof HEDGE_PRICES = { common: 20, gear: 24, uncommon: 28, mend: 22, remove: 25, pouch: 35 };
/** Bought from a trader it heals Burdock at once and never joins the deck. Copies already in a deck still play as cards. */
export const HEDGE_MEND = 'hedgeMend';
export const HEDGE_MEND_HEAL = 5;
export const POUCH_OFFER = '__pouch__';

export type StopKind = 'fight' | 'boss' | 'lostFound' | 'rest' | 'trader';

export const STOP_NAMES: Record<StopKind, string> = {
  fight: 'Fight',
  boss: 'Boss',
  lostFound: 'Lost and found',
  rest: 'Rest',
  trader: 'Trader',
};

// Wildwood stop names from the spec, by node id. The kind (and so the rules) is unchanged; unknown ids fall back to STOP_NAMES.
export const WILDWOOD_STOP_NAMES: Record<string, string> = {
  c2r0: 'Boardwalk trader',
  c2r1: 'Reed salvage',
  c3r0: 'Dry platform',
  c3r2: 'Reed hollow',
  c4r1: 'Root salvage',
};

export interface MapNode {
  id: string;
  col: number;
  kind: StopKind;
  time: TimeOfDay;
  encounterId?: string;
  next?: string[];
  lane?: 'boardwalk' | 'water' | 'reed';
  /** Where the stop is drawn, in map units. Absent on maps from before the random maps. */
  x?: number;
  y?: number;
}

type StockItem = ({ kind: 'card'; defId: string } | { kind: 'pouch' }) & {
  price: number;
  sold: boolean;
};

export type Screen =
  | { type: 'map' }
  | { type: 'fight'; nodeId: string }
  | { type: 'reward'; nodeId: string; choices: string[]; hazelnuts: number; healthRecovered?: number; sunkenHeal?: number }
  | { type: 'lostFound'; nodeId: string; choices: string[] }
  | { type: 'rest'; nodeId: string }
  | { type: 'trader'; nodeId: string; stock: StockItem[]; removed: boolean }
  | { type: 'transition' }
  | { type: 'victory' }
  | { type: 'defeat' };

export interface RunState {
  version: 1;
  seed: number;
  rng: number;
  area: string;
  startArea?: 'wildwood';
  burdock: { health: number; maxHealth: number };
  hazelnuts: number;
  acornPouch: boolean;
  deck: CardInstance[];
  map: MapNode[];
  path: string[];
  screen: Screen;
  fight: FightState | null;
  nextCardUid: number;
  fightsWon: number;
  /** For tests only: never shown, and not written to saves. Older saves may still carry it. */
  log?: string[];
}

// ---------- map ----------

export const AREAS = {
  hedge: {
    name: 'The Hedge', rewardPool: draftableCards,
    boardBackground: 'forest-tiers', place: 'hedge', bossName: 'Glint', victoryTitle: 'The Hedge is safe!', victoryText: 'Glint flees the hedge.',
  },
  wildwood: {
    name: 'The Wildwood',
    rewardPool: ['wick', 'bracken', 'ash', 'clover', 'thistledown', 'sorrel', 'buttonShield', 'woolCloak', 'bottlecapBuckler', 'hazelSling', 'forage', 'rallyCall', 'brambleSnare', 'hedgeMend', 'moss', 'fern', 'quill', 'rowan', 'windfall'], boardBackground: 'forest-tiers-wildwood', place: 'wildwood', bossName: 'Mother Morel',
    victoryTitle: 'The Wildwood is safe!', victoryText: 'The Wildwood is at peace.',
  },
};

export function areaFor(run: RunState) {
  return Object.values(AREAS).find(area => area.name === run.area) ?? AREAS.hedge;
}

export function pricesFor(run: RunState) {
  return run.area === AREAS.wildwood.name ? WILDWOOD_PRICES : HEDGE_PRICES;
}

function rewardPoolFor(run: RunState) {
  const pool = areaFor(run).rewardPool;
  return typeof pool === 'function' ? pool() : pool.filter(id => CARDS[id]).map(id => CARDS[id]);
}

export function currentCol(run: RunState): number {
  const last = run.map.find((n) => n.id === run.path[run.path.length - 1]);
  return last ? last.col : -1;
}

export function nextChoices(run: RunState): MapNode[] {
  const last = run.map.find(n => n.id === run.path[run.path.length - 1]);
  if (last?.next) return last.next.map(id => run.map.find(n => n.id === id)!).filter(Boolean);
  const col = currentCol(run) + 1;
  return run.map.filter((n) => n.col === col);
}

// ---------- setup ----------

function makeCard(run: RunState, defId: string): CardInstance {
  // A loaded save's counter can lag behind its deck, or sit at the largest safe
  // number: never reuse a card id, and never store a counter a reload declines.
  const used = new Set(run.deck.map(c => c.uid));
  do run.nextCardUid = run.nextCardUid < Number.MAX_SAFE_INTEGER ? run.nextCardUid + 1 : 1;
  while (used.has(`k${run.nextCardUid}`));
  return { uid: `k${run.nextCardUid}`, defId, upgraded: false };
}

export function newRun(seed: number): RunState {
  const rng = new Rng(seed);
  const run: RunState = {
    version: 1,
    seed,
    rng: 0,
    area: 'The Hedge',
    burdock: { health: BURDOCK_MAX, maxHealth: BURDOCK_MAX },
    hazelnuts: 0,
    acornPouch: false,
    deck: [],
    map: [],
    path: [],
    screen: { type: 'map' },
    fight: null,
    nextCardUid: 0,
    fightsWon: 0,
  };
  run.map = generateMap('hedge', rng);
  run.rng = rng.state;
  run.deck = STARTING_DECK.map((id) => makeCard(run, id));
  return run;
}

export function newWildwoodRun(seed: number): RunState {
  const run = newRun(seed);
  run.startArea = 'wildwood';
  run.area = AREAS.wildwood.name;
  const rng = new Rng(seed);
  // This run skips the Hedge, so its one sure trader has to be here.
  run.map = generateMap('wildwood', rng, true);
  run.rng = rng.state;
  run.hazelnuts = 20;
  for (const id of ['wick', 'hush', 'clover', 'rallyCall', 'hazelSling']) run.deck.push(makeCard(run, id));
  return run;
}

function withRng<T>(run: RunState, fn: (rng: Rng) => T): T {
  const rng = new Rng(run.rng);
  const out = fn(rng);
  run.rng = rng.state;
  return out;
}

// ---------- moving on the map ----------

export function chooseNode(prev: RunState, nodeId: string): RunState {
  if (prev.screen.type !== 'map') throw new Error('Finish this stop first.');
  const node = nextChoices(prev).find((n) => n.id === nodeId);
  if (!node) throw new Error('That stop is not on the path ahead.');
  const run = structuredClone(prev);
  run.path.push(node.id);
  switch (node.kind) {
    case 'fight':
    case 'boss': {
      const seed = withRng(run, (rng) => rng.int(2 ** 31));
      run.fight = startFight({
        deck: run.deck,
        encounterId: node.encounterId!,
        time: node.time,
        burdockHealth: run.burdock.health,
        burdockMax: run.burdock.maxHealth,
        maxAcorns: ACORNS_PER_TURN + (run.acornPouch ? 1 : 0),
        seed,
      });
      run.screen = { type: 'fight', nodeId: node.id };
      break;
    }
    case 'lostFound': {
      const gear = Object.values(CARDS).filter((c) => c.kind === 'gear' && c.cost <= ACORNS_PER_TURN).map((c) => c.id);
      run.screen = { type: 'lostFound', nodeId: node.id, choices: withRng(run, (rng) => {
        const choices = rng.sample(gear, 3);
        if (!run.acornPouch && rng.int(3) === 0) choices[2] = POUCH_OFFER;
        return choices;
      }) };
      break;
    }
    case 'rest':
      run.screen = { type: 'rest', nodeId: node.id };
      break;
    case 'trader': {
      const picks = withRng(run, (rng) => rng.sample(rewardPoolFor(run).filter(c => c.cost <= ACORNS_PER_TURN + (run.acornPouch ? 1 : 0)), 4));
      run.screen = {
        type: 'trader',
        nodeId: node.id,
        stock: [
          ...picks.map((c): StockItem => ({ kind: 'card', defId: c.id, price: priceFor(run, c.id), sold: false })),
          ...(!run.acornPouch && withRng(run, rng => rng.int(2)) === 0 ? [{ kind: 'pouch' as const, price: pricesFor(run).pouch, sold: false }] : []),
        ],
        removed: false,
      };
      break;
    }
  }
  return run;
}

function priceFor(run: RunState, defId: string): number {
  const prices = pricesFor(run), def = CARDS[defId];
  if (defId === HEDGE_MEND) return prices.mend;
  if (def.kind === 'gear') return prices.gear;
  return def.rarity === 'uncommon' ? prices.uncommon : prices.common;
}

// ---------- fights ----------

export type FightAction =
  | { type: 'play'; handIndex: number; target?: Target }
  | { type: 'move'; allyUid: string; to: Layer; slot?: number }
  | { type: 'burdock'; allyUid: string }
  | { type: 'endTurn' };

export function fightAction(prev: RunState, action: FightAction): RunState {
  if (prev.screen.type !== 'fight' || !prev.fight) throw new Error('No fight in progress.');
  let fight = prev.fight;
  switch (action.type) {
    case 'play':
      fight = playCard(fight, action.handIndex, action.target);
      break;
    case 'move':
      fight = moveAlly(fight, action.allyUid, action.to, action.slot);
      break;
    case 'burdock':
      fight = useBurdock(fight, action.allyUid);
      break;
    case 'endTurn':
      fight = endTurn(fight);
      break;
  }
  const run = structuredClone(prev);
  run.fight = fight;
  run.burdock.health = fight.burdock.health;
  const nodeId = prev.screen.nodeId;
  if (fight.status === 'lost') {
    run.screen = { type: 'defeat' };
  } else if (fight.status === 'won') {
    run.fightsWon += 1;
    const encounter = ENCOUNTERS[fight.encounterId];
    if (encounter.boss) {
      run.screen = { type: encounter.id === 'glintsHoard' ? 'transition' : 'victory' };
    } else {
      const healthRecovered = Math.min(encounter.id === 'sunkenHollow' ? SUNKEN_HOLLOW_HEAL : POST_FIGHT_HEAL, run.burdock.maxHealth - run.burdock.health);
      run.burdock.health += healthRecovered;
      if (encounter.id === 'sunkenHollow') (run.log ??= []).push(`Burdock rests beyond Sunken hollow: +${healthRecovered} health`);
      run.hazelnuts += encounter.hazelnuts;
      const pool = encounter.rewardPool ? encounter.rewardPool.map(id => CARDS[id]).filter(Boolean) : rewardPoolFor(run);
      const choices = withRng(run, (rng) => rng.sample(pool.filter(c => c.id !== HEDGE_MEND && c.cost <= ACORNS_PER_TURN), 3).map((c) => c.id));
      run.screen = { type: 'reward', nodeId, choices, hazelnuts: encounter.hazelnuts, healthRecovered, ...(encounter.id === 'sunkenHollow' ? { sunkenHeal: healthRecovered } : {}) };
    }
  }
  return run;
}

export function wildwoodHealAmount(run: RunState): number {
  return Math.min(WILDWOOD_HEAL, Math.max(0, run.burdock.maxHealth - run.burdock.health));
}

export function enterWildwood(prev: RunState): RunState {
  if (prev.screen.type !== 'transition') throw new Error('Not ready to enter the Wildwood.');
  const run = structuredClone(prev);
  run.area = AREAS.wildwood.name;
  const healed = wildwoodHealAmount(run);
  run.burdock.health += healed;
  (run.log ??= []).push(`Burdock rests before the deep woods: +${healed} health`);
  // A run has at least one trader it can reach: ask the Wildwood for one if the Hedge had none.
  const needTrader = !run.map.some(n => n.kind === 'trader');
  run.map = withRng(run, rng => generateMap('wildwood', rng, needTrader));
  run.path = [];
  run.fight = null;
  run.screen = { type: 'map' };
  return run;
}

/** Leave the finished fight board on screen behind the reward, then drop it once a card is chosen. */
export function takeCard(prev: RunState, defId: string | null): RunState {
  if (prev.screen.type !== 'reward' && prev.screen.type !== 'lostFound') throw new Error('Nothing to take here.');
  if (defId && !prev.screen.choices.includes(defId)) throw new Error('That card is not on offer.');
  const run = structuredClone(prev);
  if (defId === POUCH_OFFER) {
    if (run.acornPouch) throw new Error('Already have an acorn pouch.');
    run.acornPouch = true;
  } else if (defId) run.deck.push(makeCard(run, defId));
  run.fight = null;
  run.screen = { type: 'map' };
  return run;
}

// ---------- rest ----------

export function restHeal(prev: RunState): RunState {
  if (prev.screen.type !== 'rest') throw new Error('Not at a rest stop.');
  const run = structuredClone(prev);
  run.burdock.health = Math.min(run.burdock.maxHealth, run.burdock.health + REST_HEAL);
  run.screen = { type: 'map' };
  return run;
}

export function restUpgrade(prev: RunState, cardUid: string): RunState {
  if (prev.screen.type !== 'rest') throw new Error('Not at a rest stop.');
  const run = structuredClone(prev);
  const card = run.deck.find((c) => c.uid === cardUid);
  if (!card || card.upgraded) throw new Error('That card cannot be improved.');
  card.upgraded = true;
  run.screen = { type: 'map' };
  return run;
}

// ---------- trader ----------

export function buy(prev: RunState, index: number): RunState {
  if (prev.screen.type !== 'trader') throw new Error('Not at a trader.');
  const item = prev.screen.stock[index];
  if (!item || item.sold) throw new Error('Already sold.');
  if (item.kind === 'pouch' && prev.acornPouch) throw new Error('Already have an acorn pouch.');
  const mend = item.kind === 'card' && item.defId === HEDGE_MEND;
  if (mend && prev.burdock.health >= prev.burdock.maxHealth) throw new Error('Burdock is already at full health.');
  if (prev.hazelnuts < item.price) throw new Error('Not enough hazelnuts.');
  const run = structuredClone(prev);
  const screen = run.screen as Extract<Screen, { type: 'trader' }>;
  screen.stock[index].sold = true;
  run.hazelnuts -= item.price;
  if (item.kind === 'pouch') run.acornPouch = true;
  else if (mend) run.burdock.health = Math.min(run.burdock.maxHealth, run.burdock.health + HEDGE_MEND_HEAL);
  else run.deck.push(makeCard(run, item.defId));
  return run;
}

export function removeCard(prev: RunState, cardUid: string): RunState {
  if (prev.screen.type !== 'trader') throw new Error('Not at a trader.');
  if (prev.screen.removed) throw new Error('The trader only takes one card per visit.');
  const price = pricesFor(prev).remove;
  if (prev.hazelnuts < price) throw new Error('Not enough hazelnuts.');
  if (prev.deck.length <= 5) throw new Error('Your deck is too small to thin.');
  const run = structuredClone(prev);
  run.deck = run.deck.filter((c) => c.uid !== cardUid);
  run.hazelnuts -= price;
  (run.screen as Extract<Screen, { type: 'trader' }>).removed = true;
  return run;
}

export function leaveStop(prev: RunState): RunState {
  const run = structuredClone(prev);
  run.screen = { type: 'map' };
  run.fight = null;
  return run;
}
