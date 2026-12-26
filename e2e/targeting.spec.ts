import { test, expect, type Page } from '@playwright/test';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

const key = 'thimble-and-thorn/run';
const SIZES = [[1280, 720], [2956, 1644]] as const;

async function start(page: Page, width: number, height: number, foe = 'bindweed') {
  await page.setViewportSize({ width, height });
  const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
  run.fight!.hand = ['tansy', 'pinLance', 'thrownAcorn'].map((defId, i) => ({ uid: `test-${i}`, defId, upgraded: false }));
  run.fight!.acorns = 3;
  run.fight!.foes[0].defId = foe;
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

for (const [width, height] of SIZES) {
  test(`${width}x${height}: selected card is lifted and targets are highlighted; wrong clicks give feedback`, async ({ page }) => {
    await start(page, width, height);
    await page.locator('.hand .card').filter({ hasText: 'Tansy' }).click();
    await page.locator('.slot.is-open').first().click();
    // Trick: enemies highlighted, the creature is not.
    const acorn = page.locator('.hand .card').filter({ hasText: 'Thrown Acorn' });
    await page.mouse.move(0, 0);
    const rest = await acorn.boundingBox();
    await acorn.click();
    await page.mouse.move(0, 0);
    await expect(acorn).toHaveClass(/is-selected/);
    await expect.poll(async () => (await acorn.boundingBox())?.y ?? Infinity).toBeLessThan(rest!.y - 1);
    const lifted = await acorn.boundingBox();
    expect(lifted!.y).toBeLessThan(rest!.y - 1);
    await expect(page.locator('.tok.foe.is-target').first()).toBeVisible();
    await expect(page.locator('.tok.ally.is-target')).toHaveCount(0);
    if (process.env.TARGET_SHOTS) await page.screenshot({ path: `captures/targeting/trick-targets-${width}x${height}.png` });
    await page.locator('.tok.ally').first().click();
    await page.mouse.move(5, 5);
    await expect(page.locator('.tok.ally.is-rejected')).toHaveCount(1);
    await expect(page.locator('.info-line')).toContainText('needs an enemy');
    if (process.env.TARGET_SHOTS) await page.screenshot({ path: `captures/targeting/invalid-click-${width}x${height}.png` });
    await expect(page.locator('.tok.is-rejected')).toHaveCount(0, { timeout: 3000 });
    // Gear: creatures highlighted, enemies are not.
    await page.locator('.hand .card').filter({ hasText: 'Pin Lance' }).click();
    await expect(page.locator('.tok.ally.is-target')).toHaveCount(1);
    await expect(page.locator('.tok.foe.is-target')).toHaveCount(0);
    await page.locator('.tok.foe').first().click();
    await expect(page.locator('.tok.foe.is-rejected')).toHaveCount(1);
    await expect(page.locator('.info-line')).toContainText('needs one of your creatures');
    // The card stays selected so the player can pick a valid target.
    await expect(page.locator('.hand .card.is-selected')).toHaveCount(1);
  });

  for (const [foe, name, hint] of [['motherMorel', 'Mother Morel', 'Hit her past the Stalk: Volley, Pierce or tricks'], ['shieldback', 'Shieldback', 'Braced: big hits and Pierce work best']] as const) {
    test(`${width}x${height}: ${name} hint in the info line and inspect`, async ({ page }) => {
      await start(page, width, height, foe);
      await page.locator('.tok.foe').first().click();
      await expect(page.locator('.info-line')).toContainText(hint);
      await page.locator('.tok.foe').first().hover();
      await expect(page.locator('.card-inspect')).toContainText(hint);
      if (process.env.TARGET_SHOTS) await page.screenshot({ path: `captures/targeting/hint-${foe}-${width}x${height}.png` });
    });
  }
}
