import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { chooseNode, newHouseRun, newRun, newWildwoodRun, nextChoices } from '../src/game/run';
import type { TimeOfDay } from '../src/game/types';
import { loadRunWithFonts } from './support';

// Each act has one painting for all three rows. It is shown whole, never cut into strips.
const boards = [
  { act: 'the Hedge', start: newRun, time: 'day', file: 'forest-tiers' },
  { act: 'the Wildwood', start: newWildwoodRun, time: 'day', file: 'forest-tiers-wildwood' },
  { act: 'the Old House by day', start: newHouseRun, time: 'day', file: 'forest-tiers-house' },
  { act: 'the Old House at night', start: newHouseRun, time: 'night', file: 'forest-tiers-house-night' },
] as const;

for (const { act, start, time, file } of boards) test(`the board in ${act} is one whole picture`, async ({ page }) => {
  expect(readFileSync(`src/art/${file}.svg`, 'utf8').slice(0, 600), 'the picture stretches to fill the board').toContain('preserveAspectRatio="none"');
  const map = start(7), run = chooseNode(map, nextChoices(map)[0].id);
  run.fight!.time = time as TimeOfDay;
  for (const [width, height] of [[1440, 900], [1280, 600]]) {
    await page.setViewportSize({ width, height });
    await loadRunWithFonts(page, run);
    const painted = await page.locator('.board-wrap').evaluate(wrap => [...wrap.querySelectorAll('*')].flatMap(el => {
      const style = getComputedStyle(el);
      return /forest-tiers/.test(style.backgroundImage) || (el instanceof HTMLImageElement && /forest-tiers/.test(el.src))
        ? [{ on: el.className, images: style.backgroundImage.match(/url\(/g)?.length, size: style.backgroundSize, repeat: style.backgroundRepeat, name: style.backgroundImage.match(/forest-tiers[a-z-]*(?=[-.])/)?.[0] }] : [];
    }));
    expect(painted).toEqual([{ on: 'board-grid board-rows', images: 1, size: '100% 100%', repeat: 'no-repeat', name: expect.stringContaining(file) }]);
  }
});
