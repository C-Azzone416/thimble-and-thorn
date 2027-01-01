import { expect, test, type Page } from '@playwright/test';
import saves040 from '../src/game/__tests__/saves-0.4.0.json' with { type: 'json' };
import savesOldHouse from '../src/game/__tests__/saves-old-house.json' with { type: 'json' };
import { chooseNode, newRun } from '../src/game/run';
import { RUN_VERSION } from '../src/game/save-validation';
import { plantRun as load, SAVE_KEY as key } from './support';

const raw = (page: Page) => page.evaluate(k => localStorage.getItem(k), key);
const snapshot = async (page: Page) => JSON.parse((await raw(page)) ?? 'null');
const resume = (page: Page) => page.getByRole('button', { name: 'Continue run' }).click();
const enter = (page: Page) => page.locator('.map-node.can').press('Enter');

async function start(page: Page, seed: number) {
  await page.goto('/');
  await page.locator('#seed').fill(String(seed));
  if (await page.getByRole('button', { name: 'Start a new run' }).isVisible()) {
    await page.getByRole('button', { name: 'Start a new run' }).click();
    await page.getByRole('button', { name: 'Replace run' }).click();
  } else {
    await page.getByRole('button', { name: 'Begin a run' }).click();
  }
  await expect.poll(() => snapshot(page)).toMatchObject({ seed, screen: { type: 'map' } });
}

for (const [width, height] of [[1280, 600], [1440, 900]]) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } });
test('only explicit confirmation replaces a saved run, with the chosen seed', async ({ page }) => {
  await start(page, 21); // No prompt on an empty slot.
  await enter(page);
  await expect.poll(() => snapshot(page)).toMatchObject({ screen: { type: 'fight' } });
  const before = await raw(page);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('#seed').fill('42');
  const opener = page.getByRole('button', { name: 'Start a new run' });
  const dialog = page.getByRole('dialog', { name: 'Replace your current run?' });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  const replace = dialog.getByRole('button', { name: 'Replace run' });
  for (const key of ['Escape', 'Enter']) {
    await opener.press('Enter');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(replace).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press(key);
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page.locator('#seed')).toHaveValue('42');
    expect(await raw(page)).toBe(before);
  }
  await opener.press('Space');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(replace).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => snapshot(page)).toMatchObject({ seed: 42, screen: { type: 'map' } });
});

for (const changed of [false, true]) {
  test(`crash recovery ${changed ? 'preserves a newer save from another tab' : 'clears this tab’s latest save'}`, async ({ page, context }) => {
    await start(page, 42);
    if (changed) await start(await context.newPage(), 99);
    const latest = await raw(page);
    // Fail the next map action inside React's state updater, after the last save.
    await page.evaluate(() => {
      window.structuredClone = () => { throw new Error('Simulated map action failure'); };
    });
    await enter(page);
    await expect(page.getByRole('heading', { name: 'The game could not be displayed.' })).toBeVisible();
    await page.getByRole('button', { name: 'Start a new run' }).click();
    await expect(page.locator('#seed')).toBeVisible();
    expect(await raw(page)).toBe(changed ? latest : null);
    if (changed) {
      await resume(page);
      await expect(page.locator('.seed')).toContainText('99');
    }
  });
}

for (const first of ['original', 'resumed']) {
  test(`Continue reloads the real fight, then only the ${first} tab advances first`, async ({ page, context }) => {
    await start(page, 42);
    const other = await context.newPage();
    await other.goto('/');
    await expect(other.getByRole('button', { name: 'Continue run' })).toBeVisible();
    await enter(page);
    await expect.poll(() => snapshot(page)).toMatchObject({ screen: { type: 'fight' } });
    const opening = await raw(page);
    await resume(other);
    await expect(other.locator('.fight')).toBeVisible();
    expect(await other.locator('.hand').innerText()).toEqual(await page.locator('.hand').innerText());
    expect(await raw(other)).toBe(opening);
    const [winner, stale] = first === 'original' ? [page, other] : [other, page];
    await winner.locator('.end-turn').click();
    await expect.poll(() => snapshot(winner)).toMatchObject({ fight: { turn: 2 } });
    const latest = await raw(winner);
    await stale.locator('.end-turn').click();
    await expect(stale.getByRole('alert')).toContainText('another tab');
    expect(await raw(stale)).toBe(latest);
    await stale.getByRole('button', { name: 'Menu', exact: true }).click();
    await resume(stale);
    await expect(stale.getByRole('alert')).toHaveCount(0);
    expect(await raw(stale)).toBe(latest);
  });
}

for (const scenario of ['stale', 'denied']) {
  test(`a ${scenario} clear keeps the prior checkpoint intact and warns`, async ({ page, context }) => {
    const run = chooseNode(newRun(42), 'c0r0');
    run.burdock.health = run.fight!.burdock.health = 1;
    await load(page, run);
    await resume(page);
    if (scenario === 'stale') await start(await context.newPage(), 17);
    else await page.evaluate(() => {
      Storage.prototype.removeItem = () => { throw new DOMException('Denied', 'SecurityError'); };
    });
    const latest = await raw(page);
    await page.locator('.end-turn').click();
    await expect(page.getByRole('alert')).toContainText(scenario === 'stale' ? 'another tab' : 'Could not clear');
    expect(await raw(page)).toBe(latest);
  });
}

