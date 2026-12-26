import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
const SIZES = [[1280, 600], [1280, 720], [2956, 1644]] as const;

async function start(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  run.fight!.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `test-${i}`, defId, upgraded: false }));
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
}

for (const [width, height] of SIZES) {
  test(`${width}x${height}: phase is explicit, double-clicking End turn does not fast-forward, button stays for the whole playback`, async ({ page }) => {
    await start(page, width, height);
    await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
    await expect(page.getByRole('button', { name: 'Fast-forward' })).toHaveCount(0);
    if (process.env.PHASE_SHOTS) await page.screenshot({ path: `captures/turn-phase/your-turn-${width}x${height}.png` });
    // Watch every frame of the playback: the button must be present whenever the hand bar is playing.
    await page.evaluate(() => {
      const w = window as unknown as { __frames: { playing: boolean; ff: boolean; phase: string; at: number }[] };
      w.__frames = [];
      const tick = (at: number) => {
        const bar = document.querySelector('.hand-bar');
        w.__frames.push({ playing: !!bar?.classList.contains('is-playing'), ff: !!document.querySelector('.fast-forward'), phase: document.querySelector('.turn-phase')?.textContent ?? '', at });
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.getByRole('button', { name: 'End turn' }).dblclick();
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await expect(page.getByRole('button', { name: 'Fast-forward' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'End turn' })).toBeDisabled();
    await expect(page.locator('.hand')).toHaveCSS('opacity', '0.45');
    if (process.env.PHASE_SHOTS) await page.screenshot({ path: `captures/turn-phase/enemies-acting-${width}x${height}.png` });
    // The second click hit the disabled End turn: playback remains active for another 150 ms.
    const checkpoint = await page.evaluate(() => performance.now());
    await expect.poll(async () => page.evaluate((start) => {
      const frames = (window as unknown as { __frames: { playing: boolean; at: number }[] }).__frames;
      const latest = frames[frames.length - 1];
      return latest?.playing ? latest.at - start : 0;
    }, checkpoint)).toBeGreaterThanOrEqual(150);
    await expect(page.locator('.hand-bar.is-playing')).toHaveCount(1);
    await expect(page.locator('.turn-phase')).toHaveText(/Your turn/, { timeout: 30_000 });
    const frames = await page.evaluate(() => (window as unknown as { __frames: { playing: boolean; ff: boolean; phase: string }[] }).__frames);
    const playing = frames.filter(f => f.playing);
    expect(playing.length).toBeGreaterThan(3);
    expect(playing.every(f => f.ff)).toBe(true);
    await expect(page.getByRole('button', { name: 'Fast-forward' })).toHaveCount(0);
  });
}

test('Space and Escape fast-forward', async ({ page }) => {
  for (const key of ['Space', 'Escape']) {
    await start(page, 1280, 720);
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
    await page.keyboard.press(key);
    await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
  }
});

test('Fast-forward ends the playback and returns the turn', async ({ page }) => {
  await start(page, 1280, 720);
  await page.getByRole('button', { name: 'End turn' }).click();
  await page.getByRole('button', { name: 'Fast-forward' }).click();
  await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
});

test('reduced motion keeps the phase and the button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 1280, 720);
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.locator('.turn-phase')).toHaveText(/Enemies acting/);
  await expect(page.getByRole('button', { name: 'Fast-forward' })).toBeVisible();
  await page.getByRole('button', { name: 'Fast-forward' }).click();
  await expect(page.locator('.turn-phase')).toHaveText(/Your turn/);
});
