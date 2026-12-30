import type { CSSProperties } from 'react';

/**
 * The victory screen's leaves: a fixed scattered set, so it never touches the run's seeded RNG or a save.
 * x and wind are % of the window width, phase is how far down its fall a leaf starts (0 to 1), fall,
 * beat and turn are seconds, and sway is how far it swings to each side in vw. Keep every value
 * uneven: stepping any of them by index lines the leaves up (see falling-leaves.test.tsx).
 */
export const LEAVES = [
  { x: 14.5, phase: 0.64, fall: 12.4, size: 1.31, wind: -6.9, sway: 1.3, beat: 0.8, turn: 2.8, spin: 1, flutter: true },
  { x: 94.1, phase: 0.05, fall: 11.3, size: 1.11, wind: 3.7, sway: 0.9, beat: 0.84, turn: 2.3, spin: -1, flutter: true },
  { x: 37.7, phase: 0.08, fall: 10.4, size: 0.73, wind: 4.7, sway: 1.5, beat: 1.2, turn: 2.7, spin: -1, flutter: true },
  { x: 2.3, phase: 0.45, fall: 17.8, size: 1.34, wind: -1.3, sway: 2.9, beat: 3.17, turn: 10.5, spin: 1, flutter: false },
  { x: 80.7, phase: 0.91, fall: 18.3, size: 1.2, wind: 5.0, sway: 4.2, beat: 3.75, turn: 10.6, spin: -1, flutter: false },
  { x: 88.5, phase: 0.4, fall: 11.2, size: 0.76, wind: -3.6, sway: 1.2, beat: 1.48, turn: 3.6, spin: -1, flutter: true },
  { x: 62.3, phase: 0.21, fall: 12.9, size: 0.73, wind: 2.5, sway: 1.6, beat: 1.31, turn: 3.7, spin: 1, flutter: true },
  { x: 67.9, phase: 0.15, fall: 15.2, size: 0.71, wind: 5.7, sway: 2.7, beat: 3.97, turn: 7.7, spin: 1, flutter: false },
  { x: 34.0, phase: 0.96, fall: 12.3, size: 1.2, wind: -3.7, sway: 1.3, beat: 1.18, turn: 2.5, spin: 1, flutter: true },
  { x: 77.5, phase: 0.76, fall: 13.1, size: 0.7, wind: 6.7, sway: 3.7, beat: 4.26, turn: 9.1, spin: 1, flutter: false },
  { x: 19.6, phase: 0.87, fall: 15.0, size: 1.33, wind: -4.4, sway: 3.7, beat: 4.11, turn: 8.4, spin: -1, flutter: false },
  { x: 47.6, phase: 0.7, fall: 11.0, size: 0.77, wind: -1.1, sway: 1.5, beat: 1.08, turn: 3.1, spin: -1, flutter: true },
  { x: 59.3, phase: 0.31, fall: 15.4, size: 1.3, wind: -4.5, sway: 2.0, beat: 3.83, turn: 11.0, spin: 1, flutter: false },
  { x: 52.6, phase: 0.55, fall: 13.6, size: 0.72, wind: 4.9, sway: 3.0, beat: 3.48, turn: 9.7, spin: -1, flutter: false },
  { x: 11.5, phase: 0.35, fall: 15.3, size: 1.13, wind: -3.9, sway: 4.0, beat: 4.42, turn: 7.3, spin: 1, flutter: false },
  { x: 29.5, phase: 0.61, fall: 16.5, size: 0.82, wind: -1.3, sway: 2.2, beat: 2.82, turn: 12.5, spin: -1, flutter: false },
];

export function FallingLeaves() {
  return (
    <div className="leaf-fall" aria-hidden="true">
      {LEAVES.map((leaf, i) => (
        <i key={i} className={`${leaf.flutter ? 'is-flutter' : 'is-drift'}${leaf.spin < 0 ? ' is-reverse' : ''}`} style={{
          '--x': leaf.x, '--wind': leaf.wind, '--size': leaf.size, '--sway': leaf.sway,
          '--fall': `${leaf.fall}s`, '--beat': `${leaf.beat}s`, '--turn': `${leaf.turn}s`,
          '--delay': `${-(leaf.phase * leaf.fall).toFixed(2)}s`,
        } as CSSProperties} />
      ))}
    </div>
  );
}
