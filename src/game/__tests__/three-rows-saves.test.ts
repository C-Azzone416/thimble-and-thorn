import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { createAlly } from '../fight';
import { chooseNode, fightAction, loadRun, newHouseRun, newRun, newWildwoodRun, nextChoices, type RunState } from '../run';
import { LAYERS } from '../types';

const starts = [['The Hedge', newRun], ['The Wildwood', newWildwoodRun], ['The Old House', newHouseRun]] as const;
const reload = (run: RunState) => loadRun(JSON.stringify(run))!;
// The log is left out of stored runs, so it plays no part in resuming.
const result = ({ log: _, ...run }: RunState) => JSON.parse(JSON.stringify(run));

describe('a three-row run saves and resumes', () => {
  it.each(starts)('Given a run in %s, when it is saved and loaded at any step, then it is the same run', (_area, start) => {
    const screens = new Set<string>(), rows = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) botRun(start(seed), 2000, undefined, before => {
      screens.add(before.screen.type);
      if (before.screen.type === 'fight') for (const ally of before.fight!.allies) rows.add(ally.layer);
      expect(result(reload(before))).toEqual(result(before));
    });
    expect([...screens]).toEqual(expect.arrayContaining(['map', 'fight', 'reward']));
    expect([...rows].sort()).toEqual([...LAYERS].sort());
  });

  it.each(starts)('Given one checkpoint of each screen in %s, when it is loaded and played on, then it ends as it would have without the save', (_area, start) => {
    const checkpoints = new Map<string, RunState>();
    for (let seed = 1; seed <= 6; seed++) botRun(start(seed), 2000, undefined, before => {
      const mid = before.screen.type === 'fight' && before.fight!.allies.length ? ' under way' : '';
      const kind = before.area + before.screen.type + mid;
      if (!checkpoints.has(kind)) checkpoints.set(kind, before);
    });
    for (const [kind, run] of checkpoints) expect(result(botRun(reload(run))), kind).toEqual(result(botRun(run)));
  });

  it.each(starts)('Given a fight in %s with all nine spots taken, when it is saved and loaded, then everyone stands where they stood and the turn ends the same way', (_area, start) => {
    const map = start(3), run = chooseNode(map, nextChoices(map)[0].id);
    run.fight!.allies = LAYERS.flatMap(layer => [0, 1, 2].map(slot => createAlly(`${layer}-${slot}`, { uid: `card-${layer}-${slot}`, defId: 'hob', upgraded: slot === 1 }, layer, slot)));
    const [front, second] = run.fight!.allies;
    front.gear = { uid: 'gear', defId: 'thimbleHelm', upgraded: false };
    front.burrowed = { uid: 'hidden', card: { uid: 'card-hidden', defId: 'delve', upgraded: true } };
    second.webbed = true;
    const loaded = reload(run);
    expect(loaded.fight).toEqual(run.fight);
    expect(fightAction(loaded, { type: 'endTurn' })).toEqual(fightAction(run, { type: 'endTurn' }));
  });

  it('Given Cinder about to pounce on a row, when the fight is saved and loaded, then the same row is marked and the pounce lands there', () => {
    let marked: RunState | undefined;
    for (let seed = 1; seed <= 40 && !marked; seed++) botRun(newHouseRun(seed), 2000, undefined, before => {
      if (before.screen.type === 'fight' && before.fight!.foes.some(f => f.mark)) marked ??= before;
    });
    const loaded = reload(marked!);
    expect(LAYERS).toContain(loaded.fight!.foes.find(f => f.mark)!.mark);
    expect(loaded.fight).toEqual(JSON.parse(JSON.stringify(marked!.fight)));
    expect(result(fightAction(loaded, { type: 'endTurn' }))).toEqual(result(fightAction(marked!, { type: 'endTurn' })));
  });
});
