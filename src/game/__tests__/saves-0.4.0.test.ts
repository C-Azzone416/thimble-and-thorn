import { expect, it } from 'vitest';
import { CARDS } from '../cards';
import { loadRun, takeCard, type RunState } from '../run';
import saves from './saves-0.4.0.json';

// Genuine 0.4.0 checkpoints: scripts/generate-historical-saves.mjs plays the tagged rules.
const saved = (screen: string) => saves.find(save => save.screen === screen)!.raw;
const ids = (run: RunState) => run.deck.map(card => card.defId);

it('opens a 0.4.0 fight, keeps its card ids and shows Sedge and Morning Dew', () => {
  const before = JSON.parse(saved('fight'));
  const run = loadRun(saved('fight'))!;
  expect(run.deck).toEqual(before.deck);
  expect(run.fight!.allies.map(a => a.card)).toEqual(before.fight.allies.map((a: { card: unknown }) => a.card));
  expect(run.fight!.hand).toEqual(before.fight.hand);
  expect(ids(run)).toEqual(expect.arrayContaining(['thistledown', 'dewfall']));
  expect(CARDS.thistledown.name).toBe('Sedge');
  expect(CARDS.dewfall.name).toBe('Morning Dew');
});

it.each([['fight', 'Thistledown', 'Sedge'], ['reward', 'Dewfall', 'Morning Dew']])(
  'rewrites the old card name in the combat text of a 0.4.0 %s save (%s to %s)', (screen, old, current) => {
    const before = JSON.parse(saved(screen)).fight;
    const after = loadRun(saved(screen))!.fight!;
    expect(before.log.join('\n')).toContain(old);
    // saves-four-rows.test.ts covers the lines that say who changed rows.
    const now = (line: string) => line.replaceAll(old, current).replaceAll('the forest floor', 'the undergrowth').replaceAll('the understory', 'the undergrowth');
    expect(after.log.slice(0, before.log.length)).toEqual(before.log.map(now));
    expect(after.lastTurnEvents).toEqual(before.lastTurnEvents.map((e: { text: string }) => ({ ...e, text: now(e.text) })));
  });

it('takes the renamed card from a 0.4.0 reward and saves it under its old id', () => {
  const run = takeCard(loadRun(saved('reward'))!, 'thistledown');
  expect(ids(run)).toContain('thistledown');
  expect(ids(loadRun(JSON.stringify(run))!)).toEqual(ids(run));
});
