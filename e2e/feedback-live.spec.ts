import { test, expect, type Page } from '@playwright/test';
import { FEEDBACK_ENDPOINT } from '../src/vendor/framebriar/adapters/browser/feedback-runtime.mjs';
import { chooseNode, newRun, nextChoices } from '../src/game/run';

// #121 on a supported (loopback) origin. Every service route is intercepted here: no request reaches
// the real service, and every value is fake.
const shots = process.env.FEEDBACK_SCREENSHOT_DIR;
const pad = (prefix: string) => (prefix + 'x'.repeat(43)).slice(0, 43);
const FAKE_INVITE = pad('fake-invite-');

interface Call { path: string; body: Record<string, unknown> | null }

interface ServiceOptions {
  gameId?: string;
  /** How the service answers a redemption: a grant (default), a 403 denial, or a dropped connection. */
  redeem?: 'grant' | 'deny' | 'drop';
  /** Lifetime of the granted enrollment; short values let a test reach "expired". */
  lifetimeMs?: number;
}

async function fakeService(page: Page, { gameId = 'thimble-and-thorn', redeem = 'grant', lifetimeMs = 30 * 86_400_000 }: ServiceOptions = {}) {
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
    if (path === '/v1/access/redeem' && redeem === 'deny') return route.fulfill({ status: 403, headers: cors });
    if (path === '/v1/access/redeem' && redeem === 'drop') return route.abort('connectionreset');
    // A short-lived grant never refreshes; the page reaches "expired" on its own.
    if (path === '/v1/access/refresh' && lifetimeMs < 3_600_000) return route.abort('connectionreset');
    if (path === '/v1/access/redeem' || path === '/v1/access/refresh') {
      const now = Date.now();
      const end = new Date(now + lifetimeMs).toISOString();
      return reply({
        v: 1, scopeVersion: 2, gameId, token: pad('fake-access-token-'), refreshToken: pad('fake-refresh-token-'),
        expiresAt: lifetimeMs < 3_600_000 ? end : new Date(now + 3_600_000).toISOString(), refreshExpiresAt: end,
      });
    }
    if (path === '/v1/access/disconnect') return reply({ v: 1, disconnected: true });
    if (path === '/v1/reports') return reply({ id: body?.id, gameId: body?.gameId, status: 'ready' });
    return route.fulfill({ status: 404, headers: cors });
  });
  return { calls, escaped };
}

/** Selectors from `targets` whose boxes intersect any visible element matching `selector`. */
async function overlaps(page: Page, selector: string, targets: string[]) {
  return page.evaluate(({ selector, targets }) => {
    const boxes = (s: string) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const mine = boxes(selector);
    return targets.filter((t) => boxes(t).some((b) => mine.some((m) => hit(m, b))));
  }, { selector, targets });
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
    expect(await overlaps(page, '.fb-entry', ['.board', '.hand']), 'entry clear of the board and hand').toEqual([]);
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
    await expect.poll(() => overlaps(page, '[data-testid="fb-notice"]', ['.title-actions']), 'notice clear of the title actions').toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/notice-${size}.png` });

    // During a run the notice folds into the run bar: never over the board or hand, still visible, opens Settings.
    await page.getByRole('button', { name: /Begin a run|Start a new run/ }).click();
    const runBar = page.locator('.run-bar');
    await expect(runBar.getByRole('button', { name: 'Feedback', exact: true }), 'no composer entry without capture').toHaveCount(0);
    await expect(notice).toHaveCount(0);
    const attention = runBar.getByRole('button', { name: 'Feedback needs attention' });
    await expect(attention).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/attention-${size}.png` });
    await attention.click();
    await expect(page.getByRole('dialog', { name: 'Playtest feedback' }).getByTestId('fb-status')).toContainText('could not accept');
    await page.getByRole('dialog', { name: 'Playtest feedback' }).getByRole('button', { name: 'Close' }).click();

    // Back at the title, Hide moves the notice onto the menu's Feedback button.
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(notice).toBeVisible();
    await notice.getByRole('button', { name: 'Hide' }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Feedback needs attention' })).toBeVisible();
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

// Every notice cause, including the longest copy (expired, access-required), at the smallest and largest desktop sizes.
const NOTICES: { name: string; options: ServiceOptions; text: RegExp; expire?: boolean }[] = [
  { name: 'wrong-game', options: { gameId: 'moonmoss-garden' }, text: /different game/ },
  { name: 'access-required', options: { redeem: 'deny' }, text: /no longer valid/ },
  { name: 'connection-uncertain', options: { redeem: 'drop' }, text: /could not confirm/ },
  { name: 'expired', options: { lifetimeMs: 2_500 }, text: /access expired/, expire: true },
];

for (const [width, height] of [[1280, 600], [2956, 1644]]) {
  for (const notice of NOTICES) {
    test(`${width}x${height}: a persisted ${notice.name} notice stays clear of the title content, board and hand`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const service = await fakeService(page, notice.options);
      await page.goto('/');
      const panel = await openSettings(page);
      await panel.getByLabel('Feedback invite code').fill(FAKE_INVITE);
      await panel.getByRole('button', { name: 'Connect', exact: true }).click();
      if (notice.expire) {
        await expect(panel.getByTestId('fb-status')).toContainText('Connected');
        await page.waitForTimeout(3_000);
      }
      await panel.getByRole('button', { name: 'Close' }).click();

      const fight = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
      await page.evaluate((run) => localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run)), fight);
      await page.reload();
      const floating = page.getByTestId('fb-notice');
      await expect(floating, 'shown at startup').toContainText(notice.text);
      expect(await overlaps(page, '[data-testid="fb-notice"]', ['.title-copy > *', '.how li', '.title-fan .card', '.title-burdock']), 'startup notice clear of the title content').toEqual([]);
      const box = (await floating.boundingBox())!;
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, 'startup notice inside the viewport').toBe(true);
      if (shots && notice.name === 'expired') await page.screenshot({ path: `${shots}/notice-expired-${width}x${height}.png` });

      await page.getByRole('button', { name: 'Continue run' }).click();
      await expect(page.locator('.hand .card')).toHaveCount(5);
      await expect(floating, 'folded into the run bar during a fight').toHaveCount(0);
      const attention = page.locator('.run-bar').getByRole('button', { name: 'Feedback needs attention' });
      await expect(attention).toBeVisible();
      await expect(attention).toHaveAttribute('title', notice.text);
      for (const selector of ['[data-testid="fb-notice"]', '.fb-attention', '.fb-entry', '.fb-overlay']) {
        expect(await overlaps(page, selector, ['.board', '.hand', '.hand .card']), `${selector} clear of the board and hand`).toEqual([]);
      }
      if (shots && notice.name === 'expired') await page.screenshot({ path: `${shots}/fight-notice-${width}x${height}.png` });
      expect(service.calls.filter((c) => c.path === '/v1/reports')).toEqual([]);
      expect(service.escaped).toEqual([]);
    });
  }
}
