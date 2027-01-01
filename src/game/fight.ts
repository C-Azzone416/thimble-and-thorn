import { effectiveDef } from './cards';
import { ENCOUNTERS, NINE_LIVES_HEALTH, SLIPPERY_MAX, SNAP_DAMAGE, SWIPE_DAMAGE, TOLL_DAMAGE, TOLL_EVERY, enemyDef } from './enemies';
import { Rng } from './rng';
import {
  LAYERS,
  LAYER_NAMES,
  ROW_SLOTS,
  type Ally,
  type CardDef,
  type CardInstance,
  type FightState,
  type Foe,
  type Keyword,
  type Layer,
  type TimeOfDay,
  type TurnEvent,
} from './types';

// The fight rules. Every action takes a state and returns a new one; nothing is mutated in place.

export const ACORNS_PER_TURN = 3;
const HAND_SIZE = 5;
export const BURDOCK_BOOST = 2;
const LOG_LIMIT = 40;
export const SLOT_NAMES = ['front', 'middle', 'back'];
const CAPTAIN_CALL_EVERY = 3;
export const REGROW_EVERY = 3;
/** Attack bonus for a creature standing in its home layer. */
export const HOME_BONUS = 1;

interface FightSetup {
  deck: CardInstance[];
  encounterId: string;
  time: TimeOfDay;
  burdockHealth: number;
  burdockMax: number;
  maxAcorns?: number;
  seed: number;
}

/**
 * For creatures: layer is the row to stand in (left out, its home layer) and slot the spot
 * in that row (0 = front; left out, the front-most open spot).
 */
export type Target = { allyUid?: string; foeUid?: string; layer?: Layer; slot?: number };
type TargetKind = 'none' | 'ally' | 'foe' | 'slot';

// ---------- small helpers ----------

function clone(state: FightState): FightState {
  return structuredClone(state);
}

function log(state: FightState, line: string) {
  state.log.push(line);
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

function event(state: FightState, kind: TurnEvent['kind'], source: string | null, target: string | null, text: string, amount?: number, shown?: number) {
  state.lastTurnEvents!.push({ kind, source, target, text, ...(amount === undefined ? {} : { amount }), ...(shown === undefined ? {} : { shown }) });
  if (text) log(state, text);
}

function uid(state: FightState, prefix: string): string {
  // A loaded save's counter can lag behind the units in play, burrowed ones
  // included: never reuse an id that is still held.
  const used = new Set([...state.allies.flatMap(a => [a.uid, a.burrowed?.uid]), ...state.foes.map(f => f.uid)]);
  do state.nextUid += 1;
  while (used.has(`${prefix}${state.nextUid}`));
  return `${prefix}${state.nextUid}`;
}

function drawCards(state: FightState, count: number) {
  const rng = new Rng(state.rng);
  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discard.length === 0) break;
      state.drawPile = rng.shuffle(state.discard);
      state.discard = [];
    }
    const card = state.drawPile.pop();
    if (card) state.hand.push(card);
  }
  state.rng = rng.state;
}

/** Allies in a row, front first. The front one is who enemies in that row strike. */
function alliesIn(state: FightState, layer: Layer): Ally[] {
  return state.allies.filter((a) => a.layer === layer).sort((a, b) => a.slot - b.slot);
}

/** Open spots in a row, front first. */
export function openSlots(state: FightState, layer: Layer): number[] {
  const taken = new Set(alliesIn(state, layer).map((a) => a.slot));
  return Array.from({ length: ROW_SLOTS }, (_, i) => i).filter((i) => !taken.has(i));
}

export function frontAlly(state: FightState, layer: Layer): Ally | undefined {
  return alliesIn(state, layer)[0];
}

export function foesIn(state: FightState, layer: Layer): Foe[] {
  const row = state.foes.filter((f) => f.layer === layer);
  return row.every(f => f.slot !== undefined) ? row.sort((a, b) => a.slot! - b.slot!) : row;
}

export function allyKeywords(ally: Ally): Keyword[] {
  const own = effectiveDef(ally.card).keywords ?? [];
  const fromGear = ally.gear ? (effectiveDef(ally.gear).gear?.keywords ?? []) : [];
  return [...new Set([...own, ...fromGear])];
}

/** Remove gear bonuses from a cloned ally. The snatch event carries the change in current health. */
export function removeGear(ally: Ally) {
  if (!ally.gear) return;
  const def = effectiveDef(ally.gear);
  ally.gear = null;
  // A loaded save's maximum can be smaller than the gear added; it stays positive.
  ally.maxHealth = Math.max(1, ally.maxHealth - (def.gear?.health ?? 0));
  ally.guard = 0;
  return def;
}

export function allyAttack(state: FightState, ally: Ally): number {
  const def = effectiveDef(ally.card);
  let attack = ally.baseAttack + ally.bonusAttack;
  if (ally.gear) attack += effectiveDef(ally.gear).gear?.attack ?? 0;
  if (def.wake && def.wake.time === state.time) attack += def.wake.attack;
  if (allyKeywords(ally).includes('den')) attack += alliesIn(state, ally.layer).length - 1;
  if (isHome(ally)) attack += HOME_BONUS;
  return attack;
}

