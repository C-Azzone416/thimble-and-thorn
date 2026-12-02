import { createAlly } from '../game/fight';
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
    if (event.kind === 'emerge') {
      const host = before.allies.find(a => a.uid === event.source);
      const emerged = host?.burrowed;
      if (host && emerged) {
        state.allies = state.allies.filter(a => a.uid !== host.uid);
        const ally = createAlly(emerged.uid, structuredClone(emerged.card), host.layer, host.slot);
        state.allies.push({ ...ally, health: event.amount ?? ally.maxHealth });
      }
    } else if (event.kind === 'summon') {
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

export function playbackNumber(event: TurnEvent | undefined): string | null {
  if (event?.shown === undefined) return null;
  return `${event.kind === 'growth' ? '+' : '−'}${event.shown}`;
}