for (const next of ['reload', 'retry']) {
  test(`a rejected fight save warns and preserves the map through ${next}`, async ({ page }) => {
    await start(page, 42);
    const map = await raw(page);
    await page.evaluate(k => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (slot, value) {
        if (slot !== k) return write.call(this, slot, value);
        Storage.prototype.setItem = write;
        throw new DOMException('Full', 'QuotaExceededError');
      };
    }, key);
    await enter(page);
    await expect(page.locator('.fight')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('lost on reload');
    expect(await raw(page)).toBe(map);
    if (next === 'reload') {
      await page.reload();
      await resume(page);
      await expect(page.locator('.map-screen')).toBeVisible();
      expect(await raw(page)).toBe(map);
    } else {
      await page.locator('.end-turn').click();
      await expect.poll(() => snapshot(page)).toMatchObject({ fight: { turn: 2 } });
      await expect(page.getByRole('alert')).toHaveCount(0);
    }
  });
}

test('denied reads allow in-memory play without replacing an unseen save', async ({ page }) => {
  await start(page, 42);
  const latest = await raw(page);
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('Denied', 'SecurityError'); };
  });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('lost on reload');
  await page.getByRole('button', { name: 'Begin a run' }).click();
  await enter(page);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue run' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Start a new run' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Resume this tab' }).click();
  await expect(page.locator('.fight')).toBeVisible();
  expect(await page.evaluate(k => localStorage[k], key)).toBe(latest);
});

test('a missing board is preserved until explicit replacement', async ({ page }) => {
  const run = chooseNode(newRun(42), 'c0r0');
  run.fight = null;
  await load(page, run);
  await expect(page.getByRole('alert')).toContainText('cannot be resumed');
  await expect(page.getByRole('button', { name: 'Continue run' })).toHaveCount(0);
  expect(await raw(page)).toBe(JSON.stringify(run));
  await page.getByRole('button', { name: 'Begin a run' }).click();
  await expect.poll(() => snapshot(page)).toMatchObject({ screen: { type: 'map' } });
});

test('a failed Continue after a conflict cannot revive the previous session', async ({ page, context }) => {
  await start(page, 42);
  await start(await context.newPage(), 99);
  const latest = await raw(page);
  await enter(page);
  await expect(page.getByRole('alert')).toContainText('another tab');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('latest saved run');
  await page.evaluate(k => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (slot) {
      if (slot !== k) return read.call(this, slot);
      Storage.prototype.getItem = read;
      throw new DOMException('Denied', 'SecurityError');
    };
  }, key);
  await resume(page);
  await expect(page.getByRole('alert')).toContainText('lost on reload');
  await expect(page.getByRole('button', { name: 'Resume this tab' })).toHaveCount(0);
  await resume(page);
  await expect(page.locator('.seed')).toContainText('99');
  expect(await raw(page)).toBe(latest);
});

for (const changed of [true, false]) {
  test(`Continue during a queued fight save with ${changed ? 'changed' : 'unchanged'} storage`, async ({ page, context }) => {
    await start(page, 42);
    const other = await context.newPage();
    await other.goto('/');
    await other.evaluate(k => new Promise<void>(ready => {
      void navigator.locks.request(k, () => new Promise<void>(release => {
        window.addEventListener('unlock', () => release(), { once: true });
        ready();
      }));
    }), key);
    await enter(page);
    await expect.poll(() => other.evaluate(async k => (await navigator.locks.query()).pending?.some(lock => lock.name === k), key)).toBe(true);
    const replacement = JSON.stringify(newRun(99));
    if (changed) await other.evaluate(({ key, replacement }) => localStorage.setItem(key, replacement), { key, replacement });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Autosave pending');
    await resume(page);
    await expect(page.locator('.seed')).toContainText(changed ? '99' : '42');
    await expect(page.locator(changed ? '.map-screen' : '.fight')).toBeVisible();
    await other.evaluate(k => {
      window.dispatchEvent(new Event('unlock'));
      return navigator.locks.request(k, () => {});
    }, key);
    if (changed) expect(await raw(page)).toBe(replacement);
    else expect(await snapshot(page)).toMatchObject({ seed: 42, screen: { type: 'fight' } });
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

for (const { build, seed, raw: old, screen } of [...saves040, ...savesOldHouse]) {
  test(`Given an unfinished ${screen} from ${build}, seed ${seed}, when the game opens, then it says so and a new run starts and resumes`, async ({ page }) => {
    await load(page, JSON.parse(old));
    await expect(page.getByRole('alert')).toHaveText('Your unfinished run is from an older version and cannot be continued. Please start a new run.');
    await expect(page.getByRole('button', { name: 'Continue run' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Begin a run' }).click();
    await expect(page.locator('.map-screen')).toBeVisible();
    await expect.poll(() => snapshot(page)).toMatchObject({ version: RUN_VERSION, screen: { type: 'map' } });
    await enter(page);
    await expect.poll(() => snapshot(page)).toMatchObject({ version: RUN_VERSION, screen: { type: 'fight' } });
    await page.reload();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await resume(page);
    await expect(page.locator('.fight')).toBeVisible();
  });
}

test('a damaged card is declined and a fresh run still starts', async ({ page }) => {
  const run = chooseNode(newRun(42), 'c0r0');
  run.fight!.hand[0].defId = 'unknown-card';
  await load(page, run);
  await expect(page.getByRole('alert')).toContainText('cannot be resumed');
  await expect(page.getByRole('button', { name: 'Continue run' })).toHaveCount(0);
  expect(await raw(page)).toBe(JSON.stringify(run));
  await page.getByRole('button', { name: 'Begin a run' }).click();
  await expect(page.locator('.map-screen')).toBeVisible();
  await expect.poll(() => snapshot(page)).toMatchObject({ screen: { type: 'map' } });
});

});
