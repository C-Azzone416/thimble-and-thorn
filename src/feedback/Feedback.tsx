import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DISCLOSURE, EXPORT_HINT, EXPORT_ONLY, enqueueErrorText, noticeText, statusText } from './copy';
import { NOTES_LIMIT, captureContext, downloadBlob, prepareTextReport, type FeedbackScene } from './report';
import { bindPageLifecycle, getFeedbackRuntime, type AccessStatus, type FeedbackRuntime, type OutboxStatus, type Receipt } from './runtime';
import './feedback.css';

const INVITE = /^[A-Za-z0-9_-]{43}$/;

interface FeedbackState {
  runtime: FeedbackRuntime;
  access: AccessStatus | null;
  outbox: OutboxStatus | null;
  lastReceipt: Receipt | null;
  /** The current notice's text, or null. */
  notice: string | null;
  noticeHidden: boolean;
  hideNotice(): void;
  /** True while the game's run bar is on screen; the floating notice then folds into it. */
  inRun: boolean;
  registerRunBar(): () => void;
  openPanel(scene?: FeedbackScene): void;
  openComposer(scene: FeedbackScene): void;
}

const FeedbackContext = createContext<FeedbackState | null>(null);

function useFeedback(): FeedbackState | null {
  return useContext(FeedbackContext);
}

/**
 * Wraps the game once, for the application's lifetime. Renders the startup notice and the
 * feedback overlays outside the game's own screens, so the game's components need only two small hooks.
 */
export function FeedbackRoot({ children, runtime: given }: { children: ReactNode; runtime?: FeedbackRuntime }) {
  const [runtime] = useState(() => given ?? getFeedbackRuntime());
  const [access, setAccess] = useState<AccessStatus | null>(() => runtime.access?.status() ?? null);
  const [outbox, setOutbox] = useState<OutboxStatus | null>(() => runtime.outbox?.status() ?? null);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(null);
  const [panel, setPanel] = useState<FeedbackScene | null>(null);
  const [composer, setComposer] = useState<FeedbackScene | null>(null);
  const notice = access ? noticeText(access) : null;
  const [noticeHidden, setNoticeHidden] = useState(false);
  const [runBars, setRunBars] = useState(0);
  const [registerRunBar] = useState(() => () => {
    setRunBars((n) => n + 1);
    return () => setRunBars((n) => n - 1);
  });
  // A new notice opens fully again.
  useEffect(() => { setNoticeHidden(false); }, [notice]);

  useEffect(() => {
    const unsubscribe = [
      runtime.access?.subscribe(setAccess),
      runtime.outbox?.subscribe(setOutbox),
      runtime.onReceipt(setLastReceipt),
    ];
    runtime.start();
    const unbind = bindPageLifecycle(runtime);
    return () => {
      unbind();
      // Unmounting stops owned work; it never disconnects or forgets reports.
      runtime.stop();
      for (const fn of unsubscribe) fn?.();
    };
  }, [runtime]);

  // The in-game entry follows canCapture; if access is lost mid-review, close it.
  useEffect(() => { if (composer && !access?.canCapture) setComposer(null); }, [composer, access?.canCapture]);

  const value: FeedbackState = {
    runtime,
    access,
    outbox,
    lastReceipt,
    notice,
    noticeHidden,
    hideNotice: () => setNoticeHidden(true),
    inRun: runBars > 0,
    registerRunBar,
    openPanel: (scene = { scene: 'menu' }) => { setComposer(null); setPanel(scene); },
    openComposer: (scene) => { if (runtime.access?.status().canCapture) { setPanel(null); setComposer(scene); } },
  };

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {panel && <FeedbackPanel scene={panel} onClose={() => setPanel(null)} />}
      {composer && (
        <FeedbackDialog label="Send feedback" onClose={() => setComposer(null)}>
          {(close) => <Composer scene={composer} canSend onDone={close} />}
        </FeedbackDialog>
      )}
    </FeedbackContext.Provider>
  );
}

/** Always present in the menu: opens Feedback settings (connect, disconnect, save to file). */
export function FeedbackMenuButton() {
  const feedback = useFeedback();
  if (!feedback) return null;
  const attention = !!feedback.notice && feedback.noticeHidden;
  return (
    <button type="button" className={attention ? 'btn fb-attention' : 'btn'} title={attention ? feedback.notice! : undefined}
      onClick={() => feedback.openPanel({ scene: 'title' })}>
      {attention ? 'Feedback needs attention' : 'Feedback'}
    </button>
  );
}

