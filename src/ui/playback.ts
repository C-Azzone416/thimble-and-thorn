import { effectiveDef } from '../game/cards';
import { enemyDef } from '../game/enemies';
import { createAlly, removeGear } from '../game/fight';
import { LAYERS, type FightState, type Layer, type TurnEvent } from '../game/types';

export interface Playback {
  before: FightState;
  after: FightState;
  index: number;
  /** Step through the events without any movement (prefers-reduced-motion). */
  reduced?: boolean;
}

export function startPlayback(before: FightState, after: FightState, reducedMotion: boolean): Playback | null {
  return after.lastTurnEvents?.length ? { before, after, index: 0, reduced: reducedMotion } : null;
}

/** Build a display-only board from the authoritative states and the events seen so far. */
export function playbackFrame({ before, after, index }: Playback): FightState {
  const state = structuredClone(before);
  const seenEvents = (after.lastTurnEvents ?? []).slice(0, index);
  if (seenEvents.length || state.lastTurnEvents !== undefined) state.lastTurnEvents = seenEvents;
  for (const event of seenEvents) {
    const ally = state.allies.find(a => a.uid === event.target);
    const foe = state.foes.find(f => f.uid === event.target);
    if (event.kind === 'emerge') {
      const host = before.allies.find(a => a.uid === event.source);
      const emerged = host?.burrowed;
      if (host && emerged) {
        state.allies = state.allies.filter(a => a.uid !== host.uid);
        const ally = createAlly(emerged.uid, structuredClone(emerged.card), host.layer, host.slot);
        state.allies.push({ ...ally, health: event.amount ?? ally.maxHealth });
      }
    } else if (event.kind === 'summon' || event.kind === 'regrow') {
      const summoned = after.foes.find(f => f.uid === event.target);
      if (summoned) {
        const copy = { ...summoned, health: event.amount ?? summoned.health };
        if (event.kind === 'regrow') {
          const index = state.foes.findIndex(f => f.layer === summoned.layer);
          state.foes.splice(index < 0 ? state.foes.length : index, 0, copy);
        } else state.foes.push(copy);
      }
    } else if (event.amount !== undefined) {
      if (ally) ally.health += event.amount;
      else if (foe) foe.health += event.amount;
      else if (event.target === 'burdock') state.burdock.health += event.amount;
    }
    if (event.kind === 'guard' && ally) ally.guard--;
    if (event.kind === 'snare' && foe) { foe.snared = false; delete foe.mark; }
    if (event.kind === 'snatch' && ally) removeGear(ally);
    if (event.kind === 'hoard' && foe) foe.attack++;
    if (event.kind === 'growth' && foe) foe.maxHealth++;
    if (event.kind === 'web' && ally) ally.webbed = true;
    if (event.kind === 'webbed' && ally) delete ally.webbed;
    if (event.kind === 'nineLives' && foe) foe.returned = true;
    // A foe changes rows at most once a turn, so its new spot is the one it ends in. If it is gone by then, it stays put on screen.
    if ((event.kind === 'skitter' || event.kind === 'pounce') && foe) {
      const moved = after.foes.find(f => f.uid === foe.uid);
      if (moved) { foe.layer = moved.layer; foe.slot = moved.slot; }
      delete foe.mark;
    }
    if (event.kind === 'stalk' && foe) foe.mark = after.foes.find(f => f.uid === foe.uid)?.mark;
    // Keep the departing token for its event so the animation can be seen.
    if (event.kind === 'knockout' && event !== after.lastTurnEvents?.[index - 1]) state.allies = state.allies.filter(a => a.uid !== event.target);
    if (event.kind === 'drivenOff' && event !== after.lastTurnEvents?.[index - 1]) state.foes = state.foes.filter(f => f.uid !== event.target);
    state.log.push(event.text);
  }
  return state;
}

/** The rows a prowling boss is acting on in this step: the one she marks or pounces on, or all of them while she swipes. */
export function litRows({ before, after, index }: Playback): readonly Layer[] {
  const seen = (after.lastTurnEvents ?? []).slice(0, index);
  const at = seen.map(e => e.kind === 'stalk' || e.kind === 'pounce' || e.kind === 'swipe').lastIndexOf(true);
  if (at < 0) return [];
  const { kind, source } = seen[at];
  // Over once another enemy acts, or the enemy turn moves on.
  const over = seen.slice(at + 1).some(e => e.kind === 'turn' || e.kind === 'growth' || (e.source !== source && before.foes.some(f => f.uid === e.source)));
  if (over) return [];
  if (kind === 'swipe') return LAYERS;
  const foe = before.foes.find(f => f.uid === source);
  const row = kind === 'pounce' ? foe?.mark ?? foe?.layer : after.foes.find(f => f.uid === source)?.mark;
  return row ? [row] : [];
}

export function playbackNumber(event: TurnEvent | undefined): string | null {
  if (event?.kind === 'prickly' && event.amount !== undefined) return `−${-event.amount}`;
  if (event?.shown === undefined) return null;
  return `${(event.amount ?? 0) > 0 ? '+' : '−'}${event.shown}`;
}

/**
 * Who did what to whom, for the playback cues. Only blows have a source: a strike (the
 * attacker swings, and is the only one that moves), Prickly return damage (the prickly ally
 * hurt the striker) and a guarded swing. Everything else (growth, summon, snatch, snare,
 * hoard, advance, emerge, knock-outs) names at most a target and never an attacker.
 */
