import type { ReactNode } from 'react';

interface Props {
  def: { name: string; species: string };
  artUrl: string | null;
  attack: number;
  hp: number;
  hurt?: boolean;
  headingBadge?: ReactNode;
  subtitle?: ReactNode;
  badges?: ReactNode;
  playback?: ReactNode;
}

export function MiniCard({ def, artUrl, attack, hp, hurt, headingBadge, subtitle, badges, playback }: Props) {
  return (
    <>
      {artUrl && <img className="mini-card-portrait" src={artUrl} alt="" draggable={false} />}
      <span className="tok-content">
        <span className="tok-heading">
          <span className="tok-name">{def.name}</span>
          {headingBadge}
        </span>
        <span className="tok-sub">{subtitle ?? def.species}</span>
        <span className="tok-kw">{badges}</span>
      </span>
      <span className="tok-stats">
        <span className="atk">{attack}</span>
        <span className={`hp${hurt ? ' hurt' : ''}`}>{Math.max(0, hp)}{playback}</span>
      </span>
    </>
  );
}
