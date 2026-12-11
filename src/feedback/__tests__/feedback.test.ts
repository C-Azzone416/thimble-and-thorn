import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEnrollmentStore } from '../../vendor/framebriar/adapters/browser/enrollment-store.mjs';
import { createPlaytestAccess } from '../../vendor/framebriar/adapters/browser/playtest-access.mjs';
import {
  AUTOMATIC_CAPTURE_ENABLED, CONSOLE_CAPTURE_ENABLED, GAME_ID, SCREENSHOTS_ENABLED, TELEMETRY_ENABLED, buildShaFrom,
} from '../config';
import { EXPORT_ONLY, noticeText } from '../copy';
import { captureContext, prepareTextReport } from '../report';
import { createFeedbackRuntime, type FeedbackRuntime, type Receipt } from '../runtime';
import { ENDPOINT, FAKE_INVITE, FAKE_REFRESH, fakeService, json, memoryQueue, memoryStore, until } from './fakes';

// Every network path is intercepted. The global fetch (used by the SDK's report transport) is the same
// fake service, and anything that isn't a service route fails the test.
const ORIGIN = 'https://playtest.example';
let runtimes: FeedbackRuntime[] = [];
let blocked: string[] = [];

beforeEach(() => {
  blocked = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => { blocked.push(String(input)); throw new TypeError('network disabled in tests'); }));
});
afterEach(() => {
  for (const runtime of runtimes) runtime.dispose();
  runtimes = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function live(options: Parameters<typeof fakeService>[0] & { store?: ReturnType<typeof memoryStore>; queue?: ReturnType<typeof memoryQueue>; online?: () => boolean } = {}) {
  const service = fakeService(options);
  vi.stubGlobal('fetch', service.fetchImpl);
  const store = options.store ?? memoryStore();
  const queue = options.queue ?? memoryQueue();
  const receipts: Receipt[] = [];
  const runtime = createFeedbackRuntime({
    origin: ORIGIN, fetchImpl: service.fetchImpl, store, queue, events: undefined,
    retryDelay: async () => {}, isOnline: options.online ?? (() => true),
  });
  runtimes.push(runtime);
  if (runtime.mode !== 'live') throw new Error('expected a live runtime');
  runtime.onReceipt((r) => receipts.push(r));
  return { runtime, access: runtime.access, outbox: runtime.outbox, service, store, queue, receipts };
}

async function openAndSend(rt: ReturnType<typeof live>, notes = 'The trader button felt hidden.') {
  const { enrollmentRef } = await rt.access.enrollmentState();
  const prepared = await prepareTextReport(captureContext({ scene: 'The Hedge/fight', seed: 42 }), notes);
  const saved = await rt.outbox.enqueue({ report: prepared.report, media: null, enrollmentRef, includeDiagnostics: false });
  return { prepared, saved };
}

describe('origin gate', () => {
  for (const origin of ['null', 'file://', undefined, 'http://playtest.example', 'http://192.168.1.4:5173']) {
    it(`${String(origin)} is export-only and constructs nothing`, () => {
      const indexedDB = { open: vi.fn(() => { throw new Error('must not open storage'); }) };
      const runtime = createFeedbackRuntime({ origin, indexedDB });
      runtimes.push(runtime);
      expect(runtime.mode).toBe('export-only');
      expect(runtime.access).toBeNull();
      expect(runtime.outbox).toBeNull();
      runtime.start();
      expect(indexedDB.open).not.toHaveBeenCalled();
      expect(blocked).toEqual([]);
    });
  }

  it('the export-only copy covers files, sandboxed previews and non-secure pages', () => {
    expect(EXPORT_ONLY).toMatch(/from a file/);
    expect(EXPORT_ONLY).toMatch(/sandboxed preview/);
    expect(EXPORT_ONLY).toMatch(/web address that isn’t https/);
    expect(EXPORT_ONLY).not.toMatch(/Framebriar/i);
  });

  it('https and loopback origins are live', () => {
    for (const origin of ['https://playtest.example', 'http://127.0.0.1:4173', 'http://localhost:5173']) {
      const runtime = createFeedbackRuntime({ origin, store: memoryStore(), queue: memoryQueue(), events: undefined });
      runtimes.push(runtime);
      expect(runtime.mode, origin).toBe('live');
    }
  });
});

describe('explicit opt-in', () => {
  it('starting never enrolls, captures or sends', async () => {
    const rt = live();
    rt.runtime.start();
    await until(() => rt.access.status().state === 'disconnected');
    await rt.outbox.resume();
    expect(rt.access.status().canCapture).toBe(false);
    expect(rt.service.calls).toEqual([]);
    expect(blocked).toEqual([]);
  });

  it('nothing can be queued before enrollment', async () => {
    const rt = live();
    rt.runtime.start();
    await until(() => rt.access.status().state === 'disconnected');
    await expect(openAndSend(rt)).rejects.toMatchObject({ code: 'enrollment-changed' });
    expect(rt.queue.rows).toEqual([]);
    expect(rt.service.calls).toEqual([]);
  });

  it('connecting sends only the redemption; a report goes only after an explicit Send', async () => {
    const rt = live();
    rt.runtime.start();
    expect(await rt.access.connect(FAKE_INVITE)).toBe(true);
    await until(() => rt.access.status().connected);
    await rt.outbox.resume();
    expect(rt.service.calls.map((c) => c.url)).toEqual(['/v1/access/redeem']);
    expect(rt.service.calls[0].body).toMatchObject({ gameId: GAME_ID, scopeVersion: 2 });
    expect(rt.access.status().canCapture).toBe(true);

    const { saved } = await openAndSend(rt);
    expect(saved).toMatchObject({ gameId: GAME_ID, status: 'saved-local', sent: false });
    await until(() => rt.receipts.length === 1);
    expect(rt.receipts[0]).toMatchObject({ id: saved.id, gameId: GAME_ID, status: 'ready' });
    expect(rt.service.calls.map((c) => c.url)).toEqual(['/v1/access/redeem', '/v1/reports']);
    expect(rt.queue.rows).toEqual([]);
  });
});

describe('invitations (mocked receipts)', () => {
  it('a malformed code is refused locally without any request', async () => {
    const rt = live();
    rt.runtime.start();
    expect(await rt.access.connect('fake-invite-too-short')).toBe(false);
    expect(rt.service.calls).toEqual([]);
  });

  it('an invalid or expired invitation (service denies it) grants nothing', async () => {
    const rt = live({ redeem: () => json({ error: 'invitation-expired' }, 403) });
    rt.runtime.start();
    expect(await rt.access.connect(FAKE_INVITE)).toBe(false);
    const status = rt.access.status();
    expect(status).toMatchObject({ state: 'access-required', connected: false, canCapture: false, notice: 'access-required' });
    expect(noticeText(status)).toMatch(/no longer valid/);
    expect(rt.store.record.session).toBeUndefined();
  });

  it('a wrong-game reply is rejected and stores nothing', async () => {
    const rt = live({ redeem: () => fakeService().grant('moonmoss-garden') });
    rt.runtime.start();
    expect(await rt.access.connect(FAKE_INVITE)).toBe(false);
    const status = rt.access.status();
    expect(status).toMatchObject({ state: 'enrollment-response-rejected', noticeReason: 'wrong-game', canCapture: false });
    expect(noticeText(status)).toMatch(/different game/);
    expect(rt.store.record.session).toBeUndefined();
  });

  it('offline at Connect: no enrollment, a visible notice and no automatic retry later', async () => {
    const rt = live({ redeem: () => { throw new TypeError('offline'); } });
    rt.runtime.start();
    expect(await rt.access.connect(FAKE_INVITE)).toBe(false);
    expect(rt.access.status()).toMatchObject({ notice: 'connection-uncertain', canCapture: false });
    const attempts = rt.service.calls.length;
    expect(attempts).toBe(3); // the SDK's own same-attempt retries inside one Connect
    await new Promise((r) => setTimeout(r, 50));
    expect(rt.service.calls.length).toBe(attempts);
  });

  it('an expired enrollment keeps local saving, shows a notice and sends nothing', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const store = memoryStore({ revision: 3, session: { refreshToken: FAKE_REFRESH, expiresAt: past }, enrollmentRef: '6f1c1e9e-5d0e-4b8a-9a43-1f2d3c4b5a69' });
    const rt = live({ store });
    rt.runtime.start();
    await until(() => rt.access.status().state === 'expired');
    expect(rt.access.status()).toMatchObject({ notice: 'expired', canCapture: true, connected: false });
    const { saved } = await openAndSend(rt);
    expect(saved.status).toBe('saved-local');
    await rt.outbox.resume();
    expect(rt.service.calls.filter((c) => c.url === '/v1/reports')).toEqual([]);
    expect(rt.queue.rows).toHaveLength(1);
  });

  it('the invitation is never stored or logged', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
    const rt = live();
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    await until(() => rt.access.status().connected);
    await rt.access.disconnect();
    expect(JSON.stringify(rt.store.record)).not.toContain(FAKE_INVITE);
    for (const spy of logs) expect(JSON.stringify(spy.mock.calls)).not.toContain(FAKE_INVITE);
    // The only place the invitation goes is the redemption body.
    expect(rt.service.calls.filter((c) => JSON.stringify(c.body).includes(FAKE_INVITE)).map((c) => c.url)).toEqual(['/v1/access/redeem']);
  });

  it('Disconnect forgets the enrollment and hides capture', async () => {
    const rt = live();
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    expect(await rt.access.disconnect()).toEqual({ forgotten: true, revoked: true });
    expect(rt.access.status()).toMatchObject({ state: 'disconnected', canCapture: false });
    expect(rt.store.record.session).toBeUndefined();
  });
});

