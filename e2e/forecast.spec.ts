import { expect, test } from '@playwright/test';
import { botRun } from '../src/game/bot';
import { newRun, type RunState } from '../src/game/run';
import type { FightState } from '../src/game/types';

// Capture a reachable pre-End turn save, after the bot has played its hand.
function lastTurn(seed: number) {
  let fight!: FightState;
  let start!: RunState;
  botRun(newRun(seed), 2000, (before, after) => {
    if (after.status === 'lost') fight = before;
  }, (before, after) => {
    if (after.screen.type === 'defeat') start = before;
  }, undefined, 'both', { route: 'first', pouch: 'take' });
  return { ...start, fight, burdock: { ...start.burdock, health: fight.burdock.health } };
}

for (const [seed, hp, height] of [[150, 4, 720], [534, 4, 720], [947, 1, 600]]) {
  test(`seed ${seed}: lethal spores are visible before End turn and clear on playback`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height });
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
    const run = lastTurn(seed);
    await page.goto('/');
    await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), run);
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.den-hp')).toHaveText(`${hp} / 24`);
    await expect(page.locator('.threat')).toHaveText(`−${hp} lethal`);
    await expect(page.locator('.phone-den')).toContainText(`${hp} lethal`);
    await expect(page.locator('.tok.foe .intent.at-burdock', { hasText: 'Spores: Burdock · 1' })).toBeVisible();
    expect(await page.locator('.den-line').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const width = await page.locator('.hp-ghost').evaluate(el => parseFloat((el as HTMLElement).style.width));
    expect(width).toBeCloseTo(hp / 24 * 100, 3);
    if (process.env.FORECAST_SHOTS) await page.screenshot({ path: `${process.env.FORECAST_SHOTS}/lethal-${seed}.png` });

    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.locator('.threat, .hp-ghost, .intent.at-burdock')).toHaveCount(0);
    await expect(page.locator('.phone-den')).not.toContainText('incoming');
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.locator('.den-hp')).toHaveText('0 / 24');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByText(/Felled by Puffcap at .*turn 2/)).toBeVisible();
  });
}
