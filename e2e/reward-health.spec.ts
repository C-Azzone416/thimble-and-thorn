import { test, expect } from '@playwright/test';
import { botTurn } from '../src/game/bot';
import type { RunState } from '../src/game/run';
import { firstFight, loadRun } from './support';

const FIRST_SEED = 21;
const LAST_SEED = 220;
const MAX_TURNS = 100;

/** The bot's opening fight from the first seed in range that ends with Burdock hurt, so unchanged health can be checked. */
function hurtOpenerWin(): RunState {
  for (let seed = FIRST_SEED; seed <= LAST_SEED; seed++) {
    let run = firstFight(seed);
    for (let turn = 0; turn < MAX_TURNS && run.screen.type === 'fight'; turn++) run = botTurn(run);
    if (run.screen.type === 'reward' && run.fight!.burdock.health < run.burdock.maxHealth) return run;
  }
  throw new Error(`No seed from ${FIRST_SEED} to ${LAST_SEED} gave an opening fight that the bot won within ${MAX_TURNS} turns with Burdock hurt.`);
}

for (const [width, height] of [[1280, 600], [1440, 900]]) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } });
test('Given an ordinary win, then the reward header keeps fight health without a heal', async ({ page }) => {
  const run = hurtOpenerWin();
  expect(run.screen.type).toBe('reward');
  expect(run.burdock.health).toBe(run.fight!.burdock.health);
  await loadRun(page, run);
  await expect(page.locator('.run-bar .stat-pill').first()).toContainText(`Burdock ${run.burdock.health}/${run.burdock.maxHealth}`);
});

});
