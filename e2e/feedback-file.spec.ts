import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// #121: the single-file build opened from file:// is export-only. Feedback says so, Save to file works,
// and nothing touches the network or creates feedback storage.
const shots = process.env.FEEDBACK_SCREENSHOT_DIR;
// The game's own font stylesheet (index.html) predates feedback; every other non-file request fails the test.
const FONT_HOSTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
let dir = '';

test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'tt-feedback-single-'));
  execFileSync('npx', ['vite', 'build', '--mode', 'single', '--outDir', dir, '--emptyOutDir', '--logLevel', 'warn'], { stdio: 'inherit' });
});
test.afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

for (const [width, height] of [[1280, 600], [1920, 1080]]) {
  test(`${width}x${height}: file:// build is export-only, saves a file and makes no network request`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const requests: string[] = [];
    page.on('request', (request) => { if (!/^(file|data|blob):/.test(request.url())) requests.push(request.url()); });
    // Nothing leaves the machine: abort every non-file request.
    await page.route(/^https?:/, (route) => route.abort());

    await page.goto(pathToFileURL(join(dir, 'index.html')).href);
    await expect(page.getByRole('button', { name: 'Begin a run' })).toBeVisible();
    expect(requests.filter((url) => !FONT_HOSTS.test(url)), 'only the existing font stylesheet was requested on load').toEqual([]);
    const loaded = requests.length;

    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Playtest feedback' });
    await expect(panel.getByTestId('fb-export-only')).toContainText('can’t send feedback from where it’s running');
    await expect(panel.getByLabel('Feedback invite code')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Send' })).toHaveCount(0);

    await panel.getByRole('textbox').fill('The map legend is hard to read at night.');
    if (shots) await page.screenshot({ path: `${shots}/export-only-${width}x${height}.png` });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      panel.getByRole('button', { name: 'Save to file' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^thimble-and-thorn-[0-9a-f-]{36}\.json$/);
    const file = JSON.parse(readFileSync((await download.path())!, 'utf8'));
    expect(file).toMatchObject({ v: 1, gameId: 'thimble-and-thorn', scene: 'title', notes: 'The map legend is hard to read at night.', media: null });
    await expect(panel.getByTestId('fb-done')).toContainText(download.suggestedFilename());

    expect(requests.slice(loaded), 'no request of any kind during feedback').toEqual([]);
    expect(requests.filter((url) => !FONT_HOSTS.test(url))).toEqual([]);
    const databases = await page.evaluate(async () => {
      try { return (await indexedDB.databases()).map((d) => d.name); } catch { return []; }
    });
    expect(databases.filter((name) => /framebriar/.test(name ?? ''))).toEqual([]);
  });
}
