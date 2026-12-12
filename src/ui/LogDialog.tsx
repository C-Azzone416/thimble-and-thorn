import { useEffect, useRef } from 'react';
import { isKeyEvent } from './hints';

/** The full combat log: a modal dialog that traps focus and hands it back to whatever opened it. */
export function LogDialog({ lines, onClose }: { lines: string[]; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const keyLines = lines.filter(isKeyEvent);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); return; }
      if (event.key !== 'Tab') return;
      const elements = Array.from(panel.current?.querySelectorAll<HTMLElement>('button, [tabindex="0"]') ?? []);
      if (!elements.length) return;
      const first = elements[0], last = elements[elements.length - 1];
      if (!panel.current?.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown, true);
    return () => { document.removeEventListener('keydown', keydown, true); previous?.focus(); };
  }, []);
  return (
    <div className="log-full" role="dialog" aria-modal="true" aria-labelledby="log-full-title" ref={panel}>
      <div className="log-full-head"><b id="log-full-title">Combat log</b><button type="button" className="btn small" onClick={onClose}>Close</button></div>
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
    </div>
  );
}
