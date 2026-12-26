import { test, type Page } from '@playwright/test';
import { endTurn } from '../src/game/fight';
import { busyTurnRun } from '../src/ui/__tests__/busyTurn';

// Evidence for the chip fixes: crops of the KO chip, den chip, Driven-off chip and the gear helmet
// at 1280x720. Run with CHIP_SHOTS=before on develop's UI files and CHIP_SHOTS=after on this branch.
const mode = process.env.CHIP_SHOTS;
const key = 'thimble-and-thorn/run';
const dir = 'test-results/screenshots/chip-fixes';
const events = endTurn(busyTurnRun().fight!).lastTurnEvents!;
const index = (pred: (e: (typeof events)[number]) => boolean) => events.findIndex(pred);

async function load(page: Page) {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:00Z'));
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run: busyTurnRun() });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.mini-card-portrait')].every(img => img.complete));
  await page.clock.runFor(100);
}

async function waitForEvent(page: Page, i: number) {
  const text = events[i].text;
  const nth = events.slice(0, i + 1).filter(e => e.text === text).length;
  for (let n = 0; n < 1000; n++) {
    const shown = await page.evaluate(t => [...document.querySelectorAll('.log li.current-event')].filter(li => li.textContent === t).length, text);
    if (shown === nth) return;
    await page.clock.runFor(10);
  }
  throw new Error(`Never reached event ${i}: ${text}`);
}

test.describe('chip fix evidence', () => {
  test.skip(mode !== 'before' && mode !== 'after', 'Set CHIP_SHOTS=before or after.');
  test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });

  test('crops', async ({ page }) => {
    await load(page);
    await page.locator('.gear-icon').first().evaluate(el => { el.style.cssText = 'width: 96px; height: 96px;'; });
    await page.locator('.gear-icon').first().screenshot({ path: `${dir}/${mode}-gear-icon-closeup.png` });
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'End turn' }).click();
    const frames: [number, string, string][] = [
      [index(e => /knocked out/.test(e.text) && e.target?.startsWith('ally')), 'ko-chip', '.playback-cue'],
      [index(e => e.target === 'burdock' && (e.amount ?? 0) < 0), 'den-chip', '.den'],
      [index(e => /driven off/.test(e.text)), 'driven-off-chip', '.playback-cue'],
    ];
    frames.sort((a, b) => a[0] - b[0]);
    for (const [i, label, sel] of frames) {
      await waitForEvent(page, i);
      await page.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a.currentTime = 100; }));
      const card = sel === '.den' ? page.locator('.den') : page.locator('.playback-cue').first().locator('xpath=ancestor::*[@data-uid][1]');
      await card.screenshot({ path: `${dir}/${mode}-${label}.png` });
      await page.evaluate(() => document.getAnimations().forEach(a => a.play()));
    }
    await page.getByRole('button', { name: 'Fast-forward' }).click();
  });

  test.describe('actual size', () => {
    test.use({ deviceScaleFactor: 1 });
    test('gear icon card at 1x', async ({ page }) => {
      await load(page);
      await page.locator('.tok.ally:has(.gear-icon)').first().screenshot({ path: `${dir}/${mode}-gear-icon-card.png` });
    });
  });
});
