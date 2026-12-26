import { expect, test, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';

async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function leaveFan(page: Page) {
  await page.mouse.move(0, 0);
  await page.getByRole('button', { name: 'Begin a run', exact: true }).focus();
}

async function measure(card: Locator) {
  return card.evaluate(root => {
    const text = root.querySelector<HTMLElement>('.text')!;
    const inner = root.querySelector<HTMLElement>('.inner')!;
    const cardBox = root.getBoundingClientRect();
    const style = getComputedStyle(root);
    const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
    const inverse = matrix.inverse();
    const width = parseFloat(style.width), height = parseFloat(style.height);
    // Undo each card's rotation. Range rectangles are axis-aligned; recover their
    // unrotated size before comparing glyphs with the text/inner clipping boxes.
    const a = Math.abs(matrix.a), b = Math.abs(matrix.b), c = Math.abs(matrix.c), d = Math.abs(matrix.d);
    const determinant = a * d - b * c;
    const local = (rect: DOMRect) => {
      const dx = rect.x + rect.width / 2 - (cardBox.x + cardBox.width / 2);
      const dy = rect.y + rect.height / 2 - (cardBox.y + cardBox.height / 2);
      const w = (d * rect.width - c * rect.height) / determinant;
      const h = (a * rect.height - b * rect.width) / determinant;
      const x = inverse.a * dx + inverse.c * dy + width / 2;
      const y = inverse.b * dx + inverse.d * dy + height / 2;
      return { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 };
    };
    const world = (x: number, y: number) => ({
      x: cardBox.x + cardBox.width / 2 + matrix.a * (x - width / 2) + matrix.c * (y - height / 2),
      y: cardBox.y + cardBox.height / 2 + matrix.b * (x - width / 2) + matrix.d * (y - height / 2),
    });
    const textBox = local(text.getBoundingClientRect()), innerBox = local(inner.getBoundingClientRect());
    const stats = [...root.querySelectorAll<HTMLElement>('.stat')].map(el => local(el.getBoundingClientRect()));
    const intersects = (one: ReturnType<typeof local>, two: ReturnType<typeof local>) =>
      Math.min(one.right, two.right) - Math.max(one.left, two.left) > .6 &&
      Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > .6;
    const outside = (one: ReturnType<typeof local>, two: ReturnType<typeof local>) =>
      one.left < two.left - .6 || one.right > two.right + .6 || one.top < two.top - .6 || one.bottom > two.bottom + .6;
    const textStyle = getComputedStyle(text), innerStyle = getComputedStyle(inner);
    const rules = { characters: 0, clipped: 0, behindBadges: 0, offViewport: 0, blocked: {} as Record<string, number>, bottom: 0 };
    const flavor = { ...rules, blocked: {} as Record<string, number> };
    const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      const parent = node.parentElement!;
      if (parent.closest('[role="tooltip"]')) continue;
      const result = parent.closest('i') ? flavor : rules;
      for (let i = 0; i < (node.textContent?.length ?? 0); i++) {
        if (!node.textContent![i].trim()) continue;
        const range = document.createRange();
        range.setStart(node, i); range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect(), glyph = local(box);
        result.characters++;
        result.bottom = Math.max(result.bottom, glyph.bottom);
        if ((textStyle.overflowY !== 'visible' && outside(glyph, textBox)) ||
          (innerStyle.overflowY !== 'visible' && outside(glyph, innerBox))) result.clipped++;
        if (stats.some(stat => intersects(glyph, stat))) result.behindBadges++;
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        if (point.x < 0 || point.x >= innerWidth || point.y < 0 || point.y >= innerHeight) {
          result.offViewport++; continue;
        }
        const hit = document.elementFromPoint(point.x, point.y);
        if (hit?.closest('.text') === text && !hit.closest('[role="tooltip"]')) continue;
        const otherCard = hit?.closest('.card');
        const reason = otherCard && otherCard !== root ? `neighbor:${otherCard.querySelector('.name > span')?.textContent}`
          : hit?.closest('[role="tooltip"]') ? 'tooltip' : hit?.closest('.stats') ? 'badge' : 'clip/other';
        result.blocked[reason] = (result.blocked[reason] ?? 0) + 1;
      }
    }
    const badges = [...root.querySelectorAll<HTMLElement>('.stat, .acorn, .name small')].map(el => {
      const box = local(el.getBoundingClientRect());
      const covered: Record<string, number> = {};
      let offViewport = 0;
      for (const x of [.3, .5, .7]) for (const y of [.3, .5, .7]) {
        const point = world(box.left + (box.right - box.left) * x, box.top + (box.bottom - box.top) * y);
        if (point.x < 0 || point.x >= innerWidth || point.y < 0 || point.y >= innerHeight) { offViewport++; continue; }
        const hit = document.elementFromPoint(point.x, point.y), otherCard = hit?.closest('.card');
        const reason = otherCard && otherCard !== root ? `neighbor:${otherCard.querySelector('.name > span')?.textContent}`
          : hit?.closest('[role="tooltip"]') ? 'tooltip' : hit?.closest('.text') === text ? 'rules/flavor' : null;
        if (reason) covered[reason] = (covered[reason] ?? 0) + 1;
      }
      return { name: el.classList.contains('acorn') ? 'cost' : el.tagName === 'SMALL' ? 'type'
        : el.classList.contains('atk') ? 'attack' : 'health', box, covered, offViewport,
      clipped: innerStyle.overflowY !== 'visible' && outside(box, innerBox) };
    });
    const blocked = Object.values(rules.blocked).reduce((sum, count) => sum + count, 0);
    return { cardWidth: width, cardHeight: height, pageX: scrollX, pageY: scrollY, cardX: cardBox.x, cardY: cardBox.y,
    hovered: root.matches(':hover'), focused: root.matches(':focus-within'), nativeTitle: !!root.getAttribute('title'), text: { clientHeight: text.clientHeight, scrollHeight: text.scrollHeight,
      clientWidth: text.clientWidth, scrollWidth: text.scrollWidth, overflow: textStyle.overflowY, box: textBox },
    rules, flavor, badges, tooltips: [...root.querySelectorAll('[role="tooltip"]')].filter(el => getComputedStyle(el).display !== 'none').length,
    readable: rules.characters > 0 && rules.clipped === 0 && rules.behindBadges === 0 && rules.offViewport === 0 && blocked === 0 &&
      badges.every(badge => !badge.clipped && badge.offViewport === 0 && Object.keys(badge.covered).length === 0) };
  });
}

