import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices, type RunState } from '../src/game/run';
import { createAlly } from '../src/game/fight';
import type { Layer } from '../src/game/types';

// Playtest gate (#67): whole hand cards, Help above previews, boss chips clear of stats.
const key = 'thimble-and-thorn/run';
const shots = process.env.GATE_SCREENSHOT_DIR;

function glintBoard(): RunState {
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  const fight = run.fight!;
  const card = (defId: string, uid: string) => ({ uid, defId, upgraded: false });
  // The longest creature text (Delve), a gear badge, a two-line name and tricks.
  fight.hand = ['delve', 'thimbleHelm', 'hush', 'rallyCall', 'thrownAcorn'].map((id, i) => card(id, `hand-${i}`));
  const placements: [string, Layer, number][] = [['tansy', 'canopy', 0], ['sloe', 'understory', 1], ['pebble', 'roots', 0]];
  fight.allies = placements.map(([id, layer, slot], i) => createAlly(`ally-${i}`, card(id, `card-${i}`), layer, slot));
  fight.foes = [
    { uid: 'glint', defId: 'glint', layer: 'canopy', attack: 3, health: 21, maxHealth: 21, snared: false },
    { uid: 'weed', defId: 'bindweed', layer: 'understory', attack: 2, health: 6, maxHealth: 6, snared: false },
    { uid: 'rat', defId: 'barnRat', layer: 'floor', attack: 3, health: 3, maxHealth: 3, snared: false },
  ];
  return run;
}

async function load(page: Page, run: RunState) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

const artFloor: Record<string, number> = { '1920x1080': 60, '2956x1644': 80 };

for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  const size = `${width}x${height}`;
  test(`${size}: hand cards are whole and boss chips clear the stats`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, glintBoard());
    await expect(page.locator('.hand .card')).toHaveCount(5);
    if (shots && (size === '1280x720' || size === '2956x1644')) await page.screenshot({ path: `${shots}/board-${size}.png` });
    const cards = await page.locator('.hand .card').evaluateAll(cards => cards.map(card => {
      const box = (el: Element | null) => { const r = el!.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, height: r.height }; };
      const inner = card.querySelector('.inner') as HTMLElement;
      const outer = box(card), area = box(inner);
      const parts = ['.acorn', '.name', '.art', '.text', '.stats'].flatMap(s => card.querySelector(s) ? [[s, box(card.querySelector(s))] as const] : []);
      return {
        name: card.querySelector('.name span')!.textContent,
        inViewport: outer.left >= 0 && outer.top >= 0 && outer.right <= innerWidth && outer.bottom <= innerHeight,
        overflow: inner.scrollHeight - inner.clientHeight,
        outside: parts.filter(([, r]) => r.height <= 0 || r.left < area.left - 1 || r.right > area.right + 1 || r.top < area.top - 1 || r.bottom > area.bottom + 1).map(([s]) => s),
        art: parts.find(([s]) => s === '.art')![1].height,
      };
    }));
    for (const card of cards) {
      expect(card.inViewport, `${card.name} inside the viewport`).toBe(true);
      expect(card.overflow, `${card.name} content overflow`).toBeLessThanOrEqual(1);
      expect(card.outside, `${card.name} parts clipped`).toEqual([]);
      expect(card.art, `${card.name} art`).toBeGreaterThanOrEqual(artFloor[size] ?? 12);
    }
    if (height >= 720) {
      const cut = await page.locator('.hand .card .text').evaluateAll(texts => texts.filter(t => (t as HTMLElement).scrollWidth > (t as HTMLElement).clientWidth + 1 || getComputedStyle(t).whiteSpace === 'nowrap').map(t => t.textContent));
      expect(cut, 'hand text shown in full').toEqual([]);
    }
    const glint = page.locator('.tok.foe.boss');
    const hits = await glint.evaluate(token => {
      const stats = [...token.querySelectorAll('.tok-stats .atk, .tok-stats .hp')].map(el => el.getBoundingClientRect());
      const chips = [...token.querySelectorAll('.tok-kw span')].filter(el => getComputedStyle(el).display !== 'none').map(el => el.getBoundingClientRect());
      const more = token.querySelector('.tok-kw')!;
      if (getComputedStyle(more, '::after').display !== 'none') chips.push(more.getBoundingClientRect());
      return { chips: chips.length, hits: chips.filter(c => stats.some(s => c.left < s.right && c.right > s.left && c.top < s.bottom && c.bottom > s.top)).length };
    });
    expect(hits.chips).toBeGreaterThan(0);
    expect(hits.hits, 'chips covering attack or health').toBe(0);
    // A foe without traits (Barn rat) shows no count chip and no empty pill.
    const rat = await page.locator('.tok.foe').filter({ hasText: 'Barn rat' }).locator('.tok-kw').evaluate(kw => ({
      more: kw.getAttribute('data-more'),
      after: getComputedStyle(kw, '::after').content,
      pills: [...kw.querySelectorAll('span')].filter(el => getComputedStyle(el).display !== 'none').length,
    }));
    expect(rat.more).toBeNull();
    expect(['none', 'normal']).toContain(rat.after);
    expect(rat.pills).toBe(0);
  });
}

for (const [width, height] of [[1280, 720], [2956, 1644]]) {
  test(`${width}x${height}: opening Help clears hover and pinned previews`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, glintBoard());
    await page.getByRole('button', { name: /^Pebble,/ }).hover();
    const preview = page.getByRole('region', { name: 'Unit preview' });
    await expect(preview).toBeVisible();
    // Click without moving the pointer, so mouseleave cannot hide the preview first.
    await page.getByRole('button', { name: 'Help', exact: true }).evaluate(button => (button as HTMLButtonElement).click());
    await expect(page.getByRole('dialog', { name: 'Help' })).toBeVisible();
    await expect(preview).toHaveCount(0);
    expect(await page.locator('.card-inspect').count()).toBe(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Help' })).toBeHidden();
    // A pinned preview ignores mouseleave, so only opening Help can clear it.
    await page.getByRole('button', { name: 'Inspect Pebble' }).click();
    await expect(preview).toBeVisible();
    await page.getByRole('button', { name: 'Help', exact: true }).evaluate(button => (button as HTMLButtonElement).click());
    await expect(page.getByRole('dialog', { name: 'Help' })).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/help-${width}x${height}.png` });
    await expect(preview).toHaveCount(0);
    if (width === 2956) {
      const panel = (await page.getByRole('dialog', { name: 'Help' }).boundingBox())!;
      expect(panel.width, 'Help scales with the UI').toBeGreaterThan(1500);
    }
  });
}
