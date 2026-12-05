import { useEffect, useRef, useState } from 'react';
import woodland from '../art/map-woodland.svg';
import wildwood from '../art/map-wildwood.svg';
import { ENCOUNTERS } from '../game/enemies';
import { AREAS, REST_HEAL, STOP_NAMES, areaFor, currentCol, nextChoices, type MapNode, type RunState } from '../game/run';
import { TIME_NAMES, TIMES, type TimeOfDay } from '../game/types';
import { StopIcon, TimeIcon } from './icons';
import { Lane, type LaneStyle } from './wetlandRoutes';

// The woodland art (map-woodland.svg) is drawn around these slots and this trail curve; keep them in step.
const W = 1000;
const H = 320;
const COL_X = (col: number) => 90 + col * 205;
const TRAIL_BEND = 90;

function nodePos(node: MapNode, map: MapNode[]): [number, number] {
  const siblings = map.filter((n) => n.col === node.col);
  const idx = siblings.indexOf(node);
  const y = siblings.length === 1 ? H / 2 : idx === 0 ? 95 : 225;
  return [COL_X(node.col), y];
}

function stopLabel(node: MapNode): string {
  if (node.encounterId) return ENCOUNTERS[node.encounterId].name;
  return STOP_NAMES[node.kind];
}

// Which lane style an edge uses. Every edge is a plain trail until the route graph names boardwalk or reed lanes.
function laneStyle(_a: MapNode, _b: MapNode): LaneStyle {
  return 'trail';
}

const REST_NOTE = `heals Burdock ${REST_HEAL}`;

// Per-stop lighting pools: [core, middle, edge] as colour/opacity.
const LIGHT: Record<TimeOfDay, [string, number][]> = {
  dawn: [['#ffd9a0', 0.6], ['#f2b8a0', 0.28], ['#f2b8a0', 0]],
  day: [['#fff3c4', 0.7], ['#f4e3a1', 0.3], ['#f4e3a1', 0]],
  dusk: [['#e88a50', 0.6], ['#8a4a72', 0.4], ['#5a3a5e', 0]],
  night: [['#0e1530', 0.75], ['#1b2550', 0.5], ['#1b2550', 0]],
};

