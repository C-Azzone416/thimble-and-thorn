import { STOP_NAMES, type RunState } from '../game/run';

/** A short recap of the run so far, from data the run already keeps. */
export function RunSummary({ run }: { run: RunState }) {
  const kinds = new Map(run.map.map((node) => [node.id, node.kind]));
  const route = run.path.map((id) => kinds.get(id)).filter((kind): kind is NonNullable<typeof kind> => !!kind).map((kind) => STOP_NAMES[kind]);
  return (
    <ul className="run-summary" aria-label="Run summary">
      <li><span>Fights won (whole run)</span><b>{run.fightsWon}</b></li>
      <li><span>Deck</span><b>{run.deck.length} cards</b></li>
      <li><span>Hazelnuts</span><b>{run.hazelnuts}</b></li>
      <li className="route"><span>Route through {run.area}</span><b>{route.length ? route.join(' → ') : 'No stops yet'}</b></li>
    </ul>
  );
}