/** True when a creature stands in the layer printed on its card. */
export function isHome(ally: Ally): boolean {
  return effectiveDef(ally.card).layer === ally.layer;
}

/** Damage a hit would actually do to an ally, after guard and thick skin. */
function damageToAlly(ally: Ally, raw: number): number {
  if (ally.guard > 0) return 0;
  return allyKeywords(ally).includes('thickSkin') ? Math.max(0, raw - 1) : raw;
}

/** Lurk: out of reach while the player has nobody in its row. */
export const isHidden = (state: FightState, foe: Foe) => enemyDef(foe.defId).traits.includes('lurk') && !alliesIn(state, foe.layer).length;

function damageFoe(state: FightState, foe: Foe, raw: number, recording = false): number {
  const { name, traits } = enemyDef(foe.defId);
  if (isHidden(state, foe)) {
    const text = `${name} stays in its pot. Lurk: no damage.`;
    if (recording) event(state, 'lurk', foe.uid, foe.uid, text); else log(state, text);
    return 0;
  }
  const braced = traits.includes('braced');
  const damage = Math.min(Math.max(0, raw - (braced ? 1 : 0)), traits.includes('slippery') ? SLIPPERY_MAX : Infinity);
  if (traits.includes('slippery') && raw > damage) {
    const text = `${name} slips aside. Slippery: takes only ${damage}.`;
    if (recording) event(state, 'slippery', foe.uid, foe.uid, text); else log(state, text);
  }
  if (braced) {
    const text = `${name} braces against the hit.${raw > damage ? ' Braced: 1 less damage.' : ''}`;
    if (recording) event(state, 'braced', foe.uid, foe.uid, text); else log(state, text);
  }
  foe.health -= damage;
  return damage;
}

function nearestFoeLayer(state: FightState, from: Layer): Layer | null {
  const start = LAYERS.indexOf(from);
  for (let distance = 0; distance < LAYERS.length; distance++) {
    for (const idx of [start - distance, start + distance]) {
      const layer = LAYERS[idx];
      if (layer && foesIn(state, layer).length > 0) return layer;
    }
  }
  return null;
}

function removeDeadFoes(state: FightState, recording = false) {
  // A row advances exactly when its former front is removed and a survivor remains.
  const fronts = LAYERS.map(layer => ({ layer, front: foesIn(state, layer)[0] }));
  for (const foe of state.foes) {
    const def = enemyDef(foe.defId);
    if (foe.health > 0 || foe.returned || !def.traits.includes('nineLives')) continue;
    const gained = NINE_LIVES_HEALTH - foe.health;
    foe.health = NINE_LIVES_HEALTH;
    foe.returned = true;
    const text = `${def.name} springs up again with ${NINE_LIVES_HEALTH} health. Nine lives!`;
    if (recording) event(state, 'nineLives', foe.uid, foe.uid, text, gained, NINE_LIVES_HEALTH); else log(state, text);
  }
  for (const foe of state.foes.filter((f) => f.health <= 0)) {
    const text = `${enemyDef(foe.defId).name} is driven off.`;
    if (recording) event(state, 'drivenOff', foe.uid, foe.uid, text); else log(state, text);
  }
  state.foes = state.foes.filter((f) => f.health > 0);
  for (const { layer, front } of fronts) {
    const next = foesIn(state, layer)[0];
    if (front && front.health <= 0 && next) {
      const text = `${enemyDef(next.defId).name} steps up to the front of the ${rowIn(layer)}.`;
      if (recording) event(state, 'advance', next.uid, next.uid, text); else log(state, text);
    }
  }
  if (state.foes.length === 0 && state.status === 'player') {
    state.status = 'won';
    if (recording) event(state, 'clear', null, null, 'The way is clear.'); else log(state, 'The way is clear.');
  }
}

/** Reconstruct a fresh creature from its card when played or emerging. */
export function createAlly(uid: string, card: CardInstance, layer: Layer, slot: number): Ally {
  const def = effectiveDef(card);
  return { uid, card, layer, slot, baseAttack: def.attack ?? 0, health: def.health ?? 1,
    maxHealth: def.health ?? 1, guard: 0, gear: null, bonusAttack: 0, movedThisTurn: false };
}

/** A row's name in running text. */
const rowIn = (layer: Layer) => LAYER_NAMES[layer].toLowerCase();

function knockOut(state: FightState, ally: Ally, recording = true) {
  const tell = (...[kind, source, target, text, amount]: [TurnEvent['kind'], string | null, string, string, number?]) =>
    recording ? event(state, kind, source, target, text, amount) : log(state, text);
  state.allies = state.allies.filter((a) => a.uid !== ally.uid);
  state.discard.push(ally.card);
  if (ally.gear) state.discard.push(ally.gear);
  tell('knockout', null, ally.uid, `${effectiveDef(ally.card).name} is knocked out.`);
  if (ally.burrowed) {
    const emerged = createAlly(ally.burrowed.uid, ally.burrowed.card, ally.layer, ally.slot);
    state.allies.push(emerged);
    tell('emerge', ally.uid, emerged.uid, `${effectiveDef(emerged.card).name} digs out of the ${rowIn(ally.layer)}.`, emerged.health);
  }
}

