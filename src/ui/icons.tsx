import type { StopKind } from '../game/run';
import type { TimeOfDay } from '../game/types';

export function TimeIcon({ time }: { time: TimeOfDay }) {
  return (
    <svg className="time-icon" width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
      {time === 'dawn' && <><path d="M-6 3 A6 6 0 0 1 6 3 Z" fill="currentColor" /><path d="M-7 5 H7" stroke="currentColor" strokeWidth="1.4" /></>}
      {time === 'day' && <><circle r="4" fill="currentColor" /><path d="M0 -7 V-5.5 M0 5.5 V7 M-7 0 H-5.5 M5.5 0 H7 M-5 -5 L-4 -4 M4 4 L5 5 M-5 5 L-4 4 M4 -4 L5 -5" stroke="currentColor" strokeWidth="1.2" /></>}
      {time === 'dusk' && <><path d="M-6 -1 A6 6 0 0 0 6 -1 Z" fill="currentColor" /><path d="M-7 -3 H7" stroke="currentColor" strokeWidth="1.4" /></>}
      {time === 'night' && <path d="M2 -7 C-7 -7 -8 5 0 7 C3 8 5 6 6 4 C0 5 -3 -2 2 -7Z" fill="currentColor" />}
    </svg>
  );
}

export function StopIcon({ kind }: { kind: StopKind }) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className="stop-icon" width="20" height="20" viewBox="-10 -10 20 20" aria-hidden="true">
      {kind === 'fight' && <path d="M-6 6 L6 -6 M-6 -6 L6 6 M-7 3 L-3 7 M7 3 L3 7" {...stroke} />}
      {kind === 'boss' && <path d="M-8 6 L-5 -6 L0 1 L5 -6 L8 6 Z" fill="currentColor" />}
      {kind === 'lostFound' && <path d="M-7 -2 h14 v8 h-14z M-7 -2 l3 -5 h8 l3 5" {...stroke} />}
      {kind === 'rest' && <path d="M-6 5 Q0 -9 6 5 M-8 5 h16" {...stroke} />}
      {kind === 'trader' && <><circle r="3" cx="-3" cy="2" fill="currentColor" /><circle r="3" cx="4" cy="-1" fill="currentColor" /><path d="M-8 -6 h16" {...stroke} /></>}
    </svg>
  );
}