describe('offline delivery', () => {
  it('saves locally while offline and sends once when back online', async () => {
    let online = true;
    const rt = live({ online: () => online });
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    online = false;
    const { saved } = await openAndSend(rt);
    expect(saved).toMatchObject({ status: 'saved-local', sent: false });
    await rt.outbox.resume();
    expect(rt.receipts).toEqual([]);
    expect(rt.queue.rows).toHaveLength(1);
    online = true;
    await rt.outbox.resume();
    await until(() => rt.receipts.length === 1);
    expect(rt.service.calls.filter((c) => c.url === '/v1/reports')).toHaveLength(1);
    expect(rt.queue.rows).toEqual([]);
  });

  it('a failed send keeps the report and claims nothing', async () => {
    const rt = live({ report: () => { throw new TypeError('offline'); } });
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    await openAndSend(rt);
    await until(() => rt.service.calls.some((c) => c.url === '/v1/reports'));
    await until(() => rt.queue.rows[0]?.attempts === 1);
    expect(rt.receipts).toEqual([]);
  });
});

describe('no cross-game delivery', () => {
  it('a receipt naming another game is not accepted and the report stays', async () => {
    const rt = live({ report: (body) => json({ id: body.id, gameId: 'moonmoss-garden', status: 'ready' }) });
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    await openAndSend(rt);
    await until(() => rt.queue.rows[0]?.code === 'invalid-ack');
    expect(rt.receipts).toEqual([]);
  });

  it('another game’s report in this store is never sent', async () => {
    const store = memoryStore();
    const queue = memoryQueue();
    const rt = live({ store, queue });
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    const { enrollmentRef } = await rt.access.enrollmentState();
    await queue.add({ report: { id: '0b5d7b3e-8a54-4b47-9f0f-3c9e2a1d6b70', gameId: 'moonmoss-garden' }, blob: null, enrollmentRef: enrollmentRef! });
    await rt.outbox.resume();
    await until(() => queue.rows[0]?.code === 'permanent');
    expect(rt.service.calls.filter((c) => c.url === '/v1/reports')).toEqual([]);
  });

  it('a report for another game is refused before it is saved', async () => {
    const rt = live();
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    const { enrollmentRef } = await rt.access.enrollmentState();
    const prepared = await prepareTextReport({ ...captureContext({ scene: 'title' }), gameId: 'moonmoss-garden' }, 'note');
    await expect(rt.outbox.enqueue({ report: prepared.report, media: null, enrollmentRef })).rejects.toMatchObject({ code: 'invalid-input' });
    expect(rt.queue.rows).toEqual([]);
  });

  it('the SDK refuses a malformed game id', () => {
    expect(() => createPlaytestAccess({ gameId: 'Moonmoss Garden', origin: ORIGIN, store: memoryStore() })).toThrow();
  });

  it('storage names are scoped to this game', () => {
    const enrollment = createEnrollmentStore({ endpoint: ENDPOINT, gameId: GAME_ID, BroadcastChannel: undefined });
    expect(enrollment.name).toBe(`framebriar-enrollment-v2-${encodeURIComponent(ENDPOINT)}-thimble-and-thorn`);
    enrollment.close();
    const runtime = createFeedbackRuntime({ origin: ORIGIN, store: memoryStore(), events: undefined });
    runtimes.push(runtime);
    const queueName = (runtime.outbox as unknown as { storage: { name: string } }).storage.name;
    expect(queueName).toBe(`framebriar-v1-outbox-v2-${encodeURIComponent(ENDPOINT)}-thimble-and-thorn`);
    expect(`${enrollment.name} ${queueName}`).not.toMatch(/moonmoss/);
  });
});

