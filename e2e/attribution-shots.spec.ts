import { test, type Page } from '@playwright/test';
import { endTurn } from '../src/game/fight';
import { busyTurnRun } from '../src/ui/__tests__/busyTurn';

// Evidence for #91: the same busy turn at 1280x720, frame by frame. Run with ATTRIB_SHOTS=before
// on develop's UI files and ATTRIB_SHOTS=after on this branch. Frames are chosen by event (the
// highlighted log line), so different step timings still line up, and every animation is frozen
// 100ms in so the motion is visible in a still.
const mode = process.env.ATTRIB_SHOTS;
const key = 'thimble-and-thorn/run';
const dir = 'docs/screenshots/attrib';
const events = endTurn(busyTurnRun().fight!).lastTurnEvents!;
const frames: [number, string][] = [
  [0, 'volley-tansy-hits-bindweed'],
  [1, 'pierce-fennick-hits-rat'],
  [2, 'pierce-carry-over'],
  [6, 'magpie-hits-tansy'],
  [7, 'tansy-knocked-out'],
  [8, 'bindweed-hits-burdock'],
  [11, 'glint-guarded-by-hob'],
  [12, 'prickly-return'],
];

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

/** Step the clock until event `index` is the highlighted log line (repeated texts counted). */
async function waitForEvent(page: Page, index: number) {
  const text = events[index].text;
  const nth = events.slice(0, index + 1).filter(e => e.text === text).length;
  for (let i = 0; i < 1000; i++) {
    const shown = await page.evaluate(t => [...document.querySelectorAll('.log li.current-event')].filter(li => li.textContent === t).length, text);
    if (shown === nth) return;
    await page.clock.runFor(10);
  }
  throw new Error(`Never reached event ${index}: ${text}`);
}

async function shoot(page: Page, prefix: string) {
  await page.getByRole('button', { name: 'End turn' }).click();
  let n = 1;
  for (const [index, label] of frames) {
    await waitForEvent(page, index);
    await page.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a.currentTime = 100; }));
    await page.screenshot({ path: `${dir}/${prefix}-${String(n++).padStart(2, '0')}-${label}.png` });
    await page.evaluate(() => document.getAnimations().forEach(a => a.play()));
  }
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.clock.runFor(100);
  await page.screenshot({ path: `${dir}/${prefix}-${String(n).padStart(2, '0')}-settled.png` });
}

test.describe('combat attribution evidence', () => {
  test.skip(mode !== 'before' && mode !== 'after', 'Set ATTRIB_SHOTS=before or after.');
  test.use({ viewport: { width: 1280, height: 720 } });

  test('busy turn, full motion', async ({ page }) => {
    await load(page);
    await shoot(page, mode!);
  });

  test('busy turn, reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await load(page);
    if (mode === 'before') {
      // Develop has no reduced-motion playback: it jumps to the end with the log highlighted.
      await page.getByRole('button', { name: 'End turn' }).click();
      await page.clock.runFor(100);
      await page.screenshot({ path: `${dir}/before-reduced-settled.png` });
      return;
    }
    await page.getByRole('button', { name: 'End turn' }).click();
    await waitForEvent(page, 8);
    await page.screenshot({ path: `${dir}/after-reduced-mid-turn.png` });
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.clock.runFor(100);
    await page.screenshot({ path: `${dir}/after-reduced-settled.png` });
  });
});
