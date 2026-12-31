import { CARDS } from './cards';
import { ENEMIES, ENCOUNTERS } from './enemies';
import { MAP_SIZE } from './mapgen';
import { OLD_LAYERS, hasOldRows } from './old-rows';
import { LAYERS, ROW_SLOTS, TIMES } from './types';

// Invariant: a save that loadRun accepts can be continued and played to the end
// without throwing; anything else is declined with the existing notice and the
// title screen stays usable. Validate the spots the player will actually see.
// Bounds cover counters/stats, not balance rules; old builds and long fights
// can legitimately exceed today's printed health and attack values.
type RecordValue = Record<string, any>;
const object = (v: unknown): v is RecordValue => v !== null && typeof v === 'object' && !Array.isArray(v);
const integer = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const text = (v: unknown): v is string => typeof v === 'string';
const uid = (v: unknown): v is string => text(v) && v.length > 0 && v.length <= 256;
const list = (v: unknown, check: (v: any) => boolean): v is any[] => Array.isArray(v) && v.every(check);
const optional = (v: unknown, check: (v: any) => boolean) => v === undefined || check(v);
const member = (values: readonly string[], v: unknown) => text(v) && values.includes(v);
const known = (data: object, id: unknown) => text(id) && Object.hasOwn(data, id);
const bool = (v: unknown) => typeof v === 'boolean';
const counters = (v: RecordValue, keys: string[], min = 0) => keys.every(k => integer(v[k], min));
const card = (v: unknown, kind?: string): boolean => object(v) && uid(v.uid) && known(CARDS, v.defId) &&
  (!kind || CARDS[v.defId].kind === kind) && bool(v.upgraded);
const distinct = (values: unknown[]) => new Set(values).size === values.length;
// Column and row: covers random maps and every earlier fixed shape.
const nodeIds = [0, 1, 2, 3, 4, 5].flatMap(col => [0, 1, 2].map(row => `c${col}r${row}`));
const events = ['emerge', 'strike', 'prickly', 'guard', 'snare', 'knockout', 'drivenOff', 'advance', 'clear', 'snatch', 'hoard', 'growth', 'summon', 'fall', 'turn', 'braced', 'spores', 'regrow',
  'web', 'webbed', 'lurk', 'slippery', 'skitter', 'toll', 'stalk', 'pounce', 'nineLives'];

function fight(v: unknown): boolean {
  if (!object(v) || !known(ENCOUNTERS, v.encounterId) || !member(TIMES, v.time) ||
      !integer(v.rng, -2147483648, 4294967295) || !integer(v.turn, 1) ||
      !integer(v.acorns, 0, 100) || !counters(v, ['enemyTurns', 'nextUid']) || !integer(v.maxAcorns, 1, 100) ||
      !integer(v.handSize, 1, 100) || !member(['player', 'won', 'lost'], v.status) ||
      !object(v.burdock) || !integer(v.burdock.health, -Number.MAX_SAFE_INTEGER) ||
      !integer(v.burdock.maxHealth, 1) || !bool(v.burdock.abilityUsed) ||
      !list(v.log, text) || !['hand', 'drawPile', 'discard'].every(k => list(v[k], c => card(c)))) return false;
  const slot = (s: unknown) => integer(s, 0, ROW_SLOTS - 1);
  if (!list(v.allies, object) || !list(v.foes, object)) return false;
  // A four-row fight is held to its own rows here; loadRun then fits it into three.
  const rows: readonly string[] = hasOldRows({ allies: v.allies, foes: v.foes }) ? OLD_LAYERS : LAYERS;
  if (!list(v.allies, a => object(a) && uid(a.uid) && card(a.card, 'creature') && member(rows, a.layer) &&
      optional(a.slot, slot) && counters(a, ['baseAttack', 'guard', 'bonusAttack']) && integer(a.maxHealth, 1) &&
      integer(a.health, -Number.MAX_SAFE_INTEGER) && bool(a.movedThisTurn) && optional(a.webbed, bool) &&
      (a.gear === null || card(a.gear, 'gear')) &&
      (a.burrowed == null || (object(a.burrowed) && uid(a.burrowed.uid) && card(a.burrowed.card, 'creature'))))) return false;
  if (!list(v.foes, f => object(f) && uid(f.uid) && known(ENEMIES, f.defId) && member(rows, f.layer) &&
      optional(f.slot, slot) && counters(f, ['attack']) && integer(f.maxHealth, 1) && integer(f.health, -Number.MAX_SAFE_INTEGER) && bool(f.snared) &&
      optional(f.mark, l => member(rows, l)) && optional(f.returned, bool))) return false;
  // Dead units referenced in events need not still be on the board.
  if (!optional(v.lastTurnEvents, es => list(es, e => object(e) && member(events, e.kind) && text(e.text) &&
      (e.source === null || uid(e.source)) && (e.target === null || uid(e.target)) &&
      optional(e.amount, n => integer(n, -Number.MAX_SAFE_INTEGER)) && optional(e.shown, n => integer(n, -Number.MAX_SAFE_INTEGER))))) return false;
  if (!distinct([...v.allies, ...v.foes].map(a => a.uid))) return false;
  for (const layer of rows) {
    const allies = v.allies.filter(a => a.layer === layer), foes = v.foes.filter(a => a.layer === layer);
    if (allies.length > ROW_SLOTS || foes.length > ROW_SLOTS) return false;
    // The legacy loader counted only omitted spots, in storage order within each row.
    let missing = 0;
    for (const ally of allies) ally.slot ??= missing++;
    if (!distinct(allies.map(a => a.slot)) || !distinct(foes.filter(f => f.slot !== undefined).map(f => f.slot))) return false;
  }
  return v.status !== 'player' || (v.foes.length > 0 && v.burdock.health > 0);
}

