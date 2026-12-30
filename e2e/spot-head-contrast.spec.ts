import { test, expect } from '@playwright/test';
import { firstFight, loadRunWithFonts } from './support';

test('board column labels keep readable contrast', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await loadRunWithFonts(page, firstFight(21));
  const labels = await page.locator('.board-heads .spot-head, .board-heads .side-head').evaluateAll(els => els.map(el => {
    const luminance = (css: string) => css.match(/[\d.]+/g)!.slice(0, 3).map(Number)
      .map(c => c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    // The first painted background behind the label.
    let parent: Element | null = el, background = 'rgba(0, 0, 0, 0)';
    while (parent && background === 'rgba(0, 0, 0, 0)') { background = getComputedStyle(parent).backgroundColor; parent = parent.parentElement; }
    const color = getComputedStyle(el).color;
    const [light, dark] = [luminance(color), luminance(background)].sort((a, b) => b - a);
    return { text: el.textContent, color, background, ratio: (light + 0.05) / (dark + 0.05) };
  }));

  const dim = labels.filter(label => label.text === 'Back' || label.text === 'Middle');
  expect(dim).toHaveLength(4);
  for (const label of dim) expect(label.ratio).toBeGreaterThanOrEqual(4.5);
  expect(labels.filter(label => label.text === 'Front').map(label => label.color)).toEqual(['rgb(224, 168, 78)', 'rgb(224, 168, 78)']);
  expect(labels.filter(label => label.text === 'Your band' || label.text === 'Enemies').map(label => label.color)).toEqual(['rgb(167, 173, 156)', 'rgb(167, 173, 156)']);
});
