import { version } from '../package.json';
import { useEffect, useRef, useState } from 'react';
import { ENCOUNTERS, enemyDef } from './game/enemies';
import { STARTING_DECK } from './game/cards';
import { randomSeed, seedFromText } from './game/rng';
import {
  buy,
  areaFor,
  chooseNode,
  enterWildwood,
  fightAction,
  leaveStop,
  newRun,
  newWildwoodRun,
  removeCard,
  restHeal,
  restUpgrade,
  takeCard,
  wildwoodHealAmount,
  type FightAction,
  type RunState,
} from './game/run';
import type { CardInstance } from './game/types';
import { useRunSave } from './ui/useRunSave';
import { artUrl } from './ui/art';
import { CardView } from './ui/CardView';
import { FightScreen } from './ui/FightScreen';
import { playbackFrame, startPlayback, stepDelay, turnSummary, type Playback, type SummaryLine } from './ui/playback';
import { MapScreen } from './ui/MapScreen';
import { RunSummary } from './ui/RunSummary';
import { DeckOverlay, RestScreen, RewardScreen, TraderScreen } from './ui/StopScreens';
import { FeedbackButton, FeedbackNotice } from './feedback/Feedback';

const SAVE_KEY = 'thimble-and-thorn/run';
const DEBUG_SAVE_KEY = 'thimble-and-thorn/debug-wildwood';

export function debugStart(search: string): RunState | null {
  const params = new URLSearchParams(search);
  if (params.get('start') !== 'wildwood') return null;
  const seed = params.get('seed');
  return newWildwoodRun(seed ? seedFromText(seed) : randomSeed());
}

