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
  badges?: ReactNode;
  /** Badges beyond the first, shown as "+N" when the token is too narrow for them all. */
  more?: number;
  intent?: ReactNode;
  playback?: ReactNode;
}

export function MiniCard({ def, artUrl, attack, homeAttack, hp, hurt, headingBadge, subtitle, badges, more, intent, playback }: Props) {
  return (
    <>
      {artUrl && <img className="mini-card-portrait" src={artUrl} alt="" draggable={false} />}
      <span className="tok-content">
        {intent ? <span className="tok-name">{def.name}</span> : <span className="tok-heading">
          <span className="tok-name">{def.name}</span>
          {headingBadge}
        </span>}
        <span className="tok-sub">{subtitle ?? def.species}</span>
        <span className="tok-kw" data-more={more && more > 0 ? `+${more}` : undefined}>{badges}</span>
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