type AttributionRole = 'attack' | 'return' | 'guard' | 'ko' | 'effect';
export interface Attribution {
  role: AttributionRole;
  source: string | null;
  target: string | null;
  /** True only when the source nudges toward the target. */
  motion: boolean;
}

export function attribution(event: TurnEvent): Attribution {
  switch (event.kind) {
    case 'strike': return { role: 'attack', source: event.source, target: event.target, motion: event.source !== null && event.target !== null };
    case 'toll':
    case 'spores': return { role: 'attack', source: event.source, target: event.target, motion: false };
    case 'prickly': return { role: 'return', source: event.source, target: event.target, motion: false };
    case 'guard': return { role: 'guard', source: event.source, target: event.target, motion: false };
    case 'knockout':
    case 'drivenOff':
    case 'fall': return { role: 'ko', source: null, target: event.target, motion: false };
    default: return { role: 'effect', source: null, target: event.target, motion: false };
  }
}

/** How long a step stays on screen: blows long enough to read, everything else brisk. */
export const BLOW_STEP_MS = 600;
export const QUIET_STEP_MS = 300;
/** Develop's flat cadence, kept for the duration budget test. */
export const LEGACY_STEP_MS = 450;

export function stepDelay({ after, index }: Playback): number {
  const shown = after.lastTurnEvents?.[index - 1];
  if (!shown) return QUIET_STEP_MS;
  const { role } = attribution(shown);
  return role === 'attack' || role === 'return' ? BLOW_STEP_MS : QUIET_STEP_MS;
}

/** Total time from End turn to the settled board, if nobody skips. */
export function playbackDuration(playback: Playback): number {
  const count = playback.after.lastTurnEvents?.length ?? 0;
  let total = 0;
  for (let index = 0; index <= count; index++) total += stepDelay({ ...playback, index });
  return total;
}

/** Display names by uid for everyone in the given states, burrowed creatures included. */
export function unitNames(...states: FightState[]) {
  const names = new Map<string, string>([['burdock', 'Burdock']]);
  for (const state of states) {
    for (const ally of state.allies) {
      names.set(ally.uid, effectiveDef(ally.card).name);
      if (ally.burrowed) names.set(ally.burrowed.uid, effectiveDef(ally.burrowed.card).name);
    }
    for (const foe of state.foes) names.set(foe.uid, enemyDef(foe.defId).name);
  }
  return names;
}

function namer(before: FightState, after: FightState) {
  const names = unitNames(before, after);
  return (uid: string | null) => (uid && names.get(uid)) || 'Someone';
}

export interface SummaryLine {
  /** Index of the event in lastTurnEvents. */
  index: number;
  text: string;
}

/**
 * The turn in short, every event in order and one wording throughout: blows as
 * "Attacker → Target N" (with "(prickles)" or "(guarded)"), everything else as plain words
 * ("Bindweed grows", "Glint snatches Thimble Helm from Hob"). Only the "Turn N." marker is left out.
 */
export function turnSummary(before: FightState, after: FightState): SummaryLine[] {
  const name = namer(before, after);
  const gear = new Map<string, string>();
  for (const ally of before.allies) if (ally.gear) gear.set(ally.uid, effectiveDef(ally.gear).name);
  const lines: SummaryLine[] = [];
  let swiper: string | null = null;
  (after.lastTurnEvents ?? []).forEach((event, index) => {
    if (event.kind === 'swipe') swiper = event.source;
    // Her hits read as part of the swipe, not as separate attacks.
    const from = name(event.source) + (swiper === event.source && (event.kind === 'strike' || event.kind === 'guard') ? "'s swipe" : ''), to = name(event.target);
    const text = summaryText(event, from, to, gear.get(event.target ?? ''));
    if (text) lines.push({ index, text });
  });
  return lines;
}

function summaryText(event: TurnEvent, from: string, to: string, gear: string | undefined): string | null {
  switch (event.kind) {
    case 'strike': return `${from} → ${to} ${event.shown ?? -(event.amount ?? 0)}`;
    case 'spores': return `${from} → ${to} ${event.shown ?? -(event.amount ?? 0)} (spores)`;
    case 'braced': return `${to} braces`;
    case 'lurk': return `${to} stays hidden`;
    case 'slippery': return `${to} slips aside`;
    case 'toll': return `${from} tolls ${event.shown ?? 0}`;
    case 'web': return `${from} webs ${to}`;
    case 'webbed': return `${to} tears free of the web`;
    case 'skitter':
    case 'stalk':
    case 'pounce':
    case 'swipe': return event.text.replace(/\..*$/, '');
    case 'nineLives': return `${to} springs up again`;
    case 'regrow': return `${from} grows a Stalk`;
    case 'prickly': return `${from} → ${to} ${-(event.amount ?? 0)} (prickles)`;
    case 'guard': return `${from} → ${to} (guarded)`;
    case 'knockout': return `${to} knocked out`;
    case 'drivenOff': return `${to} driven off`;
    case 'fall': return 'Burdock falls';
    case 'snatch': return `${from} snatches ${gear ?? event.text.match(/snatches the (.+)\.$/)?.[1] ?? 'gear'} from ${to}`;
    case 'growth': return `${to} grows`;
    case 'summon': return `${from} calls a magpie`;
    case 'hoard': return `${to} grows bolder`;
    case 'snare': return `${to} struggles in the snare`;
    case 'emerge': return `${to} digs out`;
    case 'advance': return `${to} steps up`;
    case 'clear': return 'The way is clear';
    case 'turn': return null;
  }
}
