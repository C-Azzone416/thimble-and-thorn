import { test, expect, type Page } from '@playwright/test';
import { FEEDBACK_ENDPOINT } from '../src/vendor/framebriar/adapters/browser/feedback-runtime.mjs';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

// #121 on a supported (loopback) origin. Every service route is intercepted here: no request reaches
// the real service, and every value is fake.
const shots = process.env.FEEDBACK_SCREENSHOT_DIR;
const pad = (prefix: string) => (prefix + 'x'.repeat(43)).slice(0, 43);
const FAKE_INVITE = pad('fake-invite-');

interface Call { path: string; body: Record<string, unknown> | null }

async function fakeService(page: Page, { gameId = 'thimble-and-thorn' } = {}) {
  const calls: Call[] = [];
  const escaped: string[] = [];
  // Anything that isn't local, the existing font stylesheet or the intercepted service fails the test.
  await page.route(/^https?:/, (route) => {
    const url = route.request().url();
    if (/^http:\/\/127\.0\.0\.1:/.test(url) || /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url)) return route.continue();
    escaped.push(url);
    return route.abort();
  });
  await page.route((url) => url.href.startsWith(`${FEEDBACK_ENDPOINT}/`), async (route) => {
    const request = route.request();
    const cors = {
      'access-control-allow-origin': new URL(page.url()).origin,
      'access-control-allow-headers': 'content-type, authorization, x-upload-ticket',
      'access-control-allow-methods': 'POST, PUT, OPTIONS',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = request.url().slice(FEEDBACK_ENDPOINT.length);
    const body = request.postDataJSON() as Record<string, unknown> | null;
    calls.push({ path, body });
    const reply = (value: unknown) => route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(value) });
    if (path === '/v1/access/redeem' || path === '/v1/access/refresh') {
      const now = Date.now();
      return reply({
        v: 1, scopeVersion: 2, gameId, token: pad('fake-access-token-'), refreshToken: pad('fake-refresh-token-'),
        expiresAt: new Date(now + 3_600_000).toISOString(), refreshExpiresAt: new Date(now + 30 * 86_400_000).toISOString(),
      });
    }
    if (path === '/v1/access/disconnect') return reply({ v: 1, disconnected: true });
    if (path === '/v1/reports') return reply({ id: body?.id, gameId: body?.gameId, status: 'ready' });
    return route.fulfill({ status: 404, headers: cors });
  });
  return { calls, escaped };
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();
  return page.getByRole('dialog', { name: 'Playtest feedback' });
}

for (const [width, height] of [[1280, 600], [1920, 1080]]) {
  const size = `${width}x${height}`;

  test(`${size}: connect with a fake invite, send text-only feedback, get a mocked receipt`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const service = await fakeService(page);
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    const panel = await openSettings(page);
    await expect(panel.getByTestId('fb-status')).toHaveText('Not connected.');
    expect(service.calls, 'opening Settings sends nothing').toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/settings-${size}.png` });

    const field = panel.getByLabel('Feedback invite code');
    await expect(field).toHaveAttribute('type', 'password');
    await field.fill(FAKE_INVITE);
    await panel.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(field).toHaveValue('');
    await expect(panel.getByTestId('fb-status')).toContainText('Connected');
    expect(service.calls.map((c) => c.path)).toEqual(['/v1/access/redeem']);
    expect(service.calls[0].body).toMatchObject({ gameId: 'thimble-and-thorn' });
    await panel.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: /Begin a run|Start a new run/ }).click();
    const entry = page.locator('.run-bar').getByRole('button', { name: 'Feedback', exact: true });
    await expect(entry).toBeVisible();
    await entry.click();
    const composer = page.getByRole('dialog', { name: 'Send feedback' });
    await composer.getByRole('textbox').fill('The second path looked blocked.');
    await expect(composer.getByRole('button', { name: 'Send' })).toBeEnabled();
    if (shots) await page.screenshot({ path: `${shots}/composer-${size}.png` });
    await composer.getByRole('button', { name: 'Send' }).click();
    await expect(composer).toHaveCount(0);

    await expect.poll(() => service.calls.map((c) => c.path)).toEqual(['/v1/access/redeem', '/v1/reports']);
    expect(service.calls[1].body).toMatchObject({ gameId: 'thimble-and-thorn', notes: 'The second path looked blocked.', media: null });
    expect(service.calls[1].body).not.toHaveProperty('diagnostics');

    // In a fight the entry fits the run bar: one row, and the whole hand stays on screen.
    const fight = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    await page.evaluate((run) => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), fight);
    await page.reload();
    await page.getByRole('button', { name: 'Continue run' }).click();
    await expect(page.locator('.hand .card').first()).toBeVisible();
    await expect(entry, 'enrollment restored after reload').toBeVisible();
    const tops = await page.locator('.run-bar > *').evaluateAll((items) => items.map((item) => item.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => Math.round(r.top + r.height / 2)));
    expect(Math.max(...tops) - Math.min(...tops), 'run bar stays one row').toBeLessThanOrEqual(4);
    const outside = await page.locator('.hand .card').evaluateAll((cards) => cards.filter((card) => {
      const r = card.getBoundingClientRect();
      return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
    }).length);
    expect(outside, 'hand cards inside the viewport').toBe(0);
    if (shots) await page.screenshot({ path: `${shots}/fight-entry-${size}.png` });
    expect(service.escaped).toEqual([]);
  });

  test(`${size}: a wrong-game invite shows a notice outside Settings and at startup, and no entry`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const service = await fakeService(page, { gameId: 'moonmoss-garden' });
    await page.goto('/');
    const panel = await openSettings(page);
    await panel.getByLabel('Feedback invite code').fill(FAKE_INVITE);
    await panel.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(panel.getByTestId('fb-status')).toContainText('could not accept');
    await panel.getByRole('button', { name: 'Close' }).click();

    const notice = page.getByTestId('fb-notice');
    await expect(notice).toContainText('different game');
    await page.reload();
    await expect(notice, 'shown again at startup').toContainText('different game');

    await page.getByRole('button', { name: /Begin a run|Start a new run/ }).click();
    const runBar = page.locator('.run-bar');
    await expect(runBar.getByRole('button', { name: 'Feedback', exact: true }), 'no composer entry without capture').toHaveCount(0);
    await expect(notice).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/notice-${size}.png` });

    // Hide moves the notice onto the run bar; it stays visible until resolved, and opens Settings.
    await notice.getByRole('button', { name: 'Hide' }).click();
    await expect(notice).toHaveCount(0);
    const attention = runBar.getByRole('button', { name: 'Feedback needs attention' });
    await expect(attention).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/attention-${size}.png` });
    await attention.click();
    await expect(page.getByRole('dialog', { name: 'Playtest feedback' }).getByTestId('fb-status')).toContainText('could not accept');
    expect(service.calls.map((c) => c.path)).toEqual(['/v1/access/redeem']);
    expect(service.escaped).toEqual([]);
  });
}

test('before connecting there is no in-game entry and nothing is requested', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const service = await fakeService(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Begin a run|Start a new run/ }).click();
  await expect(page.locator('.run-bar')).toBeVisible();
  await expect(page.locator('.run-bar').getByRole('button', { name: /Feedback/ })).toHaveCount(0);
  await expect(page.getByTestId('fb-notice')).toHaveCount(0);
  expect(service.calls).toEqual([]);
});