/**
 * The in-game entry, in the run bar. The composer entry is shown only while the SDK says capture is allowed.
 * During a run an unresolved notice always shows here as "needs attention" (never over the board or hand)
 * and opens Feedback settings instead.
 */
export function FeedbackEntry(scene: FeedbackScene) {
  const feedback = useFeedback();
  const register = feedback?.registerRunBar;
  useEffect(() => register?.(), [register]);
  if (!feedback) return null;
  if (feedback.notice) {
    return (
      <button type="button" className="btn small quiet fb-attention" title={feedback.notice} onClick={() => feedback.openPanel(scene)}>
        Feedback needs attention
      </button>
    );
  }
  if (!feedback.access?.canCapture) return null;
  return (
    <button type="button" className="btn small quiet fb-entry" onClick={() => feedback.openComposer(scene)}>
      Feedback
    </button>
  );
}

/**
 * Shown outside Settings and at startup, in the title screen's own layout flow (it reserves its space, so it
 * can't overlap the title content under any font). While a run is on screen it folds into the
 * run bar's "Feedback needs attention" button, so it never covers the board or hand. "Hide" moves it onto
 * the menu's Feedback button; it never just disappears.
 */
export function FeedbackNotice() {
  const feedback = useFeedback();
  if (!feedback?.notice || feedback.noticeHidden || feedback.inRun) return null;
  return (
    <aside className="fb-notice" role="status" aria-live="polite" data-testid="fb-notice">
      <span>{feedback.notice}</span>
      <button type="button" className="btn small" onClick={() => feedback.openPanel()}>Feedback settings</button>
      <button type="button" className="btn small quiet" onClick={feedback.hideNotice}>Hide</button>
    </aside>
  );
}

function FeedbackDialog({ label, onClose, busy = false, children }: {
  label: string;
  onClose: () => void;
  busy?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose, busy]);
  return (
    <div className="overlay fb-overlay" role="dialog" aria-modal="true" aria-label={label}>
      <div className="overlay-panel fb-panel">
        <div className="overlay-head">
          <h2>{label}</h2>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
        {children(onClose)}
      </div>
    </div>
  );
}

function FeedbackPanel({ scene, onClose }: { scene: FeedbackScene; onClose: () => void }) {
  const feedback = useFeedback()!;
  const live = feedback.runtime.mode === 'live';
  return (
    <FeedbackDialog label="Playtest feedback" onClose={onClose}>
      {() => (
        <div className="fb-body">
          {live ? <Connection /> : <p className="fb-export-only" data-testid="fb-export-only">{EXPORT_ONLY}</p>}
          <Composer scene={scene} canSend={!!feedback.access?.canCapture} />
        </div>
      )}
    </FeedbackDialog>
  );
}

function Connection() {
  const feedback = useFeedback()!;
  const access = feedback.runtime.access!;
  const status = feedback.access ?? access.status();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = ['checking', 'connecting', 'disconnecting'].includes(status.state);

  const connect = (event: FormEvent) => {
    event.preventDefault();
    // The invite lives only in the field and this local; the field clears before anything else happens.
    let invitation = input.current?.value.trim() ?? '';
    if (input.current) input.current.value = '';
    if (!INVITE.test(invitation)) { invitation = ''; setMessage('Enter the invite code exactly as you received it.'); return; }
    setMessage(null);
    const work = access.connect(invitation);
    invitation = '';
    void work.then(
      (ok) => { if (!ok) setMessage(null); },
      () => setMessage('Connection unavailable.'),
    );
  };

  const disconnect = () => {
    if (input.current) input.current.value = '';
    void access.disconnect().then(
      (result) => setMessage(result.forgotten && result.revoked === false ? 'Disconnected on this device. The developer’s side could not confirm it.' : null),
      () => setMessage('Couldn’t disconnect. Try again.'),
    );
  };

  const outbox = feedback.outbox;
  const waiting = outbox ? outbox.items - outbox.heldForEnrollment : 0;
  return (
    <section className="fb-connection" aria-label="Connection">
      <p className="fb-status" role="status" aria-live="polite" data-testid="fb-status">{message ?? statusText(status)}</p>
      <form className="fb-invite" onSubmit={connect}>
        <label>
          <span>Invite code</span>
          <input ref={input} type="password" name="feedback-invite" autoComplete="off" spellCheck={false} maxLength={64}
            aria-label="Feedback invite code" disabled={busy} />
        </label>
        <button type="submit" className="btn primary" disabled={busy}>Connect</button>
        <button type="button" className="btn" onClick={disconnect} disabled={status.state === 'disconnecting' || (!status.enrolled && !status.notice)}>Disconnect</button>
      </form>
      <p className="fine">{DISCLOSURE}</p>
      {waiting > 0 && <p className="fine" data-testid="fb-waiting">{waiting} note{waiting === 1 ? '' : 's'} saved on this device, waiting to send.</p>}
      {!!outbox?.heldForEnrollment && (
        <p className="fine">{outbox.heldForEnrollment} note{outbox.heldForEnrollment === 1 ? '' : 's'} from an earlier connection stay on this device and won’t be sent under this one.</p>
      )}
      {feedback.lastReceipt && <p className="fine" data-testid="fb-received">The developer received your last note.</p>}
    </section>
  );
}

