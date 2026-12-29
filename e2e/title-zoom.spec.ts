import { expect, test, type Page } from '@playwright/test';
import { newRun } from '../src/game/run';

const saveKey = 'thimble-and-thorn/run';

async function openTitle(page: Page, saved: boolean) {
  await page.goto('/');
  await page.evaluate(({ key, run }) => {
    if (run) localStorage.setItem(key, JSON.stringify(run));
    else localStorage.removeItem(key);
  }, { key: saveKey, run: saved ? newRun(21) : null });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
}

test('640x360: Continue accepts a pointer click with a saved run', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await openTitle(page, true);
  await page.getByRole('button', { name: 'Continue run' }).click({ timeout: 5000 });
  await expect(page.locator('.map-screen')).toBeVisible();
});

for (const [width, height] of [[640, 360], [960, 540], [1280, 600], [1280, 720], [1440, 900], [1536, 864], [1920, 1080], [2560, 1440], [2956, 1644], [3440, 1440]]) {
  test(`${width}x${height}: title button centres receive pointer events`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const saved of [false, true]) {
      await openTitle(page, saved);
      const buttons = page.locator('.title-actions button');
      await expect(buttons).toHaveCount(saved ? 3 : 2);
      for (let i = 0; i < await buttons.count(); i++) {
        const button = buttons.nth(i);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeVisible();
        await expect(button).toBeEnabled();
        await expect(button).toBeInViewport({ ratio: 1 });
        expect(await button.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return hit !== null && (hit === el || el.contains(hit));
        })).toBe(true);
      }
    }
  });
}

test('title keyword help stays open without moving the card content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTitle(page, false);
  const card = page.locator('.title-fan .card').filter({ hasText: 'Tansy' });
  await card.getByText('Tansy', { exact: true }).hover();
  const keyword = card.locator('.card-keyword').filter({ hasText: 'Scurry' });
  const art = card.locator('.art');
  const before = await keyword.evaluate(el => {
    const rect = el.getClientRects()[0];
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  });
  const artBefore = await art.boundingBox();
  expect(artBefore).not.toBeNull();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  const samples = await keyword.evaluate(async el => {
    const art = el.closest('.card')!.querySelector('.art')!;
    const tooltip = el.querySelector('[role="tooltip"]')!;
    const frames = [];
    for (let i = 0; i < 12; i++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const rect = el.getClientRects()[0];
      const artRect = art.getBoundingClientRect();
      frames.push({ x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        artWidth: artRect.width, artHeight: artRect.height,
        visible: getComputedStyle(tooltip).display !== 'none' });
    }
    return frames;
  });
  for (const frame of samples) {
    expect(frame.visible).toBe(true);
    expect(frame.x).toBeCloseTo(before.x, 1);
    expect(frame.y).toBeCloseTo(before.y, 1);
    expect(frame.width).toBeCloseTo(before.width, 1);
    expect(frame.height).toBeCloseTo(before.height, 1);
    expect(frame.artWidth).toBeCloseTo(artBefore!.width, 1);
    expect(frame.artHeight).toBeCloseTo(artBefore!.height, 1);
  }
});

for (const [width, height] of [[640, 360], [960, 540]]) {
  for (const saved of [false, true]) {
    test(`${width}x${height}: title art stays clear of copy (${saved ? 'saved' : 'new'} run)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openTitle(page, saved);
      const copy = page.locator('.title-copy');
      const elements = page.locator('.title-art, .title-fan .card');
      const copyBox = (await copy.boundingBox())!;
      for (const element of await elements.all()) {
        const box = (await element.boundingBox())!;
        expect(box.x + box.width <= copyBox.x || copyBox.x + copyBox.width <= box.x ||
          box.y + box.height <= copyBox.y || copyBox.y + copyBox.height <= box.y).toBe(true);
      }
      for (const selector of ['.title-copy', '.title-art', '.title-rules']) {
        const section = page.locator(selector);
        await section.scrollIntoViewIfNeeded();
        await expect(section).toBeVisible();
        const box = (await section.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    });

    test(`${width}x${height}: title buttons work after crossing the fan (${saved ? 'saved' : 'new'} run)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const names = saved ? ['Continue run', 'Start a new run', 'Feedback'] : ['Begin a run', 'Feedback'];
      for (const name of names) {
        await openTitle(page, saved);
        const button = page.getByRole('button', { name, exact: true });
        const card = page.locator('.title-fan .card').nth(1);
        await card.scrollIntoViewIfNeeded();
        await card.hover();
        await button.scrollIntoViewIfNeeded();
        const box = (await button.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 });
        await button.click({ timeout: 5000 });
      }
    });
  }
}

