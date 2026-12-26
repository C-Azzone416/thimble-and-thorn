import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { APPROVED_BINDING } from '../binding';
import { FeedbackButton, FeedbackRoot, connectionText } from '../Feedback';
import { captureContext, exportNote, NOTES_LIMIT, reviewedNotes } from '../report';
import { createFeedbackRuntime, exportRuntime, type AccessView, type FeedbackRuntime, type FeedbackSdk } from '../runtime';

let trap: ReturnType<typeof vi.fn<typeof fetch>>;
const cleanup: Array<() => void> = [];
beforeEach(() => {
  trap = vi.fn<typeof fetch>(async () => { throw new Error('No test network allowed'); }); vi.stubGlobal('fetch', trap);
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(() => { for (const fn of cleanup.splice(0)) fn(); expect(trap).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

function synthetic() {
  const accessListeners = new Set<() => void>();
  let view: AccessView = { state: 'disconnected', connected: false, canCapture: false, notice: null };
  let ref: string | null = null;
  let receipt: (value: { id: string; gameId: string; status: string }) => void = () => {};
  let failure: string | null = null;
  const queue: string[] = [];
  const update = (patch: Partial<AccessView>) => { view = { ...view, ...patch }; for (const fn of accessListeners) fn(); };
  const connect = vi.fn(async () => { ref = 'synthetic-enrollment'; update({ state: 'connected', connected: true, canCapture: true }); return true; });
  let sequence = 0;
  const prepare = vi.fn(async (_options: unknown) => ({ report: { id: `synthetic-report-${++sequence}` }, media: null }));
  const sdk: FeedbackSdk = {
    supportedPlaytestOrigin: vi.fn(origin => origin.startsWith('https://')),
    createPlaytestAccess: vi.fn(() => ({ endpoint: 'https://synthetic.invalid', status: () => view,
      subscribe(fn: () => void) { accessListeners.add(fn); return () => { accessListeners.delete(fn); }; },
      start: vi.fn(async () => {}), stop: vi.fn(), dispose: vi.fn(), connect,
      async disconnect() { ref = null; update({ state: 'disconnected', connected: false, canCapture: false }); return { forgotten: true, revoked: true }; },
      async enrollmentState() { return { enrollmentRef: ref }; },
    })),
    createDurableFeedback: vi.fn(options => {
      receipt = options.onReceipt as typeof receipt;
      return { status: () => ({ items: queue.length, heldForEnrollment: 0 }), subscribe: () => () => {},
        start: vi.fn(async () => {}), stop: vi.fn(),
        async enqueue(args: { report: { id: string } }) {
          if (failure) throw { code: failure }; queue.push(args.report.id);
          return { id: args.report.id, gameId: 'thimble-and-thorn', status: 'saved-local', sent: false };
        },
      };
    }), prepareLocalFeedback: prepare,
  };
  const binding = { gameId: 'thimble-and-thorn', origins: ['https://synthetic.invalid'] };
  const runtime = createFeedbackRuntime({ sdk, binding, origin: binding.origins[0], transport: { fetchImpl: trap, send: trap } });
  cleanup.push(() => runtime.dispose());
  return { sdk, runtime, queue, connect, prepare, update, binding,
    setRef(value: string) { ref = value; }, fail(code: string | null) { failure = code; },
    receipt(id: string, gameId = binding.gameId) { receipt({ id, gameId, status: 'ready' }); },
  };
}
const note = () => captureContext({ scene: 'The Hedge/fight', seed: 42 }, () => 0);

describe('private dependency boundary', () => {
  it('keeps the approved binding null and exports without an SDK or storage', async () => {
    expect(APPROVED_BINDING).toBeNull();
    const runtime = createFeedbackRuntime({ sdk: null, binding: null, origin: 'https://example.invalid' });
    expect(runtime.status().available).toBe(false); runtime.start();
    await expect(runtime.connect('synthetic')).rejects.toThrow(/unavailable/);
    const file = exportNote(note(), 'The map is hard to read.');
    expect(JSON.parse(await file.blob.text())).toMatchObject({ gameId: 'thimble-and-thorn', notes: 'The map is hard to read.', media: null });
  });
  it('constructs no SDK factories for a null binding or wrong origin', () => {
    const fake = synthetic(); vi.mocked(fake.sdk.createPlaytestAccess).mockClear(); vi.mocked(fake.sdk.createDurableFeedback).mockClear();
    expect(createFeedbackRuntime({ sdk: fake.sdk, binding: null, origin: fake.binding.origins[0] }).status().available).toBe(false);
    expect(createFeedbackRuntime({ sdk: fake.sdk, binding: fake.binding, origin: 'https://wrong.invalid', transport: { fetchImpl: trap, send: trap } }).status().available).toBe(false);
    expect(fake.sdk.createPlaytestAccess).not.toHaveBeenCalled(); expect(fake.sdk.createDurableFeedback).not.toHaveBeenCalled();
    expect(() => createFeedbackRuntime({ sdk: fake.sdk, binding: fake.binding, origin: fake.binding.origins[0] })).toThrow(/mocked/);
  });
});
describe('game-owned wrapper with synthetic SDK only', () => {
  it('start does not connect and malformed invitations are refused before the SDK', async () => {
    const fake = synthetic(); fake.runtime.start(); fake.runtime.start();
    expect(fake.connect).not.toHaveBeenCalled();
    await expect(fake.runtime.connect('too-short')).rejects.toThrow(/invite/);
    expect(fake.connect).not.toHaveBeenCalled();
    await expect(fake.runtime.send('note', note(), 'not-enrolled')).rejects.toThrow(/connection changed/);
  });
  it('saves locally without claiming received; only the matching report/game acknowledges', async () => {
    const fake = synthetic(); const received = vi.fn(); fake.runtime.onReceived(received);
    await fake.runtime.connect('SYNTHETIC'.padEnd(43, '_'));
    await fake.runtime.send('A useful note.', note(), (await fake.runtime.openEnrollment())!);
    expect(fake.queue).toHaveLength(1); expect(received).not.toHaveBeenCalled();
    fake.receipt('unknown'); fake.receipt(fake.queue[0], 'other-game'); expect(received).not.toHaveBeenCalled();
    fake.receipt(fake.queue[0]); fake.receipt(fake.queue[0]); expect(received).toHaveBeenCalledTimes(1);
    expect(fake.prepare.mock.calls[0]).toEqual([{ blob: null, captureContext: note(), notes: 'A useful note.' }]);
  });
  it('offline/expired access preserves local saving; storage failure retains the retry id', async () => {
    const fake = synthetic(); await fake.runtime.connect('SYNTHETIC'.padEnd(43, '_'));
    fake.update({ state: 'expired', connected: false, notice: 'expired' });
    expect(connectionText(fake.runtime.status())).toMatch(/expired/);
    const context = note(), ref = (await fake.runtime.openEnrollment())!;
    fake.fail('storage-uncertain'); await expect(fake.runtime.send('note', context, ref)).rejects.toThrow(/confirm/);
    fake.fail(null); await fake.runtime.send('note', context, ref); expect(fake.prepare).toHaveBeenCalledTimes(1);
    await fake.runtime.disconnect(); expect(fake.runtime.status().canSend).toBe(false);
  });
  it('rejects changed enrollment and cross-game context before preparation', async () => {
    const fake = synthetic(); await fake.runtime.connect('SYNTHETIC'.padEnd(43, '_'));
    await expect(fake.runtime.send('note', { ...note(), gameId: 'other' }, 'synthetic-enrollment')).rejects.toThrow();
    fake.setRef('new-ref'); await expect(fake.runtime.send('note', note(), 'synthetic-enrollment')).rejects.toThrow();
    expect(fake.prepare).not.toHaveBeenCalled();
  });
  it('refuses denied/uncertain connections without exposing raw SDK errors', async () => {
    const fake = synthetic(); fake.connect.mockResolvedValueOnce(false);
    await expect(fake.runtime.connect('SYNTHETIC'.padEnd(43, '_'))).rejects.toThrow(/could not be confirmed/);
    expect(fake.runtime.status().connected).toBe(false);
    fake.connect.mockRejectedValueOnce(new Error('SYNTHETIC-SECRET-DO-NOT-SHOW'));
    await expect(fake.runtime.connect('SYNTHETIC'.padEnd(43, '_'))).rejects.toThrow('Connection could not be confirmed. Check Feedback settings.');
  });
  it('redacts credential-shaped text in independent exports and rejects blank notes', async () => {
    const file = exportNote(note(), `The map froze. ${'SYNTHETIC'.padEnd(43, '_')}`);
    const text = await file.blob.text(); expect(text).not.toContain('SYNTHETIC'); expect(text).toContain('[removed]');
    expect(() => exportNote(note(), '  ')).toThrow();
  });
  it('redacts before the cap so a straddling credential cannot leak a prefix', () => {
    const prefix = 'x '.repeat(990);
    const token = 'SYNTHETIC_STRADDLING_'.padEnd(64, 'x');
    const text = reviewedNotes(prefix + token);
    expect(text).toBe(prefix + '[removed]');
    expect(text).not.toContain('SYNTHETIC'); expect(text.length).toBeLessThanOrEqual(NOTES_LIMIT);
  });
  it('drops token-shaped fragments at the cap, including browser-pretruncated input', () => {
    const prefix = 'x '.repeat(995);
    expect(reviewedNotes(prefix + 'SYNTHETICx')).toBe(prefix.trimEnd());
    expect(reviewedNotes(prefix + 'SYNTHETICxmore')).toBe(prefix.trimEnd());
    const leading = ' '.repeat(100) + 'x '.repeat(945);
    expect(reviewedNotes(leading + 'SYNTHETICx')).toBe(leading.trim());
  });
  it('removes common GitHub prefixes, dotted token shapes and long base64url runs', () => {
    for (const token of ['ghp_SYNTHETIC', 'gho_SYNTHETIC', 'github_pat_SYNTHETIC',
      'SYNTHETIC.header.signature', 'x'.repeat(32), 'x'.repeat(43), 'x'.repeat(64)]) {
      expect(reviewedNotes('Useful note ' + token)).toBe('Useful note [removed]');
      expect(() => reviewedNotes(token)).toThrow();
    }
    expect(reviewedNotes('The map button was hard to find.')).toBe('The map button was hard to find.');
  });
  it('keeps ordinary dotted versions, filenames, domains and addresses', () => {
    for (const note of ['Broke in version 1.2.3', 'Broke in 1.2.3.', 'The link www.example.com failed',
      'I loaded save.v2.json', 'My file is thimble-save.backup.json.', 'The host was 192.168.0.1']) {
      expect(reviewedNotes(note)).toBe(note);
    }
  });
  it('removes dotted credential shapes, including before sentence punctuation', () => {
    for (const token of ['eyJfake.eyJfake.sig', 'SYNTHETIC.header.signature', 'SYNTHETICIDENTIFIER.FAKE.SYNTHETICSIGNATURE']) {
      expect(reviewedNotes('Useful note ' + token)).toBe('Useful note [removed]');
      expect(reviewedNotes(`Useful note ${token}. More`)).toBe('Useful note [removed]. More');
    }
  });
  it('removes dotted tokens with a short first part and a long last part', () => {
    for (const parts of [['ab', 'x'.repeat(6), 'y'.repeat(27)], ['v1', 'x'.repeat(24), 'y'.repeat(24)],
      ['v2', 'eyJfake', 'y'.repeat(22)], ['v3', 'x'.repeat(22), 'y'.repeat(43)]]) {
      expect(reviewedNotes('Useful note ' + parts.join('.'))).toBe('Useful note [removed]');
    }
  });
});
describe('feedback UI', () => {
  function mount(runtime: FeedbackRuntime) {
    let renderer: ReactTestRenderer;
    act(() => { renderer = create(<FeedbackRoot runtime={runtime}><FeedbackButton scene="title" /></FeedbackRoot>,
      { createNodeMock: element => element.type === 'dialog' ? { showModal() {}, close() {} } : { value: '', focus() {} } }); });
    cleanup.push(() => act(() => renderer.unmount()));
    act(() => renderer.root.findByType('button').props.onClick());
    return renderer!;
  }
  it('offers export and no invitation or Send controls without an SDK', () => {
    const renderer = mount(exportRuntime());
    expect(renderer.root.findAllByType('input')).toHaveLength(0);
    expect(renderer.root.findAllByType('button').map(button => button.children.join(''))).toContain('Save to file');
    expect(renderer.root.findAllByType('button').map(button => button.children.join(''))).not.toContain('Send');
  });
  it('keeps the note after a failed local save and never claims receipt', async () => {
    const fake = synthetic(); await fake.runtime.connect('SYNTHETIC'.padEnd(43, '_'));
    const renderer = mount(fake.runtime);
    await act(async () => {});
    act(() => renderer.root.findByType('textarea').props.onChange({ target: { value: 'Map froze.' } }));
    fake.fail('storage-full');
    await act(async () => { renderer.root.findAllByType('button').find(button => button.children.join('') === 'Send')!.props.onClick(); });
    expect(renderer!.root.findByType('textarea').props.value).toBe('Map froze.');
    expect(renderer!.root.findAllByProps({ role: 'alert' })[0].children.join('')).toMatch(/storage is full/);
    expect(JSON.stringify(renderer!.toJSON())).not.toMatch(/developer received/);
    fake.fail(null);
    await act(async () => { renderer.root.findAllByType('button').find(button => button.children.join('') === 'Send')!.props.onClick(); });
    expect(renderer.root.findByType('textarea').props.value).toBe('');
    expect(JSON.stringify(renderer.toJSON())).toContain('Saved on this device.');
    expect(JSON.stringify(renderer.toJSON())).not.toContain('developer received');
    act(() => fake.receipt(fake.queue[0]));
    expect(JSON.stringify(renderer.toJSON())).toContain('developer received');
  });
});
