import { expect, test } from '@playwright/test';
import { enemyDef } from '../src/game/enemies';
import { chooseNode, newRun, nextChoices } from '../src/game/run';
import type { Foe, Layer } from '../src/game/types';

const key = 'thimble-and-thorn/run';
const shots = process.env.WILDWOOD_SHOTS === '1';

function wildwoodBoard() {
  const run = newRun(21);
  const fight = chooseNode(run, nextChoices(run)[0].id);
  const foe = (defId: string, layer: Layer): Foe => {
    const def = enemyDef(defId);
    return { uid: defId, defId, layer, attack: def.attack, health: def.health, maxHealth: def.health, snared: false };
  };
  fight.fight!.foes = [foe('shieldback', 'canopy'), foe('puffcap', 'understory'), foe('stalk', 'floor'), foe('motherMorel', 'roots')];
  fight.fight!.enemyTurns = 1;
  return fight;
}

for (const [width, height] of [[1280, 720], [2956, 1644]]) {
  test(`${width}x${height}: Wildwood traits and intents are readable`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run: wildwoodBoard() });
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await page.evaluate(() => document.fonts.ready);

    for (const name of ['Stalk', 'Mother Morel']) {
      const intent = page.getByRole('button', { name: new RegExp(`^${name},`) }).locator('.intent');
      await expect(intent).toContainText('Never strikes');
      expect(await intent.evaluate(el => {
        const token = el.closest('.tok')!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 && box.top >= token.top && box.bottom <= token.bottom;
      }), `${name} intent fits`).toBe(true);
    }
    await expect(page.getByRole('button', { name: /^Puffcap,/ }).locator('.intent')).toHaveText('Spores: Burdock · 1');
    await expect(page.locator('.threat')).toHaveText('−3 incoming');
    const morel = page.getByRole('button', { name: /^Mother Morel,/ });
    await expect(morel.locator('.intent')).toContainText('Regrows in 2');
    const overlaps = await morel.evaluate(token => {
      const boxes = [...token.querySelectorAll('.tok-name, .tok-kw .kw:not(.is-folded), .tok-stats > span, .intent')].map(el => el.getBoundingClientRect());
      return boxes.some((a, i) => boxes.slice(i + 1).some(b => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top));
    });
    expect(overlaps, 'Morel labels and stats do not overlap').toBe(false);
    if (shots) await page.screenshot({ path: `test-results/screenshots/wildwood-rules/board-${width}x${height}.png` });

    for (const [name, trait] of [['Shieldback', 'braced'], ['Puffcap', 'spores'], ['Mother Morel', 'regrow']]) {
      await page.getByRole('button', { name: `Inspect ${name}` }).click();
      const preview = page.getByRole('region', { name: 'Unit preview' });
      await expect(preview.locator('.inspect-details')).toContainText(trait);
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    const help = page.getByRole('dialog', { name: 'Help' });
    for (const trait of ['Braced', 'Spores', 'Regrow']) await expect(help.getByText(trait, { exact: true })).toBeVisible();
  });
}
