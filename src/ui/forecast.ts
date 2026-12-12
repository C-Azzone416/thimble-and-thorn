import { effectiveDef } from '../game/cards';
import { enemyDef } from '../game/enemies';
import { endTurn, REGROW_EVERY } from '../game/fight';
import type { FightState } from '../game/types';

export interface ForecastIntent {
  text: string;
  detail: string;
  targetsBurdock: boolean;
}

/** End turn on the resolver's private copy, before any run-level victory healing. */
export function forecastTurn(fight: FightState) {
  const after = endTurn(fight);
  const names = new Map([['burdock', 'Burdock']]);
  for (const ally of fight.allies) {
    names.set(ally.uid, effectiveDef(ally.card).name);
    if (ally.burrowed) names.set(ally.burrowed.uid, effectiveDef(ally.burrowed.card).name);
  }

  const intents = new Map<string, ForecastIntent>();
  for (const foe of fight.foes) {
    const def = enemyDef(foe.defId);
    const events = (after.lastTurnEvents ?? []).filter(e => e.source === foe.uid);
    const hits = events.filter(e => e.kind === 'strike' || e.kind === 'spores' || e.kind === 'guard');
    const first = hits[0];
    let text: string;
    if (hits.length > 1) {
      // Morel can hit several rows. Keep the full list in the description.
      text = `Spores ×${hits.length}${events.some(e => e.kind === 'regrow') ? ' · Regrows' : ''}`;
    } else if (first?.target) {
      const action = first.kind === 'guard' ? 'Guard:' : first.kind === 'spores' ? 'Spores:' : 'Strikes';
      text = `${action} ${names.get(first.target) ?? 'ally'} · ${first.shown ?? 0}`;
    } else if (events.some(e => e.kind === 'drivenOff')) {
      text = 'Driven off first';
    } else if (events.some(e => e.kind === 'snare')) {
      text = 'Snared';
    } else if (after.status === 'lost') {
      text = 'Fight ends first';
    } else if (def.traits.includes('regrow')) {
      text = `Never strikes · Regrows in ${REGROW_EVERY - fight.enemyTurns % REGROW_EVERY}`;
    } else {
      text = 'Never strikes';
    }
    intents.set(foe.uid, {
      text,
      detail: hits.map(hit => hit.text).join(' ') || text,
      targetsBurdock: hits.some(hit => hit.target === 'burdock'),
    });
  }
  return {
    damage: fight.burdock.health - after.burdock.health,
    lethal: after.status === 'lost',
    intents,
  };
}
