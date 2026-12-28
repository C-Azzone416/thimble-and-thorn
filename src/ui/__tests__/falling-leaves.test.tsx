import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FallingLeaves, LEAVES } from '../FallingLeaves';

type Leaf = { x: number; phase: number; fall: number; size: number };

/** 0 when the gaps between sorted values are all equal (a stepped set), about 1 for random values. */
function unevenness(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const gaps = sorted.slice(1).map((v, i) => v - sorted[i]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length) / mean;
}

/** How closely the leaves on screen at time t lie along a straight slope: 0 not at all, 1 exactly. */
function lineness(leaves: Leaf[], t: number) {
  const points = leaves.map(l => ({ x: l.x, y: (l.phase + t / l.fall) % 1 }));
  const mean = (k: 'x' | 'y') => points.reduce((a, p) => a + p[k], 0) / points.length;
  const mx = mean('x'), my = mean('y');
  const sum = (f: (p: { x: number; y: number }) => number) => points.reduce((a, p) => a + f(p), 0);
  return Math.abs(sum(p => (p.x - mx) * (p.y - my))) / Math.sqrt(sum(p => (p.x - mx) ** 2) * sum(p => (p.y - my) ** 2));
}

const TIMES = [0, 5, 30, 120];
const scattered = (leaves: Leaf[]) => ({
  uneven: (['x', 'phase', 'fall', 'size'] as const).every(key => unevenness(leaves.map(l => l[key])) > 0.25),
  noLine: TIMES.every(t => lineness(leaves, t) < 0.4),
});

describe('victory leaves', () => {
  it('are a scattered set, not a row, column or diagonal', () => {
    expect(scattered(LEAVES)).toEqual({ uneven: true, noLine: true });
  });

  it('the same checks reject the old evenly stepped set', () => {
    const stepped = Array.from({ length: 14 }, (_, i) => ({
      x: i * 7.3 + 1, fall: 9 + i * 0.7, phase: (i * 1.1) / (9 + i * 0.7), size: 1,
    }));
    expect(scattered(stepped)).toEqual({ uneven: false, noLine: false });
  });

  it('drift and flutter, hidden from screen readers', () => {
    const html = renderToString(<FallingLeaves />);
    expect(html).toContain('aria-hidden="true"');
    expect(html.match(/<i /g)).toHaveLength(LEAVES.length);
    expect(html).toContain('is-flutter');
    expect(html).toContain('is-drift');
  });
});
