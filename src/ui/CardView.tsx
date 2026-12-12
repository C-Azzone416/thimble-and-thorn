import { useId } from 'react';
import { effectiveDef } from '../game/cards';
import { KEYWORD_HELP, KEYWORD_NAMES, WAKE_HELP } from '../game/keywords';
import { LAYER_NAMES, type CardInstance } from '../game/types';
import { CardArt } from './art';

export function frameClass(card: CardInstance): string {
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

interface Props {
  card: CardInstance;
  size?: 'hand' | 'large';
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  note?: string;
  /** The card costs more acorns than are left: its cost is marked. */
  unaffordable?: boolean;
}

export function CardView({ card, size = 'hand', selected, disabled, onClick, note, unaffordable }: Props) {
  const def = effectiveDef(card);
  const helpId = useId();
  const tag = def.kind === 'creature' ? LAYER_NAMES[def.layer!] : def.kind === 'gear' ? 'Gear' : 'Trick';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      className={`card ${frameClass(card)} card-${size}${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}${card.upgraded ? ' is-upgraded' : ''}`}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      aria-pressed={onClick ? !!selected : undefined}
      type={onClick ? 'button' : undefined}
      title={`${def.name}: ${def.text}`}
    >
      <span className="inner">
        <Acorn value={def.cost} unaffordable={unaffordable} />
        <span className="name">
          <span>{def.name}</span>
          <small data-short={def.layer === 'understory' ? 'Under' : def.layer === 'floor' ? 'Floor' : tag}>{tag}</small>
        </span>
        <span className="art">
          <CardArt def={def} />
        </span>
        <span className="species">{def.species}</span>
        <span className="text">
          {def.text.split(/(Thick skin|Den|Volley|Scurry|Pierce|Prickly|Burrow|(?:Dawn|Day|Dusk|Night)-wake)/gi).map((part, index) => {
            const keyword = Object.entries(KEYWORD_NAMES).find(([, name]) => name.toLowerCase() === part.toLowerCase());
            const help = keyword ? KEYWORD_HELP[keyword[0] as keyof typeof KEYWORD_HELP] : /^(dawn|day|dusk|night)-wake$/i.test(part) ? WAKE_HELP : undefined;
            return help ? <abbr key={index} tabIndex={0} aria-describedby={`${helpId}-${index}`} className="card-keyword">{part}<span role="tooltip" id={`${helpId}-${index}`}>{help}</span></abbr> : part;
          })}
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
      {note && <span className="card-note">{note}</span>}
    </Tag>
  );
}
