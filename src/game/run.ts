import { CARDS, STARTING_DECK, draftableCards } from './cards';
import { ENCOUNTERS, enemyDef } from './enemies';
import { ACORNS_PER_TURN, endTurn, moveAlly, playCard, startFight, useBurdock, type Target } from './fight';
import { generateMap, type MapArea } from './mapgen';
import { Rng } from './rng';
import { isOlderRun, isValidRun, RUN_VERSION } from './save-validation';
import { type CardDef, type CardInstance, type FightState, type Layer, type TimeOfDay } from './types';

// Run invariants:
// - Each area's map takes exactly one draw from the run's RNG.
// - The same seed produces the same three-area run, including after save and load.
// - Deck, health and hazelnuts carry over between areas.

/** Parse and migrate a saved run before it is resumed. */
export function loadRun(raw: string): RunState | null {
  try {
    const run = JSON.parse(raw) as RunState & { saveRevision?: string };
    if (!isValidRun(run)) return null;
    delete run.saveRevision;
    // Counters only grow in play. Keep an outsized one far enough below the largest
    // safe number that later checkpoints still load.
    const cap = (n: number) => Math.min(n, COUNTER_MAX);
    run.hazelnuts = cap(run.hazelnuts);
    run.fightsWon = cap(run.fightsWon);
    run.paidRemovals = cap(run.paidRemovals);
    if (run.fight) {
      run.fight.turn = cap(run.fight.turn);
      run.fight.enemyTurns = cap(run.fight.enemyTurns);
      run.fight.nextUid = cap(run.fight.nextUid);
    }
    // A boss win leaves the area. Every other fight needs a route after its reward.
    const returnsToMap = ['map', 'reward', 'lostFound', 'rest', 'trader'].includes(run.screen.type) ||
      (run.screen.type === 'fight' && !ENCOUNTERS[run.fight!.encounterId].boss);
    if (returnsToMap && !nextChoices(run).length) return null;
    if (run.screen.type === 'transition' && !nextArea(run)) return null;
    return run;
  } catch {
    return null;
  }
}

/** True for a run saved before the current rules. It can't be continued, and the player is told so. */
export function savedByOlderVersion(raw: string): boolean {
  try {
    return isOlderRun(JSON.parse(raw));
  } catch {
    return false;
  }
}

const COUNTER_MAX = 1e12;
const BURDOCK_MAX = 24;
export const REST_HEAL = 8;
export const POST_FIGHT_HEAL = 0;
export const REMOVE_PRICE = 8;
export const SKIP_HAZELNUTS = 2;
export const ACORN_POUCH_PRICE = 20;
/** Trader prices by area. The first two pay the same for a fight, so only the Wildwood is dearer. The house pays more and keeps its prices. */
const HEDGE_PRICES = { common: 10, gear: 12, uncommon: 16, mend: 12, remove: REMOVE_PRICE, pouch: ACORN_POUCH_PRICE };
const WILDWOOD_PRICES: typeof HEDGE_PRICES = { common: 20, gear: 24, uncommon: 28, mend: 22, remove: REMOVE_PRICE, pouch: 35 };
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
  bargain?: boolean;
  premium?: boolean;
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
  version: typeof RUN_VERSION;
  seed: number;
  rng: number;
  area: string;
  startArea?: 'wildwood' | 'house';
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
  /** Paid trader removals only; free rest removals never raise this counter. */
  paidRemovals: number;
  /** For tests only: never shown, and not written to saves. Older saves may still carry it. */
  log?: string[];
}

// ---------- map ----------

interface Area {
  id: MapArea;
  /** Which act this area is. */
  act: 1 | 2 | 3;
  name: string;
  rewardPool: string[] | typeof draftableCards;
  boardBackground: string;
  /** Used instead of boardBackground at dusk and at night. */
  nightBackground?: string;
  place: string;
  victoryTitle: string;
  victoryText: string;
  /** The crossing into this area: its headline, how it is spoken of, and how much Burdock rests. */
  entry?: { title: string; rest: string; heal: number };
}

