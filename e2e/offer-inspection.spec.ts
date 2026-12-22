import { expect, test, type Locator, type Page } from '@playwright/test';
import { botRun } from '../src/game/bot';
import { KEYWORD_HELP } from '../src/game/keywords';
import { buy, newRun, newWildwoodRun, removeCard, restUpgrade, takeCard, type RunState } from '../src/game/run';

// Capture the original report's boardwalk trader before the bot buys anything.
function boardwalkTrader(): RunState {
  let trader: RunState | undefined;
  botRun(newRun(3), 2000, undefined, (_, after) => {
    if (!trader && after.area === 'The Wildwood' && after.screen.type === 'trader') trader = after;
  }, undefined, 'both', { route: 'random', pouch: 'take' });
  if (!trader) throw new Error('Seed 3 did not reach the Wildwood trader');
  return trader;
}

async function resume(page: Page, run: RunState) {
  await page.goto('/');
  await page.evaluate(value => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(value)), run);
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.stop')).toBeVisible();
}

async function expectSave(page: Page, { hazelnuts, deck, screen, acornPouch }: RunState) {
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('thimble-and-thorn/run')!)))
    .toMatchObject({ hazelnuts, deck, screen, acornPouch });
}

for (const mode of ['pointer', 'keyboard', 'tablet', 'phone'] as const) {
  test.describe(mode, () => {
    const touch = mode === 'tablet' || mode === 'phone';
    test.use({ hasTouch: touch, viewport: { width: 1280, height: 720 } });

    async function activate(control: Locator) {
      if (touch) await control.tap();
      else if (mode === 'keyboard') await control.press('Enter');
      else await control.click();
    }

    async function inspect(card: Locator, name: 'Scurry' | 'Volley') {
      const help = card.getByRole('button', { name, exact: true });
      if (mode === 'keyboard') await help.press('Space');
      await activate(help);
      await expect(help.getByRole('tooltip')).toBeVisible();
      await expect(help.getByRole('tooltip')).toHaveText(name === 'Scurry' ? KEYWORD_HELP.scurry : KEYWORD_HELP.volley);
      await expect(card.locator('.card-action')).toBeEnabled();
      await expect(card.locator('.card-action')).not.toHaveAttribute('aria-pressed');
    }

    test('inspecting keywords leaves stock, deck and money untouched until Buy or Remove', async ({ page }) => {
      const run = boardwalkTrader();
      if (run.screen.type !== 'trader') throw new Error('Expected stock');
      const index = run.screen.stock.findIndex(item => item.kind === 'card' && item.defId === 'fern');
      const tansy = run.deck.findIndex(card => card.defId === 'tansy');
      expect(index).toBeGreaterThanOrEqual(0);
      expect(tansy).toBeGreaterThanOrEqual(0);
      await resume(page, run);
      if (touch) await page.setViewportSize(mode === 'tablet' ? { width: 820, height: 1180 } : { width: 390, height: 844 });

      const cards = page.locator('.offer .card');
      const fern = cards.nth(index);
      await inspect(fern, 'Scurry');
      await expectSave(page, run);
      await activate(fern.getByRole('button', { name: /^Buy Fern · 6 hazelnuts$/ }));
      const bought = buy(run, index);
      await expect(fern.getByRole('button', { name: 'Sold Fern' })).toBeDisabled();
      await expectSave(page, bought);

      await activate(page.getByRole('button', { name: /Remove a card from your deck/ }));
      const removal = page.locator('.offer.deck-grid .card').nth(tansy);
      await inspect(removal, 'Volley');
      if (mode === 'keyboard') {
        await removal.getByRole('button', { name: 'Scurry' }).hover();
        await expect(removal.getByRole('tooltip')).toHaveText(KEYWORD_HELP.scurry);
        await expect(removal.getByRole('button', { name: 'Volley' })).toBeFocused();
        await removal.locator('.card-action').hover();
        await expect(removal.getByRole('tooltip')).toHaveText(KEYWORD_HELP.volley);
      }
      await expectSave(page, bought);
      await activate(removal.getByRole('button', { name: /^Remove Tansy.*8 hazelnuts$/ }));
      await expect(page.getByRole('button', { name: 'Card already removed' })).toBeDisabled();
      await expectSave(page, removeCard(bought, run.deck[tansy].uid));
    });
  });
}

for (const stop of ['reward', 'rest'] as const) {
  test(`a ${stop} preview can be read before committing`, async ({ page }) => {
    const run = newWildwoodRun(21);
    run.path = stop === 'reward' ? ['c0r0'] : ['c0r0', 'c1r0', 'c2r0', 'c3r0'];
    run.fightsWon = stop === 'reward' ? 1 : 2;
    const nodeId = run.path.at(-1)!;
    run.screen = stop === 'reward'
      ? { type: stop, nodeId, choices: ['fern'], hazelnuts: 5 }
      : { type: stop, nodeId };
    await resume(page, run);
    if (stop === 'rest') await page.getByRole('button', { name: 'Improve a card' }).click();
    const card = page.locator('.offer .card').first();
    const help = card.getByRole('button', { name: stop === 'reward' ? 'Scurry' : 'Volley' });
    await help.click();
    await expect(help.getByRole('tooltip')).toHaveText(stop === 'reward' ? KEYWORD_HELP.scurry : KEYWORD_HELP.volley);
    await expectSave(page, run);
    await card.getByRole('button', { name: stop === 'reward' ? 'Take Fern' : 'Improve Tansy+' }).click();
    await expectSave(page, stop === 'reward' ? takeCard(run, 'fern') : restUpgrade(run, run.deck[0].uid));
  });
}
