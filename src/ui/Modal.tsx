import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

/** Mount in the browser's top layer. showModal makes the rest of the page inert,
 * including controls outside the fight and previews rendered in a portal. */
export function Modal({ label, labelledBy, className, onClose, children, dismissOutside = false }: {
  label: string;
  labelledBy?: string;
  className: string;
  onClose: () => void;
  children: ReactNode;
  dismissOutside?: boolean;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector('button')?.focus();
    // Close before removal so the browser can restore the opener's focus.
    return () => dialog.close();
  }, []);

  function handleKey(event: KeyboardEvent<HTMLDialogElement>) {
    // Keep Space available to Close, never the fight's playback shortcut.
    event.stopPropagation();
    if (event.key !== 'Tab') return;
    // Also wrap at the document boundary instead of tabbing to browser chrome.
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, [tabindex="0"]');
    const first = controls[0], last = controls[controls.length - 1];
    if (first && (event.target === event.currentTarget || event.target === (event.shiftKey ? first : last))) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  return (
    <dialog ref={panel} className={className} aria-modal="true" aria-label={label} aria-labelledby={labelledBy}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={handleKey} onKeyUp={event => event.stopPropagation()}
      onClick={event => { if (dismissOutside && event.target === event.currentTarget) onClose(); }}>
      {children}
    </dialog>
  );
}