for (const [width, height] of [[1280, 600], [1280, 720], [1440, 900], [1920, 1080], [960, 540], [640, 360]]) {
  test(`${width}x${height}: sample fan rules have pointer and keyboard full views`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.title-art img')].every(img => img.complete));
    const cards = page.locator('.title-fan .card');
    await expect(cards).toHaveCount(3);
    if (width >= 1280 && height >= 720) {
      await leaveFan(page);
      // Capture all three before the first interaction can change page scrolling
      // or the fractional crop origin of a later element screenshot.
      for (const card of await cards.all()) {
        await card.scrollIntoViewIfNeeded();
        await settle(page);
        const image = await card.screenshot();
        console.log('TITLE_FAN_PRISTINE_REST_IMAGE', JSON.stringify({ width, height,
          name: await card.locator('.name > span').innerText(), sha256: createHash('sha256').update(image).digest('hex') }));
      }
    }
    for (const card of await cards.all()) {
      const name = await card.locator('.name > span').innerText();
      const pointer: Awaited<ReturnType<typeof measure>>[] = [], keyboard: typeof pointer = [];
      const record = async (state: string) => {
        await settle(page);
        const result = await measure(card);
        console.log('TITLE_FAN_MEASURE', JSON.stringify({ width, height, name, state, ...result }));
        return result;
      };
      await leaveFan(page);
      await card.scrollIntoViewIfNeeded();
      await record('rest');
      if (width >= 1280 && height >= 720) {
        const image = await card.screenshot();
        console.log('TITLE_FAN_REST_IMAGE', JSON.stringify({ width, height, name, sha256: createHash('sha256').update(image).digest('hex') }));
        await testInfo.attach(`${name}-rest`, { body: image, contentType: 'image/png' });
      }
      await card.locator('.name').hover();
      await settle(page);
      await card.scrollIntoViewIfNeeded();
      await card.locator('.name').hover();
      pointer.push(await record('card-hover'));
      const keywords = card.locator('.card-keyword');
      let unreachable = 0;
      for (let i = 0; i < await keywords.count(); i++) {
        await leaveFan(page);
        try {
          // Enter through the visible header before moving to a rule. A user can
          // scroll the page while the card is open; never force a hidden target.
          await card.locator('.name').hover();
          await settle(page);
          await card.scrollIntoViewIfNeeded();
          await keywords.nth(i).hover({ timeout: 1500 });
          await expect(keywords.nth(i).getByRole('tooltip')).toBeVisible();
          pointer.push(await record(`keyword-hover:${i}`));
        } catch {
          unreachable++;
          console.log('TITLE_FAN_UNREACHABLE', JSON.stringify({ width, height, name, state: `keyword-hover:${i}` }));
        }
        await leaveFan(page);
        for (let tabs = 0; tabs < 20; tabs++) {
          await page.keyboard.press('Tab');
          if (await keywords.nth(i).evaluate(el => el === document.activeElement)) break;
        }
        await expect(keywords.nth(i)).toBeFocused();
        await card.scrollIntoViewIfNeeded();
        await expect(keywords.nth(i).getByRole('tooltip')).toBeVisible();
        keyboard.push(await record(`keyword-focus:${i}`));
      }
      expect.soft(pointer.some(state => state.readable), `${name}: pointer full rules view`).toBe(true);
      expect.soft(keyboard.some(state => state.readable), `${name}: keyboard full rules view`).toBe(true);
      expect.soft(unreachable, `${name}: all pointer keyword targets reachable`).toBe(0);
      if (!pointer.some(state => state.readable) || !keyboard.some(state => state.readable)) {
        await testInfo.attach(`${name}-focused`, { body: await card.screenshot(), contentType: 'image/png' });
      }
    }
  });
}
