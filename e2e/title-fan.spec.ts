import { expect, test, type Locator, type Page } from '@playwright/test';
import { KEYWORD_HELP, WAKE_HELP } from '../src/game/keywords';

const sizes = [[1280, 600], [1280, 720], [1440, 900], [1920, 1080], [960, 540], [640, 360]];
// With transitions disabled, the hover regression flipped on consecutive frames.
const hoverFrames = 12;

async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function leaveFan(page: Page) {
  await page.mouse.move(0, 0);
  await page.getByRole('button', { name: 'Begin a run', exact: true }).focus();
}

async function centreInner(page: Page, card: Locator) {
  await card.locator('.inner').evaluate(el => {
    const box = el.getBoundingClientRect();
    scrollBy(0, (box.top + box.bottom - innerHeight) / 2);
  });
  await settle(page);
}

async function enterCard(page: Page, card: Locator) {
  // The slot stays still; its header moves when the inner opens. Enter through
  // the slot, then follow it after scrolling rather than chasing the header.
  await card.hover();
  await settle(page);
  await centreInner(page, card);
  await card.hover();
  await settle(page);
}

async function expectViewportBox(page: Page, target: Locator, name: string) {
  const box = (await target.boundingBox())!;
  expect(box, name).not.toBeNull();
  const viewport = page.viewportSize()!;
  // IntersectionObserver can return 0.999999 for a rotated, fully visible box.
  // Check every actual edge instead, tolerating only numerical round-off.
  expect.soft(box.x, `${name}: left`).toBeGreaterThanOrEqual(-.01);
  expect.soft(box.y, `${name}: top`).toBeGreaterThanOrEqual(-.01);
  expect.soft(box.x + box.width, `${name}: right`).toBeLessThanOrEqual(viewport.width + .01);
  expect.soft(box.y + box.height, `${name}: bottom`).toBeLessThanOrEqual(viewport.height + .01);
  return box;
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
    return { rules, flavor, badges,
      readable: rules.characters > 0 && rules.clipped === 0 && rules.behindBadges === 0 && rules.offViewport === 0 && blocked === 0 &&
        badges.length > 0 && badges.every(badge => !badge.clipped && badge.offViewport === 0 && Object.keys(badge.covered).length === 0) };
  });
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: sample fan rules have pointer and keyboard full views`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.title-art img')].every(img => img.complete));
    const cards = page.locator('.title-fan .card');
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) {
      const name = await card.locator('.name > span').innerText();
      const pointer: Awaited<ReturnType<typeof measure>>[] = [], keyboard: typeof pointer = [];
      const record = async () => { await settle(page); return measure(card); };
      await leaveFan(page);
      await card.scrollIntoViewIfNeeded();
      await enterCard(page, card);
      pointer.push(await record());
      const keywords = card.locator('.card-keyword');
      for (const [i, keyword] of (await keywords.all()).entries()) {
        await leaveFan(page);
        await enterCard(page, card);
        const before = (await keyword.boundingBox())!;
        await keyword.hover({ timeout: 1500 });
        await expect(keyword.getByRole('tooltip')).toBeVisible();
        const stable = await keyword.evaluate(async (el, { before, frames }) => {
          const help = el.querySelector('[role="tooltip"]')!;
          for (let frame = 0; frame < frames; frame++) {
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const box = el.getBoundingClientRect();
            if (!el.matches(':hover') || !help.getClientRects().length ||
                Math.abs(box.x - before.x) > .01 || Math.abs(box.y - before.y) > .01) return false;
          }
          return true;
        }, { before, frames: hoverFrames });
        expect.soft(stable, `${name}: keyword ${i} stays under the pointer with help open`).toBe(true);
        pointer.push(await record());
        await leaveFan(page);
        for (let tabs = 0; tabs < 20; tabs++) {
          await page.keyboard.press('Tab');
          if (await keyword.evaluate(el => el === document.activeElement)) break;
        }
        await expect(keyword).toBeFocused();
        await centreInner(page, card);
        await expect(keyword.getByRole('tooltip')).toBeVisible();
        keyboard.push(await record());
      }
      expect.soft(pointer.filter(state => !state.readable), `${name}: pointer full rules view`).toEqual([]);
      expect(keyboard.length).toBeGreaterThan(0);
      expect.soft(keyboard.filter(state => !state.readable), `${name}: keyboard full rules view`).toEqual([]);
    }
  });
}

async function freshTitle(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('thimble-and-thorn/run'));
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.title-art img')].every(img => img.complete));
}

async function flow(page: Page) {
  return page.evaluate(() => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
    };
    return {
      slots: [...document.querySelectorAll('.title-fan .card')].map(rect),
      inners: [...document.querySelectorAll('.title-fan .card .inner')].map(rect),
      controls: [...document.querySelectorAll('.title-actions button, .title-actions input')].map(rect),
    };
  });
}

function flowDelta(before: Awaited<ReturnType<typeof flow>>, after: Awaited<ReturnType<typeof flow>>, active: number) {
  const pairs = [...before.slots.map((r, i) => [r, after.slots[i]]),
    ...before.controls.map((r, i) => [r, after.controls[i]]),
    ...before.inners.flatMap((r, i) => i === active ? [] : [[r, after.inners[i]]])];
  return Math.max(...pairs.flatMap(([a, b]) => [Math.abs(a.x - b.x), Math.abs(a.y - b.y),
    Math.abs(a.width - b.width), Math.abs(a.height - b.height)]));
}

async function controlsCovered(page: Page) {
  return page.evaluate(() => {
    const controls = [...document.querySelectorAll('.title-actions button')].map(el => el.getBoundingClientRect());
    const overlays = [...document.querySelectorAll('.title-fan .card')]
      .filter(el => el.matches(':hover, :focus-within')).map(el => el.querySelector('.inner')!.getBoundingClientRect());
    return controls.filter(button => overlays.some(card =>
      Math.min(button.right, card.right) - Math.max(button.left, card.left) > .5 &&
      Math.min(button.bottom, card.bottom) - Math.max(button.top, card.top) > .5)).length;
  });
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: fan inspection keeps slots and controls still and starts on one click`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    for (let index = 0; index < 3; index++) for (const fraction of [.2, .5, .8]) {
      await freshTitle(page);
      const card = page.locator('.title-fan .card').nth(index);
      const name = await card.locator('.name > span').innerText();
      await card.scrollIntoViewIfNeeded();
      const before = await flow(page);
      await enterCard(page, card);
      const hoverDelta = flowDelta(before, await flow(page), index);
      expect.soft(hoverDelta, `${name}: hover leaves slots, neighbours and controls unchanged`).toBeLessThan(.01);
      const inner = card.locator('.inner');
      const keyword = card.locator('.card-keyword').last();
      await keyword.click();
      await expect(keyword).toBeFocused();
      await centreInner(page, card);
      const overlay = await expectViewportBox(page, inner, `${name}: complete overlay in viewport`);
      const focusDelta = flowDelta(before, await flow(page), index);
      expect.soft(focusDelta, `${name}: focus leaves slots, neighbours and controls unchanged`).toBeLessThan(.01);
      expect.soft(await controlsCovered(page), `${name}: overlay leaves run controls clear`).toBe(0);
      const pointerBox = (await keyword.boundingBox())!;
      const from = { x: pointerBox.x + pointerBox.width / 2, y: pointerBox.y + pointerBox.height / 2 };
      await page.mouse.move(from.x, from.y);
      const help = keyword.getByRole('tooltip');
      await expect(help).toBeVisible();
      await keyword.evaluate(el => {
        const word = el.getBoundingClientRect(), tip = el.querySelector('[role="tooltip"]')!.getBoundingClientRect();
        scrollBy(0, (Math.min(word.top, tip.top) + Math.max(word.bottom, tip.bottom) - innerHeight) / 2);
      });
      await settle(page);
      const helpBox = await expectViewportBox(page, help, `${name}: full help after scrolling`);
      await expectViewportBox(page, keyword, `${name}: keyword and help can be viewed together`);
      const begin = page.getByRole('button', { name: 'Begin a run', exact: true });
      await begin.scrollIntoViewIfNeeded();
      await expect(keyword).toBeFocused();
      const button = (await begin.boundingBox())!;
      const x = button.x + button.width / 2, y = button.y + button.height * fraction;
      for (let step = 1; step <= 8; step++) {
        await page.mouse.move(from.x + (x - from.x) * step / 8, from.y + (y - from.y) * step / 8);
        expect.soft(await controlsCovered(page), `${name}: controls clear along pointer path`).toBe(0);
      }
      // A real down/up at one coordinate: never retarget the button after blur.
      await page.mouse.down();
      await settle(page);
      const during = (await begin.boundingBox())!;
      const releaseDelta = Math.max(Math.abs(during.x - button.x), Math.abs(during.y - button.y));
      await page.mouse.up();
      expect.soft(releaseDelta, `${name}: button stays put between down and up`).toBeLessThan(.01);
      await expect.soft(page.locator('.map-screen'), `${name}: first click starts a run`).toBeVisible({ timeout: 1500 });
      console.log('TITLE_FAN_CLICK', JSON.stringify({ width, height, name, fraction, hoverDelta, focusDelta,
        releaseDelta, overlay, help: helpBox, started: await page.locator('.map-screen').isVisible() }));
    }
  });

  test(`${width}x${height}: fan card edge hover stays stable`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await freshTitle(page);
    for (const card of await page.locator('.title-fan .card').all()) {
      await leaveFan(page);
      await card.scrollIntoViewIfNeeded();
      await settle(page);
      const name = await card.locator('.name > span').innerText();
      const origin = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
      const points = await card.evaluate(el => {
        const style = getComputedStyle(el), matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
        const box = el.getBoundingClientRect(), w = parseFloat(style.width), h = parseFloat(style.height);
        const points: { x: number; y: number }[] = [];
        const seen = new Set<string>();
        const add = (x: number, y: number) => {
          const raw = { x: box.x + box.width / 2 + matrix.a * (x - w / 2) + matrix.c * (y - h / 2),
            y: box.y + box.height / 2 + matrix.b * (x - w / 2) + matrix.d * (y - h / 2) };
          for (const phase of [0, .5]) {
            const point = { x: Math.floor(raw.x) + phase, y: Math.floor(raw.y) + phase };
            const key = `${point.x},${point.y}`;
            if (!seen.has(key) && point.x >= 0 && point.x < innerWidth && point.y >= 0 && point.y < innerHeight &&
              document.elementFromPoint(point.x, point.y)?.closest('.card') === el) { seen.add(key); points.push(point); }
          }
        };
        for (const inset of [.01, .5, 1]) {
          for (let y = 1; y < h - 1; y++) { add(inset, y); add(w - inset, y); }
          for (let x = 1; x < w - 1; x++) { add(x, inset); add(x, h - inset); }
        }
        return points;
      });
      expect(points.length).toBeGreaterThan(6);
      await card.hover();
      await page.evaluate(({ x, y }) => scrollTo(x, y), origin);
      const centre = (await card.boundingBox())!;
      await page.mouse.move(centre.x + centre.width / 2, centre.y + centre.height / 2);
      await settle(page);
      const lost = await card.evaluate((el, points) => points.filter(p => document.elementFromPoint(p.x, p.y)?.closest('.card') !== el), points);
      expect.soft(lost.length, `${name}: active card retains its resting edge pixels`).toBe(0);
      const candidates = lost.length ? lost : points;
      const sample = Array.from({ length: Math.min(6, candidates.length) }, (_, i) => candidates[Math.floor(i * candidates.length / Math.min(6, candidates.length))]);
      for (const point of sample) {
        await leaveFan(page);
        await page.evaluate(({ x, y }) => scrollTo(x, y), origin);
        await settle(page);
        await page.mouse.move(point.x, point.y);
        const stability = await card.evaluate(async (el, { point, hoverFrames }) => {
          const start = performance.now();
          let frames = 0, flips = 0, previous: boolean | undefined, allHovered = true, allOwned = true;
          while (frames < hoverFrames) {
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const hovered = el.matches(':hover');
            if (previous !== undefined && previous !== hovered) flips++;
            previous = hovered; frames++; allHovered &&= hovered;
            allOwned &&= document.elementFromPoint(point.x, point.y)?.closest('.card') === el;
          }
          return { frames, flips, allHovered, allOwned, elapsed: performance.now() - start };
        }, { point, hoverFrames });
        console.log('TITLE_FAN_EDGE', JSON.stringify({ width, height, name, ...point, lost: lost.length, ...stability }));
        expect.soft(stability.flips, `${name}: stationary edge has no hover flips`).toBe(0);
        expect.soft(stability.allHovered, `${name}: stationary edge keeps hover`).toBe(true);
        expect.soft(stability.allOwned, `${name}: stationary edge stays on the card`).toBe(true);
      }
    }
  });
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: mixed focus and hover show only the requested explanation`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await freshTitle(page);
    const fan = page.locator('.title-fan'), cards = fan.locator('.card');
    const [scurry, volley, wake] = await cards.first().locator('.card-keyword').all();
    const show = async (target: Locator, text: string) => {
      const tip = target.getByRole('tooltip');
      await expect(fan.getByRole('tooltip')).toHaveCount(1);
      await expect(tip).toHaveText(text);
      const box = await expectViewportBox(page, tip, text);
      expect(await tip.evaluate((el, r) =>
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el, box)).toBe(true);
    };
    await enterCard(page, cards.first());
    await wake.click();
    // Centre the pair while focused. Scrolling after hover would move the pointer off the word.
    await wake.evaluate(el => {
      const tip = el.querySelector('[role="tooltip"]')!.getBoundingClientRect();
      scrollBy(0, (el.getBoundingClientRect().top + tip.bottom - innerHeight) / 2);
    });
    await scurry.hover();
    await show(scurry, KEYWORD_HELP.scurry);
    await page.mouse.move(0, 0);
    await show(wake, WAKE_HELP);
    await wake.hover();
    await page.keyboard.press('Shift+Tab');
    await show(volley, KEYWORD_HELP.volley);
    await page.keyboard.press('Shift+Tab');
    await show(scurry, KEYWORD_HELP.scurry);
    await scurry.click();
    await wake.hover();
    await show(wake, WAKE_HELP);
    await scurry.hover();
    await page.keyboard.press('Tab');
    await show(volley, KEYWORD_HELP.volley);
    const den = cards.nth(1).locator('.card-keyword').first();
    await cards.nth(1).hover();
    await den.hover();
    await show(den, KEYWORD_HELP.den);
    await expect(volley).toBeFocused();
  });
}
