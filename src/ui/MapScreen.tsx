import { useEffect, useRef, useState } from 'react';
import { ENCOUNTERS } from '../game/enemies';
import { STOP_NAMES, currentCol, nextChoices, type MapNode, type RunState } from '../game/run';
import { TIME_NAMES } from '../game/types';
import { StopIcon, TimeIcon } from './icons';

const COL_X = (col: number) => 70 + col * 175;
const W = 840;
const H = 230;

function nodePos(node: MapNode, map: MapNode[]): [number, number] {
  const siblings = map.filter((n) => n.col === node.col);
  const idx = siblings.indexOf(node);
  const y = siblings.length === 1 ? H / 2 : idx === 0 ? 62 : H - 62;
  return [COL_X(node.col), y];
}

function stopLabel(node: MapNode): string {
  if (node.encounterId) return ENCOUNTERS[node.encounterId].name;
  return STOP_NAMES[node.kind];
}

export function MapScreen({ run, onChoose }: { run: RunState; onChoose: (id: string) => void }) {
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

  return (
    <section className="map-screen">
      <div className="map-intro">
        <h2>The Hedge</h2>
        <p>
          Choose one path through the hedge: {fights} fights stand between Burdock and Glint. At each fork, the other stops are skipped.
        </p>
      </div>
      <div className={`map-frame-wrap${edges.left ? ' has-left' : ''}${edges.right ? ' has-right' : ''}`}>
      <div className="map-frame" ref={mapFrame}>
        <svg viewBox={`0 0 ${W} ${H}`} className="map-svg" role="group" aria-label="Map of The Hedge">
          <rect x="8" y="8" width={W - 16} height={H - 16} rx="18" className="map-ground" />
          {paths.map(([a, b]) => {
            const [x1, y1] = nodePos(a, run.map);
            const [x2, y2] = nodePos(b, run.map);
            const taken = visited.has(a.id) && visited.has(b.id);
            const open = (visited.has(a.id) || a.col < 0) && choices.has(b.id);
            return <line key={`${a.id}-${b.id}`} x1={x1} y1={y1} x2={x2} y2={y2} className={`map-path${taken ? ' taken' : ''}${open ? ' open' : ''}`} />;
          })}
          {run.map.map((node) => {
            const [x, y] = nodePos(node, run.map);
            const can = choices.has(node.id);
            const here = run.path[run.path.length - 1] === node.id;
            const passed = node.col <= col && !visited.has(node.id);
            const r = node.kind === 'boss' ? 26 : 21;
            return (
              <g
                key={node.id}
                transform={`translate(${x} ${y})`}
                className={`map-node k-${node.kind}${can ? ' can' : ''}${here ? ' here' : ''}${visited.has(node.id) ? ' visited' : ''}${passed ? ' passed' : ''}`}
                role={can ? 'button' : undefined}
                tabIndex={can ? 0 : undefined}
                aria-label={`${stopLabel(node)}, ${TIME_NAMES[node.time]}${can ? ', go here' : ''}`}
                onClick={can ? () => onChoose(node.id) : undefined}
                onKeyDown={can ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onChoose(node.id)) : undefined}
              >
                <title>{stopLabel(node)} · {TIME_NAMES[node.time]}</title>
                <circle r="22" fill="transparent" pointerEvents="all" />
                <circle r={r} className="node-disc" />
                <g transform="translate(-12.5 -12.5) scale(1.25)"><StopIcon kind={node.kind} /></g>
                <g transform={`translate(-8 ${-r - 19})`} className={`node-time t-${node.time}`}>
                  <TimeIcon time={node.time} />
                </g>
                <text y={r + 17} textAnchor="middle" className="node-label">{stopLabel(node)}</text>
              </g>
            );
          })}
        </svg>
      </div>
      </div>
      <div className="map-legend" aria-label="Map legend">
        {(['fight', 'trader', 'rest', 'lostFound', 'boss'] as const).filter((kind) => run.map.some((node) => node.kind === kind)).map((kind) => <span key={kind}><StopIcon kind={kind} /> {STOP_NAMES[kind]}</span>)}
        {(['dawn', 'day', 'dusk', 'night'] as const).map((time) => <span key={time}><TimeIcon time={time} /> {TIME_NAMES[time]}</span>)}
        <p>Time of day determines when wake bonuses apply.</p>
      </div>
      <p className="map-hint">
        {choices.size > 0 ? 'Choose where to go next. Lit stops are open to you.' : 'The path ends here.'}
      </p>
    </section>
  );
}
