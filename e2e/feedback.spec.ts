import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
// The game bundles its fonts, so no external request is allowed at all.
for (const [width, height] of [[1280, 600], [2956, 1644]]) {
  test(`${width}x${height}: feedback export makes no external requests`, async ({ page, context, baseURL }, testInfo) => {
    const external: string[] = [], services: string[] = [], sockets: string[] = [], errors: string[] = [];
    const origin = new URL(baseURL!).origin;
    await context.route('**/*', route => {
      const request = route.request(), url = request.url();
      if (new URL(url).origin !== origin) {
        external.push(url);
        return route.abort();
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
    expect(external, 'load/open/type/export/close makes no external requests').toEqual([]);
    await page.getByRole('button', { name: 'Begin a run' }).click();
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
    expect(external, 'in-run feedback makes no external requests').toEqual([]);
    expect(services).toEqual([]); expect(sockets).toEqual([]); expect(errors).toEqual([]);
    await testInfo.attach('network-proof.json', { body: JSON.stringify({ external, services, sockets, errors }), contentType: 'application/json' });
  });
}
