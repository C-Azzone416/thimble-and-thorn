import { test, expect } from '@playwright/test';
import { botTurn } from '../src/game/bot';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

test('reward header reflects the post-fight heal', async ({ page }) => {
  let run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  while (run.screen.type === 'fight') run = botTurn(run);
  expect(run.screen.type).toBe('reward');
  expect(run.burdock.health).toBeGreaterThan(run.fight!.burdock.health);
  await page.goto('/');
  await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.run-bar .stat-pill').first()).toContainText(`Burdock ${run.burdock.health}/${run.burdock.maxHealth}`);
});
