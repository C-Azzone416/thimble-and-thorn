import { useEffect, useRef, useState } from 'react';
import woodland from '../art/map-woodland.svg';
import woodlandOpen from '../art/map-woodland-open.svg';
import wildwood from '../art/map-wildwood.svg';
import wildwoodOpen from '../art/map-wildwood-open.svg';
import { ENCOUNTERS } from '../game/enemies';
import { MAP_SIZE, TIME_HALF, sideStopName, timeSpots, type MapArea } from '../game/mapgen';
import { REST_HEAL, STOP_NAMES, WILDWOOD_STOP_NAMES, areaFor, bossName, stopEffect, currentCol, nextChoices, type MapNode, type RunState } from '../game/run';
import { TIME_NAMES, TIMES, type TimeOfDay } from '../game/types';
import { pictureUrl } from './art';
import { StopIcon, TimeIcon } from './icons';
import { Lane, MapLaneLabels, type LaneStyle } from './wetlandRoutes';

// Random maps store where each stop goes. Older maps draw on their area's fixed geometry; keep these in step with the art. map-woodland.svg: the Hedge, 1000x320, column x = 90 + 205*col.
// map-wildwood.svg: 1000x360, column x = 70 + 172*col, lanes at y 80 (boardwalk) / 180 (water) / 280 (reed), 45px clear circle per slot.
interface Geo { W: number; H: number; bend: number; wetland: boolean; pos: (node: MapNode, map: MapNode[]) => [number, number] }
const WILD_Y = { boardwalk: 80, water: 180, reed: 280 } as const;
const HEDGE_GEO: Geo = {
  W: 1000, H: 320, bend: 90, wetland: false,
  pos(node, map) {
    const siblings = map.filter((n) => n.col === node.col);
    const y = siblings.length === 1 ? 160 : siblings.indexOf(node) === 0 ? 95 : 225;
    return [90 + node.col * 205, y];
  },
};
const WILD_GEO: Geo = { W: 1000, H: 360, bend: 70, wetland: true, pos: (node) => [70 + node.col * 172, WILD_Y[node.lane ?? 'water']] };
const placed = (map: MapNode[]) => map.length > 0 && map.every((n) => n.x !== undefined);
// Legacy saves have no lanes or links and keep the Hedge geometry.
function geoFor(map: MapNode[], wild: boolean): Geo {
  if (placed(map)) return { W: MAP_SIZE.width, H: MAP_SIZE.height, bend: 70, wetland: wild, pos: (n) => [n.x!, n.y!] };
  return map.length > 0 && map.every((n) => n.lane && n.next) ? WILD_GEO : HEDGE_GEO;
}

function stopLabel(node: MapNode, area: MapArea): string {
  if (node.encounterId) return ENCOUNTERS[node.encounterId].name;
  if (node.x !== undefined) return sideStopName(area, node.kind as 'rest', node.lane);
  return (node.lane && WILDWOOD_STOP_NAMES[node.id]) || STOP_NAMES[node.kind];
}

// Keep the risky stop narrow. The key repeats both lines at normal text size.
function riskLines(node: MapNode): [string, string] | null {
  const enc = node.encounterId ? ENCOUNTERS[node.encounterId] : undefined;
  if (!enc?.rewardLabel) return null;
  const [card, ...rest] = enc.rewardLabel.split(' · ');
  return [`extra fight · ${card}`, `on win · ${[...rest, `${enc.hazelnuts} hazelnuts`].join(' · ')}`];
}
const riskNote = (node: MapNode): string | null => riskLines(node)?.join(' · ') ?? null;

// Only unvisited stops downstream of a legal next choice are still in play.
function reachableFrom(map: MapNode[], choices: Set<string>): Set<string> {
  const byId = new Map(map.map(node => [node.id, node]));
  const reachable = new Set(choices);
  // Set iteration visits newly added IDs once, including both sides of later forks.
  for (const id of reachable) {
    for (const next of byId.get(id)?.next ?? []) reachable.add(next);
  }
  return reachable;
}