function healAlly(ally: Ally, amount: number) {
  ally.health = Math.min(ally.maxHealth, ally.health + amount);
}

// ---------- setup ----------

export function startFight(setup: FightSetup): FightState {
  const encounter = ENCOUNTERS[setup.encounterId];
  if (!encounter) throw new Error(`Unknown encounter ${setup.encounterId}`);
  const rng = new Rng(setup.seed);
  const state: FightState = {
    rng: 0,
    encounterId: encounter.id,
    time: setup.time,
    turn: 1,
    acorns: setup.maxAcorns ?? ACORNS_PER_TURN,
    maxAcorns: setup.maxAcorns ?? ACORNS_PER_TURN,
    handSize: HAND_SIZE,
    drawPile: rng.shuffle(setup.deck),
    hand: [],
    discard: [],
    allies: [],
    foes: [],
    burdock: { health: setup.burdockHealth, maxHealth: setup.burdockMax, abilityUsed: false },
    enemyTurns: 0,
    nextUid: 0,
    status: 'player',
    log: [],
  };
  state.rng = rng.state;
  // Reserve explicit spots before filling the remaining spots front-first.
  const occupied = new Map<Layer, Set<number>>();
  for (const e of encounter.enemies) {
    if (e.slot === undefined) continue;
    const slots = occupied.get(e.layer) ?? new Set<number>();
    if (e.slot < 0 || e.slot >= ROW_SLOTS || slots.has(e.slot)) throw new Error('Invalid or duplicate enemy slot.');
    slots.add(e.slot);
    occupied.set(e.layer, slots);
  }
  const positioned = encounter.enemies.some(e => e.slot !== undefined);
  for (const e of encounter.enemies) {
    addFoe(state, e.defId, e.layer);
    if (positioned) {
      const slots = occupied.get(e.layer) ?? new Set<number>();
      const slot = e.slot ?? Array.from({ length: ROW_SLOTS }, (_, i) => i).find(i => !slots.has(i));
      if (slot === undefined) throw new Error('Enemy row is full.');
      slots.add(slot);
      occupied.set(e.layer, slots);
      state.foes[state.foes.length - 1].slot = slot;
    }
  }
  if (positioned) {
    for (const layer of LAYERS) {
      const row = state.foes.filter(f => f.layer === layer).sort((a, b) => a.slot! - b.slot!);
      let index = 0;
      state.foes = state.foes.map(f => f.layer === layer ? row[index++] : f);
    }
  }
  log(state, `${encounter.name}. ${encounter.enemies.length} foes stand in the way.`);
  drawCards(state, state.handSize);
  return state;
}

function addFoe(state: FightState, defId: string, layer: Layer) {
  const def = enemyDef(defId);
  state.foes.push({
    uid: uid(state, 'f'),
    defId,
    layer,
    attack: def.attack,
    health: def.health,
    maxHealth: def.health,
    snared: false,
  });
}

// ---------- playing cards ----------

export function targetKindFor(card: CardInstance): TargetKind {
  const def = effectiveDef(card);
  if (def.kind === 'creature') return 'slot';
  if (def.kind === 'gear') return 'ally';
  switch (def.trick?.type) {
    case 'healAlly':
    case 'rallyRow':
    case 'guardAlly':
      return 'ally';
    case 'damageEnemy':
    case 'damageFoeRow':
    case 'snare':
      return 'foe';
    default:
      return 'none';
  }
}

/** The enemies a trick reaches without aiming at one. */
function sweptFoes(state: FightState, trick: CardDef['trick']): Foe[] {
  if (trick?.type === 'damageRow') return foesIn(state, trick.layer);
  if (trick?.type === 'damageCrowdedRears') return LAYERS.map((layer) => foesIn(state, layer)).filter((row) => row.length >= 2).map((row) => row[row.length - 1]);
  return [];
}

const hiddenReason = (foe: Foe) => `${enemyDef(foe.defId).name} is hidden. Put a creature in its row first.`;

/** Why a card can't be played right now, or null if it can. */
export function cannotPlayReason(state: FightState, handIndex: number, target: Target = {}): string | null {
  if (state.status !== 'player') return 'The fight is over.';
  const card = state.hand[handIndex];
  if (!card) return 'No such card.';
  const def = effectiveDef(card);
  if (def.cost > state.acorns) return 'Not enough acorns.';
  if (def.kind === 'creature') {
    if (target.allyUid !== undefined) {
      if (!def.keywords?.includes('burrow')) return 'This creature cannot burrow.';
      const host = state.allies.find(a => a.uid === target.allyUid);
      if (!host) return 'Choose one of your creatures.';
      if (host.burrowed) return 'That creature already has a burrowed ally.';
      if (target.layer !== undefined && target.layer !== host.layer) return 'Choose a host in that row.';
      return null;
    }
    const layer = target.layer ?? def.layer!;
    const open = openSlots(state, layer);
    if (open.length === 0) return `The ${rowIn(layer)} row is full.`;
    if (target.slot !== undefined && !open.includes(target.slot)) return 'That spot is taken.';
    return null;
  }
  const kind = targetKindFor(card);
  if (kind === 'ally') {
    const ally = state.allies.find((a) => a.uid === target.allyUid);
    if (!ally) return 'Choose one of your creatures.';
    if (def.kind === 'gear' && ally.gear) return 'That creature already carries gear.';
  }
  if (kind === 'foe') {
    const foe = state.foes.find((f) => f.uid === target.foeUid);
    if (!foe) return 'Choose an enemy.';
    if (def.trick?.type !== 'snare' && isHidden(state, foe)) return hiddenReason(foe);
  }
  const hits = kind === 'none' ? sweptFoes(state, def.trick) : [];
  if (hits.length && hits.every((f) => isHidden(state, f))) return hiddenReason(hits[0]);
  return null;
}