export function MapScreen({ run, onChoose, readOnly = false }: { run: RunState; onChoose: (id: string) => void; readOnly?: boolean }) {
  const mapFrame = useRef<HTMLDivElement>(null);
  const col = currentCol(run);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const frame = mapFrame.current;
    if (!frame) return;
    const node = frame.querySelector<SVGGElement>('.map-node.can');
    if (node && window.matchMedia('(max-width: 480px)').matches) {
      const frameRect = frame.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      frame.scrollLeft += nodeRect.left + nodeRect.width / 2 - frameRect.left - frameRect.width / 2;
    }
    const update = () => setEdges({ left: frame.scrollLeft > 1, right: frame.scrollLeft + frame.clientWidth < frame.scrollWidth - 1 });
    update();
    frame.addEventListener('scroll', update);
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => { frame.removeEventListener('scroll', update); observer.disconnect(); };
  }, [col]);
  const fights = new Set(run.map.filter((n) => n.kind === 'fight').map((n) => n.col)).size;
  const choices = new Set(nextChoices(run).map((n) => n.id));
  const visited = new Set(run.path);
  const paths: [MapNode, MapNode][] = [];
  for (const a of run.map) for (const b of run.map) if (b.col === a.col + 1) paths.push([a, b]);

  const area = areaFor(run);

  return (
    <section className="map-screen">
      <div className="map-intro">
        <h2>{area.name}</h2>
        <p>
          {`Choose one path through the ${area.place}: `}{fights}{` fights stand between Burdock and ${area.bossName}. At each fork, the other stops are skipped.`}
            </p>
      </div>
      <div className={`map-frame-wrap${edges.left ? ' has-left' : ''}${edges.right ? ' has-right' : ''}`}>
      <div className="map-frame" ref={mapFrame}>
        <svg viewBox={`0 0 ${W} ${H}`} className="map-svg" role="group" aria-label={`Map of ${area.name}`}>
          <defs>
            <clipPath id="map-clip"><rect x="0" y="0" width={W} height={H} rx="18" /></clipPath>
            {TIMES.map((time) => (
              <radialGradient key={time} id={`map-light-${time}`}>
                {LIGHT[time].map(([color, opacity], i) => <stop key={i} offset={[0, 0.55, 1][i]} stopColor={color} stopOpacity={opacity} />)}
              </radialGradient>
            ))}
          </defs>
          <g clipPath="url(#map-clip)">
            <rect x="0" y="0" width={W} height={H} className="map-ground" />
            <image href={area === AREAS.wildwood ? wildwood : woodland} x="0" y="0" width={W} height={H} preserveAspectRatio="none" />
            {run.map.map((node) => {
              const [x, y] = nodePos(node, run.map);
              return <circle key={node.id} cx={x} cy={y} r="62" className={`map-light t-${node.time}`} fill={`url(#map-light-${node.time})`} />;
            })}
          </g>
          <rect x="1" y="1" width={W - 2} height={H - 2} rx="18" className="map-border" />
          {paths.map(([a, b]) => {
            const [x1, y1] = nodePos(a, run.map);
            const [x2, y2] = nodePos(b, run.map);
            const taken = visited.has(a.id) && visited.has(b.id);
            const open = (visited.has(a.id) || a.col < 0) && choices.has(b.id);
            return (
              <g key={`${a.id}-${b.id}`} className={`map-path${taken ? ' taken' : ''}${open ? ' open' : ''}`}>
                <Lane style={laneStyle(a, b)} x1={x1} y1={y1} x2={x2} y2={y2} bend={TRAIL_BEND} />
              </g>
            );
          })}
          {run.map.map((node) => {
            const [x, y] = nodePos(node, run.map);
            const can = choices.has(node.id);
            const here = run.path[run.path.length - 1] === node.id;
            const passed = node.col <= col && !visited.has(node.id);
            const locked = !can && !visited.has(node.id) && !passed;
            const r = node.kind === 'boss' ? 26 : 21;
            const note = node.kind === 'rest' ? ` · ${REST_NOTE}` : '';
            const label = stopLabel(node);
            return (
              <g
                key={node.id}
                data-node={node.id}
                transform={`translate(${x} ${y})`}
                className={`map-node k-${node.kind} t-${node.time}${can ? ' can' : ''}${here ? ' here' : ''}${visited.has(node.id) ? ' visited' : ''}${passed ? ' passed' : ''}${locked ? ' locked' : ''}`}
                role={can && !readOnly ? 'button' : undefined}
                tabIndex={can && !readOnly ? 0 : undefined}
                aria-label={`${label}, ${TIME_NAMES[node.time]}${note ? `, ${REST_NOTE}` : ''}${can && !readOnly ? ', go here' : ''}`}
                onClick={can && !readOnly ? () => onChoose(node.id) : undefined}
                onKeyDown={can && !readOnly ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onChoose(node.id)) : undefined}
              >
                <title>{`${label} · ${TIME_NAMES[node.time]}${note}`}</title>
                <circle r={r + 10} fill="transparent" pointerEvents="all" />
                {can && <circle r={r + 6} className="avail-pulse" />}
                {can && <circle r={r + 6} className="avail-ring" />}
                <circle r={r} className="node-disc" />
                <g transform="translate(-12.5 -12.5) scale(1.25)" className="node-icon"><StopIcon kind={node.kind} /></g>
                <g transform={`translate(-9 ${-r - (can ? 29 : 23)}) scale(1.125)`} className="node-time">
                  <TimeIcon time={node.time} />
                </g>
                {visited.has(node.id) && (
                  <g transform={`translate(${r * 0.72} ${r * 0.72})`} className="visited-mark">
                    <circle r="7" />
                    <path d="M-3.2 0 L-1 2.4 L3.4 -2.6" />
                  </g>
                )}
                <text y={r + (can ? 25 : 19)} textAnchor="middle" className="node-label">{stopLabel(node)}</text>
              </g>
            );
          })}
        </svg>
      </div>
      </div>
      <div className="map-key" role="group" aria-label="Map key">
        <h3 className="map-key-title">Map key</h3>
        <div className="map-key-cols">
          <section className="map-key-group map-key-stops" aria-label="Stops">
            <h4>Stops</h4>
            <ul>
              {(['fight', 'trader', 'rest', 'lostFound', 'boss'] as const).filter((kind) => run.map.some((node) => node.kind === kind)).map((kind) => (
                <li key={kind}><StopIcon kind={kind} /> {STOP_NAMES[kind]}</li>
              ))}
            </ul>
            <p className="map-key-note">
              {run.map.some((node) => node.kind === 'rest') && `Rest ${REST_NOTE}. `}
            </p>
          </section>
          <div className="map-key-side">
            <section className="map-key-group" aria-label="Time of day">
              <h4>Time of day</h4>
              <ul>
                {TIMES.map((time) => <li key={time} className={`t-${time}`}><TimeIcon time={time} /> {TIME_NAMES[time]}</li>)}
              </ul>
            </section>
            <section className="map-key-group" aria-label="Route status">
              <h4>Route status</h4>
              <ul>
                <li><i className="swatch avail" aria-hidden="true" /> Open</li>
                <li><i className="swatch visited" aria-hidden="true" /> Visited</li>
                <li><i className="swatch locked" aria-hidden="true" /> Not yet</li>
              </ul>
            </section>
          </div>
        </div>
      </div>
      <p className="map-hint">
        {readOnly ? 'Map only. Choose your next stop after you leave.' : choices.size > 0 ? 'Gold ring = open stop: pick one to travel. Time of day sets when wake bonuses apply.' : 'The path ends here. Time of day sets when wake bonuses apply.'}
      </p>
    </section>
  );
}
