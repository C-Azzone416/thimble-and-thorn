// Wetland route-line styles for MapScreen. Design source: src/art/wetland-routes.svg. Look: .lane-board / .lane-reed in styles.css.
// The route graph decides which edge uses which style; these helpers only draw a lane between two points.
export type LaneStyle = 'trail' | 'boardwalk' | 'reed' | 'cross';

/** Bend of the lines that change lane. Small, so the crossings spread out. */
export const CROSS_BEND = 0;

type Pt = [number, number];

function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}

// The same curve MapScreen draws for plain trails, as four control points.
function controls(x1: number, y1: number, x2: number, y2: number, bend: number): [Pt, Pt, Pt, Pt] {
  return [[x1, y1], [x1 + bend, y1], [x2 - bend, y2], [x2, y2]];
}

// Perpendicular unit vector at t (finite difference).
function normal(c: [Pt, Pt, Pt, Pt], t: number): Pt {
  const a = bezier(...c, Math.max(0, t - 0.01));
  const b = bezier(...c, Math.min(1, t + 0.01));
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

/** A soft wavy version of the trail curve. The wave fades to nothing at both ends so it meets the nodes cleanly. */
export function wavyPath(x1: number, y1: number, x2: number, y2: number, bend: number, amp = 5, waves = 3): string {
  const c = controls(x1, y1, x2, y2, bend);
  const steps = 32;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y] = bezier(...c, t);
    const [nx, ny] = normal(c, t);
    const w = Math.sin(t * Math.PI * 2 * waves) * amp * Math.sin(t * Math.PI);
    d += `${i === 0 ? 'M' : 'L'}${(x + nx * w).toFixed(1)} ${(y + ny * w).toFixed(1)}`;
  }
  return d;
}

/** Reed tufts alongside the wavy line, alternating banks, clear of both nodes. Deterministic. */
function Tufts({ c }: { c: [Pt, Pt, Pt, Pt] }) {
  const ts = [0.24, 0.36, 0.5, 0.64, 0.76];
  return (
    <g className="reed-tufts">
      {ts.map((t, i) => {
        const [x, y] = bezier(...c, t);
        const [nx, ny] = normal(c, t);
        const side = i % 2 === 0 ? 1 : -1;
        const px = x + nx * 11 * side, py = y + ny * 11 * side;
        return (
          <g key={t} transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}>
            <path d="M0 0Q-1.5 -6 -5 -11M0 0Q0 -7 1 -13M0 0Q1.5 -6 5 -10" />
            {i % 2 === 1 && <rect x="0" y="-15" width="2.6" height="5" rx="1.3" className="reed-head" />}
          </g>
        );
      })}
    </g>
  );
}

/** Draws one lane's paths. The wrapping <g className="map-path lane-boardwalk|lane-reed|lane-cross ..."> carries the look (styles.css) and the taken / open state. */
export function Lane({ style, x1, y1, x2, y2, bend }: { style: LaneStyle; x1: number; y1: number; x2: number; y2: number; bend: number }) {
  // Crossing lines are near-straight: S-bends would make every c3 → c4 crossing meet in one knot at the middle, while straight ones cross a third, a half and two thirds of the way along.
  const b = style === 'cross' ? CROSS_BEND : bend;
  const plain = `M${x1} ${y1} C${x1 + b} ${y1} ${x2 - b} ${y2} ${x2} ${y2}`;
  if (style === 'reed') {
    const d = wavyPath(x1, y1, x2, y2, bend);
    return (
      <>
        <path d={d} className="trail-bed" />
        <path d={d} className="trail-line" />
        <Tufts c={controls(x1, y1, x2, y2, bend)} />
      </>
    );
  }
  return (
    <>
      <path d={plain} className="trail-bed" />
      <path d={plain} className="trail-line" />
      {style === 'boardwalk' && (
        <>
          <path d={plain} className="trail-rail" transform="translate(0 -6.5)" />
          <path d={plain} className="trail-rail" transform="translate(0 6.5)" />
        </>
      )}
    </>
  );
}

/** Lane captions in the clear bands of map-wildwood.svg. Code, not art, so they stay legible. */
export function MapLaneLabels() {
  return (
    <g className="lane-labels" aria-hidden="true">
      <text x="328" y="36" textAnchor="middle">Boardwalk</text>
      <text x="328" y="350" textAnchor="middle">Reed bed</text>
    </g>
  );
}
