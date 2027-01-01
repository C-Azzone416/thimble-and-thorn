import { expect, test } from '@playwright/test';
import { chooseNode, newRun, type RunState } from '../src/game/run';
import { loadRunWithFonts, SAVE_KEY } from './support';

function atShop(time: 'day' | 'dawn' | 'dusk' | 'night') {
  const run = newRun(7);
  run.map = [{id:'c0r0',col:0,kind:'trader',time,next:['c1r0']},{id:'c1r0',col:1,kind:'boss',time:'day',encounterId:'glintsHoard',next:[]}];
  run.hazelnuts = 200;
  return chooseNode(run,'c0r0');
}
for (const [width,height] of [[1280,600],[1440,900]]) test.describe(`${width}x${height} approved difficulty step 1`, () => {
  test.use({ viewport:{width,height} });
  test('Given a fresh map, when inspecting before travel, then health, rests and boss time are visible', async ({page}) => {
    await loadRunWithFonts(page,newRun(7));
    await expect(page.locator('.map-health')).toHaveText(/Burdock: 24 \/ 24 health.*Glint: Day/);
    await expect(page.locator('.map-choice-effects')).toBeVisible();
    await page.getByText('Effects at every stop',{exact:true}).click();
    await expect(page.locator('.map-stop-effects')).toContainText('remove one card free');
  });
  for (const time of ['day','dawn','dusk','night'] as const) test(`Given a ${time} shop, when inspecting cards then resuming, then rules fit and prices stay fixed`,async ({page}) => {
    const run = atShop(time);
    await loadRunWithFonts(page,run);
    await expect(page.locator('.stop-time-effect')).toContainText({day:'Ordinary prices',dawn:'half-price removal',dusk:'25% less',night:'25% more'}[time]);
    const before = await page.locator('.stop .card-action').allTextContents();
    // Test painted text ranges rather than relying on textContent through a clipped box.
    const clipped = await page.locator('.stop .card').evaluateAll(cards => cards.flatMap(card => {
      const errors: string[] = [];
      for (const selector of ['.name > span','.text']) {
        const box = card.querySelector(selector); if (!box) continue;
        const b = box.getBoundingClientRect(), walker = document.createTreeWalker(box,NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent?.trim() || n.parentElement?.closest('[role="tooltip"]')) continue;
          const range = document.createRange(); range.selectNodeContents(n);
          for (const r of range.getClientRects()) if (r.left < b.left-2 || r.right > b.right+2 || r.top < b.top-2 || r.bottom > b.bottom+2) errors.push(n.textContent!);
        }
      }
      return errors;
    }));
    expect(clipped).toEqual([]);
    await page.reload();
    await page.getByRole('button',{name:'Continue run',exact:true}).click();
    expect(await page.locator('.stop .card-action').allTextContents()).toEqual(before);
  });
  test('Given a rest, when removing a card free then resuming, then the deck shrinks and paid count stays zero',async ({page}) => {
    const run: RunState = newRun(7), rest = run.map.find(n => n.kind === 'rest')!;
    run.path = [rest.id]; run.screen = {type:'rest',nodeId:rest.id}; run.burdock.health = 17;
    await loadRunWithFonts(page,run);
    await page.getByRole('button',{name:'Remove a card free',exact:true}).click();
    await page.getByRole('button',{name:'Remove Tansy',exact:true}).click();
    await expect(page.locator('.map-screen')).toBeVisible();
    // The map paints before the queued autosave finishes; reload only after the checkpoint is durable.
    await expect.poll(() => page.evaluate(key => {
      const saved = JSON.parse(localStorage.getItem(key)!);
      return { deckSize: saved.deck.length, paidRemovals: saved.paidRemovals };
    }, SAVE_KEY)).toEqual({ deckSize: 9, paidRemovals: 0 });
    await page.reload(); await page.getByRole('button',{name:'Continue run',exact:true}).click();
    await expect(page.locator('.map-screen')).toBeVisible();
  });
});
