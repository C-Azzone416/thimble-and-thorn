import { expect, test } from '@playwright/test';
import { botRun } from '../src/game/bot';
import { newRun, type RunState } from '../src/game/run';
import type { FightState } from '../src/game/types';
import { loadRunWithFonts } from './support';

// Capture a reachable pre-End turn save, after the bot has played its hand.
function lastTurn(seed: number) {
  let fight!: FightState;
  let start!: RunState;
  botRun(newRun(seed), 2000, (before, after) => {
    if (after.status === 'lost') fight = before;
  }, (before, after) => {
    if (after.screen.type === 'defeat') start = before;
  }, undefined, 'both', { route: 'first', pouch: 'take' });
  if (!fight || !start) throw new Error(`Seed ${seed} no longer ends in defeat: pick another seed for this test.`);
  return { ...start, fight, burdock: { ...start.burdock, health: fight.burdock.health } };
}

for (const [seed, hp, turn, height] of [[367, 7, 1, 720], [16, 4, 2, 720], [61, 7, 2, 600]]) {
  test(`seed ${seed}: lethal spores are visible before End turn and clear on playback`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height });
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
    const run = lastTurn(seed);
    await loadRunWithFonts(page, run);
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
    await expect(page.getByText(new RegExp(`Felled by Puffcap at .*turn ${turn}`))).toBeVisible();
  });
}
