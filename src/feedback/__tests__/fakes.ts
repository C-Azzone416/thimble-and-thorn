// Test doubles only. Every value here is obviously fake; nothing reaches a real service.
import { FEEDBACK_ENDPOINT } from '../../vendor/framebriar/adapters/browser/feedback-runtime.mjs';

export const ENDPOINT = FEEDBACK_ENDPOINT;
const pad = (prefix: string) => (prefix + 'x'.repeat(43)).slice(0, 43);
/** Matches the SDK's 43-character invite format, and is plainly not a real one. */
export const FAKE_INVITE = pad('fake-invite-');
export const FAKE_ACCESS = pad('fake-access-token-');
export const FAKE_REFRESH = pad('fake-refresh-token-');

type Notice = { state: string; expiresAt: string | null; enrolled: boolean; reason?: string };
interface EnrollmentRecord { revision: number; session?: { refreshToken: string; expiresAt: string }; notice?: Notice; enrollmentRef?: string }

/** An in-memory stand-in for the SDK's encrypted IndexedDB enrollment store, with the same contract. */
export function memoryStore(initial: EnrollmentRecord = { revision: 0 }) {
  let record: EnrollmentRecord = structuredClone(initial);
  const listeners = new Set<(revision: number) => void>();
  return {
    get record() { return structuredClone(record); },
    async read() {
      return {
        revision: record.revision,
        session: record.session ? { ...record.session } : null,
        ...(record.notice ? { notice: { ...record.notice } } : {}),
        ...(record.enrollmentRef ? { enrollmentRef: record.enrollmentRef } : {}),
      };
    },
    async reset({ expectedRevision, notice }: { expectedRevision?: number; notice?: Notice } = {}) {
      if (expectedRevision !== undefined && record.revision !== expectedRevision) return null;
      const keepRef = notice && notice.enrolled !== false && record.enrollmentRef ? { enrollmentRef: record.enrollmentRef } : {};
      record = { revision: record.revision + 1, ...(notice ? { notice: { ...notice, enrolled: notice.enrolled !== false } } : {}), ...keepRef };
      return record.revision;
    },
    async write(session: { refreshToken: string; expiresAt: string }, revision: number, { enrollmentRef }: { enrollmentRef?: string } = {}) {
      if (record.revision !== revision) return false;
      record = { revision, session: { ...session }, ...(enrollmentRef ? { enrollmentRef } : record.enrollmentRef ? { enrollmentRef: record.enrollmentRef } : {}) };
      return true;
    },
    async ensureEnrollmentRef(revision: number, candidate: string) {
      if (record.revision !== revision || !(record.session || (record.notice && record.notice.enrolled !== false))) return null;
      if (record.enrollmentRef) return record.enrollmentRef;
      record = { ...record, enrollmentRef: candidate };
      return candidate;
    },
    subscribe(fn: (revision: number) => void) { listeners.add(fn); return () => listeners.delete(fn); },
    close() { listeners.clear(); },
  };
}

interface Row { report: { id: string; gameId: string }; blob: Blob | null; enrollmentRef?: string; attempts?: number; nextAttemptAt?: number; code?: string; held?: boolean }

/** An in-memory stand-in for the SDK's IndexedDB outbox queue. */
export function memoryQueue(initial: Row[] = []) {
  let rows: Row[] = initial.map((r) => ({ ...r }));
  return {
    get rows() { return rows.map((r) => ({ ...r })); },
    async all() { return rows.map((r) => ({ ...r })); },
    async add(item: Row) {
      if (rows.some((r) => r.report.id === item.report.id)) return;
      if (rows.length >= 10) throw Object.assign(new Error('full'), { code: 'storage-full', stage: 'transaction' });
      rows.push({ ...item, attempts: 0, nextAttemptAt: 0 });
    },
    async remove(id: string) { rows = rows.filter((r) => r.report.id !== id); },
    async clear() { rows = []; },
    async patch(id: string, change: (row: Row) => Row) {
      const i = rows.findIndex((r) => r.report.id === id);
      if (i < 0) return false;
      rows[i] = change({ ...rows[i] });
      return true;
    },
    async removeIfSame(ids: string[], select: (row: Row) => boolean) {
      const picked = rows.filter(select).map((r) => r.report.id);
      if (picked.length !== ids.length || !ids.every((id) => picked.includes(id))) return false;
      rows = rows.filter((r) => !ids.includes(r.report.id));
      return true;
    },
    async defer(id: string, change: { attempts: number; nextAttemptAt: number; code: string }) {
      rows = rows.map((r) => (r.report.id === id ? { ...r, ...change } : r));
    },
  };
}

export interface ServiceCall { url: string; method: string; body: unknown }

/**
 * A fake service: answers only the SDK's routes under its fixed endpoint, records every call,
 * and fails the test on anything else. Replies are configurable per route.
 */
export function fakeService(options: {
  now?: () => number;
  redeem?: (body: { [key: string]: unknown }) => Response | Promise<Response>;
  refresh?: () => Response | Promise<Response>;
  report?: (body: { id: string; gameId: string }) => Response | Promise<Response>;
} = {}) {
  const now = options.now ?? Date.now;
  const calls: ServiceCall[] = [];
  const stray: string[] = [];
  const grant = (gameId = 'thimble-and-thorn') => json({
    v: 1, scopeVersion: 2, gameId, token: FAKE_ACCESS, refreshToken: FAKE_REFRESH,
    expiresAt: new Date(now() + 3_600_000).toISOString(),
    refreshExpiresAt: new Date(now() + 30 * 86_400_000).toISOString(),
  });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    if (!url.startsWith(`${ENDPOINT}/v1/`)) { stray.push(url); throw new TypeError('blocked by test: not a service route'); }
    calls.push({ url: url.slice(ENDPOINT.length), method, body });
    const path = url.slice(ENDPOINT.length);
    if (path === '/v1/access/redeem') return options.redeem ? options.redeem(body) : grant();
    if (path === '/v1/access/refresh') return options.refresh ? options.refresh() : grant();
    if (path === '/v1/access/disconnect') return json({ v: 1, disconnected: true });
    if (path === '/v1/reports' && method === 'POST') {
      return options.report ? options.report(body) : json({ id: body.id, gameId: body.gameId, status: 'ready' });
    }
    stray.push(url);
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, calls, stray, grant };
}

export function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
}

/** Resolves once the condition holds, polling the microtask/timer queue. */
export async function until(condition: () => boolean | Promise<boolean>, timeoutMs = 2000) {
  const end = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > end) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 5));
  }
}