export function playCard(prev: FightState, handIndex: number, target: Target = {}): FightState {
  const reason = cannotPlayReason(prev, handIndex, target);
  if (reason) throw new Error(reason);
  const state = clone(prev);
  const [card] = state.hand.splice(handIndex, 1);
  const def = effectiveDef(card);
  state.acorns -= def.cost;

  if (def.kind === 'creature') {
    const host = target.allyUid !== undefined ? state.allies.find(a => a.uid === target.allyUid)! : undefined;
    const layer = host?.layer ?? target.layer ?? def.layer!;
    const slot = host?.slot ?? target.slot ?? openSlots(state, layer)[0];
    const ally = createAlly(uid(state, 'a'), card, layer, slot);
    if (host) host.burrowed = { uid: ally.uid, card }; else state.allies.push(ally);
    log(state, host ? `${def.name} burrows beneath ${effectiveDef(host.card).name}.` : `${def.name} takes the ${SLOT_NAMES[slot]} of the ${rowIn(layer)}${layer === def.layer ? ', at home' : ''}.`);
    if (def.onPlay?.type === 'draw') drawCards(state, def.onPlay.amount);
    if (def.onPlay?.type === 'damageLayers') {
      for (const foe of state.foes) if (def.onPlay.layers.includes(foe.layer)) damageFoe(state, foe, def.onPlay.amount);
      removeDeadFoes(state);
    }
    if (def.onPlay?.type === 'damageRear') {
      const rear = foesIn(state, layer).at(-1);
      if (rear) damageFoe(state, rear, def.onPlay.amount);
      removeDeadFoes(state);
    }
    if (def.onPlay?.type === 'rallyRow') {
      for (const a of alliesIn(state, layer)) a.bonusAttack += def.onPlay.amount;
      log(state, `${def.name} rallies the ${rowIn(layer)}.`);
    }
    if (!host) snapTrap(state, ally);
    return state;
  }

  if (def.kind === 'gear') {
    const ally = state.allies.find((a) => a.uid === target.allyUid)!;
    const g = def.gear ?? {};
    ally.gear = card;
    ally.maxHealth += g.health ?? 0;
    ally.health += g.health ?? 0;
    ally.guard += g.guard ?? 0;
    log(state, `${effectiveDef(ally.card).name} takes up the ${def.name}.`);
    return state;
  }

  // tricks: resolve first, then go to the discard pile (so a draw can't pull the same trick straight back)
  const trick = def.trick!;
  switch (trick.type) {
    case 'healAlly': {
      const ally = state.allies.find((a) => a.uid === target.allyUid)!;
      const targets = trick.dawnRow && state.time === 'dawn' ? alliesIn(state, ally.layer) : [ally];
      for (const a of targets) healAlly(a, trick.amount);
      log(state, `${def.name} heals ${targets.map((a) => effectiveDef(a.card).name).join(', ')}.`);
      break;
    }
    case 'damageEnemy': {
      const foe = state.foes.find((f) => f.uid === target.foeUid)!;
      const damage = damageFoe(state, foe, trick.amount);
      log(state, `${def.name} hits ${enemyDef(foe.defId).name} for ${damage}.`);
      removeDeadFoes(state);
      break;
    }
    case 'damageRow': {
      for (const foe of sweptFoes(state, trick)) damageFoe(state, foe, trick.amount);
      log(state, `${def.name} sweeps the ${rowIn(trick.layer)}.`);
      removeDeadFoes(state);
      break;
    }
    case 'damageCrowdedRears':
      for (const foe of sweptFoes(state, trick)) damageFoe(state, foe, trick.amount);
      log(state, `${def.name} sweeps the crowded rows.`);
      removeDeadFoes(state);
      break;
    case 'draw':
      drawCards(state, trick.amount);
      log(state, `${def.name}: drew ${trick.amount}.`);
      break;
    case 'rallyRow': {
      const ally = state.allies.find((a) => a.uid === target.allyUid)!;
      for (const a of alliesIn(state, ally.layer)) a.bonusAttack += trick.amount;
      log(state, `${def.name} rallies the ${rowIn(ally.layer)}.`);
      break;
    }
    case 'snare': {
      const foe = state.foes.find((f) => f.uid === target.foeUid)!;
      foe.snared = true;
      log(state, `${enemyDef(foe.defId).name} is caught in a snare.`);
      break;
    }
    case 'guardAlly': {
      const ally = state.allies.find((a) => a.uid === target.allyUid)!;
      ally.guard += 1;
      log(state, `${def.name} covers ${effectiveDef(ally.card).name}: it ignores the next hit.`);
      break;
    }
    case 'damageFoeRow': {
      const { layer } = state.foes.find((f) => f.uid === target.foeUid)!;
      for (const foe of foesIn(state, layer)) damageFoe(state, foe, trick.amount);
      log(state, `${def.name} flares along the ${rowIn(layer)}.`);
      removeDeadFoes(state);
      break;
    }
    case 'mendBurdock':
      state.burdock.health = Math.min(state.burdock.maxHealth, state.burdock.health + trick.amount);
      log(state, `Burdock heals ${trick.amount}.`);
      break;
  }
  state.discard.push(card);
  return state;
}

