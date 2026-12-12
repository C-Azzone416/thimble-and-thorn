import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
const SIZES = [[1280, 600], [1280, 720], [2956, 1644]] as const;
const shots = process.env.FOLLOWUP_SHOTS ? 'docs/screenshots/fight-followups' : '';

async function start(page: Page, width: number, height: number, hand: string[], morel = false) {
  await page.setViewportSize({ width, height });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  run.fight!.hand = hand.map((defId, i) => ({ uid: `test-${i}`, defId, upgraded: false }));
  run.fight!.acorns = 9;
  if (morel) {
    const base = run.fight!.foes[0];
    run.fight!.foes = [
      { ...base, uid: 'stalk-1', defId: 'stalk', layer: 'understory', slot: 0, attack: 0, health: 5, maxHealth: 5 },
      { ...base, uid: 'morel-1', defId: 'motherMorel', layer: 'understory', slot: 2, attack: 0, health: 18, maxHealth: 18 },
    ];
  }
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

for (const [width, height] of SIZES) {
  test(`${width}x${height}: caption follows the phase, End turn is greyed in playback, unspent acorns hint`, async ({ page }) => {
    await start(page, width, height, ['tansy', 'sloe', 'pebble']);
    await expect(page.locator('.end-turn-hint')).toHaveText('Your creatures attack, then enemies strike.');
    await expect(page.locator('.unspent-hint')).toHaveText('9 acorns unspent');
    if (shots) await page.screenshot({ path: `${shots}/unspent-${width}x${height}.png` });
    const live = await page.getByRole('button', { name: 'End turn' }).evaluate(el => getComputedStyle(el).backgroundColor);
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await expect(page.locator('.end-turn-hint')).toHaveText('Enemies are striking…');
    await expect(page.locator('.unspent-hint')).toHaveCount(0);
    const button = page.getByRole('button', { name: 'End turn' });
    await expect(button).toBeDisabled();
    const grey = await button.evaluate(el => getComputedStyle(el).backgroundColor);
    expect(grey).not.toBe(live);
    expect(await button.evaluate(el => getComputedStyle(el).filter)).toContain('grayscale');
    if (shots) await page.screenshot({ path: `${shots}/playback-${width}x${height}.png` });
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
  });

  test(`${width}x${height}: gear on a creature that already carries gear explains why`, async ({ page }) => {
    await start(page, width, height, ['tansy', 'pinLance', 'pinLance']);
    await page.locator('.hand .card').filter({ hasText: 'Tansy' }).click();
    await page.locator('.slot.is-open').first().click();
    await page.locator('.hand .card').filter({ hasText: 'Pin Lance' }).first().click();
    await page.locator('.tok.ally.is-target').click();
    await page.locator('.hand .card').filter({ hasText: 'Pin Lance' }).last().click();
    await expect(page.locator('.info-line')).toContainText('Tansy already carries gear: one per creature.');
    await page.locator('.tok.ally').click();
    await page.mouse.move(5, 5);
    await expect(page.locator('.tok.ally.is-rejected')).toHaveCount(1);
    await expect(page.locator('.info-line')).toContainText('Tansy already carries gear: one per creature.');
    if (shots) await page.screenshot({ path: `${shots}/gear-full-${width}x${height}.png` });
  });

  test(`${width}x${height}: Morel is tagged Shielded behind the Stalk; hover inspect stays above the info line and waits a beat`, async ({ page }) => {
    await start(page, width, height, ['tansy', 'sloe', 'pebble'], true);
    await expect(page.locator('.shield-tag')).toHaveCount(1);
    await expect(page.locator('.inspect-slot:has(.shield-tag)')).toContainText('Mother Morel');
    const morel = page.locator('.tok.foe', { hasText: 'Mother Morel' });
    await morel.hover();
    const panel = page.locator('.card-inspect');
    await expect(panel).toBeVisible();
    expect(await panel.evaluate(el => getComputedStyle(el).animationDuration)).not.toBe('0s');
    await page.waitForTimeout(600);
    const box = (await panel.boundingBox())!;
    const info = (await page.locator('.info-line').boundingBox())!;
    const hand = (await page.locator('.hand-bar').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(info.y + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(hand.y);
    if (shots) await page.screenshot({ path: `${shots}/morel-inspect-${width}x${height}.png` });
    // Once the Stalk is gone the tag goes too.
    await page.evaluate(() => { document.querySelector('.shield-tag')?.remove(); });
  });
}
