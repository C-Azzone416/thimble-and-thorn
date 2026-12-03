import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { effectiveDef } from '../game/cards';
import { enemyDef } from '../game/enemies';
import { allyAttack, allyKeywords } from '../game/fight';
import { ENEMY_TRAIT_HELP, KEYWORD_HELP, KEYWORD_NAMES } from '../game/keywords';
import type { Ally, FightState, Foe } from '../game/types';
import { enemyArtUrl } from './art';
import { CardView } from './CardView';

export type InspectUnit = { ally: Ally } | { foe: Foe };
export interface InspectState { unit: InspectUnit; anchor: HTMLElement; pinned: boolean }

export function CardInspect({ inspect, fight, close }: { inspect: InspectState; fight: FightState; close: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0, visibility: 'hidden' as 'hidden' | 'visible' });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    const onPointerDown = (event: PointerEvent) => {
      if (inspect.pinned && !panel.current?.contains(event.target as Node) && !inspect.anchor.contains(event.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onPointerDown, true); };
  }, [close, inspect]);
  useLayoutEffect(() => {
    const place = () => {
      if (!panel.current) return;
      const anchor = inspect.anchor.getBoundingClientRect();
      const box = panel.current.getBoundingClientRect();
      const gap = 8;
      let left = anchor.right + gap;
      let top = Math.max(gap, Math.min(anchor.top, window.innerHeight - box.height - gap));
      if (left + box.width > window.innerWidth - gap) left = anchor.left - box.width - gap;
      if (left < gap) {
        left = Math.max(gap, Math.min(anchor.left, window.innerWidth - box.width - gap));
        top = anchor.bottom + gap + box.height <= window.innerHeight - gap ? anchor.bottom + gap : Math.max(gap, anchor.top - box.height - gap);
      }
      setPosition({ left, top, visibility: 'visible' });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [inspect]);
  const ally = 'ally' in inspect.unit ? inspect.unit.ally : undefined;
  const foe = 'foe' in inspect.unit ? inspect.unit.foe : undefined;
  const enemy = foe ? enemyDef(foe.defId) : undefined;
  return createPortal(
    <div ref={panel} className={`card-inspect${inspect.pinned ? ' is-pinned' : ''}`} style={position} role="region" aria-label="Unit preview">
      {inspect.pinned && <button type="button" className="inspect-close" onClick={close}>Close</button>}
      {ally ? <CardView card={ally.card} size="large" /> : enemy && <div className="inspect-enemy-card">
        <strong>{enemy.name}</strong><small>{enemy.species}</small>
        {enemyArtUrl(enemy.id) && <img src={enemyArtUrl(enemy.id)!} alt="" />}
        <p>{enemy.text}</p>
      </div>}
      <div className="inspect-details">
        <strong>Attack {ally ? allyAttack(fight, ally) : foe?.attack} · HP {ally ? ally.health : foe?.health} / {ally ? ally.maxHealth : foe?.maxHealth}</strong>
        {ally?.gear && <p>Gear: {effectiveDef(ally.gear).name}</p>}
        {ally && allyKeywords(ally).map(k => <p key={k}><b>{KEYWORD_NAMES[k]}:</b> {KEYWORD_HELP[k]}</p>)}
        {enemy?.traits.map(t => <p key={t}><b>{t}:</b> {ENEMY_TRAIT_HELP[t]}</p>)}
      </div>
    </div>, document.body,
  );
}