/** Snap: the first creature to enter a trap's row springs it, whether played or moved there. */
function snapTrap(state: FightState, ally: Ally) {
  const trap = foesIn(state, ally.layer).find(f => enemyDef(f.defId).traits.includes('snap'));
  if (!trap) return;
  const name = effectiveDef(ally.card).name, trapName = enemyDef(trap.defId).name;
  if (ally.guard > 0) {
    ally.guard--;
    log(state, `${name}'s guard turns aside the ${trapName}. The trap is spent.`);
  } else {
    const damage = damageToAlly(ally, SNAP_DAMAGE);
    ally.health -= damage;
    log(state, `${trapName} snaps on ${name} for ${damage}. The trap is spent.`);
    if (ally.health <= 0) knockOut(state, ally, false);
  }
  trap.health = 0;
  removeDeadFoes(state);
}

// ---------- other player actions ----------

export function canMove(state: FightState, allyUid: string, to: Layer, slot?: number): boolean {
  if (state.status !== 'player') return false;
  const ally = state.allies.find((a) => a.uid === allyUid);
  if (!ally || ally.movedThisTurn || !allyKeywords(ally).includes('scurry')) return false;
  if (Math.abs(LAYERS.indexOf(ally.layer) - LAYERS.indexOf(to)) !== 1) return false;
  const open = openSlots(state, to);
  return slot === undefined ? open.length > 0 : open.includes(slot);
}

export function moveAlly(prev: FightState, allyUid: string, to: Layer, slot?: number): FightState {
  if (!canMove(prev, allyUid, to, slot)) throw new Error('That creature cannot move there.');
  const state = clone(prev);
  const ally = state.allies.find((a) => a.uid === allyUid)!;
  ally.slot = slot ?? openSlots(state, to)[0];
  ally.layer = to;
  ally.movedThisTurn = true;
  log(state, `${effectiveDef(ally.card).name} scurries to the ${SLOT_NAMES[ally.slot]} of the ${rowIn(to)}.`);
  snapTrap(state, ally);
  return state;
}

export function useBurdock(prev: FightState, allyUid: string): FightState {
  if (prev.status !== 'player' || prev.burdock.abilityUsed) throw new Error('Burdock has already helped this fight.');
  const state = clone(prev);
  const ally = state.allies.find((a) => a.uid === allyUid);
  if (!ally) throw new Error('Choose one of your creatures.');
  ally.maxHealth += BURDOCK_BOOST;
  ally.health += BURDOCK_BOOST;
  state.burdock.abilityUsed = true;
  log(state, `Burdock steadies ${effectiveDef(ally.card).name}: +${BURDOCK_BOOST} health.`);
  return state;
}

// ---------- end of turn ----------

interface Intent {
  foeUid: string;
  /** Ally uid, or 'burdock'. Null when snared. */
  target: string | null;
  targetName: string;
  damage: number;
  kind?: 'spores' | 'toll';
}

/** Who a foe's strike lands on: the front of its row, or the back for Flutter. */
function strikeTarget(state: FightState, foe: Foe): Ally | undefined {
  const row = alliesIn(state, foe.layer);
  return enemyDef(foe.defId).traits.includes('flutter') ? row.at(-1) : row[0];
}

/** Prowl repeats three moves, one for each enemy turn. This is the one the coming enemy turn brings. */
export const PROWL_MOVES = ['stalk', 'pounce', 'swipe'] as const;
export const prowlMove = (state: FightState, ahead = 0) => PROWL_MOVES[(state.enemyTurns + ahead) % PROWL_MOVES.length];

/** What a foe's blow is worth on the coming enemy turn: a prowler deals nothing while she stalks and less when she swipes. */
export function foeAttack(state: FightState, foe: Foe): number {
  if (!enemyDef(foe.defId).traits.includes('prowl')) return foe.attack;
  return { stalk: 0, pounce: foe.attack, swipe: SWIPE_DAMAGE }[prowlMove(state)];
}

