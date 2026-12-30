import { expect, test } from '@playwright/test';

/** Every face the game asks for, loaded from its own origin. */
const FACES = [
  'IM Fell English 400 normal', 'IM Fell English 400 italic', 'IM Fell English SC 400 normal',
  'Alegreya Sans 400 normal', 'Alegreya Sans 500 normal', 'Alegreya Sans 700 normal', 'Alegreya Sans 400 italic',
];

test('the bundled fonts load without any external request, with their licences', async ({ page, baseURL }) => {
  const external: string[] = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith('data:') || new URL(url).origin === new URL(baseURL!).origin) return route.continue();
    external.push(url);
    return route.abort();
  });
  await page.goto('/');
  const loaded = await page.evaluate(faces => Promise.all(faces.map(async face => {
    const [, family, weight, style] = /^(.+) (\d+) (\w+)$/.exec(face)!;
    const found = await document.fonts.load(`${style} ${weight} 16px "${family}"`);
    return found.some(f => f.status === 'loaded' && f.family.replace(/"/g, '') === family && f.weight === weight && f.style === style) ? face : `missing ${face}`;
  })), FACES);
  expect(loaded).toEqual(FACES);
  expect(external).toEqual([]);
  for (const name of ['imfellenglish', 'imfellenglishsc', 'alegreyasans']) {
    const licence = await page.request.get(`/licences/OFL-${name}.txt`);
    expect(await licence.text()).toContain('SIL OPEN FONT LICENSE');
  }
  expect(await page.locator('#font-licences').textContent()).toContain('SIL OPEN FONT LICENSE');
});
