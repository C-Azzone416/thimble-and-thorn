import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseNode, newRun, newWildwoodRun, nextChoices, type RunState } from '../src/game/run';

const saveKey = 'thimble-and-thorn/run';
const saved = (page: Page) => page.evaluate(key => localStorage.getItem(key), saveKey);

function opening() {
  const run = newRun(4);
  const battle = chooseNode(run, nextChoices(run)[0].id);
  // Put the four relevant starter cards in hand without duplicating any cards.
  const fight = battle.fight!;
  const pool = fight.hand.concat(fight.drawPile);
  const ids = ['tansy', 'thrownAcorn', 'pinLance', 'thimbleHelm'];
  fight.hand = ids.map(id => pool.find(card => card.defId === id)!);
  fight.drawPile = pool.filter(card => !ids.includes(card.defId));
  return battle;
}

async function resume(page: Page, height: number, run: RunState, width = 1280) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key: saveKey, run });
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function clickCentre(page: Page, control: Locator) {
  const box = (await control.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

for (const height of [600, 720]) {
  for (const [name, trigger] of [['Your deck', /^Deck /], ['Combat log', /^Log.*: expand$/], ['Help', /^Help$/]] as const) {
    test(`${height}px: ${name} contains focus and shields the board and playback`, async ({ page }) => {
      const now = new Date('2026-12-12T12:00:00Z');
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now);
      await resume(page, height, opening());
      const opener = page.getByRole('button', { name: trigger });
      const dialog = page.getByRole('dialog', { name });
      const close = dialog.getByRole('button', { name: 'Close' });
      const end = page.locator('.end-turn');
      const before = await saved(page);
      await opener.click();
      await expect(close).toBeFocused();
      for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();

      for (const behind of [end, page.locator('.hand .card').first(), page.getByRole('button', { name: 'Menu', exact: true })]) {
        await opener.click();
        await clickCentre(page, behind);
        // Deck can dismiss on the scrim. Help and an expanded log stay up until dismissed.
        if (name !== 'Your deck') await expect(dialog).toBeVisible();
        if (await dialog.isVisible()) await page.keyboard.press('Escape');
        await expect(opener).toBeFocused();
        await expect(page.locator('.turn')).toHaveText('Turn 1');
        await expect(page.locator('.turn-phase')).toHaveText('Your turn');
        await expect(page.locator('.hand .is-selected')).toHaveCount(0);
        expect(await saved(page)).toBe(before);
      }

      // Freeze natural playback so a shortcut cannot be mistaken for elapsed time.
      await end.click();
      const skip = page.locator('.fast-forward');
      for (const key of ['Space', 'Escape']) {
        await opener.press('Space');
        await expect(close).toBeFocused();
        await page.keyboard.press(key);
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
        await expect(skip).toBeVisible();
        await expect(end).toBeDisabled();
      }
      await opener.click();
      await clickCentre(page, skip);
      if (await dialog.isVisible()) await page.keyboard.press('Escape');
      await expect(skip).toBeVisible();
      await skip.click();
      await expect(end).toBeEnabled();
      await expect(page.locator('.turn')).toHaveText('Turn 2');
    });
  }

  test(`${height}px: Deck shields a trader purchase`, async ({ page }) => {
    const run = newWildwoodRun(3);
    run.path = ['c0r0', 'c1r0'];
    run.fightsWon = 2;
    run.hazelnuts = 58;
    await resume(page, height, chooseNode(run, 'c2r0'));
    const before = await saved(page);
    const opener = page.getByRole('button', { name: /^Deck / });
    const item = page.locator('.offer .card').first();
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Your deck' });
    await expect(dialog).toBeVisible();
    await clickCentre(page, item);
    if (await dialog.isVisible()) await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    expect(await saved(page)).toBe(before);
  });
}

test('keyboard targeting announces every destination, enemy intent and gear eligibility', async ({ page }) => {
  await resume(page, 720, opening());
  const board = page.getByRole('group', { name: 'Fight board' });
  const token = (name: RegExp | string) => board.getByRole('button', { name });
  const select = (text: string) => page.locator('.hand .card').filter({ hasText: text }).press('Enter');
  await select('Tansy');
  for (const layer of ['Canopy', 'Understory', 'Forest floor', 'Roots']) {
    for (const position of ['front', 'middle', 'back']) {
      await expect(token(`${layer}, ${position}, valid target`)).toHaveCount(1);
    }
  }
  await expect(token(/^Bindweed, .*invalid target.*Strikes Burdock · 2/)).toHaveCount(2);
  await token('Forest floor, front, valid target').press('Enter');
  const tansy = token(/^Tansy, Forest floor, front/);
  await expect(tansy).toBeVisible();
  await select('Thrown Acorn');
  await expect(token(/^Bindweed, Understory, front, valid target.*Strikes Burdock · 2/)).toHaveCount(1);
  await expect(token(/^Bindweed, Forest floor, front, valid target.*Strikes Tansy · 2/)).toHaveCount(1);
  await expect(token('Inspect Bindweed, Forest floor, front')).toHaveCount(1);
  await expect(tansy).toHaveAccessibleName(/invalid target/);
  await select('Pin Lance');
  await expect(tansy).toHaveAccessibleName(/, valid target/);
  await tansy.press('Enter');
  await select('Thimble Helm');
  await expect(tansy).toHaveAccessibleName(/invalid target.*carrying Pin Lance/);
  await tansy.press('Enter');
  await expect(page.locator('.info-line')).toContainText('already carries gear');
  await expect(page.locator('.hand .card.is-selected')).toContainText('Thimble Helm');
});

for (const [width, height] of [[1920, 1080], [2560, 1440]]) {
  test(`${width}×${height}: Deck and a long log fit when opened from a scaled fight`, async ({ page }) => {
    const run = opening();
    run.fight!.log = Array.from({ length: 40 }, (_, i) => `Tansy strikes Bindweed for ${i + 1}.`);
    await resume(page, height, run, width);

    const opener = page.getByRole('button', { name: /^Deck / });
    await opener.click();
    const deck = page.getByRole('dialog', { name: 'Your deck' });
    const close = deck.getByRole('button', { name: 'Close' });
    await expect(close).toBeFocused();
    await expect(close).toBeInViewport({ ratio: 0.99 });
    await expect(deck.getByRole('heading')).toBeInViewport({ ratio: 0.99 });
    await expect(deck.locator('.card')).toHaveCount(run.deck.length);
    const fits = () => deck.evaluate(panel =>
      panel.scrollLeft === 0 && panel.scrollWidth <= panel.clientWidth + 1 &&
      [...panel.querySelectorAll('.overlay-head, .card')].every(el => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.left >= -1 && box.right <= window.innerWidth + 1;
      }));
    expect(await fits()).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(deck.locator('.card-keyword').last()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    expect(await fits()).toBe(true);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();

    const expand = page.getByRole('button', { name: /^Log.*: expand$/ });
    await expand.click();
    const log = page.getByRole('dialog', { name: 'Combat log' });
    await expect(log).toBeInViewport({ ratio: 0.99 });
    const body = log.locator('.log-full-body');
    await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(body.locator('li').last()).toBeInViewport({ ratio: 0.99 });
    await expect(log.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press('Escape');
    await expect(expand).toBeFocused();
  });
}