/** Current targets, before strikes or knockouts can change the front creature. */
export function foeIntents(state: FightState): Intent[] {
  return state.foes.flatMap((foe): Intent[] => {
    const def = enemyDef(foe.defId);
    if (def.traits.includes('regrow')) {
      const idle: Intent = { foeUid: foe.uid, target: null, targetName: 'Never strikes', damage: 0 };
      if ((state.enemyTurns + 1) % REGROW_EVERY !== 0) return [idle];
      // A prior knockout can change a spore target; this forecast uses the current front.
      return [idle, ...LAYERS.flatMap(layer => {
        const ally = frontAlly(state, layer);
        return ally ? [{ foeUid: foe.uid, target: ally.uid, targetName: effectiveDef(ally.card).name, damage: damageToAlly(ally, 1), kind: 'spores' as const }] : [];
      })];
    }
    if (def.traits.includes('spores')) {
      const ally = frontAlly(state, foe.layer);
      return ally
        ? [{ foeUid: foe.uid, target: ally.uid, targetName: effectiveDef(ally.card).name, damage: damageToAlly(ally, 1), kind: 'spores' }]
        : [{ foeUid: foe.uid, target: 'burdock', targetName: 'Burdock', damage: 1, kind: 'spores' }];
    }
    if (def.traits.includes('toll') && (state.enemyTurns + 1) % TOLL_EVERY === 0) return [{ foeUid: foe.uid, target: 'burdock', targetName: 'Burdock', damage: TOLL_DAMAGE, kind: 'toll' }];
    if (def.neverStrikes) return [{ foeUid: foe.uid, target: null, targetName: 'Never strikes', damage: 0 }];
    if (foe.snared) return [{ foeUid: foe.uid, target: null, targetName: 'Snared', damage: 0 }];
    if (def.traits.includes('prowl')) {
      const move = prowlMove(state);
      if (move === 'stalk') return [{ foeUid: foe.uid, target: null, targetName: 'Stalks', damage: 0 }];
      const hit = (layer: Layer, raw: number): Intent[] => {
        const ally = frontAlly(state, layer);
        if (ally) return [{ foeUid: foe.uid, target: ally.uid, targetName: effectiveDef(ally.card).name, damage: damageToAlly(ally, raw) }];
        return layer === (foe.mark ?? foe.layer) ? [{ foeUid: foe.uid, target: 'burdock', targetName: 'Burdock', damage: raw }] : [];
      };
      return move === 'pounce' ? hit(foe.mark ?? foe.layer, foe.attack) : LAYERS.flatMap(layer => hit(layer, SWIPE_DAMAGE));
    }
    const ally = strikeTarget(state, foe);
    if (ally) {
      return [{ foeUid: foe.uid, target: ally.uid, targetName: effectiveDef(ally.card).name, damage: damageToAlly(ally, foe.attack) }];
    }
    return [{ foeUid: foe.uid, target: 'burdock', targetName: 'Burdock', damage: foe.attack }];
  });
}

function alliesStrike(state: FightState) {
  for (const layer of LAYERS) {
    for (const ally of alliesIn(state, layer)) {
      if (state.status !== 'player') return;
      if (!state.allies.includes(ally)) continue;
      if (ally.webbed) {
        delete ally.webbed;
        event(state, 'webbed', null, ally.uid, `${effectiveDef(ally.card).name} tears free of the web and misses its attack.`);
        continue;
      }
      const targetLayer = nearestFoeLayer(state, ally.layer);
      if (!targetLayer) return;
      const kws = allyKeywords(ally);
      // Front enemy first; Volley shoots past the front and starts from the back instead.
      const row = kws.includes('volley') ? [...foesIn(state, targetLayer)].reverse() : foesIn(state, targetLayer);
      const attack = allyAttack(state, ally);
      if (attack <= 0) continue;
      let remaining = attack;
      const pierce = kws.includes('pierce');
      for (const [index, foe] of row.entries()) {
        const healthBefore = Math.max(foe.health, 0);
        const damage = damageFoe(state, foe, remaining, true);
        const dealt = Math.min(damage, healthBefore);
        remaining = Math.max(0, damage - dealt);
        // Explain only the excess after mitigation, in the same order as the strikes (including Volley).
        const shown = pierce ? dealt : damage;
        let text = `${effectiveDef(ally.card).name} strikes ${enemyDef(foe.defId).name} for ${shown}.`;
        if (pierce && remaining > 0) {
          const next = row[index + 1];
          text += next
            ? ` Pierce carries ${remaining} damage to ${enemyDef(next.defId).name}.`
            : ` No enemy left in this row for Pierce. ${remaining} damage unused.`;
        }
        event(state, 'strike', ally.uid, foe.uid, text, -damage, shown);
        if (!pierce || remaining <= 0 || foe.health > 0) break;
      }
      removeDeadFoes(state, true);
    }
  }
}

/** A blow that reaches Burdock, and the fall if it was the last of his health. */
function damageBurdock(state: FightState, foe: Foe, damage: number, kind: 'strike' | 'spores' | 'toll', text: string) {
  state.burdock.health -= damage;
  event(state, kind, foe.uid, 'burdock', text, -damage, damage);
  if (state.burdock.health <= 0) {
    const correction = -state.burdock.health;
    state.burdock.health = 0;
    state.status = 'lost';
    event(state, 'fall', foe.uid, 'burdock', 'Burdock falls.', correction);
  }
}

