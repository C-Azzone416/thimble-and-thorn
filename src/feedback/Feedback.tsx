import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { captureContext, downloadNote, exportNote, NOTES_LIMIT, type Scene } from './report';
import { getFeedbackRuntime, type FeedbackRuntime, type View } from './runtime';
import './feedback.css';

interface State { runtime: FeedbackRuntime; view: View; received: boolean; open(scene: Scene): void }
const FeedbackContext = createContext<State | null>(null);
export function FeedbackRoot({ children, runtime: given }: { children: ReactNode; runtime?: FeedbackRuntime }) {
  const [runtime] = useState(() => given ?? getFeedbackRuntime());
  const [view, setView] = useState(() => runtime.status());
  const [received, setReceived] = useState(false);
  const [scene, setScene] = useState<Scene | null>(null);
  useEffect(() => {
    const unsubscribe = runtime.subscribe(() => setView(runtime.status()));
    const unreceive = runtime.onReceived(() => setReceived(true));
    const show = () => runtime.start(), hide = () => runtime.stop();
    window.addEventListener('pagehide', hide); window.addEventListener('pageshow', show);
    runtime.start();
    return () => {
      runtime.stop(); unsubscribe(); unreceive();
      window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', show);
    };
  }, [runtime]);
  return <FeedbackContext.Provider value={{ runtime, view, received, open: setScene }}>
    {children}
    {scene && <Composer scene={scene} onClose={() => setScene(null)} />}
  </FeedbackContext.Provider>;
}

export function FeedbackButton({ hud = false, ...scene }: Scene & { hud?: boolean }) {
  const state = useContext(FeedbackContext);
  if (!state) return null;
  const attention = state.view.notice !== null;
  return <button type="button" className={`btn small quiet${hud ? ' fb-hud' : ''}${attention ? ' fb-attention' : ''}`}
    onClick={() => state.open(scene)}>{attention ? 'Feedback needs attention' : 'Feedback'}</button>;
}
export function FeedbackNotice() {
  const state = useContext(FeedbackContext);
  if (!state?.view.notice) return null;
  return <p role="status" className="fb-notice">Feedback needs attention. Your notes still save to a file.
    <button type="button" className="btn small" onClick={() => state.open({ scene: 'title' })}>Feedback settings</button>
  </p>;
}

export function connectionText(view: View) {
  if (!view.available) return 'Sending is unavailable in this copy. Write a note and save it to a file to share with the developer.';
  if (view.notice === 'expired') return 'Feedback access expired. Enter a new invite code. Your saved notes stay on this device.';
  if (view.notice) return 'Feedback could not confirm access. Check your invite code or disconnect. Your saved notes stay on this device.';
  if (view.connected) return 'Connected.';
  if (view.canSend) return 'Connection unavailable. Notes can be saved on this device for later delivery.';
  return 'Not connected.';
}

function Composer({ scene, onClose }: { scene: Scene; onClose(): void }) {
  const { runtime, view, received } = useContext(FeedbackContext)!;
  const dialog = useRef<HTMLDialogElement>(null);
  const textField = useRef<HTMLTextAreaElement>(null);
  const invitation = useRef<HTMLInputElement>(null);
  const [context] = useState(() => captureContext(scene));
  const [enrollment, setEnrollment] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const element = dialog.current;
    const previous = globalThis.document?.activeElement as HTMLElement | undefined;
    element?.showModal();
    textField.current?.focus();
    return () => { mounted.current = false; element?.close(); previous?.focus(); };
  }, []);
  // Freeze this enrollment while reviewing; a new connection requires reopening the composer.
  useEffect(() => {
    let current = true;
    void runtime.openEnrollment().then(ref => { if (current) setEnrollment(ref); }, () => {});
    return () => { current = false; };
  }, [runtime]);
  const work = async (action: () => Promise<void>, success: string) => {
    if (busy) return;
    setBusy(true); setMessage(null); setError(null);
    try { await action(); if (mounted.current) setMessage(success); }
    catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'Feedback is unavailable. Save to file instead.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  return <dialog ref={dialog} className="fb-dialog" aria-labelledby="feedback-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header className="overlay-head"><h2 id="feedback-title">Playtest feedback</h2>
      <button type="button" className="btn" disabled={busy} onClick={onClose}>Close</button></header>
    <div className="fb-body">
      <p role="status">{connectionText(view)}</p>
      {view.available && <section aria-label="Connection" className="fb-connection">
        <form onSubmit={event => {
          event.preventDefault();
          if (busy) return;
          let code = invitation.current?.value.trim() ?? '';
          if (invitation.current) invitation.current.value = '';
          const promise = runtime.connect(code); code = '';
          void work(() => promise, 'Connected. Close and reopen Feedback to write a note for this connection.');
        }}>
          <label>Invite code<input ref={invitation} type="password" autoComplete="off" spellCheck={false} maxLength={64} disabled={busy} /></label>
          <button className="btn" disabled={busy}>Connect</button>
          <button type="button" className="btn" disabled={busy} onClick={() => void work(() => runtime.disconnect(), 'Disconnected on this device.')}>Disconnect</button>
        </form>
        <p className="fine">Connecting allows written notes to the developer. Only pressing Send saves a note for delivery. No screenshots, logs or performance data are collected.</p>
        {view.queued > 0 && <p>{view.queued} note(s) saved on this device; {view.held} held from an earlier connection.</p>}
        {received && <p>The developer received your last note.</p>}
      </section>}
      <label className="fb-notes">What happened, or what did you think?
        <textarea ref={textField} rows={5} maxLength={NOTES_LIMIT} value={notes} disabled={busy}
          onChange={event => { setNotes(event.target.value); setMessage(null); setError(null); }} /></label>
      <p className="fine">Text only. No screenshot is taken. Save to file downloads a JSON note; nothing is sent.</p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="stop-actions">
        {view.canSend && <button type="button" className="btn primary" disabled={busy || !notes.trim() || !enrollment}
          onClick={() => void work(async () => { await runtime.send(notes, context, enrollment!); if (mounted.current) setNotes(''); },
            'Saved on this device. It will be sent when the connection is available.')}>Send</button>}
        <button type="button" className="btn" disabled={!notes.trim() || busy} onClick={() => {
          try { downloadNote(exportNote(context, notes)); setMessage('Downloaded your note. Share that file with the developer.'); setError(null); }
          catch { setError('Couldn’t export this note. Check the text and try again.'); }
        }}>Save to file</button>
      </div>
    </div>
  </dialog>;
}
