import { expect, test } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';
import { createAlly } from '../src/game/fight';

test('continuing a saved fight does not land the pointer on a unit; feedback notices preserve HUD geometry', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const initial = newRun(21), run = chooseNode(initial, nextChoices(initial)[0].id);
  run.fight!.allies = [createAlly('feedback-ash', { uid: 'feedback-card', defId: 'ash', upgraded: false }, 'floor', 2)];
  await page.goto('/');
  await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.board')).toBeVisible();
  await expect(page.locator('.board .tok:hover')).toHaveCount(0);

  const geometry = () => page.locator('.run-bar, .board, .run-bar .fb-hud').evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect(); return [rect.x, rect.y, rect.width, rect.height];
  }));
  const before = await geometry();
  // Exercise the longest notice text without introducing any live SDK/test switch.
  await page.locator('.run-bar .fb-hud').evaluate(button => {
    button.textContent = 'Feedback needs attention'; button.classList.add('fb-attention');
  });
  await page.evaluate(() => document.fonts.ready);
  expect(await geometry()).toEqual(before);
});