/** One blow on a creature, with everything it sets off. Returns the damage beyond its health. */
function strikeAlly(state: FightState, foe: Foe, ally: Ally, attack: number, swipe = false): number {
  const def = enemyDef(foe.defId);
  const name = effectiveDef(ally.card).name;
  const guarded = ally.guard > 0;
  if (guarded) {
    ally.guard -= 1;
    event(state, 'guard', foe.uid, ally.uid, `${name}'s guard turns aside ${swipe ? 'the swipe' : def.name}.`);
  } else {
    const dmg = damageToAlly(ally, attack);
    ally.health -= dmg;
    event(state, 'strike', foe.uid, ally.uid, `${swipe ? 'The swipe hits' : `${def.name} strikes`} ${name} for ${dmg}.${dmg < attack ? ' Thick skin: 1 less damage.' : ''}`, -dmg, dmg);
  }
  const leftOver = Math.max(0, -ally.health);
  if (allyKeywords(ally).includes('prickly')) {
    const damage = damageFoe(state, foe, 1, true);
    if (damage > 0) event(state, 'prickly', ally.uid, foe.uid, `${def.name} gets a faceful of prickles.`, -damage);
  }
  if (ally.health <= 0) {
    knockOut(state, ally);
  } else if (def.traits.includes('snatch') && ally.gear) {
    state.discard.push(ally.gear);
    const gearDef = removeGear(ally)!;
    const previousHealth = ally.health;
    ally.health = Math.max(1, Math.min(ally.health, ally.maxHealth));
    event(state, 'snatch', foe.uid, ally.uid, `${def.name} snatches the ${gearDef.name}.`, ally.health - previousHealth);
    for (const hoarder of state.foes.filter((f) => enemyDef(f.defId).traits.includes('hoard'))) {
      hoarder.attack += 1;
      event(state, 'hoard', hoarder.uid, hoarder.uid, `${enemyDef(hoarder.defId).name} grows bolder.`);
    }
  } else if (def.traits.includes('web') && !guarded) {
    ally.webbed = true;
    event(state, 'web', foe.uid, ally.uid, `${def.name} webs ${name}. It misses its next attack.`);
  }
  removeDeadFoes(state, true);
  return leftOver;
}

/** Cinder's turn: stalk a row, pounce there, then swipe at every row. */
function prowl(state: FightState, foe: Foe) {
  const def = enemyDef(foe.defId);
  // enemyTurns already counts the turn being played.
  const move = prowlMove(state, -1);
  if (move === 'stalk') {
    const counts = LAYERS.map(layer => ({ layer, size: alliesIn(state, layer).length }));
    const fullest = Math.max(...counts.map(c => c.size));
    foe.mark = fullest > 0 ? counts.find(c => c.size === fullest)!.layer : foe.layer;
    event(state, 'stalk', foe.uid, foe.uid, `${def.name} marks the ${rowIn(foe.mark)}. She pounces there next turn.`);
    return;
  }
  if (move === 'pounce') {
    const layer = foe.mark ?? foe.layer;
    delete foe.mark;
    moveFoe(state, foe, layer);
    event(state, 'pounce', foe.uid, foe.uid, `${def.name} pounces on the ${rowIn(layer)}.`);
    const ally = frontAlly(state, layer);
    if (!ally) return damageBurdock(state, foe, foe.attack, 'strike', `${def.name} reaches Burdock for ${foe.attack}.`);
    const leftOver = strikeAlly(state, foe, ally, foe.attack);
    if (leftOver > 0 && state.status === 'player') damageBurdock(state, foe, leftOver, 'strike', `${def.name} carries on to Burdock for ${leftOver}.`);
    return;
  }
  event(state, 'swipe', foe.uid, foe.uid, `${def.name} swipes every row.`);
  for (const layer of LAYERS) {
    if (state.status !== 'player' || !state.foes.includes(foe)) return;
    const ally = frontAlly(state, layer);
    if (ally) strikeAlly(state, foe, ally, SWIPE_DAMAGE, true);
    else if (layer === foe.layer) damageBurdock(state, foe, SWIPE_DAMAGE, 'strike', `The swipe finds the ${rowIn(layer)} empty and reaches Burdock for ${SWIPE_DAMAGE}.`);
  }
}

/** Moves a foe to the front-most open spot of a row. False when there is no room. */
function moveFoe(state: FightState, foe: Foe, layer: Layer): boolean {
  if (foe.layer === layer) return true;
  const taken = new Set(foesIn(state, layer).map((f, i) => f.slot ?? i));
  const slot = Array.from({ length: ROW_SLOTS }, (_, i) => i).find(i => !taken.has(i));
  if (slot === undefined) return false;
  foe.layer = layer;
  foe.slot = slot;
  return true;
}

function foesStrike(state: FightState) {
  // A pounce changes rows, so remember who has had a turn.
  const done = new Set<string>();
  for (const layer of LAYERS) {
    for (const foe of foesIn(state, layer)) {
      if (state.status !== 'player') return;
      if (!state.foes.includes(foe) || done.has(foe.uid)) continue;
      done.add(foe.uid);
      const def = enemyDef(foe.defId);
      if (foe.snared) {
        foe.snared = false;
        // A snared pounce is lost, not put off, so its row is no longer marked.
        delete foe.mark;
        event(state, 'snare', foe.uid, foe.uid, `${def.name} struggles in the snare.`);
        continue;
      }
      if (def.neverStrikes) continue;
      if (def.traits.includes('prowl')) {
        prowl(state, foe);
        continue;
      }
      const ally = strikeTarget(state, foe);
      if (ally) strikeAlly(state, foe, ally, foe.attack);
      else damageBurdock(state, foe, foe.attack, 'strike', `${def.name} reaches Burdock for ${foe.attack}.`);
    }
  }
}

