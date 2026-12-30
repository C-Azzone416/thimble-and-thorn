import { test, expect, type Page } from '@playwright/test';
import { botRun } from '../src/game/bot';
import { newRun, type RunState } from '../src/game/run';
import { loadRunWithFonts as show } from './support';

const sizes: [number, number][] = [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]];
const shots = process.env.SCREEN_SHOTS === '1';

function played(): RunState {
  const run = newRun(21);
  run.hazelnuts = 17;
  run.path = run.map.filter((n) => n.col < 4).map((n) => n.id).slice(0, 4);
  run.fightsWon = run.path.filter((id) => ['fight', 'boss'].includes(run.map.find((n) => n.id === id)!.kind)).length;
  return run;
}

function trader(): RunState {
  const run = played();
  run.screen = {
    type: 'trader', nodeId: run.path[0], removed: false,
    stock: [
      { kind: 'card', defId: 'tansy', price: 6, sold: false },
      { kind: 'card', defId: 'sloe', price: 7, sold: false },
      { kind: 'card', defId: 'pinLance', price: 9, sold: false },
      { kind: 'card', defId: 'dewfall', price: 5, sold: false },
      { kind: 'pouch', price: 20, sold: false },
    ],
  };
  return run;
}
// Real, reachable end states from the bot, so the route, fights won and screen agree with the rules.
function realEnd(type: 'victory' | 'defeat' | 'transition'): RunState {
  const areas = type === 'victory' ? 'both' : 'hedge';
  for (let seed = 1; seed < 400; seed++) {
    const end = botRun(newRun(seed), 2000, undefined, undefined, undefined, areas);
    if (end.screen.type === type) return end;
  }
  throw new Error(`no bot run ends in ${type}`);
}
function ending(type: 'victory' | 'defeat' | 'transition'): RunState {
  return realEnd(type);
}

// The page keeps 32px of bottom padding below the content.
async function noScroll(page: Page, slack = 0) {
  const m = await page.evaluate(() => ({ h: document.scrollingElement!.scrollHeight, w: document.scrollingElement!.scrollWidth, vh: innerHeight, vw: innerWidth }));
  expect(m.w).toBeLessThanOrEqual(m.vw + 1);
  expect(m.h).toBeLessThanOrEqual(m.vh + 1 + slack);
}

for (const [w, h] of sizes) {
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h } });
    const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `captures/screens-polish/${name}-${w}x${h}.png` }); };

    test('title rules fit without scrolling', async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      await shot(page, 'title');
      await noScroll(page);
      await expect(page.getByText('Time of day matters.')).toBeVisible();
    });

    test('trader fits and fills wide screens', async ({ page }) => {
      await show(page, trader());
      await shot(page, 'trader');
      await noScroll(page, 32);
      const buttons = page.getByRole('button', { name: /Move on/ });
      await expect(buttons).toBeVisible();
      const box = await buttons.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(h);
      const cards = await page.locator('.stop .offer > *').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top }; }));
      const heights = await page.locator('.stop .offer .card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
      expect(new Set(heights).size).toBe(1); // every card as tall as the tallest
      expect(new Set(cards.map((c) => Math.round(c.t))).size).toBe(1); // one row
      const left = cards[0].l, right = w - cards[cards.length - 1].r;
      expect(Math.abs(left - right)).toBeLessThan(8); // centred
    });

    for (const type of ['victory', 'defeat', 'transition'] as const) {
      test(`${type} screen has a run summary and fits`, async ({ page }) => {
        const run = ending(type);
        if (type === 'defeat') {
          // defeat ends AT the lost fight, which is the route's last stop
          const last = run.map.find((n) => n.id === run.path[run.path.length - 1])!;
          expect(['fight', 'boss']).toContain(last.kind);
        }
        await show(page, run);
        await shot(page, type);
        await noScroll(page, 32);
        const summary = page.getByRole('list', { name: 'Run summary' });
        await expect(summary).toContainText('Fights won');
        await expect(summary).toContainText('Deck');
        await expect(summary).toContainText('Hazelnuts');
        await expect(summary).toContainText(`Route through ${run.area}`);
      });
    }

    test('victory flourish never blocks Continue-style buttons', async ({ page }) => {
      await show(page, realEnd('victory'));
      await expect(page.locator('.leaf-fall')).toHaveAttribute('aria-hidden', 'true');
      expect(await page.locator('.leaf-fall').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
      await page.getByRole('button', { name: 'New run' }).click({ trial: true });
    });
  });
}

// Seeks every leaf animation to the same moment, so the check does not depend on the machine's speed.
for (const [width, height] of [[1280, 600], [1440, 900], [2936, 1646]]) {
  test(`${width}x${height}: victory leaves stay scattered and never scroll the page sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await show(page, realEnd('victory'));
    await expect(page.locator('.leaf-fall i').first()).toBeAttached();
    await expect(page.locator('.run-bar')).toHaveCSS('z-index', '1'); // text in the top bar stays above the leaves
    for (const seconds of [0, 5, 30, 120]) {
      const leaves = await page.locator('.leaf-fall i').evaluateAll((elements, time) => {
        for (const animation of document.getAnimations()) {
          const target = (animation.effect as KeyframeEffect).target;
          if (!target?.closest('.leaf-fall')) continue;
          animation.pause();
          animation.currentTime = time;
        }
        return elements.map(el => { const r = el.getBoundingClientRect(); return { x: (r.left + r.right) / 2 / innerWidth, y: (r.top + r.bottom) / 2 / innerHeight }; });
      }, seconds * 1000);
      const seen = leaves.filter(l => l.y >= 0 && l.y <= 1);
      expect(seen.length, `${seconds}s`).toBeGreaterThanOrEqual(10);
      const mx = seen.reduce((a, l) => a + l.x, 0) / seen.length, my = seen.reduce((a, l) => a + l.y, 0) / seen.length;
      const sum = (f: (l: { x: number; y: number }) => number) => seen.reduce((a, l) => a + f(l), 0);
      const line = Math.abs(sum(l => (l.x - mx) * (l.y - my))) / Math.sqrt(sum(l => (l.x - mx) ** 2) * sum(l => (l.y - my) ** 2));
      expect(line, `${seconds}s: diagonal`).toBeLessThan(0.45);
      const row = Math.max(...seen.map(a => seen.filter(b => b.y >= a.y && b.y - a.y <= 0.05).length));
      expect(row, `${seconds}s: row`).toBeLessThanOrEqual(4);
      await noScroll(page, 32);
      if (shots) await page.screenshot({ path: `captures/leaves/victory-${seconds}s-${width}x${height}.png` });
    }
  });
}

test('reduced motion hides the flourish', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await show(page, realEnd('victory'));
  await expect(page.locator('.leaf-fall')).toBeHidden();
});
