import { test, expect } from '@playwright/test';
import { newRun } from '../src/game/run';
test('deck and improvement cards keep their labels and rules visible', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  const rest = {...newRun(21),screen:{type:'rest' as const,nodeId:'c2r0'}};
  const cases = [['deck',rest],['improve',rest]] as const;
  for (const [name, run] of cases) {
    await page.goto('/'); await page.evaluate(run => localStorage.setItem('thimble-and-thorn/run',JSON.stringify(run)),run); await page.reload(); await page.getByRole('button',{name:'Continue run'}).click();
    if (name === 'deck') await page.getByRole('button',{name:/Deck/}).click();
    if (name === 'improve') await page.getByRole('button',{name:'Improve a card'}).click();
    if (name === 'deck' || name === 'improve') {
      const errors = await page.locator('.deck-grid .card').evaluateAll(cards => cards.flatMap(card => {
        const inner = card.querySelector('.inner')!.getBoundingClientRect();
        const text = card.querySelector('.text')!.getBoundingClientRect();
        const stats = card.querySelector('.stats')?.getBoundingClientRect();
        const overlap = stats && text.bottom > stats.top + 1;
        return [...(overlap ? [card.textContent] : []), ...[...card.querySelectorAll('.name small,.text,.stats')].flatMap(el => {
          const r = el.getBoundingClientRect(); const e = el as HTMLElement;
          return r.left < inner.left - 1 || r.right > inner.right + 1 || r.bottom > inner.bottom + 1 || e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 ? [card.textContent] : [];
        })];
      }));
      expect(errors).toEqual([]);
    }
  }
});
