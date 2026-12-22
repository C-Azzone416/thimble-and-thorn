import { readFile } from 'node:fs/promises';
import { expect, test, type Request } from '@playwright/test';

// Pre-existing base dependency, unrelated to feedback. No other external origin is allowed.
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&family=IM+Fell+English+SC&family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;1,400&display=swap';
const FONT_ORIGIN = 'https://fonts.gstatic.com';
function baseFont(request: Request) {
  const url = new URL(request.url());
  return request.method() === 'GET' && (
    (request.resourceType() === 'stylesheet' && url.href === FONT_CSS) ||
    (request.resourceType() === 'font' && url.origin === FONT_ORIGIN &&
      /^\/s\/(?:imfellenglish|imfellenglishsc|alegreyasans)\//.test(url.pathname) && /\.(woff2?|ttf)$/.test(url.pathname))
  );
}

test.use({ serviceWorkers: 'block' });
for (const offline of [false, true]) for (const [width, height] of [[1280, 600], [2956, 1644]]) {
  test(`${width}x${height}: ${offline ? 'fonts blocked' : 'base fonts allowed'} feedback export adds no external requests`, async ({ page, context, baseURL }, testInfo) => {
    const external: { url: string; type: string }[] = [];
    const unexpected: string[] = [], services: string[] = [], sockets: string[] = [], errors: string[] = [];
    const origin = new URL(baseURL!).origin;
    await context.route('**/*', route => {
      const request = route.request(), url = request.url();
      if (new URL(url).origin !== origin) {
        external.push({ url, type: request.resourceType() });
        if (!baseFont(request)) { unexpected.push(url); return route.abort(); }
        return offline ? route.abort() : route.continue();
      }
      if (['fetch', 'xhr', 'ping', 'eventsource'].includes(request.resourceType()) || /\/v1\/(access|reports)/.test(url)) {
        services.push(url); return route.abort();
      }
      return route.continue();
    });
    await context.routeWebSocket('**/*', socket => { sockets.push(socket.url()); socket.close(); });
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height }); await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const pageLoadExternal = [...external];
    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Playtest feedback' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Sending is unavailable/)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Connect', exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
    const notes = dialog.getByRole('textbox', { name: 'What happened, or what did you think?' });
    await expect(notes).toBeFocused(); await notes.fill('The map felt hidden behind the fight.');
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Save to file' }).click();
    const download = await pending;
    const exported = JSON.parse(await readFile((await download.path())!, 'utf8'));
    expect(exported).toMatchObject({ gameId: 'thimble-and-thorn', scene: 'title', notes: 'The map felt hidden behind the fight.', media: null });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath('feedback.png') });
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Feedback', exact: true })).toBeFocused();
    expect(external, 'open/type/export/close adds zero external requests').toEqual(pageLoadExternal);
    await page.getByRole('button', { name: 'Begin a run' }).click();
    await page.evaluate(() => document.fonts.ready);
    const runLoadExternal = [...external];
    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
    expect(external, 'in-run feedback adds zero external requests').toEqual(runLoadExternal);
    expect(unexpected).toEqual([]); expect(services).toEqual([]); expect(sockets).toEqual([]); expect(errors).toEqual([]);
    await testInfo.attach('network-proof.json', { body: JSON.stringify({ offline, external, pageLoadExternal, runLoadExternal, unexpected, services, sockets, errors }), contentType: 'application/json' });
  });
}
