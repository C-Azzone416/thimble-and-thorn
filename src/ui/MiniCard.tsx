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
          {gearSlot && <svg className="gear-helmet" viewBox="0 0 24 24" role="img" aria-label={`Gear: ${gearSlot}`}><title>{`Gear: ${gearSlot}`}</title><path fill="currentColor" d="M4 13a8 8 0 0 1 16 0v2h1.5a1 1 0 0 1 0 2H17v3h-3v-3h-4v3H7v-3H2.5a1 1 0 0 1 0-2H4v-2Zm3 0h10a5 5 0 0 0-10 0Z" /></svg>}
          {headingBadge}
        </span>}
        <span className="tok-sub">{subtitle ?? def.species}</span>
        <span className="tok-kw">{badges}{!!more?.length && <b className="tok-more" title={`Also: ${more.join(', ')}`} aria-label={`Also: ${more.join(', ')}`}><i className="tok-more-full">+{more.length} more</i><i className="tok-more-short">…+{more.length}</i></b>}</span>
        {snatchLabel && <span className="gear-slot snatch-cue" title={snatchLabel} aria-label={snatchLabel}>Snatched → deck</span>}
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