// Fights on the cheapest and dearest route through the linked map.
function fightRange(map: MapNode[]): [number, number] {
  const byId = new Map(map.map((n) => [n.id, n]));
  const walk = (n: MapNode): [number, number] => {
    const here = n.kind === 'fight' ? 1 : 0;
    const kids = (n.next ?? []).map((id) => byId.get(id)).filter((k): k is MapNode => !!k);
    if (kids.length === 0) return [here, here];
    const r = kids.map(walk);
    return [here + Math.min(...r.map((x) => x[0])), here + Math.max(...r.map((x) => x[1]))];
  };
  const starts = map.filter((n) => n.col === 0).map(walk);
  return [Math.min(...starts.map((x) => x[0])), Math.max(...starts.map((x) => x[1]))];
}

function laneClass(a: MapNode, b: MapNode): LaneStyle {
  if (!a.lane || !b.lane) return 'trail';
  return a.lane === b.lane && a.lane !== 'water' ? a.lane : 'cross';
}

const TIME_BIG = 24; // Wildwood time-of-day icons, in map units (the Hedge keeps its 18)
// Wildwood icons sit where no label or route line goes: above top and middle stops, left of the crowded middle stop (route lines
// fan out above and below it), and below the label for the reed lane (its upper side holds the middle lane's reward label).
function timeTransform(node: MapNode, r: number, can: boolean, crowded: boolean): string {
  const [x, y] = crowded ? [-r - 14 - TIME_BIG, -TIME_BIG / 2] : node.lane === 'reed' ? [-TIME_BIG / 2, r + (can ? 30 : 24)] : [-TIME_BIG / 2, -r - (can ? 12 : 7) - TIME_BIG];
  return `translate(${x} ${y}) scale(${TIME_BIG / 16})`;
}
const REST_NOTE = `restore up to ${REST_HEAL} health, improve a card, or remove one free`;

// Per-stop lighting pools: [core, middle, edge] as colour/opacity.
const LIGHT: Record<TimeOfDay, [string, number][]> = {
  dawn: [['#ffc7a6', 0.6], ['#f0a0a0', 0.3], ['#f0a0a0', 0]],
  day: [['#fff3c4', 0.7], ['#f4e3a1', 0.3], ['#f4e3a1', 0]],
  dusk: [['#b88ae0', 0.55], ['#6a4a9a', 0.4], ['#4a3a7a', 0]],
  night: [['#0e1530', 0.75], ['#1b2550', 0.5], ['#1b2550', 0]],
};

