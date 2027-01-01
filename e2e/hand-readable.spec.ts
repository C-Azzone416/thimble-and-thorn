import { expect, test, type Locator } from '@playwright/test';
import { CARDS, effectiveDef } from '../src/game/cards';
import { newRun, type RunState } from '../src/game/run';
import { card, firstFight, loadRunWithFonts } from './support';

// Measure actual painted content, including every line of rules. A tooltip's
// hidden help text does not form part of the printed rules.
async function clippedRules(cards: Locator) {
  return cards.evaluateAll(cards => cards.flatMap(card => {
    const text = card.querySelector('.text')!;
    const bounds = text.getBoundingClientRect(), inner = card.querySelector('.inner')!.getBoundingClientRect();
    const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    const errors: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim() || node.parentElement!.closest('[role="tooltip"]')) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.top < bounds.top - 2 || r.bottom > bounds.bottom + 2 ||
            r.left < inner.left - 1 || r.right > inner.right + 1 || r.top < inner.top - 2 || r.bottom > inner.bottom + 2) errors.push(node.textContent!);
      }
    }
    return errors.length ? [card.querySelector('.name > span')!.textContent!] : [];
  }));
}

async function wholePictures(cards: Locator) {
  expect(await cards.locator('.art img').evaluateAll(images => images.flatMap(image => {
    const img = image as HTMLImageElement, frame = img.parentElement!;
    const r = frame.getBoundingClientRect(), style = getComputedStyle(img);
    // Contain fits both axes of the natural picture inside its rectangular frame;
    // unlike cover and the former arched mask, it keeps ears, feet and held items.
    return !img.complete || !img.naturalWidth || r.width < 30 || r.height < 20 || style.objectFit !== 'contain' ||
      parseFloat(getComputedStyle(frame).borderTopLeftRadius) > 4 ? [img.dataset.art] : [];
  }))).toEqual([]);
}

for (const [width, height] of [[1280,600],[1440,900]]) for (const upgraded of [false, true]) test(`${width}x${height}: ${upgraded ? 'seasoned' : 'ordinary'} hand pictures and complete rules are readable`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height });
  const all = Object.values(CARDS);
  const expanded: string[] = [];
  for (let from = 0; from < all.length; from += 5) {
    const defs = all.slice(from, from + 5);
    await test.step(`Given a five-card hand starting with ${defs[0].name}`, async () => {
      const run = firstFight(7);
      run.fight!.hand = defs.map((def, i) => ({ ...card(def.id, `read-${i}`), upgraded }));
      run.acornPouch = true;
      run.fight!.maxAcorns = 4;
      run.fight!.acorns = 4;
      await loadRunWithFonts(page, run);
    });
    const hand = page.locator('.hand .card');
    await test.step('When the compact hand is displayed, then every whole picture and the turn button fit', async () => {
      await expect(hand).toHaveCount(defs.length);
      await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.hand .art img')].every(img => img.complete));
      await wholePictures(hand);
      for (const item of await hand.all()) await expect(item).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: 'End turn', exact: true })).toBeInViewport({ ratio: 1 });
      expanded.push(...await clippedRules(hand));
    });
    for (let i = 0; i < defs.length; i++) await test.step(`When ${defs[i].name} is hovered or focused, then all its rules and picture show without moving the hand`, async () => {
      const item = hand.nth(i), preview = page.locator('.hand-card-preview');
      const before = await hand.evaluateAll(cards => cards.map(card => { const el = card as HTMLElement; return [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]; }));
      const expected = effectiveDef({ ...card(defs[i].id, 'expected'), upgraded }).text;
      for (const method of ['hover', 'focus'] as const) {
        if (method === 'hover') await item.hover();
        else { await page.mouse.move(0, 0); await item.focus(); }
        await expect(preview).toBeVisible();
        await expect(preview).toBeInViewport({ ratio: 1 });
        expect(await preview.locator('.text').evaluate(text => {
          const copy = text.cloneNode(true) as HTMLElement;
          copy.querySelectorAll('[role="tooltip"], i').forEach(el => el.remove());
          return copy.textContent;
        })).toBe(expected);
        expect(await clippedRules(preview.locator('.card'))).toEqual([]);
        await wholePictures(preview.locator('.card'));
        expect(await hand.evaluateAll(cards => cards.map(card => { const el = card as HTMLElement; return [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]; }))).toEqual(before);
        await page.keyboard.press('Escape');
        await expect(preview).toHaveCount(0);
      }
    });
  }
  testInfo.annotations.push({ type: 'Full-card preview needed', description: [...new Set(expanded)].join(', ') || 'None' });
});

for (const [width, height] of [[1280,600],[1440,900]]) for (const screen of ['trader', 'reward'] as const) test(`${width}x${height}: ${screen} cards keep whole creatures and rules`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  // Given creatures with long tails, ears, feet and held objects in a short window.
  const choices = ['wick', 'rowan', 'delve'];
  const run: RunState = newRun(7);
  run.screen = screen === 'reward'
    ? { type: 'reward', nodeId: 'c0r0', choices, hazelnuts: 6 }
    : { type: 'trader', nodeId: 'c0r0', stock: choices.map(defId => ({ kind: 'card', defId, price: 3, sold: false })), removed: false };
  // When the trader or reward screen opens.
  await loadRunWithFonts(page, run);
  const cards = page.locator('.offer .card');
  await expect(cards).toHaveCount(3);
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.offer .art img')].every(img => img.complete));
  // Then the whole painting and every line of rules fit; all actions remain reachable.
  await wholePictures(cards);
  expect(await clippedRules(cards)).toEqual([]);
  for (const action of await cards.locator('.card-action').all()) await expect(action).toBeInViewport({ ratio: 1 });
});
