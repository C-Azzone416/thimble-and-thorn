import { useEffect, useRef } from 'react';
import { ENEMY_TRAIT_HELP, KEYWORD_HELP, KEYWORD_NAMES, WAKE_HELP } from '../game/keywords';
import { ACORN_POUCH_PRICE } from '../game/run';
import { CardView } from './CardView';

export function HelpPanel({ onClose, maxAcorns }: { onClose: () => void; maxAcorns: number }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); }
      if (event.key !== 'Tab') return;
      const elements = Array.from(panel.current?.querySelectorAll<HTMLElement>('button, [tabindex="0"]') ?? []);
      if (!elements.length) return;
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown, true);
    return () => { document.removeEventListener('keydown', keydown, true); previous?.focus(); };
  }, []);
  return <div className="help-backdrop"><div className="help-panel" role="dialog" aria-modal="true" aria-labelledby="help-title" ref={panel}>
    <header><h2 id="help-title">Help</h2><button type="button" className="btn" onClick={onClose}>Close</button></header>
    <section className="help-turn-hint" aria-label="Turn hint"><strong>Turn hint</strong><p>1 Place cards (they cost acorns) → 2 End turn → 3 your creatures attack → 4 enemies strike. Acorns refill to {maxAcorns} each turn.</p></section>
    <p className="help-pouch"><strong>Acorn pouch:</strong> sold only by the trader ({ACORN_POUCH_PRICE} hazelnuts). +1 acorn every turn for the rest of the run.</p>
    <div className="help-scroll"><div className="help-content"><section><h3>Reading a card</h3><div className="help-example"><CardView card={{ uid: 'help-example', defId: 'sloe', upgraded: false }} /><p>Acorn at the top: cost. Bottom left: attack. Bottom right: health. The label shows its type or home layer; text describes its keywords.</p></div></section>
    <section><h3>Glossary</h3><p>A sword-and-shield icon by a creature’s name means it carries one gear item; each creature has one gear slot.</p><p>Gold +1 beside attack: this creature is in its home layer (+1 attack, already counted).</p><dl>{Object.entries(KEYWORD_HELP).map(([key, help]) => <div key={key}><dt>{KEYWORD_NAMES[key as keyof typeof KEYWORD_NAMES]}</dt><dd>{help}</dd></div>)}<div><dt>Wake</dt><dd>{WAKE_HELP}</dd></div></dl><h3>Enemy traits</h3><dl>{Object.entries(ENEMY_TRAIT_HELP).map(([key, help]) => <div key={key}><dt>{key[0].toUpperCase() + key.slice(1)}</dt><dd>{help}</dd></div>)}</dl></section>
    </div></div><div className="help-scroll-cue" aria-hidden="true">Scroll for more</div>
  </div></div>;
}
