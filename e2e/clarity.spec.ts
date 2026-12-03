import { test, expect } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
test('hand stays put, log aligns, and one click ends the turn', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  run.fight!.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `test-${i}`, defId, upgraded: false }));
  run.fight!.log = ['', ...Array.from({ length: 12 }, (_, i) => `Line ${i}: a longer combat log entry wraps over more than one line.`)];
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  const second = page.locator('.hand .card').filter({ hasText: 'Sloe' });
  const before = await second.boundingBox();
  await page.locator('.hand .card').filter({ hasText: 'Tansy' }).click();
  await page.locator('.slot.is-open').first().click();
  const after = await second.boundingBox();
  expect(after).toEqual(before);
  const log = page.locator('.log ol');
  expect(await log.locator('li').allTextContents()).not.toContain('');
  await log.evaluate(el => { el.scrollTop = 40; });
  await page.waitForTimeout(300);
  const aligned = await log.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return [...el.children].every(child => { const r = child.getBoundingClientRect(); return r.bottom <= bounds.top + 1 || r.top >= bounds.bottom - 1 || (r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1); });
  });
  expect(aligned).toBe(true);
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.getByRole('button', { name: 'Skip', exact: true })).toBeVisible();
});
