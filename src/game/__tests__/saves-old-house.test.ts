import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { loadRun } from '../run';
import type { FightState, TurnEvent } from '../types';
import saves from './saves-old-house.json';

// Genuine Act 3 checkpoints: scripts/generate-historical-saves.mjs plays the rules of 8436c0d,
// from before the second spider and while the house still had its own row names.
const OLD_ROWS = /\bthe (rafters|shelves|floorboards|cellar)\b/;
const lines = (fight: FightState) => [...fight.log, ...(fight.lastTurnEvents ?? []).map((e: TurnEvent) => e.text)];

describe('An Act 3 run from before the second spider still finishes', () => {
  it.each(saves.map(save => [save.seed, save.raw] as const))('seed %i loads as it was, but for its rows and their names', (_seed, raw) => {
    const { saveRevision: _, ...before } = JSON.parse(raw), run = loadRun(raw)!;
    expect(lines(before.fight).some(line => OLD_ROWS.test(line))).toBe(true);
    expect(lines(run.fight!).filter(line => OLD_ROWS.test(line))).toEqual([]);
    // saves-four-rows.test.ts covers where everyone stands now.
    const silent = (fight: FightState) => ({ ...fight, allies: fight.allies.length, foes: fight.foes.length, log: null, lastTurnEvents: fight.lastTurnEvents?.map(e => ({ ...e, text: '' })) });
    expect({ ...run, fight: silent(run.fight!) }).toEqual({ ...before, fight: silent(before.fight) });
  });

  it('names each row as the signs do, and leaves a stop named after a cellar alone', () => {
    const save = JSON.parse(saves[0].raw);
    save.fight.log = ['Baited cellar. 4 foes stand in the way.', 'Hob takes the front of the rafters.', 'Hob scurries to the back of the shelves.', 'Hob digs out of the floorboards.', 'Rally Call rallies the cellar.'];
    expect(loadRun(JSON.stringify(save))!.fight!.log.slice(0, 5)).toEqual(['Baited cellar. 4 foes stand in the way.', 'Hob takes the front of the canopy.', 'Hob scurries to the back of the undergrowth.', 'Hob digs out of the undergrowth.', 'Rally Call rallies the roots.']);
  });

  it.each(saves.map(save => [save.seed, save.raw] as const))('seed %i plays on to an end, and can be won', (_, raw) => {
    const run = loadRun(raw)!;
    expect(['victory', 'defeat']).toContain(botRun(run).screen.type);
    const strong = structuredClone(run);
    strong.burdock = { health: 900, maxHealth: 900 };
    strong.fight!.burdock = { ...strong.fight!.burdock, health: 900, maxHealth: 900 };
    expect(botRun(strong, 20_000).screen.type).toBe('victory');
  });
});
