import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { effectiveDef } from '../game/cards';
import { enemyDef } from '../game/enemies';
import { allyAttack, allyKeywords } from '../game/fight';
import { FOE_HINTS } from './hints';
import { ENEMY_TRAIT_HELP, KEYWORD_HELP, KEYWORD_NAMES } from '../game/keywords';
import type { FightState } from '../game/types';
import { enemyArtUrl } from './art';
import { CardView } from './CardView';

export type InspectUnit = { side: 'ally' | 'foe'; uid: string };
export interface InspectState { unit: InspectUnit; anchor: HTMLElement; pinned: boolean }

export function CardInspect({ inspect, fight, close }: { inspect: InspectState; fight: FightState; close: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const ally = inspect.unit.side === 'ally' ? fight.allies.find(a => a.uid === inspect.unit.uid) : undefined;
  const foe = inspect.unit.side === 'foe' ? fight.foes.find(f => f.uid === inspect.unit.uid) : undefined;
  useEffect(() => { if (!ally && !foe) close(); }, [ally, foe, close]);
  const [position, setPosition] = useState<{ left: number; top: number; visibility: 'hidden' | 'visible'; maxHeight?: number }>({ left: 0, top: 0, visibility: 'hidden' });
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
      let left = inspect.unit.side === 'foe' ? anchor.left - box.width - gap : anchor.right + gap;
      // Never cover the info line or the hand: the panel stays within the board's bottom edge.
      const boardBottom = document.querySelector('.board-wrap')?.getBoundingClientRect().bottom ?? window.innerHeight;
      const limit = Math.min(window.innerHeight, Math.max(boardBottom, anchor.bottom)) - gap;
      const maxHeight = Math.max(120, limit - gap);
      const height = Math.min(box.height, maxHeight);
      let top = Math.max(gap, Math.min(anchor.top, limit - height));
      if (left + box.width > window.innerWidth - gap) left = anchor.left - box.width - gap;
      if (left < gap && anchor.right + gap + box.width <= window.innerWidth - gap) left = anchor.right + gap;
      if (left < gap) {
        left = Math.max(gap, Math.min(anchor.left, window.innerWidth - box.width - gap));
        top = anchor.bottom + gap + height <= limit ? anchor.bottom + gap : Math.max(gap, anchor.top - height - gap);
      }
      setPosition({ left, top, visibility: 'visible', maxHeight });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [inspect]);
  const enemy = foe ? enemyDef(foe.defId) : undefined;
  if (!ally && !foe) return null;
  return createPortal(
    <div ref={panel} className={`card-inspect${inspect.pinned ? ' is-pinned' : ''}`} style={position} role="region" aria-label="Unit preview">
      {inspect.pinned && <button type="button" className="inspect-close" onClick={close}>Close</button>}
      {ally ? <CardView card={ally.card} size="large" /> : enemy && <div className="inspect-enemy-card">
        <strong>{enemy.name}</strong><small>{enemy.species}</small>
        {enemyArtUrl(enemy.id) && <img src={enemyArtUrl(enemy.id)!} alt="" />}
        <p>{enemy.text}</p>
      </div>}
      <div className="inspect-details">
        <strong>Now: attack {ally ? allyAttack(fight, ally) : foe?.attack} · health {ally ? ally.health : foe?.health}/{ally ? ally.maxHealth : foe?.maxHealth}</strong>
        {ally && <p>Gear: {ally.gear ? `${effectiveDef(ally.gear).name} (1/1 slot)` : "none (0/1 slot)"}</p>}
        {ally && allyKeywords(ally).map(k => <p key={k}><b>{KEYWORD_NAMES[k]}:</b> {KEYWORD_HELP[k]}</p>)}
        {enemy?.traits.map(t => <p key={t}><b>{t}:</b> {ENEMY_TRAIT_HELP[t]}</p>)}
        {enemy && FOE_HINTS[enemy.id] && <p className="foe-hint"><b>{FOE_HINTS[enemy.id]}</b></p>}
      </div>
    </div>, document.body,
  );
}
