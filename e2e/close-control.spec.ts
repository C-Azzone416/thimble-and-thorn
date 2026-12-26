import { test, expect, type Locator } from '@playwright/test';
import { firstFight, loadRunWithFonts } from './support';

const look = (close: Locator) => close.evaluate(el => {
  const s = getComputedStyle(el), r = el.getBoundingClientRect();
  return {
    color: s.color, background: s.backgroundColor, border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
    radius: s.borderTopLeftRadius, padding: s.padding, font: `${s.fontFamily} ${s.fontSize} ${s.fontWeight}`, cursor: s.cursor,
    width: Math.round(r.width), height: Math.round(r.height),
  };
});

test('Help and unit inspection share one Close control', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await loadRunWithFonts(page, firstFight(21));

  await page.getByRole('button', { name: 'Help' }).first().click();
  const helpClose = page.locator('.help-panel').getByRole('button', { name: 'Close', exact: true });
  await page.mouse.move(0, 0);
  const help = await look(helpClose);
  await helpClose.click();

  await page.locator('.inspect-pin').first().click();
  const panel = page.locator('.card-inspect');
  const inspectClose = panel.getByRole('button', { name: 'Close', exact: true });
  await page.mouse.move(0, 0);
  expect(await look(inspectClose)).toEqual(help);
  await inspectClose.click();
  await expect(panel).toHaveCount(0);
});