/** A key glyph drawn with the node's own classes, so "Not yet", "Skipped" and the rest always match the map. */
function KeyNode({ state }: { state: 'avail' | 'visited' | 'locked' | 'skipped' }) {
  const cls = state === 'avail' ? 'can' : state === 'visited' ? 'visited' : state === 'locked' ? 'locked' : 'passed skipped';
  return (
    <svg className="key-node" viewBox="-26 -26 52 52" aria-hidden="true">
      <g className={`key-glyph ${cls}`}>
        {state === 'avail' && <circle r="27" className="avail-ring" />}
        <circle r="21" className="node-disc" />
        {state === 'visited' && <g transform="translate(15 15)" className="visited-mark"><circle r="7" /><path d="M-3.2 0 L-1 2.4 L3.4 -2.6" /></g>}
      </g>
    </svg>
  );
}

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
  const area = areaFor(run);
  const wild = area.id === 'wildwood';
  const open = placed(run.map);
  const geo = geoFor(run.map, wild);
  // Random maps find each time icon a clear spot; older maps keep their fixed placing.
  const spots = open ? timeSpots(area.id, run.map as Parameters<typeof timeSpots>[1]) : null;
  const { W, H } = geo;
  // Only linked maps close stops off and have routes that differ.
  const linked = open || geo.wetland;
  const paths: [MapNode, MapNode][] = [];
  for (const a of run.map) for (const b of run.map) if (a.next ? a.next.includes(b.id) : b.col === a.col + 1) paths.push([a, b]);
  const [minFights, maxFights] = linked ? fightRange(run.map) : [fights, fights];
  const risky = run.map.find((n) => riskNote(n));
  const reachable = linked ? reachableFrom(run.map, choices) : null;

  return (
    <section className={`map-screen${geo.wetland ? ' wetland-map' : ''}${H === MAP_SIZE.height ? ' tall-map' : ''}${area.id === 'house' ? ' house-map' : ''}`}>
      <div className="map-intro">
        <h2><span className="act">Act {area.act}</span> {area.name}</h2>
        <p>
          {`Choose one path through the ${area.place}: `}{minFights === maxFights ? `${minFights} fights` : `${minFights}–${maxFights} fights, depending on your route,`}{` stand between Burdock and ${bossName(run)}. At each fork, the other stops are skipped.`}
            </p>
      </div>
      <div className={`map-frame-wrap${edges.left ? ' has-left' : ''}${edges.right ? ' has-right' : ''}`}>
      <div className="map-frame" ref={mapFrame}
        tabIndex={readOnly && (edges.left || edges.right) ? 0 : undefined}
        role={readOnly && (edges.left || edges.right) ? 'region' : undefined}
        aria-label={readOnly && (edges.left || edges.right) ? `Scrollable map of ${area.name}` : undefined}>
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
            <image href={area.id === 'house' ? pictureUrl('map-house') ?? undefined : wild ? (open ? wildwoodOpen : wildwood) : (open ? woodlandOpen : woodland)} x="0" y="0" width={W} height={H} preserveAspectRatio="none" />
            {run.map.map((node) => {
              const [x, y] = geo.pos(node, run.map);
              return <circle key={node.id} cx={x} cy={y} r="62" className={`map-light t-${node.time}`} fill={`url(#map-light-${node.time})`} />;
            })}
            {geo.wetland && <MapLaneLabels />}
          </g>
          <rect x="1" y="1" width={W - 2} height={H - 2} rx="18" className="map-border" />
          {paths.map(([a, b]) => {
            const [x1, y1] = geo.pos(a, run.map);
            const [x2, y2] = geo.pos(b, run.map);
            const taken = visited.has(a.id) && visited.has(b.id);
            const next = (visited.has(a.id) || a.col < 0) && choices.has(b.id);
            return (
              <g key={`${a.id}-${b.id}`} className={`map-path${geo.wetland && a.lane && b.lane ? ` lane-${laneClass(a, b)}` : ''}${taken ? ' taken' : ''}${next ? ' open' : ''}`}>
                <Lane style={geo.wetland ? laneClass(a, b) : 'trail'} x1={x1} y1={y1} x2={x2} y2={y2} bend={geo.bend} />
              </g>
            );
          })}
          {run.map.map((node) => {
            const [x, y] = geo.pos(node, run.map);
            const can = choices.has(node.id);
            const here = run.path[run.path.length - 1] === node.id;
            const passed = !visited.has(node.id) && (reachable ? !reachable.has(node.id) : node.col <= col);
            const locked = !can && !visited.has(node.id) && !passed;
            const r = node.kind === 'boss' ? 26 : 21;
            const note = node.kind === 'rest' ? ` · ${REST_NOTE}` : '';
            const label = stopLabel(node, area.id);
            // Say what a choice leads to, since a screen reader cannot follow the lines.
            const onward = open && can && !readOnly ? (node.next ?? []).map((id) => stopLabel(run.map.find((n) => n.id === id)!, area.id)) : [];
            const risk = riskNote(node);
            const enc = node.encounterId ? ENCOUNTERS[node.encounterId] : undefined;
            const nuts = area.act > 1 && linked && enc && node.kind === 'fight' && !risk ? ` · ${enc.hazelnuts} hazelnuts` : '';
            const detail = `${risk ? ` · ${risk}` : nuts}`;
            const crowded = geo.wetland && node.lane === 'water' && run.map.filter((n) => n.col === node.col).length === 3;
            const lines = riskLines(node);
            const spot = spots?.get(node.id), half = TIME_HALF[area.id];
            // The two open rings on the reed route leave 42 map units for the plate.
            const labelY = lines ? 43 : r + (can ? 25 : 19);
            const plateWidth = lines ? Math.max(label.length * 8, ...lines.map(l => l.length * 6.4)) + 18 : 0;
            return (
              <g
                key={node.id}
                data-node={node.id}
                transform={`translate(${x} ${y})`}
                className={`map-node k-${node.kind} t-${node.time}${can ? ' can' : ''}${here ? ' here' : ''}${visited.has(node.id) ? ' visited' : ''}${passed ? ' passed' : ''}${passed && linked ? ' skipped' : ''}${locked ? ' locked' : ''}`}
                role={can && !readOnly ? 'button' : undefined}
                tabIndex={can && !readOnly ? 0 : undefined}
                aria-label={`${label}${detail.replace(/ · /g, ', ')}, ${TIME_NAMES[node.time]}${note ? `, ${REST_NOTE}` : ''}, ${stopEffect(node)}${passed ? ', skipped' : ''}${can && !readOnly ? ', go here' : ''}${onward.length ? `, leads to ${onward.join(' or ')}` : ''}`}
                onClick={can && !readOnly ? () => onChoose(node.id) : undefined}
                onKeyDown={can && !readOnly ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onChoose(node.id)) : undefined}
              >
                <title>{`${label}${detail} · ${TIME_NAMES[node.time]}${note} · ${stopEffect(node)}${passed ? ' · skipped' : ''}`}</title>
                <circle r={r + 10} fill="transparent" pointerEvents="all" />
                {can && <circle r={r + 6} className="avail-pulse" />}
                {can && <circle r={r + 6} className="avail-ring" />}
                <circle r={r} className="node-disc" />
                <g transform="translate(-12.5 -12.5) scale(1.25)" className="node-icon"><StopIcon kind={node.kind} /></g>
                <g transform={spot ? `translate(${spot[0] - half} ${spot[1] - half}) scale(${half / 8})` : geo.wetland ? timeTransform(node, r, can, crowded) : `translate(-9 ${-r - (can ? 29 : 23)}) scale(1.125)`} className="node-time">
                  <TimeIcon time={node.time} />
                </g>
                {visited.has(node.id) && (
                  <g transform={`translate(${r * 0.72} ${r * 0.72})`} className="visited-mark">
                    <circle r="7" />
                    <path d="M-3.2 0 L-1 2.4 L3.4 -2.6" />
                  </g>
                )}
                {risk && (
                  <g transform={`translate(${-r * 0.72} ${r * 0.72})`} className="risky-badge" aria-hidden="true">
                    <circle r="8" /><path d="M0 -4.4 L4.4 0 L0 4.4 L-4.4 0Z" />
                  </g>
                )}
                {lines && linked && <rect className="node-plate" x={-plateWidth / 2} y="29" width={plateWidth} height="42" rx="5" aria-hidden="true" />}
                <text y={labelY} textAnchor="middle" className="node-label">{label}</text>
                {passed && linked && <line className="skip-strike" x1={-label.length * 3.7} x2={label.length * 3.7} y1={labelY - 5} y2={labelY - 5} aria-hidden="true" />}
                {lines && lines.map((line, i) => <text key={i} y={labelY + (i + 1) * 12} textAnchor="middle" className="node-sub">{line}</text>)}
              </g>
            );
          })}
        </svg>
      </div>
      </div>
      <div className="map-below">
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
                {run.map.some((node) => node.kind === 'rest') && `Rest · ${REST_NOTE}.`}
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
                  <li><KeyNode state="avail" /> Open</li>
                  <li><KeyNode state="visited" /> Visited</li>
                  <li><KeyNode state="locked" /> Not yet</li>
                  {linked && <li className="key-skipped"><KeyNode state="skipped" /> Skipped</li>}
                </ul>
              </section>
            </div>
          </div>
          {risky && <p className="key-risky"><i className="swatch risky" aria-hidden="true" />{` Risky · ${stopLabel(risky, area.id)} (${TIME_NAMES[risky.time]}) · ${riskNote(risky)}`}</p>}
        </div>
        <div className="map-decision">
          <p className="map-health"><b>Burdock: {run.burdock.health} / {run.burdock.maxHealth} health.</b> {bossName(run)}: {TIME_NAMES[run.map.find(n => n.kind === 'boss')?.time ?? 'night']}. Rests are marked on every route.</p>
          <ul className="map-choice-effects" aria-label="Next stop effects">
            {nextChoices(run).map(n => <li key={n.id}><b>{stopLabel(n, area.id)} · {TIME_NAMES[n.time]}:</b> {stopEffect(n)}</li>)}
          </ul>
          <details className="map-stop-effects"><summary>Effects at every stop</summary><ul>
            {run.map.map(n => <li key={n.id}>{stopLabel(n, area.id)} · {TIME_NAMES[n.time]}: {stopEffect(n)}</li>)}
          </ul></details>
        </div>
        <p className="map-hint">
          {readOnly ? 'Map only. Choose your next stop after you leave.' : choices.size > 0 ? 'Gold ring = open stop: pick one to travel. Time of day sets when wake bonuses apply.' : 'The path ends here. Time of day sets when wake bonuses apply.'}
        </p>
      </div>
    </section>
  );
}