function releaseSpores(state: FightState, foe: Foe, layer: Layer, hitBurdock: boolean) {
  const ally = frontAlly(state, layer);
  if (!ally && !hitBurdock) return;
  if (!ally) {
    damageBurdock(state, foe, 1, 'spores', `${enemyDef(foe.defId).name}'s spores reach Burdock for 1.`);
  } else if (ally.guard > 0) {
    ally.guard--;
    event(state, 'guard', foe.uid, ally.uid, `${effectiveDef(ally.card).name}'s guard turns aside the spores.`);
  } else {
    const damage = damageToAlly(ally, 1);
    ally.health -= damage;
    event(state, 'spores', foe.uid, ally.uid, `${enemyDef(foe.defId).name}'s spores hit ${effectiveDef(ally.card).name} for ${damage}.${damage < 1 ? ' Thick skin: 1 less damage.' : ''}`, -damage, damage);
    if (ally.health <= 0) knockOut(state, ally);
  }
}

function enemyUpkeep(state: FightState) {
  for (const foe of state.foes) {
    const def = enemyDef(foe.defId);
    if (def.traits.includes('creeping')) {
      foe.maxHealth += 1;
      foe.health += 1;
      event(state, 'growth', foe.uid, foe.uid, `${def.name} grows.`, 1, 1);
    }
  }
  for (const foe of [...state.foes]) {
    const def = enemyDef(foe.defId);
    if (def.traits.includes('spores')) releaseSpores(state, foe, foe.layer, true);
    if (state.status !== 'player') return;
    if (def.traits.includes('regrow') && state.enemyTurns % REGROW_EVERY === 0) {
      const row = foesIn(state, foe.layer);
      const inFront = row.slice(0, row.indexOf(foe));
      const frontOccupied = row.some(f => f.slot === 0 || (f.slot === undefined && row.indexOf(f) === 0 && f !== foe));
      if (!inFront.some(f => f.defId === 'stalk') && !frontOccupied && row.length < ROW_SLOTS) {
        addFoe(state, 'stalk', foe.layer);
        const stalk = state.foes.pop()!;
        stalk.slot = 0;
        state.foes.splice(state.foes.indexOf(row[0]), 0, stalk);
        event(state, 'regrow', foe.uid, stalk.uid, `${def.name} grows a Stalk.`, stalk.health);
      }
      for (const layer of LAYERS) {
        releaseSpores(state, foe, layer, false);
        if (state.status !== 'player') return;
      }
    }
  }
  const captain = state.foes.find((f) => enemyDef(f.defId).traits.includes('captain'));
  if (captain && state.enemyTurns % CAPTAIN_CALL_EVERY === 0) {
    const open = LAYERS.map((layer) => ({ layer, room: ROW_SLOTS - foesIn(state, layer).length }))
      .filter((r) => r.room > 0)
      .sort((a, b) => b.room - a.room);
    if (open.length > 0) {
      addFoe(state, 'magpie', open[0].layer);
      const summoned = state.foes[state.foes.length - 1];
      event(state, 'summon', captain.uid, summoned.uid, `${enemyDef(captain.defId).name} calls a magpie to the ${rowIn(open[0].layer)}.`, summoned.health);
    }
  }
  for (const foe of state.foes.filter(f => enemyDef(f.defId).traits.includes('toll') && state.enemyTurns % TOLL_EVERY === 0)) {
    damageBurdock(state, foe, TOLL_DAMAGE, 'toll', `${enemyDef(foe.defId).name} tolls the hour. Burdock takes ${TOLL_DAMAGE}.`);
    if (state.status !== 'player') return;
  }
  for (const foe of state.foes.filter(f => enemyDef(f.defId).traits.includes('skitter'))) {
    const held = (layer: Layer) => alliesIn(state, layer).length;
    const quieter = LAYERS.filter(layer => held(layer) < held(foe.layer) && foesIn(state, layer).length < ROW_SLOTS).sort((a, b) => held(a) - held(b))[0];
    if (quieter && moveFoe(state, foe, quieter)) event(state, 'skitter', foe.uid, foe.uid, `${enemyDef(foe.defId).name} skitters to the ${rowIn(quieter)}.`);
  }
}

export function endTurn(prev: FightState): FightState {
  if (prev.status !== 'player') return prev;
  const state = clone(prev);
  state.lastTurnEvents = [];
  state.discard.push(...state.hand);
  state.hand = [];

  alliesStrike(state);
  if (state.status !== 'player') return state;

  state.enemyTurns += 1;
  foesStrike(state);
  if (state.status !== 'player') return state;
  enemyUpkeep(state);
  if (state.status !== 'player') return state;

  for (const ally of state.allies) ally.movedThisTurn = false;
  state.turn += 1;
  state.acorns = state.maxAcorns;
  drawCards(state, state.handSize);
  event(state, 'turn', null, null, `Turn ${state.turn}.`);
  return state;
}
