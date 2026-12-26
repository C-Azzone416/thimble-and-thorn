import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { effectiveDef } from '../game/cards';
import { enemyDef } from '../game/enemies';
import { allyAttack, allyKeywords } from '../game/fight';
import { FOE_HINTS } from './hints';
import { ENEMY_TRAIT_HELP, KEYWORD_HELP, KEYWORD_NAMES } from '../game/keywords';
import { TIME_NAMES, type FightState } from '../game/types';
import { enemyArtUrl } from './art';
import { CardView } from './CardView';
import { CloseButton } from './CloseButton';

export type InspectUnit = { side: 'ally' | 'foe'; uid: string };
export interface InspectState { unit: InspectUnit; anchor: HTMLElement; pinned: boolean }

type Rect = { left: number; top: number; right: number; bottom: number };

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/**
 * The top-left for a width x height panel that overlaps the least. Covering the anchor costs most, then the header, info line
 * and hand, then other units; distance to the anchor breaks ties.
 */
function bestPlacement(width: number, height: number, vw: number, vh: number, gap: number, units: Rect[], chrome: Rect[], anchor: Rect): { left: number; top: number } {
  const ax = (anchor.left + anchor.right) / 2, ay = (anchor.top + anchor.bottom) / 2;
  const maxLeft = Math.max(gap, vw - width - gap), maxTop = Math.max(gap, vh - height - gap);
  const step = 12;
  let best = { left: gap, top: gap, score: Infinity };
  const consider = (left: number, top: number) => {
    const rect = { left, top, right: left + width, bottom: top + height };
    let score = 0;
    // Other units may be covered if there is no room; the header, info line and hand much less so.
    for (const o of units) score += overlap(rect, o);
    for (const o of chrome) score += overlap(rect, o) * 20;
    score += overlap(rect, anchor) * 100;
    score = score * 1000 + Math.hypot(left + width / 2 - ax, top + height / 2 - ay);
    if (score < best.score) best = { left, top, score };
  };
  for (let top = gap; top <= maxTop; top += step) for (let left = gap; left <= maxLeft; left += step) consider(left, top);
  consider(maxLeft, maxTop);
  return { left: best.left, top: best.top };
}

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
      // Find the spot with the least overlap with anything the player is reading: every unit
      // on the board (stats included), the header (acorns, den), the info line and the hand.
      const rects = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
      const units = rects('.board .inspect-slot, .board .shield-tag');
      const chrome = rects('.fight-head, .info-line, .hand-bar');
      const best = bestPlacement(box.width, box.height, window.innerWidth, window.innerHeight, gap, units, chrome, anchor);
      setPosition({ ...best, visibility: 'visible', maxHeight: Math.max(120, window.innerHeight - 2 * gap) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [inspect]);
  const snatch = ally && fight.status === 'player' ? fight.lastTurnEvents?.find(e => e.kind === 'snatch' && e.target === ally.uid) : undefined;
  const compact = typeof window !== 'undefined' && window.innerHeight < 800;
  const enemy = foe ? enemyDef(foe.defId) : undefined;
  if (!ally && !foe) return null;
  return createPortal(
    <div ref={panel} className={`card-inspect${inspect.pinned ? ' is-pinned' : ''}${compact ? ' is-compact' : ''}`} style={position} role="region" aria-label="Unit preview">
      {inspect.pinned && <CloseButton className="inspect-close" onClose={close} />}
      {ally ? <CardView card={ally.card} size="large" /> : enemy && <div className="inspect-enemy-card">
        <strong>{enemy.name}</strong><small>{enemy.species}</small>
        {enemyArtUrl(enemy.id) && <img src={enemyArtUrl(enemy.id)!} alt="" />}
        <p>{enemy.text}</p>
      </div>}
      <div className="inspect-details">
        <p className="inspect-title"><b>{ally ? effectiveDef(ally.card).name : enemy?.name}</b>: {ally ? effectiveDef(ally.card).text : enemy?.text}</p>
        <strong>Now: attack {ally ? allyAttack(fight, ally) : foe?.attack} · health {ally ? ally.health : foe?.health}/{ally ? ally.maxHealth : foe?.maxHealth}</strong>
        {snatch && <p className="snatch-note"><b>Snatched:</b> {snatch.text.replace(/\.$/, '')}. The gear is back in your deck; draw it to re-equip.</p>}
        {ally && <p>Gear: {ally.gear ? `${effectiveDef(ally.gear).name} (1/1 slot)` : "none (0/1 slot)"}</p>}
        {ally && ally.guard > 0 && <p><b>Guard:</b> turns aside the next hit.</p>}
        {ally && allyKeywords(ally).map(k => <p key={k}><b>{KEYWORD_NAMES[k]}:</b> {KEYWORD_HELP[k]}</p>)}
        {ally && effectiveDef(ally.card).wake && (() => { const w = effectiveDef(ally.card).wake!; return <p><b>{TIME_NAMES[w.time]}-wake:</b> +{w.attack} attack when the fight is at {TIME_NAMES[w.time].toLowerCase()}{w.time === fight.time ? ' (now)' : ''}.</p>; })()}
        {enemy?.traits.map(t => <p key={t}><b>{t}:</b> {ENEMY_TRAIT_HELP[t]}</p>)}
        {enemy && FOE_HINTS[enemy.id] && <p className="foe-hint"><b>{FOE_HINTS[enemy.id]}</b></p>}
      </div>
    </div>, document.body,
  );
}
