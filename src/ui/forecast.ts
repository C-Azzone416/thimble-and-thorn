import { SNAP_DAMAGE, SWIPE_DAMAGE, TOLL_EVERY, enemyDef } from '../game/enemies';
import { endTurn, prowlMove, REGROW_EVERY } from '../game/fight';
import { LAYER_NAMES, type FightState, type Layer } from '../game/types';
import { unitNames } from './playback';

export interface ForecastIntent {
  text: string;
  detail: string;
  targetsBurdock: boolean;
  /** Prowl: the move after this one, in a few words. */
  after?: string;
  /** Prowl: the row this foe marks on the coming enemy turn. */
  marks?: Layer;
}

/** End turn on the resolver's private copy, before any run-level victory healing. */
export function forecastTurn(fight: FightState) {
  const after = endTurn(fight);
  const names = unitNames(fight);

  const intents = new Map<string, ForecastIntent>();
  for (const foe of fight.foes) {
    const def = enemyDef(foe.defId);
    const events = (after.lastTurnEvents ?? []).filter(e => e.source === foe.uid);
    const effects = events.filter(e => ['regrow', 'strike', 'spores', 'guard', 'toll', 'web', 'stalk', 'pounce', 'swipe', 'skitter', 'nineLives'].includes(e.kind));
    const hits = effects.filter(e => ['strike', 'spores', 'guard', 'toll'].includes(e.kind));
    const first = hits[0];
    let text: string, later = '', next: string | undefined, marks: Layer | undefined;
    const prowls = def.traits.includes('prowl'), move = prowlMove(fight);
    if (prowls) {
      // Her next move is always on show as well: she never surprises.
      next = { stalk: 'Pounces there next turn', pounce: 'Swipes every row next turn', swipe: 'Marks a new row next turn' }[move];
      later = { stalk: '', pounce: ' Next turn she swipes every row.', swipe: ' Next turn she marks a new row.' }[move];
    }
    if (effects.some(e => ['stalk', 'pounce', 'swipe'].includes(e.kind))) {
      // A pounce that carries on to Burdock is still one hit. A swipe hits every row, so it gives its full strength.
      const damage = Math.max(0, ...hits.map(hit => hit.shown ?? 0));
      if (move === 'stalk') {
        marks = after.foes.find(f => f.uid === foe.uid)?.mark ?? foe.layer;
        text = `Marks ${LAYER_NAMES[marks]} · no attack`;
      } else if (move === 'pounce') text = `Pounces on ${LAYER_NAMES[foe.mark ?? foe.layer]} · ${damage}`;
      else text = `Swipes every row · ${SWIPE_DAMAGE}`;
    } else if (first?.kind === 'toll') {
      text = `Tolls Burdock · ${first.shown ?? 0}`;
    } else if (def.traits.includes('toll') && after.foes.some(f => f.uid === foe.uid)) {
      const turns = TOLL_EVERY - fight.enemyTurns % TOLL_EVERY;
      text = `Tolls in ${turns} turn${turns === 1 ? '' : 's'}`;
    } else if (def.traits.includes('snap') && after.foes.some(f => f.uid === foe.uid)) {
      text = `Snaps at first to enter · ${SNAP_DAMAGE}`;
    } else if (effects.some(e => e.kind === 'regrow')) {
      // Morel can regrow a Stalk even without a spore target.
      text = hits.length ? `Regrows · Spores ×${hits.length}` : 'Regrows';
    } else if (hits.length > 1) {
      text = `Spores ×${hits.length}`;
    } else if (first?.target) {
      const action = first.kind === 'guard' ? 'Guard:' : first.kind === 'spores' ? 'Spores:' : 'Strikes';
      text = `${action} ${names.get(first.target) ?? 'ally'} · ${first.shown ?? 0}`;
    } else if (events.some(e => e.kind === 'drivenOff')) {
      next = undefined;
      text = def.neverStrikes ? 'Beaten first' : 'Beaten before it attacks';
    } else if (events.some(e => e.kind === 'snare')) {
      text = prowls ? 'Snared · no attack' : 'Snared';
      // With no row marked, she pounces where she stands.
      if (move === 'stalk') next = prowls ? 'Pounces on her own row next turn' : undefined;
    } else if (after.status === 'lost') {
      next = undefined;
      text = 'Fight ends first';
    } else if (def.traits.includes('regrow') && after.enemyTurns % REGROW_EVERY !== 0) {
      text = `Never strikes · Regrows in ${REGROW_EVERY - fight.enemyTurns % REGROW_EVERY}`;
    } else {
      text = 'Never strikes';
    }
    intents.set(foe.uid, {
      text,
      detail: effects.map(effect => effect.text).join(' ') + later || text,
      targetsBurdock: hits.some(hit => hit.target === 'burdock'),
      ...(next && { after: next }),
      ...(marks && { marks }),
    });
  }
  return {
    damage: fight.burdock.health - after.burdock.health,
    lethal: after.status === 'lost',
    intents,
  };
}
