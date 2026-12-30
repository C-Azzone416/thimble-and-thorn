import { expect, test, type Page } from '@playwright/test';
import { chooseNode, newWildwoodRun } from '../src/game/run';
import { SIZES, firstFight, loadRunWithFonts } from './support';

const RULE = 'Drive off every one to win, not just Mother Morel.';
const shots = process.env.WIN_RULE_SHOTS ? 'captures/win-rule' : '';

/** Fully inside the window, unclipped, on one line, and clear of the header above and board below. */
const readable = (page: Page) => page.locator('.win-rule').evaluate(el => {
  const r = el.getBoundingClientRect();
  const heading = el.parentElement!;
  const box = heading.getBoundingClientRect();
  return {
    inside: r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1 &&
      r.left >= 0 && r.right <= innerWidth,
    clipped: heading.scrollWidth > heading.clientWidth + 1 || heading.scrollHeight > heading.clientHeight + 1,
    lines: el.getClientRects().length,
    clear: box.top >= document.querySelector('.fight-head')!.getBoundingClientRect().bottom - 1 &&
      box.bottom <= document.querySelector('.board-rows')!.getBoundingClientRect().top + 1,
  };
});

for (const [width, height] of [...SIZES, [1920, 1080] as const]) {
  test(`${width}x${height}: the Mother Morel fight explains the win rule on the first turn and in playback`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const map = newWildwoodRun(7);
    map.path = ['c0r0', 'c1r0', 'c2r0', 'c3r0', 'c4r0'];
    const run = chooseNode(map, 'c5r0');
    await loadRunWithFonts(page, run);
    const rule = page.locator('.win-rule');
    const good = { inside: true, clipped: false, lines: 1, clear: true };
    await expect(rule).toHaveText(RULE);
    expect(await readable(page)).toEqual(good);
    // It must not make the board heading taller, which would shrink the rows.
    const headsHeight = () => page.locator('.board-heads').evaluate(el => el.getBoundingClientRect().height);
    const withRule = await headsHeight();
    await rule.evaluate(el => { el.style.display = 'none'; });
    expect(await headsHeight()).toBeCloseTo(withRule, 0);
    await rule.evaluate(el => { el.style.display = ''; });
    if (shots) await page.screenshot({ path: `${shots}/turn-1-${width}x${height}.png` });
    // A creature on the board brings in the longer Hedge-keeper line beside the den.
    await page.locator('.hand .card').filter({ hasText: /Fennick|Tansy|Pebble|Sloe|Hob/ }).first().click();
    await page.locator('.slot.is-open').first().click();
    await expect(page.locator('.keeper-help')).toContainText('Once per fight');
    expect(await readable(page)).toEqual(good);
    await page.locator('.end-turn').click();
    await expect(page.getByRole('button', { name: 'Fast-forward' })).toBeVisible();
    await expect(rule).toHaveText(RULE);
    expect(await readable(page)).toEqual(good);
    if (shots) await page.screenshot({ path: `${shots}/playback-${width}x${height}.png` });
  });
}

test('other fights do not show the Mother Morel win rule', async ({ page }) => {
  await loadRunWithFonts(page, firstFight(21));
  await expect(page.locator('.end-turn')).toBeVisible();
  await expect(page.locator('.win-rule')).toHaveCount(0);
});
