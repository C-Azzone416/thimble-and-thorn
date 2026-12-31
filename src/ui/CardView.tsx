import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { effectiveDef } from '../game/cards';
import { KEYWORD_HELP, KEYWORD_NAMES, WAKE_HELP } from '../game/keywords';
import { LAYER_NAMES, type CardInstance } from '../game/types';
import { CardArt } from './art';

function frameClass(card: CardInstance): string {
  const def = effectiveDef(card);
  if (def.kind === 'creature') return `c-${def.layer}`;
  return `c-${def.kind}`;
}

export function Acorn({ value, unaffordable }: { value: number | string; unaffordable?: boolean }) {
  return (
    <svg className={`acorn${unaffordable ? ' is-unaffordable' : ''}`} viewBox="0 0 40 44" aria-label={`Costs ${value} acorns${unaffordable ? ', more than you have left' : ''}`}>
      <path d="M20 4 L20 9" stroke="#3b2a17" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M6 17 C6 10 12 7 20 7 C28 7 34 10 34 17 Z" fill="#6b4a26" stroke="#3b2a17" strokeWidth="1.2" />
      <path d="M9 13 L31 13 M8 16 L32 16 M12 10 L28 10" stroke="#4e3519" strokeWidth=".8" />
      <path d="M8 17 C8 30 14 40 20 41 C26 40 32 30 32 17 Z" fill="#d7a75c" stroke="#3b2a17" strokeWidth="1.2" />
      <text x="20" y="34" textAnchor="middle">{value}</text>
    </svg>
  );
}

interface OfferAction {
  verb: 'Buy' | 'Take' | 'Remove' | 'Improve';
  price?: number;
  status?: 'Sold' | 'Owned';
  onCommit: () => void;
}

export function CardAction({ name, verb, price, status, disabled, describedBy, onCommit }: OfferAction & { name: string; disabled?: boolean; describedBy?: string }) {
  const cost = price === undefined ? '' : price === 0 ? 'Free' : `${price} hazelnuts`;
  return (
    <button
      type="button"
      className="card-note card-action"
      aria-label={`${status ?? verb} ${name}${!status && cost ? ` · ${cost}` : ''}`}
      aria-disabled={disabled || !!status}
      aria-describedby={describedBy}
      onClick={() => { if (!disabled && !status) onCommit(); }}
    >
      {status ?? (cost ? `${verb} · ${cost}` : verb)}
    </button>
  );
}

type Props = {
  card: CardInstance;
  size?: 'hand' | 'large';
  selected?: boolean;
  disabled?: boolean;
  /** The card costs more acorns than are left: its cost is marked. */
  unaffordable?: boolean;
  /** Extra line about this offer, such as why it cannot be bought. Read out with its button. */
  note?: string;
  /** A trader's use-on-purchase offer: no acorn cost, card type or card rules text, only the note. */
  instant?: boolean;
  /** A noninteractive copy in the hand preview. */
  previewOnly?: boolean;
} & ({ onClick?: () => void; action?: never } | { onClick?: never; action: OfferAction });

export function CardView({ card, size = 'hand', selected, disabled, onClick, action, unaffordable, note, instant, previewOnly }: Props) {
  const def = effectiveDef(card);
  const helpId = useId();
  const [preview, setPreview] = useState<{ left: number; bottom: number } | null>(null);
  useEffect(() => {
    if (!preview) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') setPreview(null); };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [preview]);
  const hasPreview = size === 'hand' && !!onClick;
  const showPreview = (element: HTMLElement) => {
    if (!hasPreview) return;
    const rect = element.getBoundingClientRect();
    setPreview({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 216)), bottom: 8 });
  };
  const tag = instant ? 'Instant heal' : def.kind === 'creature' ? LAYER_NAMES[def.layer!] : def.kind === 'gear' ? 'Gear' : 'Trick';
  const Tag = onClick ? 'button' : 'div';
  return (
    <><Tag
      className={`card ${frameClass(card)} card-${size}${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}${card.upgraded ? ' is-upgraded' : ''}${instant ? ' is-instant' : ''}`}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      aria-pressed={onClick ? !!selected : undefined}
      type={onClick ? 'button' : undefined}
      title={action ? undefined : `${def.name}: ${def.text}`}
      aria-describedby={hasPreview && preview ? `${helpId}-preview` : undefined}
      onMouseEnter={event => showPreview(event.currentTarget)}
      onMouseLeave={() => setPreview(null)}
      onFocus={event => showPreview(event.currentTarget)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPreview(null); }}
    >
      <span className="inner">
        {!instant && <Acorn value={def.cost} unaffordable={unaffordable} />}
        <span className="name">
          <span>{def.name}</span>
          <small data-short={def.layer === 'undergrowth' ? 'Under' : instant ? 'Heal' : tag}>{tag}</small>
        </span>
        <span className="art">
          <CardArt def={def} />
        </span>
        <span className="species">{instant ? 'Used when bought' : def.species}</span>
        <span className="text">
          {!instant && def.text.split(/(Thick skin|Den|Volley|Scurry|Pierce|Prickly|Burrow|(?:Dawn|Day|Dusk|Night)-wake)/gi).map((part, index) => {
            const keyword = Object.entries(KEYWORD_NAMES).find(([, name]) => name.toLowerCase() === part.toLowerCase());
            const help = keyword ? KEYWORD_HELP[keyword[0] as keyof typeof KEYWORD_HELP] : /^(dawn|day|dusk|night)-wake$/i.test(part) ? WAKE_HELP : undefined;
            if (!help || previewOnly) return part;
            const id = `${helpId}-${index}`;
            const tooltip = <span role="tooltip" id={id}>{help}</span>;
            return action ? (
              <button key={index} type="button" className="card-keyword" aria-label={part} aria-describedby={id}
                onClick={(event) => event.currentTarget.focus({ preventScroll: true })}>
                {part}{tooltip}
              </button>
            ) : <abbr key={index} tabIndex={0} aria-describedby={id} className="card-keyword">{part}{tooltip}</abbr>;
          })}
          {note && <b className="offer-note" id={`${helpId}-note`}>{note}</b>}
          {def.flavor && size === 'large' && <i>{def.flavor}</i>}
        </span>
        {def.kind === 'creature' && (
          <span className="stats">
            <span className="stat atk" title="Attack">{def.attack}</span>
            <span className="stat hp" title="Health">{def.health}</span>
          </span>
        )}
        {def.kind === 'gear' && def.gear && (
          <span className="stats">
            {def.gear.attack ? <span className="stat atk">+{def.gear.attack}</span> : <span />}
            {def.gear.health ? <span className="stat hp">+{def.gear.health}</span> : <span />}
          </span>
        )}
      </span>
      {action && <CardAction {...action} name={def.name} disabled={disabled} describedBy={note ? `${helpId}-note` : undefined} />}
    </Tag>
    {hasPreview && preview && createPortal(
      <div className="hand-card-preview" id={`${helpId}-preview`} role="tooltip" style={preview}>
        <CardView card={card} size="large" previewOnly />
      </div>, document.body,
    )}</>
  );
}
