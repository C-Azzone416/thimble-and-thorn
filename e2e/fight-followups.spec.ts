import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
const SIZES = [[1280, 600], [1280, 720], [2956, 1644]] as const;
const shots = process.env.FOLLOWUP_SHOTS ? 'test-results/screenshots/fight-followups' : '';

type Setup = (fight: NonNullable<ReturnType<typeof chooseNode>['fight']>) => void;

async function start(page: Page, width: number, height: number, hand: string[], morel: boolean | 'no-stalk' | 'stalk-behind' = false, setup?: Setup) {
  await page.setViewportSize({ width, height });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  run.fight!.hand = hand.map((defId, i) => ({ uid: `test-${i}`, defId, upgraded: false }));
  run.fight!.acorns = 9;
  if (morel) {
    const base = run.fight!.foes[0];
    const stalk = { ...base, uid: 'stalk-1', defId: 'stalk', layer: 'understory' as const, slot: morel === 'stalk-behind' ? 2 : 0, attack: 0, health: 5, maxHealth: 5 };
    const boss = { ...base, uid: 'morel-1', defId: 'motherMorel', layer: 'understory' as const, slot: morel === 'stalk-behind' ? 0 : 2, attack: 0, health: 18, maxHealth: 18 };
    run.fight!.foes = morel === 'no-stalk' ? [boss] : [stalk, boss];
  }
  setup?.(run.fight!);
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
  });

  test(`${width}x${height}: no Shielded tag once the Stalk is gone, or when it stands behind Morel`, async ({ page }) => {
    for (const layout of ['no-stalk', 'stalk-behind'] as const) {
      await start(page, width, height, ['tansy', 'sloe', 'pebble'], layout);
      await expect(page.locator('.tok.foe', { hasText: 'Mother Morel' })).toBeVisible();
      await expect(page.locator('.shield-tag')).toHaveCount(0);
    }
  });

  test(`${width}x${height}: knockout cue and key events stay readable`, async ({ page }) => {
    await start(page, width, height, ['tansy', 'sloe', 'pebble'], false, fight => {
      fight.lastTurnEvents = [{ kind: 'knockout', source: null, target: 'gone', text: 'Fennick is knocked out.' }];
      fight.log = ['Creeping bindweed. 2 foes stand in the way.', 'Fennick is knocked out.', 'Magpie snatches the Pin Lance.', ...Array.from({ length: 20 }, (_, i) => `Tansy strikes Bindweed for ${i + 1}.`), 'Bindweed grows.', 'Captain calls a magpie to the canopy.'];
    });
    await expect(page.locator('.ko-note')).toContainText('Knocked out last turn: Fennick');
    await expect(page.locator('.log-expand')).toContainText('★4');
    await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Combat log' });
    await expect(dialog).toBeVisible();
    const keys = dialog.getByRole('region', { name: 'Key events' }).locator('li');
    await expect(keys).toHaveText(['Fennick is knocked out.', 'Magpie snatches the Pin Lance.', 'Bindweed grows.', 'Captain calls a magpie to the canopy.']);
    // The oldest key events scrolled out of the compact log's last 14 lines but are still listed above.
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    if (shots) await page.screenshot({ path: `${shots}/log-expanded-${width}x${height}.png` });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    if (shots) await page.screenshot({ path: `${shots}/knockout-cue-${width}x${height}.png` });
  });

  test(`${width}x${height}: log dialog is modal, traps and restores focus, labels its button`, async ({ page }) => {
    await start(page, width, height, ['tansy', 'sloe', 'pebble'], false, fight => {
      fight.log = ['Fight.', 'Magpie snatches the Pin Lance.', 'Bindweed grows.'];
    });
    const open = page.getByRole('button', { name: 'Log, 2 key events: expand' });
    await expect(open).toContainText('Log');
    await expect(open).toContainText('★2');
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Combat log' });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    const inside = () => page.evaluate(() => !!document.activeElement?.closest('.log-full'));
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); expect(await inside()).toBe(true); }
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Shift+Tab'); expect(await inside()).toBe(true); }
    if (shots) await page.screenshot({ path: `${shots}/log-dialog-${width}x${height}.png` });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
    await open.click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(open).toBeFocused();
  });

  test(`${width}x${height}: opening the log mid-playback is harmless; playback continues and fast-forward works`, async ({ page }) => {
    await start(page, width, height, ['tansy', 'sloe', 'pebble']);
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Combat log' });
    await expect(dialog).toBeVisible();
    // Escape closes only the dialog: it does not also fast-forward the turn.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await expect(page.getByRole('button', { name: 'End turn' })).toBeDisabled();
    await page.getByRole('button', { name: /^Log.*: expand$/ }).click();
    // Space presses the focused Close button; it must not also fast-forward.
    await page.keyboard.press('Space');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
  });
}