type Prepared = Awaited<ReturnType<typeof prepareTextReport>>;

/**
 * Text-only composer. Context and the enrollment ref are frozen when it opens. Send prepares once and
 * waits for the local save; only "saved-local" closes it. Save to file never sends anything.
 */
function Composer({ scene, canSend, onDone }: { scene: FeedbackScene; canSend: boolean; onDone?: () => void }) {
  const feedback = useFeedback()!;
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [opened, setOpened] = useState(() => ({ context: captureContext(scene), ref: undefined as string | null | undefined }));
  const prepared = useRef<{ notes: string; value: Prepared } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const live = useRef(true);

  // Read the enrollment ref when the composer opens, before anything is prepared.
  useEffect(() => {
    live.current = true;
    if (!canSend || opened.ref !== undefined) return;
    let current = true;
    feedback.runtime.access?.enrollmentState().then(
      (state) => { if (current) setOpened((o) => ({ ...o, ref: state.enrollmentRef })); },
      () => { if (current) setOpened((o) => ({ ...o, ref: null })); },
    );
    return () => { current = false; };
  }, [canSend, opened.ref, feedback.runtime]);
  useEffect(() => () => { live.current = false; abort.current?.abort(); }, []);

  const trimmed = notes.trim();
  const prepare = async () => {
    // A retry after a failed save reuses the same report (same id and bytes) unless the note changed.
    if (prepared.current?.notes !== notes) prepared.current = { notes, value: await prepareTextReport(opened.context, notes) };
    return prepared.current.value;
  };

  const send = async () => {
    const outbox = feedback.runtime.outbox;
    if (!outbox || !trimmed || saving || typeof opened.ref !== 'string') return;
    setSaving(true); setError(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const value = await prepare();
      await outbox.enqueue({ report: value.report, media: null, enrollmentRef: opened.ref, signal: controller.signal, includeDiagnostics: false });
      if (!live.current) return;
      prepared.current = null;
      setNotes('');
      setDone('Saved on this device. It will be sent to the developer when you are online.');
      onDone?.();
    } catch (e) {
      if (!live.current || controller.signal.aborted) return;
      const code = (e as { code?: unknown })?.code;
      if (code === 'enrollment-changed') {
        // That prepared report is dead. Re-open with a fresh id and context; the note carries over.
        prepared.current = null;
        setOpened({ context: captureContext(scene), ref: undefined });
      }
      setError(enqueueErrorText(code));
    } finally {
      if (abort.current === controller) abort.current = null;
      if (live.current) setSaving(false);
    }
  };

  const save = async () => {
    if (!trimmed) return;
    setError(null);
    try {
      const value = await prepare();
      downloadBlob(value.metadata, value.filenames.metadata);
      setDone(`Saved ${value.filenames.metadata}. Send that file to the developer.`);
    } catch {
      setError('Couldn’t save the file. Try again.');
    }
  };

  return (
    <section className="fb-composer" aria-label="Write feedback">
      <label className="fb-notes">
        <span>What happened, or what did you think?</span>
        <textarea value={notes} maxLength={NOTES_LIMIT} rows={5} autoFocus disabled={saving}
          onChange={(e) => { setNotes(e.target.value); setDone(null); setError(null); }} />
      </label>
      <p className="fine">Text only. No screenshot is taken.{canSend ? '' : ` ${EXPORT_HINT}`}</p>
      {error && <p className="fb-error" role="alert">{error}</p>}
      {done && <p className="fb-done" role="status" data-testid="fb-done">{done}</p>}
      <div className="stop-actions fb-actions">
        {canSend && (
          <button type="button" className="btn primary" onClick={send} disabled={!trimmed || saving || typeof opened.ref !== 'string'}>
            {saving ? 'Saving…' : 'Send'}
          </button>
        )}
        <button type="button" className={canSend ? 'btn' : 'btn primary'} onClick={save} disabled={!trimmed || saving}>Save to file</button>
      </div>
    </section>
  );
}
