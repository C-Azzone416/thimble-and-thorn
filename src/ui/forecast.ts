import { SNAP_DAMAGE, TOLL_EVERY, enemyDef } from '../game/enemies';
import { endTurn, prowlMove, REGROW_EVERY } from '../game/fight';
import { LAYER_NAMES, type FightState } from '../game/types';
import { unitNames } from './playback';

export interface ForecastIntent {
  text: string;
  detail: string;
  targetsBurdock: boolean;
  /** Prowl: the move after this one, in a few words. */
  after?: string;
}

/** End turn on the resolver's private copy, before any run-level victory healing. */
export function forecastTurn(fight: FightState) {
  const after = endTurn(fight);
  const names = unitNames(fight);

  const intents = new Map<string, ForecastIntent>();
  for (const foe of fight.foes) {
    const def = enemyDef(foe.defId);
    const events = (after.lastTurnEvents ?? []).filter(e => e.source === foe.uid);
    const effects = events.filter(e => ['regrow', 'strike', 'spores', 'guard', 'toll', 'web', 'stalk', 'pounce', 'skitter', 'nineLives'].includes(e.kind));
    const hits = effects.filter(e => ['strike', 'spores', 'guard', 'toll'].includes(e.kind));
    const first = hits[0];
    let text: string, later = '', next: string | undefined;
    if (def.traits.includes('prowl') && effects.some(e => ['stalk', 'pounce', 'strike', 'guard'].includes(e.kind))) {
      // Her next move is always on show as well: she never surprises.
      const move = prowlMove(fight), marked = after.foes.find(f => f.uid === foe.uid)?.mark;
      // The hardest single hit: a pounce that carries on to Burdock is still one hit, and a swipe is one for each row.
      const damage = Math.max(0, ...hits.map(hit => hit.shown ?? 0));
      if (move === 'stalk') text = marked ? `Stalks: ${LAYER_NAMES[marked]}` : 'Stalks';
      else if (move === 'pounce') text = `Pounces: ${LAYER_NAMES[foe.mark ?? foe.layer]} · ${damage}`;
      else text = `Swipes every row · ${damage}`;
      next = { stalk: 'Then pounces there', pounce: 'Then swipes every row', swipe: 'Then stalks a new row' }[move];
      later = { stalk: '', pounce: ' After that she swipes at every row.', swipe: ' After that she stalks a new row.' }[move];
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
      text = def.neverStrikes ? 'Beaten first' : 'Beaten before it attacks';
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
      detail: effects.map(effect => effect.text).join(' ') + later || text,
      targetsBurdock: hits.some(hit => hit.target === 'burdock'),
      ...(next && { after: next }),
    });
  }
  return {
    damage: fight.burdock.health - after.burdock.health,
    lethal: after.status === 'lost',
    intents,
  };
}