describe('telemetry and capture stay off', () => {
  it('has no switch turned on', () => {
    expect([TELEMETRY_ENABLED, AUTOMATIC_CAPTURE_ENABLED, CONSOLE_CAPTURE_ENABLED, SCREENSHOTS_ENABLED]).toEqual([false, false, false, false]);
  });

  it('a full connect-and-send makes no telemetry request and carries no diagnostics or traces', async () => {
    const rt = live();
    rt.runtime.start();
    await rt.access.connect(FAKE_INVITE);
    await openAndSend(rt);
    await until(() => rt.receipts.length === 1);
    expect(rt.service.calls.filter((c) => /telemetry|otlp/.test(c.url))).toEqual([]);
    const report = rt.service.calls.find((c) => c.url === '/v1/reports')!.body as Record<string, unknown>;
    expect(report).toMatchObject({ gameId: GAME_ID, media: null, breadcrumbs: [] });
    expect(report).not.toHaveProperty('diagnostics');
    expect(report).not.toHaveProperty('traceId');
    expect(rt.service.stray).toEqual([]);
  });
});

describe('local export without enrollment', () => {
  it('prepares a text-only report file with no network or storage', async () => {
    const prepared = await prepareTextReport(captureContext({ scene: 'title', seed: 'acorn' }, () => Date.parse('2026-12-10T12:00:00Z')), 'Help panel overlaps the map.');
    expect(prepared.media).toBeNull();
    expect(prepared.filenames.media).toBeNull();
    expect(prepared.filenames.metadata).toMatch(/^thimble-and-thorn-[0-9a-f-]{36}\.json$/);
    const file = JSON.parse(await prepared.metadata.text());
    expect(file).toMatchObject({ v: 1, gameId: GAME_ID, scene: 'title', seed: 'acorn', notes: 'Help panel overlaps the map.', media: null, capturedAt: '2026-12-10T12:00:00.000Z' });
    expect(blocked).toEqual([]);
  });

  it('refuses an empty note', async () => {
    await expect(prepareTextReport(captureContext({ scene: 'title' }), '   ')).rejects.toThrow();
  });
});

describe('build identity', () => {
  it('uses a real commit or null', () => {
    expect(buildShaFrom('72af7f8')).toBe('72af7f8');
    expect(buildShaFrom('main')).toBeNull();
    expect(buildShaFrom(undefined)).toBeNull();
  });
});