export function App() {
  const search = typeof window === 'undefined' ? '' : window.location?.search ?? '';
  const [debug] = useState(() => new URLSearchParams(search).get('start') === 'wildwood');
  const saveKey = debug ? DEBUG_SAVE_KEY : SAVE_KEY;
  const { run, setRun, menu, saved, resume, resumeLocal, notice } = useRunSave(saveKey, debug, () => debugStart(search));
  const [showDeck, setShowDeck] = useState(false);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [highlightLog, setHighlightLog] = useState(false);
  const [reviewResult, setReviewResult] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const background = useRef<HTMLDivElement>(null);
  const mapButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showMap) return;
    const element = background.current;
    element?.setAttribute('inert', '');
    return () => {
      element?.removeAttribute('inert');
      mapButton.current?.focus();
    };
  }, [showMap]);
  const [helpOpen, setHelpOpen] = useState(false);
  /** A reduced-motion recap survives Fast-forward until the next action or leaving this fight's review. */
  const [summary, setSummary] = useState<SummaryLine[] | null>(null);

  useEffect(() => {
    if (!playback || helpOpen) return;
    const timer = window.setTimeout(() => {
      if (playback.index >= (playback.after.lastTurnEvents?.length ?? 0)) setPlayback(null);
      else setPlayback({ ...playback, index: playback.index + 1 });
    }, stepDelay(playback));
    return () => window.clearTimeout(timer);
  }, [playback, helpOpen]);

  const resetPlayback = () => {
    setPlayback(null);
    setHelpOpen(false);
    setReviewResult(false);
    setHighlightLog(false);
    setSummary(null);
  };
  const update = (fn: (r: RunState) => RunState) => setRun((r) => (r ? fn(r) : r));

  if (!run) {
    return (
      <TitleScreen
        saved={saved}
        notice={notice}
        resumeLocal={resumeLocal}
        onContinue={() => { resetPlayback(); resume(); }}
        onStart={(seed) => {
          resetPlayback();
          setRun(newRun(seed));
        }}
      />
    );
  }

  const screen = run.screen;
  const shownFight = playback ? playbackFrame(playback) : run.fight;
  const currentEvent = playback?.after.lastTurnEvents?.[playback.index - 1];
  const ended = screen.type === 'victory' || screen.type === 'defeat';

  return (
    <div className="app">
      <div ref={background} style={{ display: 'contents' }}>
      <header className="run-bar">
        <span className="wordmark">Thimble <span>&amp;</span> Thorn</span>
        <span className="stat-pill run-burdock" title="Burdock's health carries from fight to fight.">
          Burdock <b>{screen.type === 'fight' ? (shownFight?.burdock.health ?? run.burdock.health) : run.burdock.health}</b>/{run.burdock.maxHealth}
        </span>
        <span className="stat-pill" title="Hazelnuts are spent at traders.">Hazelnuts <b>{run.hazelnuts}</b></span>
        <button type="button" className="stat-pill as-button" aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); setShowDeck(true); }}>
          Deck <b>{run.deck.length}</b>
        </button>
        <span className="seed" title="Share this seed to play the same run">Seed {run.seed}</span>
        <FeedbackButton hud scene={`${run.area}/${run.screen.type}`} seed={run.seed} />
        <button
          type="button"
          className="btn small quiet"
          disabled={!!playback}
          onClick={() => {
            resetPlayback();
            menu();
          }}
        >
          Menu
        </button>
        {notice && <p className="save-warning" role="alert">{notice}</p>}
      </header>

      <main className="stage">
        {screen.type === 'map' && <MapScreen run={run} onChoose={(id) => update((r) => chooseNode(r, id))} />}
        {(screen.type === 'fight' || playback || reviewResult) && shownFight && (
          <FightScreen onHelpChange={setHelpOpen} fight={shownFight} boardBackground={areaFor(run).boardBackground} areaName={areaFor(run).name} carriedOver={run.fightsWon > 0 || run.burdock.health < run.burdock.maxHealth} locked={!!playback || reviewResult} event={currentEvent} reducedMotion={!!playback?.reduced}
            summary={summary?.filter(line => !playback || line.index < playback.index).map(line => line.text)}
            highlightLog={highlightLog} onSkip={playback ? () => setPlayback(null) : reviewResult ? resetPlayback : undefined} skipLabel={playback ? 'Fast-forward' : 'Continue'}
            onAction={(a: FightAction) => {
              const next = fightAction(run, a);
              setHighlightLog(false);
              setSummary(null);
              if (a.type === 'endTurn' && next.fight?.lastTurnEvents?.length) {
                const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                setHighlightLog(reduced);
                setPlayback(startPlayback(run.fight!, next.fight, reduced));
                if (reduced) setSummary(turnSummary(run.fight!, next.fight));
              }
              if (a.type === 'endTurn' && next.screen.type !== 'fight') setReviewResult(true);
              setRun(next);
            }} />
        )}
        {!playback && !reviewResult && screen.type === 'transition' && (
          <section className="stop end">
            <span className="eyebrow">The Hedge is safe!</span>
            <h2>Into the Wildwood</h2>
            <p className="stop-lede">Glint flees the hedge. The journey continues.</p>
            <RunSummary run={run} />
            <p>{wildwoodHealAmount(run) > 0 ? `Burdock rests before the deep woods: ${run.burdock.health} → ${run.burdock.health + wildwoodHealAmount(run)} health (+${wildwoodHealAmount(run)})` : 'Burdock is rested and ready.'}</p>
            <div className="stop-actions"><button type="button" className="btn primary" onClick={() => update(enterWildwood)}>Continue</button></div>
          </section>
        )}
        {!playback && !reviewResult && (screen.type === 'reward' || screen.type === 'lostFound') && (
          <RewardScreen screen={screen} onTake={(id) => update((r) => takeCard(r, id))} />
        )}
        {screen.type === 'rest' && (
          <RestScreen run={run} onHeal={() => update(restHeal)} onUpgrade={(uid) => update((r) => restUpgrade(r, uid))} />
        )}
        {screen.type === 'trader' && (
          <TraderScreen
            run={run}
            screen={screen}
            onBuy={(i) => update((r) => buy(r, i))}
            onRemove={(uid) => update((r) => removeCard(r, uid))}
            onLeave={() => update(leaveStop)}
          />
        )}
        {!playback && !reviewResult && ended && (
          <EndScreen
            won={screen.type === 'victory'}
            run={run}
            onViewDeck={() => setShowDeck(true)}
            onAgain={() => { resetPlayback(); setRun(newRun(randomSeed())); }}
            onMenu={() => {
              resetPlayback();
              menu();
            }}
          />
        )}
      </main>

      {(screen.type === 'trader' || screen.type === 'lostFound') && <button ref={mapButton} type="button" className="btn view-map-button" onClick={() => setShowMap(true)}>View map</button>}
      </div>
      {showMap && <ViewMapOverlay run={run} onClose={() => setShowMap(false)} />}
      {showDeck && <DeckOverlay deck={run.deck} onClose={() => setShowDeck(false)} />}
    </div>
  );
}

function ViewMapOverlay({ run, onClose }: { run: RunState; onClose: () => void }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return <div className="overlay" role="dialog" aria-modal="true" aria-label="Map" onClick={onClose}><div className="overlay-panel view-map-panel" onClick={(event) => event.stopPropagation()}><div className="overlay-head"><h2>Map</h2><button type="button" className="btn" autoFocus onClick={onClose}>Close</button></div><MapScreen run={run} readOnly onChoose={() => {}} /></div></div>;
}

