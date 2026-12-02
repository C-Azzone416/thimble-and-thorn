import { effectiveDef } from '../game/cards';
import { LAYER_NAMES, type CardInstance } from '../game/types';
import { CardArt } from './art';

export function frameClass(card: CardInstance): string {
  const def = effectiveDef(card);
  if (def.kind === 'creature') return `c-${def.layer}`;
  return `c-${def.kind}`;
}

export function Acorn({ value }: { value: number | string }) {
  return (
    <svg className="acorn" viewBox="0 0 40 44" aria-label={`Costs ${value} acorns`}>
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
}

export function CardView({ card, size = 'hand', selected, disabled, onClick, note }: Props) {
  const def = effectiveDef(card);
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
        <Acorn value={def.cost} />
        <span className="name">
          <span>{def.name}</span>
          <small data-short={def.layer === 'understory' ? 'Under' : def.layer === 'floor' ? 'Floor' : tag}>{tag}</small>
        </span>
        <span className="art">
          <CardArt def={def} />
        </span>
        <span className="species">{def.species}</span>
        <span className="text">
          {def.text}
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
