import { Modal } from './Modal';
import { isKeyEvent } from './hints';

/** The full combat log: a modal dialog that traps focus and hands it back to whatever opened it. */
export function LogDialog({ lines, onClose }: { lines: string[]; onClose: () => void }) {
  const keyLines = lines.filter(isKeyEvent);
  return (
    <Modal className="log-full" label="Combat log" onClose={onClose}>
      <div className="log-full-head"><b>Combat log</b><button type="button" className="btn small" onClick={onClose}>Close</button></div>
      <div className="log-full-body">
        <section aria-label="Key events" tabIndex={0}>
          <h3>Key events</h3>
          {keyLines.length ? <ol>{keyLines.map((line, i) => <li key={i} className="key-event">{line}</li>)}</ol> : <p>Nothing yet: snatches, growth, magpies and knockouts are collected here.</p>}
        </section>
        <section aria-label="Everything" tabIndex={0}>
          <h3>Everything</h3>
          <ol>{lines.map((line, i) => <li key={i} className={isKeyEvent(line) ? 'key-event' : undefined}>{line}</li>)}</ol>
        </section>
      </div>
    </Modal>
  );
}