function TitleScreen({ saved, notice, resumeLocal, onContinue, onStart }: { saved: RunState | null; notice: string | null; resumeLocal: (() => void) | null; onContinue: () => void; onStart: (seed: number) => void }) {
  const [seedText, setSeedText] = useState('');
  const showcase: CardInstance[] = ['tansy', 'sloe', 'pinLance'].map((defId) => ({ uid: `title-${defId}`, defId, upgraded: false }));
  return (
    <main className="title">
      <div className="title-copy">
        <FeedbackNotice />
        <p className="eyebrow">A woodland roguelike deckbuilder · Version {version}</p>
        <h1>
          Thimble <span>&amp;</span> Thorn
        </h1>
        <p className="lede">
          Burdock the badger has kept this hedge for years. Now a magpie captain is stripping it bare. Lead a small band through
          The Hedge, arm them with things people dropped, and drive Glint out.
        </p>
        {notice && <p className="save-warning" role="alert">{notice}</p>}
        <div className="title-actions">
          {resumeLocal && <button type="button" className="btn primary" onClick={resumeLocal}>Resume this tab</button>}
          {saved && (
            <button type="button" className="btn primary" onClick={onContinue}>
              Continue run
            </button>
          )}
          <button
            type="button"
            className={saved ? 'btn' : 'btn primary'}
            onClick={() => onStart(seedText.trim() ? seedFromText(seedText) : randomSeed())}
          >
            {saved ? 'Start a new run' : 'Begin a run'}
          </button>
          <label className="seed-field">
            <span>Seed (optional)</span>
            <input id="seed" value={seedText} onChange={(e) => setSeedText(e.target.value)} placeholder="random" inputMode="text" />
          </label>
          <FeedbackButton scene="title" />
        </div>
      </div>
      <div className="title-art">
        <img className="title-burdock" src={artUrl('burdock') ?? ''} alt="" />
        <div className="title-fan">
          {showcase.map((card) => <CardView key={card.uid} card={card} size="large" />)}
        </div>
      </div>
      <section className="title-rules" aria-label="How to play">
        <ul className="how">
          <li><b>Rows are forest layers.</b> Each row has a front, middle and back spot. Place a creature anywhere; it gets +1 attack in its home layer.</li>
          <li><b>The front takes the hits.</b> Enemies strike whoever stands at the front of their row, so put tough creatures up front.</li>
          <li><b>Burdock is your life.</b> An enemy with nobody in front of it strikes Burdock. If Burdock falls, the run ends.</li>
          <li><b>Acorns pay for cards.</b> They refill each fight turn. Hazelnuts are run money for the trader. Creatures stay on the board for the whole fight unless they are knocked out; gear goes on one creature.</li>
          <li><b>At end of turn.</b> Unplayed hand cards are discarded, then you draw a new hand.</li>
          <li><b>Your creatures attack first.</b> They target the front enemy in their own row, or the nearest row with enemies if theirs is empty. Volley hits the back enemy; Pierce carries excess damage over.</li>
          <li><b>Time of day matters.</b> Each stop shows dawn, day, dusk or night. Wake bonuses only apply at their time.</li>
        </ul>
        <p className="fine">Starting deck: {STARTING_DECK.length} cards. Art is placeholder for now.</p>
      </section>
    </main>
  );
}

export function EndScreen({ won, run, onAgain, onMenu, onViewDeck }: { won: boolean; run: RunState; onAgain: () => void; onMenu: () => void; onViewDeck: () => void }) {
  const fight = run.fight;
  const fall = fight?.lastTurnEvents?.find((event) => event.kind === 'fall' && event.target === 'burdock');
  const foe = fight?.foes.find((f) => f.uid === fall?.source);
  const location = fight && ENCOUNTERS[fight.encounterId]?.name;
  const defeat = foe && location ? `Felled by ${enemyDef(foe.defId).name} at ${location}, turn ${fight!.turn}.` : 'Burdock fell in battle.';
  const area = areaFor(run);
  return (
    <section className={`stop end${won ? ' is-victory' : ''}`}>
      {won && <div className="leaf-fall" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</div>}
      <span className="eyebrow">{won ? 'Victory' : 'The run is over'}</span>
      <h2 className={won ? "victory-title" : undefined}>{won ? area.victoryTitle : 'Burdock falls'}</h2>
      {won && <p className="victory-support">{area.victoryText}</p>}
      <p className="stop-lede">
        {won ? (run.area === 'The Hedge' ? 'More of the forest is still to come.' : 'Burdock and friends have saved the forest.') : defeat}
      </p>
      <RunSummary run={run} />
      {!won && <p>Hint: place sturdy creatures in front to protect Burdock.</p>}
      <div className="stop-actions">
        <button type="button" className="btn" aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); onViewDeck(); }}>View deck</button>
        <button type="button" className="btn primary" onClick={onAgain}>New run</button>
        <button type="button" className="btn" onClick={onMenu}>Back to the start</button>
      </div>
    </section>
  );
}