export const AREAS = {
  hedge: {
    id: 'hedge', act: 1, name: 'The Hedge', rewardPool: draftableCards,
    boardBackground: 'forest-tiers', place: 'hedge', victoryTitle: 'The Hedge is safe!', victoryText: 'Glint flees the hedge.',
  },
  wildwood: {
    id: 'wildwood', act: 2, name: 'The Wildwood', entry: { title: 'Into the Wildwood', rest: 'the deep woods', heal: 3 },
    rewardPool: ['wick', 'bracken', 'ash', 'clover', 'thistledown', 'sorrel', 'buttonShield', 'woolCloak', 'bottlecapBuckler', 'hazelSling', 'forage', 'rallyCall', 'brambleSnare', 'hedgeMend', 'moss', 'fern', 'quill', 'rowan', 'windfall'], boardBackground: 'forest-tiers-wildwood', place: 'wildwood',
    victoryTitle: 'The Wildwood is safe!', victoryText: 'The Wildwood is at peace.',
  },
  house: {
    id: 'house', act: 3, name: 'The Old House', entry: { title: 'Into the Old House', rest: 'the broken door', heal: 4 },
    rewardPool: ['crickle', 'umber', 'sardineTin', 'dustSheet', 'struckMatch', 'clover', 'sorrel', 'bracken', 'moss', 'quill', 'rowan', 'hush', 'delve', 'latchHammer', 'buttonShield', 'woolCloak', 'hazelSling', 'forage', 'rallyCall', 'brambleSnare', 'windfall', 'hedgeMend'],
    boardBackground: 'forest-tiers-house', nightBackground: 'forest-tiers-house-night', place: 'house',
    victoryTitle: 'The Old House is quiet!', victoryText: 'Cinder slinks away into the dark.',
  },
} satisfies Record<MapArea, Area>;

export const ACTS = Object.keys(AREAS).length;

export function areaFor(run: RunState): Area {
  return Object.values(AREAS).find(area => area.name === run.area) ?? AREAS.hedge;
}

/** "Act 1 · The Hedge" */
export const actTitle = (area: Area) => `Act ${area.act} · ${area.name}`;

/** The area this one leads to, or undefined in the last. */
export function nextArea(run: RunState): Area | undefined {
  const { act } = areaFor(run);
  return Object.values(AREAS).find(area => area.act === act + 1);
}

/** The boss at the end of this run's map. */
export function bossName(run: RunState): string {
  const encounter = ENCOUNTERS[run.map.find(n => n.kind === 'boss')?.encounterId ?? ''];
  const boss = encounter?.enemies.find(e => enemyDef(e.defId).boss);
  return boss ? enemyDef(boss.defId).name : 'the boss';
}

export function pricesFor(run: RunState) {
  const ordinary = areaFor(run).act === 1 ? HEDGE_PRICES : WILDWOOD_PRICES;
  const base = Math.min(24, REMOVE_PRICE + Math.min(run.paidRemovals, 4) * 4);
  const screen = run.screen;
  const node = screen.type === 'trader' ? run.map.find(n => n.id === screen.nodeId) : undefined;
  return { ...ordinary, remove: node?.time === 'dawn' ? Math.ceil(base / 2) : base };
}

/** One sentence, visible before travel; Step 2 time perks are deliberately absent. */
export function stopEffect(node: MapNode): string {
  if (node.kind === 'rest') return 'Heal up to 8, improve one card, or remove one card free.';
  if (node.kind === 'lostFound') return 'Take one found card or skip it for 2 hazelnuts.';
  if (node.kind === 'trader') return {
    day: 'Ordinary prices, with creature choices for different times.',
    dawn: 'One half-price removal, with creatures that favor dawn.',
    dusk: 'One item costs 25% less, with creatures that favor dusk.',
    night: 'One uncommon and one gear offer cost 25% more, with night creatures.',
  }[node.time];
  return node.kind === 'boss' ? 'Beat the boss to finish this act.' : 'Win hazelnuts and choose a card, or skip the card for 2 more.';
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
    version: RUN_VERSION,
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
    paidRemovals: 0,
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

/** For testing: starts in the Old House with a deck like one that has come through two areas. */
export function newHouseRun(seed: number): RunState {
  const run = newRun(seed);
  run.startArea = 'house';
  run.area = AREAS.house.name;
  const rng = new Rng(seed);
  run.map = generateMap('house', rng, true);
  run.rng = rng.state;
  run.hazelnuts = 40;
  for (const id of ['clover', 'hush', 'rowan', 'sorrel', 'moss', 'buttonShield', 'rallyCall', 'hazelSling']) run.deck.push(makeCard(run, id));
  for (const card of run.deck) if (['sloe', 'pebble'].includes(card.defId)) card.upgraded = true;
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
      const gear = Object.values(CARDS).filter((c) => c.kind === 'gear' && c.cost <= ACORNS_PER_TURN && (c.area !== 'house' || run.area === AREAS.house.name)).map((c) => c.id);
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
      const stock = withRng(run, rng => traderStock(run, node.time, rng));
      run.screen = { type: 'trader', nodeId: node.id, stock, removed: false };
      break;
    }
  }
  return run;
}

