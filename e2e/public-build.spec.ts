import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { newRun, newWildwoodRun } from '../src/game/run';
import { DEBUG_SAVE_KEY, SAVE_KEY } from './support';

// The other specs use the browser-test build. These load what players get:
// the output of `npm run build` and `npm run build:single`.
const ORIGIN = 'https://public.test'; // https, so Web Locks (and so autosave) work
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const URL_WITH_QUERY = `${ORIGIN}/?start=wildwood&seed=7`;

/** Serves one build, and returns the list of requests that tried to leave it (all are blocked). */
async function serve(page: Page, directory: string) {
  const root = new URL(`../${directory}/`, import.meta.url);
  const external: string[] = [];
  // Registered first, so the build's own route below takes precedence.
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('data:')) return route.continue();
    external.push(url);
    return route.abort();
  });
  await page.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    try {
      await route.fulfill({ body: await readFile(new URL(path, root)), contentType: TYPES[path.split('.').pop()!] });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
  return external;
}

/** Seeds storage once, then records every key the game touches. */
async function watchStorage(page: Page, saves: Record<string, string>) {
  await page.addInitScript((saves) => {
    if (!sessionStorage.getItem('seeded')) {
      for (const [key, value] of Object.entries(saves)) localStorage.setItem(key, value);
      sessionStorage.setItem('seeded', 'yes');
    }
    const touched: string[] = [];
    // The test's own reads use the unrecorded original.
    Object.assign(window, { touched, readStored: Storage.prototype.getItem.bind(localStorage) });
    for (const name of ['getItem', 'setItem', 'removeItem'] as const) {
      const original = Storage.prototype[name] as (...args: string[]) => unknown;
      Storage.prototype[name] = function (this: Storage, ...args: string[]) {
        if (this === localStorage) touched.push(args[0]);
        return original.apply(this, args) as never;
      };
    }
  }, saves);
}

const touched = (page: Page) => page.evaluate(() => (window as unknown as { touched: string[] }).touched);
const stored = (page: Page, key: string) => page.evaluate((key) => (window as unknown as { readStored: (key: string) => string | null }).readStored(key), key);

for (const directory of ['dist', 'dist-single']) {
  test.describe(`public build in ${directory}/`, () => {
    let external: string[];
    test.beforeEach(async ({ page }) => { external = await serve(page, directory); });
    // The fonts are bundled, so a public build asks nothing of any other origin.
    test.afterEach(async ({ page }) => {
      await page.evaluate(() => document.fonts.ready);
      expect(external).toEqual([]);
    });

    test('ignores ?start=wildwood with no save', async ({ page }) => {
      await watchStorage(page, {});
      await page.goto(URL_WITH_QUERY);
      await expect(page.getByRole('button', { name: 'Begin a run' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Continue run' })).toHaveCount(0);
      expect(await touched(page)).not.toContain(DEBUG_SAVE_KEY);
      expect(await stored(page, DEBUG_SAVE_KEY)).toBeNull();

      // A new run goes to the normal slot, in the Hedge.
      await page.getByRole('button', { name: 'Begin a run' }).click();
      await expect.poll(() => stored(page, SAVE_KEY)).toContain('"area":"The Hedge"');
      expect(await touched(page)).not.toContain(DEBUG_SAVE_KEY);
      expect(await stored(page, DEBUG_SAVE_KEY)).toBeNull();
    });

    test('continues the normal save and leaves the debug slot alone', async ({ page }) => {
      const debugSave = JSON.stringify(newWildwoodRun(7));
      await watchStorage(page, { [SAVE_KEY]: JSON.stringify(newRun(44)), [DEBUG_SAVE_KEY]: debugSave });
      await page.goto(URL_WITH_QUERY);
      await page.getByRole('button', { name: 'Continue run' }).click();
      await expect(page.getByRole('heading', { name: 'The Hedge' })).toBeVisible();
      await expect(page.locator('.seed')).toHaveText('Seed 44');
      // Play one stop so the game writes a save.
      await page.locator('.map-node[role="button"]').first().click();
      await expect.poll(() => stored(page, SAVE_KEY)).toContain('"saveRevision"');
      expect(await touched(page)).not.toContain(DEBUG_SAVE_KEY);
      expect(await stored(page, DEBUG_SAVE_KEY)).toBe(debugSave);
    });
  });
}
