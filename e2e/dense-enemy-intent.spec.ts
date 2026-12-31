import { expect, test } from '@playwright/test';
import { createAlly, startFight } from '../src/game/fight';
import { forecastTurn } from '../src/ui/forecast';
import { card, firstFight, loadRunWithFonts } from './support';
import type { Layer } from '../src/game/types';

for (const [width, height] of [[1280, 600], [1280, 720], [1440, 900]]) {
  for (const encounter of ['brambleScreen', 'morelsRing'] as const) {
    for (const target of ['pebble', 'thistledown'] as const) {
    test(`${width}x${height} ${encounter} ${target}: dense enemy intents remain readable`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const run = firstFight(21);
      const fight = startFight({ deck: [], encounterId: encounter, time: 'day', burdockHealth: 24, burdockMax: 24, seed: 21 });
      fight.enemyTurns = encounter === 'morelsRing' ? 2 : 0;
      fight.allies = (['canopy', 'undergrowth', 'undergrowth', 'roots'] as Layer[]).map((layer, i) =>
        createAllyForRow(layer, i, target));
      run.fight = fight;
      const forecast = forecastTurn(fight);
      await loadRunWithFonts(page, run);
      const results = [];
      for (const foe of fight.foes) {
        const token = page.locator(`[data-uid="${foe.uid}"]`);
        const intent = token.locator('.intent');
        const expected = forecast.intents.get(foe.uid)!;
        const geometry = await intent.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const parent = el.closest('.tok')!;
          const own = parent.getBoundingClientRect();
          const other = [...document.querySelectorAll('.tok.foe')].filter(x => x !== parent);
          const overlap = other.some(x => { const r = x.getBoundingClientRect(); return rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top; });
          const css = getComputedStyle(el);
          return { text: el.textContent, title: el.getAttribute('title'), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, ellipsis: css.textOverflow, clippedByToken: rect.left < own.left || rect.right > own.right || rect.top < own.top || rect.bottom > own.bottom, overlap };
        });
        await intent.hover();
        await token.click();
        const info = page.locator('.info-line');
        await expect(info).toContainText(expected.detail);
        await token.click();
        await token.focus();
        await expect(token).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(info).toContainText(expected.detail);
        await expect(info.locator('.foe-intent-detail')).toHaveText(`Next: ${expected.detail}${/[.!?]$/.test(expected.detail) ? '' : '.'}`);
        const detailOnFocusOrSelect = (await info.textContent())?.includes(expected.detail) ?? false;
        const selectedInfo = await info.evaluate(el => {
          const hint = el.querySelector('.foe-hint');
          const range = document.createRange();
          if (hint) range.selectNodeContents(hint);
          const hintRect = hint ? range.getBoundingClientRect() : null;
          const box = el.getBoundingClientRect();
          return { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, overflowY: getComputedStyle(el).overflowY, hintVisible: hintRect ? hintRect.top >= box.top && hintRect.bottom <= box.bottom : null };
        });
        if (foe.defId === 'motherMorel') expect(selectedInfo.hintVisible).toBe(true);
        if (selectedInfo.scrollHeight > selectedInfo.clientHeight) {
          await expect(info).toHaveAttribute('tabindex', '0');
          await expect(info).toHaveAttribute('role', 'region');
          await expect(info).toHaveAttribute('aria-label', 'Selected enemy details');
          for (let i = 0; i < 120 && !(await info.evaluate(el => document.activeElement === el)); i++) {
            await page.keyboard.press('Tab');
          }
          await expect(info).toBeFocused();
          await page.keyboard.press('End');
          await expect.poll(() => info.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        } else {
          await expect(info).not.toHaveAttribute('tabindex', '0');
          await expect(info).not.toHaveAttribute('role', 'region');
        }
        results.push({ foe: foe.defId, uid: foe.uid, ...geometry, expectedDetail: expected.detail, detailOnFocusOrSelect, selectedInfo });
      }
      console.log(`DENSE_INTENT ${width}x${height} ${encounter} ${target} ${JSON.stringify(results)}`);
      for (const result of results) {
        expect(result.title).toBe(result.expectedDetail);
        expect(result.overlap).toBe(false);
        const truncated = result.scrollWidth > result.clientWidth || result.scrollHeight > result.clientHeight || result.clippedByToken;
        if (truncated || result.expectedDetail !== result.text) expect(result.detailOnFocusOrSelect, JSON.stringify(result)).toBe(true);
        expect(['auto', 'scroll']).toContain(result.selectedInfo.overflowY);
      }
    });
    }
  }
}

function createAllyForRow(layer: Layer, index: number, target: 'pebble' | 'thistledown') {
  const ally = createAlly(`ally-${index}`, card(target, `card-${index}`), layer, 0);
  if (target === 'thistledown') {
    ally.gear = card('buttonShield', `gear-${index}`);
    ally.maxHealth += 2;
    ally.health += 2;
  }
  return ally;
}
