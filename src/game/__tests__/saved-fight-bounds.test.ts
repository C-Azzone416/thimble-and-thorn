import { describe, expect, it } from 'vitest';
import { createAlly } from '../fight';
import { chooseNode, fightAction, loadRun, newRun, nextChoices, restHeal, type FightAction, type RunState } from '../run';
import type { Foe, Layer } from '../types';

const LARGEST = Number.MAX_SAFE_INTEGER;
const card = (uid: string, defId: string) => ({ uid, defId, upgraded: false });
const foe = (uid: string, defId: string, layer: Layer, attack: number, health: number): Foe =>
  ({ uid, defId, layer, attack, health, maxHealth: health, snared: false });

/** A geared ally facing a hoarding magpie captain, with creeping bindweed below and tricks in hand. */
function busyFight(): RunState {
  const save = chooseNode(newRun(3), 'c0r0');
  const fight = save.fight!;
  const ally = createAlly('a-host', card('c-hob', 'hob'), 'canopy', 0);
  ally.gear = card('c-helm', 'thimbleHelm');
  ally.maxHealth += 3;
  ally.health += 3;
  ally.guard = 1;
  fight.allies = [ally];
  fight.foes = [foe('f-glint', 'glint', 'canopy', 3, 25), foe('f-weed', 'bindweed', 'undergrowth', 2, 6)];
  fight.acorns = 100;
  fight.hand = [card('c-rally', 'rallyCall'), card('c-sheet', 'dustSheet')];
  return save;
}

/** Every step a player takes is saved, so each one has to load again. */
function playReloading(save: RunState, actions: FightAction[]): RunState {
  let run = loadRun(JSON.stringify(save))!;
  expect(run, 'the first load').not.toBeNull();
  for (const action of actions) {
    if (run.screen.type !== 'fight') break;
    run = loadRun(JSON.stringify(fightAction(run, action)))!;
    expect(run, `after ${action.type}`).not.toBeNull();
  }
  return run;
}

const turn: FightAction[] = [
  { type: 'play', handIndex: 0, target: { allyUid: 'a-host' } },
  { type: 'play', handIndex: 0, target: { allyUid: 'a-host' } },
  { type: 'burdock', allyUid: 'a-host' },
  { type: 'endTurn' },
  { type: 'endTurn' },
];

describe('ids held by burrowed creatures (#217)', () => {
  function burrowedAs(uid: string) {
    const save = busyFight();
    const other = createAlly('a-other', card('c-other', 'hob'), 'roots', 0);
    other.burrowed = { uid: 'a-deep', card: card('c-deep', 'delve') };
    save.fight!.allies.push(other);
    save.fight!.allies[0].burrowed = { uid, card: card('c-delve', 'delve') };
    return save;
  }

  it.each([
    ['its host', 'a-host'],
    ['another ally', 'a-other'],
    ['a foe', 'f-glint'],
    ['another burrowed creature', 'a-deep'],
  ])('Given a burrowed creature sharing the id of %s, when the save is loaded, then it is declined', (_who, uid) => {
    expect(loadRun(JSON.stringify(burrowedAs(uid)))).toBeNull();
  });

  it('Given burrowed creatures with their own ids, when the save is loaded, then it is unchanged', () => {
    const save = burrowedAs('a-own');
    expect(loadRun(JSON.stringify(save))).toEqual(save);
  });
});

describe('numbers that grow during a saved fight (#218)', () => {
  it.each([
    ['allies', 0, 'baseAttack'], ['allies', 0, 'bonusAttack'], ['allies', 0, 'guard'],
    ['allies', 0, 'health'], ['allies', 0, 'maxHealth'],
    ['foes', 0, 'attack'], ['foes', 1, 'health'], ['foes', 1, 'maxHealth'],
  ] as const)('Given %s %i with the largest safe %s, when the fight is played on, then every checkpoint still loads', (side, index, key) => {
    const save = busyFight() as any;
    save.fight[side][index][key] = LARGEST;
    playReloading(save, turn);
  });

  it('Given an ally with the most negative health, when a pounce carries the overkill to Burdock, then the checkpoint still loads', () => {
    const save = busyFight();
    save.fight!.foes = [foe('f-cat', 'cinder', 'canopy', 6, 38)];
    save.fight!.enemyTurns = 1;
    save.fight!.allies[0].health = -LARGEST;
    save.fight!.allies[0].guard = 0;
    save.fight!.allies[0].baseAttack = 0;
    save.fight!.allies[0].layer = 'roots';
    save.fight!.foes[0].mark = 'roots';
    playReloading(save, [{ type: 'endTurn' }]);
  });

  it('Given a foe with nine lives and the most negative health, when it springs up again, then the checkpoint still loads', () => {
    const save = busyFight();
    save.fight!.foes = [foe('f-cat', 'cinder', 'canopy', 6, 38)];
    save.fight!.foes[0].health = -LARGEST;
    playReloading(save, [{ type: 'endTurn' }]);
  });

  it('Given a maximum health smaller than the carried gear adds, when a magpie snatches the gear, then the checkpoint still loads', () => {
    const save = busyFight();
    const ally = save.fight!.allies[0];
    ally.maxHealth = 1;
    ally.baseAttack = 0;
    const run = playReloading(save, [{ type: 'endTurn' }]);
    expect(run.fight!.allies[0]).toMatchObject({ gear: null, maxHealth: 1 });
  });

  it.each([
    ['far above the maximum', LARGEST],
    ['just above the maximum', 25],
  ])('Given Burdock %s, when the fight is won, then the reward checkpoint still loads', (_label, health) => {
    const save = busyFight();
    save.fight!.foes = [foe('f-rat', 'barnRat', 'canopy', 3, 1)];
    save.fight!.burdock.health = health;
    const run = playReloading(save, [{ type: 'endTurn' }]);
    expect(run.screen).toMatchObject({ type: 'reward', healthRecovered: 0 });
  });

  it.each([0, -1, -LARGEST])('Given a run on the map with Burdock at %d health, when a fight is entered, then the checkpoint still loads', (health) => {
    const save = newRun(3);
    save.burdock.health = health;
    let run = loadRun(JSON.stringify(save))!;
    expect(run).not.toBeNull();
    run = chooseNode(run, nextChoices(run)[0].id);
    expect(loadRun(JSON.stringify(run))).not.toBeNull();
  });

  it('Given a defeated run, when it is loaded, then Burdock is still at no health', () => {
    const save = busyFight();
    save.screen = { type: 'defeat' };
    save.fight!.status = 'lost';
    save.burdock.health = save.fight!.burdock.health = 0;
    expect(loadRun(JSON.stringify(save))).toEqual(save);
  });

  it('Given the largest safe maximum health, when Burdock rests, then the checkpoint still loads', () => {
    const save = newRun(3);
    save.burdock = { health: LARGEST, maxHealth: LARGEST };
    save.screen = { type: 'rest', nodeId: 'c0r0' };
    const run = loadRun(JSON.stringify(save))!;
    expect(loadRun(JSON.stringify(restHeal(run)))).not.toBeNull();
  });
});
