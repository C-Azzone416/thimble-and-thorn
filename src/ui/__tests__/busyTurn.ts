import { createAlly } from '../../game/fight';
import { chooseNode, newRun, nextChoices, type RunState } from '../../game/run';
import type { Foe, Layer } from '../../game/types';

/**
 * A seeded fight whose next End turn has a bit of everything: plain strikes, a Volley shot
 * past the front, a Pierce carry-over, a guarded swing with Prickly return damage, a snatch
 * and hoard, knock-outs on both sides, a hit on Burdock, growth and a captain's summon.
 * Shared by the unit tests and the 1280x720 browser check.
 */
export function busyTurnRun(seed = 21): RunState {
  const run = newRun(seed);
  const fightRun = chooseNode(run, nextChoices(run)[0].id);
  const fight = fightRun.fight!;
  const card = (defId: string, uid: string) => ({ uid, defId, upgraded: false });
  fight.time = 'day';
  fight.allies = [
    createAlly('ally-tansy', card('tansy', 'c-tansy'), 'canopy', 0),
    createAlly('ally-fennick', card('fennick', 'c-fennick'), 'understory', 0),
    createAlly('ally-hob', card('hob', 'c-hob'), 'floor', 0),
  ];
  const [, fennick, hob] = fight.allies;
  fennick.gear = card('pinLance', 'g-lance');
  hob.gear = card('thimbleHelm', 'g-helm');
  hob.maxHealth += 3; hob.health += 3; hob.guard = 1;
  const foe = (uid: string, defId: string, layer: Layer, attack: number, health: number): Foe =>
    ({ uid, defId, layer, attack, health, maxHealth: health, snared: false });
  fight.foes = [
    foe('foe-magpie', 'magpie', 'canopy', 3, 4),
    foe('foe-bindweed', 'bindweed', 'canopy', 2, 6),
    foe('foe-rat-1', 'barnRat', 'understory', 3, 2),
    foe('foe-rat-2', 'barnRat', 'understory', 3, 3),
    foe('foe-glint', 'glint', 'floor', 3, 25),
    foe('foe-magpie-2', 'magpie', 'floor', 3, 4),
    foe('foe-rat-3', 'barnRat', 'roots', 2, 3),
  ];
  // The captain calls on every third enemy turn; this End turn is the third.
  fight.enemyTurns = 2;
  return fightRun;
}
