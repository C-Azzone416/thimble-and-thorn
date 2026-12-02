import type { FightState, TurnEvent } from '../game/types';

export interface Playback {
  before: FightState;
  after: FightState;
  index: number;
}

export function startPlayback(before: FightState, after: FightState, reducedMotion: boolean): Playback | null {
  return !reducedMotion && after.lastTurnEvents?.length ? { before, after, index: 0 } : null;
}

/** Build a display-only board from the authoritative states and the events seen so far. */
export function playbackFrame({ before, after, index }: Playback): FightState {
  const state = structuredClone(before);
  for (const event of (after.lastTurnEvents ?? []).slice(0, index)) {
    const ally = state.allies.find(a => a.uid === event.target);
    const foe = state.foes.find(f => f.uid === event.target);
    if (event.kind === 'summon') {
      const summoned = after.foes.find(f => f.uid === event.target);
      if (summoned) state.foes.push({ ...summoned, health: event.amount ?? summoned.health });
    } else if (event.amount !== undefined) {
      if (ally) ally.health += event.amount;
      else if (foe) foe.health += event.amount;
      else if (event.target === 'burdock') state.burdock.health += event.amount;
    }
    if (event.kind === 'guard' && ally) ally.guard--;
    if (event.kind === 'snare' && foe) foe.snared = false;
    if (event.kind === 'snatch' && ally) ally.gear = null;
    if (event.kind === 'hoard' && foe) foe.attack++;
    if (event.kind === 'growth' && foe) foe.maxHealth++;
    // Keep the departing token for its event so the animation can be seen.
    if (event.kind === 'knockout' && event !== after.lastTurnEvents?.[index - 1]) state.allies = state.allies.filter(a => a.uid !== event.target);
    if (event.kind === 'drivenOff' && event !== after.lastTurnEvents?.[index - 1]) state.foes = state.foes.filter(f => f.uid !== event.target);
    if (event.text) state.log.push(event.text);
  }
  return state;
}

export function playbackNumber(event: TurnEvent | undefined, before: FightState): string | null {
  if (!event || event.amount === undefined || !event.amount) return null;
  if (event.kind === 'growth') return `+${event.amount}`;
  if (event.kind !== 'strike' && event.kind !== 'prickly') return null;
  const target = [...before.allies, ...before.foes].find(c => c.uid === event.target);
  const health = event.target === 'burdock' ? before.burdock.health : target?.health;
  const damage = Math.min(-event.amount, Math.max(health ?? -event.amount, 0));
  return damage > 0 ? `−${damage}` : null;
}
