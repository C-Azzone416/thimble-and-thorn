import { ENEMY_TRAIT_HELP, KEYWORD_HELP, KEYWORD_NAMES, TRAIT_NAMES, WAKE_HELP } from '../game/keywords';
import { CardView } from './CardView';
import { CloseButton } from './CloseButton';
import { Modal } from './Modal';

export function HelpPanel({ onClose, maxAcorns }: { onClose: () => void; maxAcorns: number }) {
  return <Modal className="help-backdrop" label="Help" labelledBy="help-title" onClose={onClose}><div className="help-panel">
    <header><h2 id="help-title">Help</h2><CloseButton onClose={onClose} /></header>
    <section className="help-turn-hint" aria-label="Turn hint"><strong>Turn hint</strong><p>1 Place cards (they cost acorns) → 2 End turn → 3 your creatures attack → 4 enemies strike. Acorns refill to {maxAcorns} each turn.</p></section>
    <p className="help-pouch"><strong>Acorn pouch:</strong> sometimes found in Lost and found or sold by a trader. +1 acorn every turn for the rest of the run.</p>
    <div className="help-scroll"><div className="help-content"><section><h3>Reading a card</h3><div className="help-example"><CardView card={{ uid: 'help-example', defId: 'sloe', upgraded: false }} /><p>Acorn at the top: cost. Bottom left: attack. Bottom right: health. The label shows its type or home layer; text describes its keywords.</p></div></section>
    <section><h3>Glossary</h3><p>A sword-and-shield icon by a creature’s name means it carries one gear item; each creature has one gear slot.</p><p>Gold +1 beside attack: this creature is in its home layer (+1 attack, already counted).</p><dl>{Object.entries(KEYWORD_HELP).map(([key, help]) => <div key={key}><dt>{KEYWORD_NAMES[key as keyof typeof KEYWORD_NAMES]}</dt><dd>{help}</dd></div>)}<div><dt>Wake</dt><dd>{WAKE_HELP}</dd></div></dl><h3>Enemy traits</h3><dl>{Object.entries(ENEMY_TRAIT_HELP).map(([key, help]) => <div key={key}><dt>{TRAIT_NAMES[key as keyof typeof TRAIT_NAMES]}</dt><dd>{help.charAt(0).toUpperCase() + help.slice(1)}</dd></div>)}</dl></section>
    </div></div><div className="help-scroll-cue" aria-hidden="true">Scroll for more</div>
  </div></Modal>;
}
