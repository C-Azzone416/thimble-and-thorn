import { test, expect } from '@playwright/test';
import { botTurn } from '../src/game/bot';
import type { RunState } from '../src/game/run';
import { firstFight, loadRun } from './support';

/** The bot's opening fight from the first seed (from 21) that ends with Burdock hurt, so the heal shows. */
function hurtOpenerWin(): RunState {
  for (let seed = 21; ; seed++) {
    let run = firstFight(seed);
    while (run.screen.type === 'fight') run = botTurn(run);
    if (run.screen.type === 'reward' && run.fight!.burdock.health < run.burdock.maxHealth) return run;
  }
}

test('reward header reflects the post-fight heal', async ({ page }) => {
  const run = hurtOpenerWin();
  expect(run.screen.type).toBe('reward');
  expect(run.burdock.health).toBeGreaterThan(run.fight!.burdock.health);
  await loadRun(page, run);
  await expect(page.locator('.run-bar .stat-pill').first()).toContainText(`Burdock ${run.burdock.health}/${run.burdock.maxHealth}`);
});