/** Existing wake creatures can reappear at shops; no new wake rules are introduced. */
function traderStock(run: RunState, time: TimeOfDay, rng: Rng): StockItem[] {
  const maxCost = ACORNS_PER_TURN + (run.acornPouch ? 1 : 0);
  const pool = [...new Map([...rewardPoolFor(run), ...Object.values(CARDS).filter(c => c.kind === 'creature' && c.wake?.time === time && (c.area !== 'house' || run.area === AREAS.house.name))].map(c => [c.id, c])).values()].filter(c => c.cost <= maxCost);
  const picks: CardDef[] = [];
  const add = (c: CardDef | undefined) => { if (c && !picks.some(p => p.id === c.id) && picks.length < 4) picks.push(c); };
  let premiumIds: string[] = [];
  if (time === 'night') {
    add(rng.shuffle(pool.filter(c => c.rarity === 'uncommon')).sort((a,b) => Number(b.wake?.time === time) - Number(a.wake?.time === time))[0]);
    add(rng.pick(pool.filter(c => c.kind === 'gear')));
    premiumIds = picks.map(c => c.id);
  }
  const matching = rng.shuffle(pool.filter(c => c.kind === 'creature' && c.wake?.time === time));
  for (const c of matching.slice(0,2)) add(c);
  const offTime = rng.shuffle(pool.filter(c => c.kind === 'creature' && c.wake?.time !== time));
  add(offTime[0]);
  if (!matching.length) add(offTime[1]);
  for (const c of rng.shuffle(pool.filter(c => c.kind !== 'creature'))) add(c);
  for (const c of rng.shuffle(pool)) add(c);
  const stock: StockItem[] = picks.map(c => ({ kind: 'card', defId: c.id, sold: false,
    price: Math.ceil(priceFor(run, c.id) * (premiumIds.includes(c.id) ? 1.25 : 1)),
    ...(premiumIds.includes(c.id) ? { premium: true } : {}),
  }));
  if (!run.acornPouch && rng.int(2) === 0) stock.push({ kind: 'pouch', price: pricesFor(run).pouch, sold: false });
  if (time === 'dusk') { const bargain = rng.pick(stock); bargain.price = Math.ceil(bargain.price * .75); bargain.bargain = true; }
  return stock;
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
      run.screen = { type: nextArea(run) ? 'transition' : 'victory' };
    } else {
      const healthRecovered = Math.min(encounter.winHeal ?? POST_FIGHT_HEAL, run.burdock.maxHealth - run.burdock.health);
      run.burdock.health += healthRecovered;
      if (encounter.winHeal) (run.log ??= []).push(`Burdock rests beyond ${encounter.name}: +${healthRecovered} health`);
      run.hazelnuts += encounter.hazelnuts;
      const pool = encounter.rewardPool ? encounter.rewardPool.map(id => CARDS[id]).filter(Boolean) : rewardPoolFor(run);
      const choices = withRng(run, (rng) => rng.sample(pool.filter(c => c.id !== HEDGE_MEND && c.cost <= ACORNS_PER_TURN), 3).map((c) => c.id));
      run.screen = { type: 'reward', nodeId, choices, hazelnuts: encounter.hazelnuts, healthRecovered, ...(encounter.winHeal ? { sunkenHeal: healthRecovered } : {}) };
    }
  }
  return run;
}

/** What the rest at the crossing gives. */
export function entryHealAmount(run: RunState): number {
  return Math.min(nextArea(run)?.entry?.heal ?? 0, Math.max(0, run.burdock.maxHealth - run.burdock.health));
}

export function enterNextArea(prev: RunState): RunState {
  const next = nextArea(prev);
  if (prev.screen.type !== 'transition' || !next) throw new Error('Not ready to leave this area.');
  const run = structuredClone(prev);
  const healed = entryHealAmount(run);
  run.area = next.name;
  run.burdock.health += healed;
  (run.log ??= []).push(`Burdock rests before ${next.entry!.rest}: +${healed} health`);
  // A run has at least one trader it can reach: ask the Wildwood for one if the Hedge had none. The house always has one.
  const needTrader = next.id === 'house' || !run.map.some(n => n.kind === 'trader');
  run.map = withRng(run, rng => generateMap(next.id, rng, needTrader));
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
  if (defId === null) run.hazelnuts += SKIP_HAZELNUTS;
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

/** Free thinning uses the rest instead of healing or improving. */
export function restRemove(prev: RunState, cardUid: string): RunState {
  if (prev.screen.type !== 'rest') throw new Error('Not at a rest stop.');
  checkRemoval(prev, cardUid);
  const run = structuredClone(prev);
  run.deck = run.deck.filter(c => c.uid !== cardUid);
  run.screen = { type: 'map' };
  return run;
}

function checkRemoval(run: RunState, cardUid: string) {
  if (!run.deck.some(c => c.uid === cardUid)) throw new Error('That card is not in your deck.');
  if (run.deck.length <= 5) throw new Error('Your deck is too small to thin.');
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
  checkRemoval(prev, cardUid);
  const run = structuredClone(prev);
  run.deck = run.deck.filter((c) => c.uid !== cardUid);
  run.hazelnuts -= price;
  run.paidRemovals++;
  (run.screen as Extract<Screen, { type: 'trader' }>).removed = true;
  return run;
}

export function leaveStop(prev: RunState): RunState {
  const run = structuredClone(prev);
  run.screen = { type: 'map' };
  run.fight = null;
  return run;
}
