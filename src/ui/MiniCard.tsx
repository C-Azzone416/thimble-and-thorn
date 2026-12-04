import type { ReactNode } from 'react';

interface Props {
  def: { name: string; species: string };
  artUrl: string | null;
  attack: number;
  homeAttack?: boolean;
  hp: number;
  hurt?: boolean;
  headingBadge?: ReactNode;
  subtitle?: ReactNode;
  gearSlot?: string | null;
  snatchLabel?: string;
  badges?: ReactNode;
  /** Badges beyond the first, shown as "+N" when the token is too narrow for them all. */
  more?: string[];
  intent?: ReactNode;
  playback?: ReactNode;
}

export function MiniCard({ def, artUrl, attack, homeAttack, hp, hurt, headingBadge, subtitle, gearSlot, snatchLabel, badges, more, intent, playback }: Props) {
  return (
    <>
      {artUrl && <img className="mini-card-portrait" src={artUrl} alt="" draggable={false} />}
      <span className="tok-content">
        {intent ? <span className="tok-name">{def.name}</span> : <span className="tok-heading">
          <span className="tok-name">{def.name}</span>
          {headingBadge}
        </span>}
        <span className="tok-sub">{subtitle ?? def.species}</span>
        <span className="tok-kw">{badges}{!!more?.length && <b className="tok-more" title={`Also: ${more.join(', ')}`} aria-label={`Also: ${more.join(', ')}`}><i className="tok-more-full">+{more.length} more</i><i className="tok-more-short">…+{more.length}</i></b>}</span>
        {gearSlot !== undefined && (snatchLabel ? <span className="gear-slot snatch-cue" title={snatchLabel} aria-label={snatchLabel}><span aria-hidden="true">⚒ </span>Snatched!</span> : <span className={`gear-slot${gearSlot ? " occupied" : ""}`} title={gearSlot ? `Gear: ${gearSlot}` : "Gear: empty"} aria-label={gearSlot ? `Gear: ${gearSlot}` : "Gear: empty"}>{gearSlot && <span aria-hidden="true">⚙ </span>}Gear {gearSlot ? "1/1" : "0/1"}</span>)}
        {intent}
      </span>
      <span className="tok-stats">
        <span className="atk">{attack}</span>
        {homeAttack && <span className="home-attack" aria-label="Home: +1 attack (included)" title="Home: +1 attack (included)">+1</span>}
        <span className={`hp${hurt ? ' hurt' : ''}`}>{Math.max(0, hp)}{playback}</span>
      </span>
    </>
  );
}
