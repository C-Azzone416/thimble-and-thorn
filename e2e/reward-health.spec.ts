import { test, expect } from '@playwright/test';
import { botTurn } from '../src/game/bot';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';

/** The bot's opening fight from the first seed (from 21) that ends with Burdock hurt, so the heal shows. */
function hurtOpenerWin(): RunState {
  for (let seed = 21; ; seed++) {
    let run = chooseNode(newRun(seed), nextChoices(newRun(seed))[0].id);
    while (run.screen.type === 'fight') run = botTurn(run);
    if (run.screen.type === 'reward' && run.fight!.burdock.health < run.burdock.maxHealth) return run;
  }
}

test('reward header reflects the post-fight heal', async ({ page }) => {
  const run = hurtOpenerWin();
  expect(run.screen.type).toBe('reward');
  expect(run.burdock.health).toBeGreaterThan(run.fight!.burdock.health);
  await page.goto('/');
  await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.run-bar .stat-pill').first()).toContainText(`Burdock ${run.burdock.health}/${run.burdock.maxHealth}`);
});