/** Validate a freshly parsed save, restoring missing ally spots in place. */
export function validateAndRestoreSlots(v: unknown): boolean {
  if (!object(v) || v.version !== 1 || !integer(v.seed, 0, 4294967295) || !integer(v.rng, -2147483648, 4294967295) ||
      !member(['The Hedge', 'The Wildwood', 'The Old House'], v.area) || !optional(v.startArea, a => a === 'wildwood' || a === 'house') ||
      !optional(v.saveRevision, uid) || !optional(v.acornPouch, b => b === null || bool(b)) || !optional(v.log, l => list(l, text)) ||
      !counters(v, ['hazelnuts', 'nextCardUid', 'fightsWon']) || !object(v.burdock) ||
      !integer(v.burdock.health, -Number.MAX_SAFE_INTEGER) || !integer(v.burdock.maxHealth, 1) ||
      !list(v.deck, c => card(c)) || !v.deck.length || !distinct(v.deck.map(c => c.uid)) ||
      !object(v.screen) || !member(['map', 'fight', 'reward', 'lostFound', 'rest', 'trader', 'transition', 'victory', 'defeat'], v.screen.type)) return false;
  if (!list(v.map, n => object(n) && member(nodeIds, n.id) &&
      integer(n.col, 0, 5) && Number(n.id[1]) === n.col && member(['fight', 'boss', 'lostFound', 'rest', 'trader'], n.kind) &&
      member(TIMES, n.time) && optional(n.lane, l => member(['boardwalk', 'water', 'reed'], l)) &&
      optional(n.encounterId, id => known(ENCOUNTERS, id)) &&
      (!['fight', 'boss'].includes(n.kind) || (known(ENCOUNTERS, n.encounterId) && (n.kind === 'boss') === !!ENCOUNTERS[n.encounterId].boss)) &&
      optional(n.next, ids => list(ids, uid) && distinct(ids)))) return false;
  if (!v.map.length || !distinct(v.map.map(n => n.id))) return false;
  // Random maps say where each stop is drawn: all of them or none, inside the map, with links and lanes.
  if (v.map.some(n => n.x !== undefined || n.y !== undefined) && !v.map.every(n =>
      integer(n.x, 0, MAP_SIZE.width) && integer(n.y, 0, MAP_SIZE.height) && n.next !== undefined && n.lane !== undefined)) return false;
  const node = (id: unknown) => v.map.find((n: RecordValue) => n.id === id);
  if (!list(v.path, id => uid(id) && !!node(id)) || !distinct(v.path)) return false;
  // All stored links must resolve forward. Legacy maps have no explicit links.
  const lastCol = Math.max(...v.map.map(n => n.col));
  for (const n of v.map) {
    if (n.next?.some((id: string) => !node(id) || node(id).col <= n.col)) return false;
    if (n.col < lastCol && !(n.next ? n.next.length : v.map.some(m => m.col === n.col + 1))) return false;
    if (n.col === lastCol && n.kind !== 'boss') return false;
  }
  const s = v.screen;
  if (['fight', 'reward', 'lostFound', 'rest', 'trader'].includes(s.type) && !node(s.nodeId)) return false;
  if (s.type === 'reward' || s.type === 'lostFound') {
    if (!list(s.choices, id => known(CARDS, id) || (s.type === 'lostFound' && id === '__pouch__'))) return false;
    if (s.type === 'reward' && (!integer(s.hazelnuts) || !optional(s.healthRecovered, integer) || !optional(s.sunkenHeal, integer))) return false;
  }
  if (s.type === 'trader' && (!bool(s.removed) || !list(s.stock, item => object(item) &&
      integer(item.price) && bool(item.sold) && (item.kind === 'pouch' ||
      ((item.kind === undefined || item.kind === 'card') && known(CARDS, item.defId)))))) return false;
  if (v.fight !== null && !fight(v.fight)) return false;
  return s.type !== 'fight' || (v.fight !== null && v.fight.status === 'player');
}
