import { expect, test, type Page } from '@playwright/test';
import { generateMap, stopBoxes, type MapArea } from '../src/game/mapgen';
import { Rng } from '../src/game/rng';
import { newRun, newWildwoodRun } from '../src/game/run';
import { plantRun, SIZES } from './support';

const shots = process.env.MAP_SHOTS ? 'captures/map-random' : '';
const areas: MapArea[] = ['hedge', 'wildwood'];
const run = (area: MapArea, seed: number) =>
  ({ ...(area === 'hedge' ? newRun(seed) : newWildwoodRun(seed)), map: generateMap(area, new Rng(seed)) });

async function show(page: Page, saved: unknown) {
  await plantRun(page, saved);
  await page.getByRole('button', { name: 'Continue run' }).click();
  await expect(page.locator('.map-screen')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The background is a separate file: wait for it, so pictures show it.
  await page.locator('.map-svg image').evaluate(el => Object.assign(new Image(), { src: el.getAttribute('href')! }).decode());
}

/** What different stops actually draw must not collide, nor leave the map. */
const collisions = (page: Page) => page.evaluate(() => {
  const parts = [...document.querySelectorAll('.map-node, .lane-labels')].flatMap((group, owner) =>
    [...group.querySelectorAll('.node-disc, .node-label, .node-time, .node-plate, .node-sub, :scope > text')]
      .map(el => ({ owner, id: `${group.getAttribute('data-node') ?? 'caption'} ${el.getAttribute('class') ?? ''}`, box: el.getBoundingClientRect() })));
  const map = document.querySelector('.map-svg')!.getBoundingClientRect();
  const found = parts.filter(({ box }) => box.left < map.left - 1 || box.right > map.right + 1 || box.top < map.top - 1 || box.bottom > map.bottom + 1).map(p => `${p.id} outside`);
  for (const [i, a] of parts.entries()) for (const b of parts.slice(i + 1)) {
    if (a.owner !== b.owner && a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1) found.push(`${a.id} / ${b.id}`);
  }
  return found;
});

/** Drawn route lines that run into a drawn time icon or risky plate. */
const covered = (page: Page) => page.evaluate(() => {
  const marks = [...document.querySelectorAll('.map-node .node-time, .map-node .node-plate')]
    .map(el => ({ id: `${el.closest('.map-node')!.getAttribute('data-node')} ${el.getAttribute('class')}`, box: el.getBoundingClientRect() }));
  const found = new Set<string>();
  for (const line of document.querySelectorAll<SVGPathElement>('.map-path .trail-line')) {
    const matrix = line.getScreenCTM()!, length = line.getTotalLength();
    for (let at = 0; at <= length; at += 3) {
      const { x, y } = line.getPointAtLength(at).matrixTransform(matrix);
      for (const { id, box } of marks) if (x > box.left && x < box.right && y > box.top && y < box.bottom) found.add(id);
    }
  }
  return [...found];
});

/** Each stop's drawn name and plate, in map units. */
const widths = (page: Page) => page.evaluate(() => {
  const scale = document.querySelector('.map-svg')!.getBoundingClientRect().width / 1000;
  return [...document.querySelectorAll('.map-node')].map(node => ({
    id: node.getAttribute('data-node'),
    name: node.querySelector('.node-label')!.getBoundingClientRect().width / scale,
    plate: (node.querySelector('.node-plate')?.getBoundingClientRect().width ?? 0) / scale,
  }));
});

for (const area of areas) {
  test(`${area}: stops on 30 random maps do not collide`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const found: string[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const saved = run(area, seed);
      await show(page, saved);
      // The generator spaces stops using estimated widths: what is drawn must fit inside them.
      for (const drawn of await widths(page)) {
        const boxes = stopBoxes(area, saved.map.find(n => n.id === drawn.id) as Required<typeof saved.map[number]>, false);
        const wide = (box: number[] | undefined) => box ? box[2] - box[0] : 0;
        if (drawn.name > wide(boxes[1]) + 1 || drawn.plate > wide(boxes[3]) + 1) found.push(`seed ${seed}: ${drawn.id} wider than planned`);
      }
      found.push(...(await collisions(page)).map(c => `seed ${seed}: ${c}`));
      found.push(...(await covered(page)).map(c => `seed ${seed}: route over ${c}`));
      await page.evaluate(() => localStorage.clear());
    }
    expect(found).toEqual([]);
  });

  const overflow = (page: Page) => page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - innerHeight));

  for (const [width, height] of SIZES) {
    test(`${area} at ${width}x${height}: a random map fits the window`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      // Today's map sets the bar: the Wildwood already scrolls a few pixels on the shortest window.
      await show(page, area === 'hedge' ? newRun(992900417) : newWildwoodRun(992900417));
      const today = await overflow(page);
      await page.evaluate(() => localStorage.clear());
      await show(page, run(area, 992900417));
      expect(await collisions(page)).toEqual([]);
      expect(await covered(page)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(today);
      if (shots) await page.screenshot({ path: `${shots}/${area}-seed992900417-${width}x${height}.png` });
    });
  }

  if (shots) test(`${area}: pictures`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const seed of [1, 3, 17, 42, 2024]) {
      await show(page, run(area, seed));
      await page.screenshot({ path: `${shots}/${area}-seed${seed}-1280x720.png` });
      await page.evaluate(() => localStorage.clear());
    }
  });
}
