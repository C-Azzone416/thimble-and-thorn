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
    const effects = events.filter(e => e.kind === 'regrow' || e.kind === 'strike' || e.kind === 'spores' || e.kind === 'guard');
    const hits = effects.filter(e => e.kind !== 'regrow');
    const first = hits[0];
    let text: string;
    if (effects.some(e => e.kind === 'regrow')) {
      // Morel can regrow a Stalk even without a spore target.
      text = hits.length ? `Regrows · Spores ×${hits.length}` : 'Regrows';
    } else if (hits.length > 1) {
      text = `Spores ×${hits.length}`;
    } else if (first?.target) {
      const action = first.kind === 'guard' ? 'Guard:' : first.kind === 'spores' ? 'Spores:' : 'Strikes';
      text = `${action} ${names.get(first.target) ?? 'ally'} · ${first.shown ?? 0}`;
    } else if (events.some(e => e.kind === 'drivenOff')) {
      text = 'Driven off first';
    } else if (events.some(e => e.kind === 'snare')) {
      text = 'Snared';
    } else if (after.status === 'lost') {
      text = 'Fight ends first';
    } else if (def.traits.includes('regrow') && after.enemyTurns % REGROW_EVERY !== 0) {
      text = `Never strikes · Regrows in ${REGROW_EVERY - fight.enemyTurns % REGROW_EVERY}`;
    } else {
      text = 'Never strikes';
    }
    intents.set(foe.uid, {
      text,
      detail: effects.map(effect => effect.text).join(' ') || text,
      targetsBurdock: hits.some(hit => hit.target === 'burdock'),
    });
  }
  return {
    damage: fight.burdock.health - after.burdock.health,
    lethal: after.status === 'lost',
    intents,
  };
}
