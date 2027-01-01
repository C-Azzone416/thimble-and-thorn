import { test, expect } from '@playwright/test';
import { firstFight, loadRun, loadRunWithFonts, plantRun } from './support';

test('hand stays put, log aligns, and one click ends the turn', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const run = firstFight(21);
  run.fight!.hand = ['tansy', 'sloe', 'pebble'].map((defId, i) => ({ uid: `test-${i}`, defId, upgraded: false }));
  run.fight!.log = ['', ...Array.from({ length: 12 }, (_, i) => `Line ${i}: a longer combat log entry wraps over more than one line.`)];
  await loadRun(page, run);
  await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' });
  await page.evaluate(() => document.fonts.ready);
  const second = page.locator('.hand .card').filter({ hasText: 'Sloe' });
  const before = await second.boundingBox();
  await page.locator('.hand .card').filter({ hasText: 'Tansy' }).click();
  await page.locator('.slot.is-open').first().click();
  const after = await second.boundingBox();
  expect(after).toEqual(before);
  const log = page.locator('.log ol');
  expect(await log.locator('li').allTextContents()).not.toContain('');
  await log.evaluate(el => { el.scrollTop = 40; });
  await expect.poll(async () => log.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return [...el.children].every(child => { if (getComputedStyle(child).visibility === 'hidden') return true; const r = child.getBoundingClientRect(); return r.bottom <= bounds.top + 1 || r.top >= bounds.bottom - 1 || (r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1); });
  })).toBe(true);
  await page.getByRole('button', { name: 'End turn' }).click();
  await expect(page.getByRole('button', { name: 'Fast-forward', exact: true })).toBeVisible();
});

for (const [width, height] of [[1920, 1080], [2560, 1440], [2956, 1644]]) {
  test(`${width}: enemy trait chips have readable, contained text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const run = firstFight(21);
    run.fight!.foes[0].defId = 'glint';
    await plantRun(page, run); await page.getByRole('button', { name: 'Continue run' }).click();
    const chips = page.locator('.foe').filter({ hasText: 'Glint' }).locator('.tok-kw span');
    await expect(chips).toHaveCount(3);
    const gap = await chips.first().evaluate(chip => {
      const name = chip.closest('.foe')!.querySelector('.tok-name')!.getBoundingClientRect();
      return chip.getBoundingClientRect().top - name.bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(2);
    const errors = await chips.evaluateAll(chips => chips.map(chip => {
      const rect = chip.getBoundingClientRect(), token = chip.closest('.tok')!.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(chip);
      const text = range.getBoundingClientRect();
      return { textHeight: text.height, inside: text.top >= rect.top - 1 && text.bottom <= rect.bottom + 1 && rect.top >= token.top && rect.bottom <= token.bottom && rect.right <= token.right };
    }));
    for (const item of errors) { expect(item.inside).toBe(true); expect(item.textHeight).toBeGreaterThanOrEqual(width === 1920 ? 11 : width === 2560 ? 14 : 16); }
  });
}

test('log shows whole wrapped entries with their numbers', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const run = firstFight(21);
  run.fight!.log = Array.from({ length: 10 }, (_, i) => i % 2 ? `Entry ${i}: A long line that wraps across several lines of the canopy.` : `Short entry ${i}.`);
  await plantRun(page, run); await page.getByRole('button', { name: 'Continue run' }).click();
  const log = page.locator('.log ol');
  for (const offset of [0, 25, 60, 110, 200, 10000]) {
    await log.evaluate((el, n) => { el.scrollTop = n; }, offset);
    await expect.poll(async () => log.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return [...el.children].some(child => { const r = child.getBoundingClientRect(); return getComputedStyle(child).visibility !== 'hidden' && r.bottom > bounds.top + 1 && r.top < bounds.bottom - 1 && (r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1); });
    })).toBe(false);
  }
});

for (const [width, height] of [[960, 540], [1280, 600], [1920, 1080]]) {
  test(`${width}x${height}: Log and its event count leave the first line clear`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const count of [0, 12]) {
      const run = firstFight(21);
      run.fight!.log = ['Creeping bindweed. 2 foes stand in the way.', ...Array(count).fill('Bindweed grows.')];
      await loadRunWithFonts(page, run);
      const expand = page.locator('.log-expand');
      if (count) await expect(expand).toContainText(`★${count}`);
      for (const size of [16, 20]) {
        await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
        const first = page.locator('.log li').first();
        await first.evaluate(el => el.scrollIntoView({ block: 'start' }));
        await expect(first).toBeVisible();
        await expect.poll(() => first.evaluate(el => {
          const log = el.closest('.log')!;
          const button = log.querySelector('.log-expand')!.getBoundingClientRect();
          const pane = el.parentElement!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el);
          const line = range.getClientRects()[0];
          const hit = document.elementFromPoint(line.right - 1, (line.top + line.bottom) / 2);
          const apart = button.right <= line.left || button.left >= line.right || button.bottom <= line.top || button.top >= line.bottom;
          return apart && line.top >= pane.top - 1 && line.bottom <= pane.bottom + 1 && el.contains(hit);
        })).toBe(true);
        await expand.click({ trial: true });
      }
    }
  });
}

test('an enlarged combat log entry is readable from its first line to its last', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const run = firstFight(21);
  const message = "Mother Morel's spores hit Sedge for 0. Thick skin: 1 less damage. ".repeat(4).trim();
  run.fight!.log = ['Turn 1.', message, 'Turn 2.'];
  await loadRunWithFonts(page, run);
  await page.addStyleTag({ content: 'html { font-size: 20px }' });
  const entry = page.locator('.log ol').getByText(message, { exact: true });
  await expect.poll(() => entry.evaluate(el => el.clientHeight > el.parentElement!.clientHeight)).toBe(true);
  for (const position of ['start', 'center', 'end'] as const) {
    await entry.evaluate((el, block) => el.scrollIntoView({ block }), position);
    await expect(entry).toBeVisible();
    await expect.poll(() => entry.evaluate((el, position) => {
      const box = el.parentElement!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(el);
      const lines = Array.from(text.getClientRects());
      const line = position === 'start' ? lines[0] : position === 'end' ? lines.at(-1)! : lines[Math.floor(lines.length / 2)];
      const hit = document.elementFromPoint(line.left + line.width / 2, line.top + line.height / 2);
      return line.top >= box.top - 1 && line.bottom <= box.bottom + 1 && el.contains(hit);
    }, position)).toBe(true);
  }
  await page.locator('.log-expand').click();
  await expect(page.getByRole('dialog', { name: 'Combat log' })).toContainText(message);
});

test('title sample keyword shows its help on hover', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const keyword = page.locator('.title-fan .card').filter({ hasText: 'Tansy' }).locator('.card-keyword').filter({ hasText: 'Scurry' });
  // Fonts affect the overlapping fan. Hover an exposed part to raise Tansy first.
  await page.evaluate(() => document.fonts.ready);
  const tansy = page.locator('.title-fan .card').filter({ hasText: 'Tansy' });
  const tooltip = keyword.getByRole('tooltip');
  await tansy.getByText('Tansy', { exact: true }).hover({ timeout: 5000 });
  const point = await keyword.evaluate(element => {
    const rect = element.getClientRects()[0];
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.move(point.x, point.y);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText('Once per turn, may move to a neighbouring row.');
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await keyword.focus();
  await expect(keyword).toBeFocused();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText('Once per turn, may move to a neighbouring row.');
});