for (const [width, height] of [[640, 360], [960, 540]]) {
  for (const saved of [false, true]) {
    test(`${width}x${height}: title controls precede art without initial scrolling (${saved ? 'saved' : 'new'} run)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openTitle(page, saved);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await expect.soft(page.locator('.title h1')).toBeInViewport({ ratio: 1 });
      const names = saved ? ['Continue run', 'Start a new run'] : ['Begin a run'];
      for (const name of names) {
        await expect.soft(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
      }
      // Read the rectangles without scrolling any element into view. Below 821px,
      // visual order follows DOM order vertically; the wider layout stays in two columns.
      const sections = await page.locator('.title h1, .title-actions, .title-art, .title-rules').evaluateAll(elements =>
        elements.map(el => {
          const rect = el.getBoundingClientRect();
          return { name: el.className || el.tagName, top: rect.top, bottom: rect.bottom };
        }));
      expect(sections.map(section => section.name)).toEqual(['H1', 'title-actions', 'title-art', 'title-rules']);
      if (width <= 820) {
        for (let i = 1; i < sections.length; i++) {
          expect.soft(sections[i].top, `${sections[i - 1].name} before ${sections[i].name}`).toBeGreaterThanOrEqual(sections[i - 1].bottom);
        }
      } else {
        const copy = (await page.locator('.title-copy').boundingBox())!;
        for (const element of await page.locator('.title-art, .title-fan .card').all()) {
          const art = (await element.boundingBox())!;
          expect(copy.x + copy.width <= art.x || art.x + art.width <= copy.x ||
            copy.y + copy.height <= art.y || art.y + art.height <= copy.y).toBe(true);
        }
      }
      expect(await page.evaluate(() => scrollY)).toBe(0);
      for (const control of await page.locator('.title-actions button, .title-actions input').all()) {
        await page.keyboard.press('Tab');
        await expect(control).toBeFocused();
      }
      await page.keyboard.press('Tab');
      await expect(page.locator('.title-art .card-keyword').first()).toBeFocused();
    });
  }
}

for (const width of [821, 853, 920, 959]) {
  test(`${width}x480: resting sample cards expose all six keyword targets`, async ({ page }) => {
    await page.setViewportSize({ width, height: 480 });
    await openTitle(page, false);
    const fan = page.locator('.title-fan');
    for (const size of [16, 20]) {
      await page.mouse.move(0, 0);
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      await fan.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await expect(fan.locator('.card:is(:hover, :focus-within)')).toHaveCount(0);
      // A keyword clipped by the rules box still has a DOM rectangle. Check
      // that its lettering receives pointer hits before entering the fan.
      const targets = await fan.locator('.card-keyword').evaluateAll(words => words.map(word => {
        const range = document.createRange();
        range.selectNodeContents(word.firstChild!);
        const rect = range.getBoundingClientRect();
        const reachable = [.25, .5, .75].every(y =>
          word.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height * y)));
        return reachable ? range.toString() : null;
      }));
      expect(targets, `${size}px root`).toEqual(['Scurry', 'Volley', 'Dawn-wake', 'Den', 'Dusk-wake', 'Pierce']);
      for (const card of await fan.locator('.card').all()) {
        await card.hover();
        for (const word of await card.locator('.card-keyword').all()) {
          await word.hover();
          await expect(word.getByRole('tooltip')).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  test(`${width}x480: desktop zoom keeps two title columns without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 480 });
    for (const saved of [false, true]) {
      await openTitle(page, saved);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(await page.locator('.title').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' '))).toHaveLength(2);
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      for (const size of [16, 20]) {
        await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
        expect(await overflow()).toBe(0);
        for (const card of await page.locator('.title-fan .card').all()) {
          const keyword = card.locator('.card-keyword').first();
          await keyword.focus();
          await expect(keyword.getByRole('tooltip')).toBeVisible();
          expect(await overflow()).toBe(0);
          for (const item of [card, card.locator('.inner'), keyword.getByRole('tooltip')]) {
            const box = (await item.boundingBox())!;
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
          }
          await keyword.blur();
        }
      }
    }
  });
}
