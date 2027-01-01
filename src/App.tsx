import { version } from '../package.json';
import { useEffect, useState } from 'react';
import { ENCOUNTERS, enemyDef } from './game/enemies';
import { STARTING_DECK } from './game/cards';
import { randomSeed, seedFromText } from './game/rng';
import {
  ACTS,
  buy,
  actTitle,
  areaFor,
  chooseNode,
  enterNextArea,
  entryHealAmount,
  fightAction,
  leaveStop,
  newHouseRun,
  newRun,
  newWildwoodRun,
  nextArea,
  removeCard,
  restHeal,
  restRemove,
  restUpgrade,
  takeCard,
  type FightAction,
  type RunState,
} from './game/run';
import type { CardInstance } from './game/types';
import { openSaveSlot, startRequested, useRunSave, type SaveSlot } from './ui/useRunSave';
import { artUrl } from './ui/art';
import { CardView } from './ui/CardView';
import { FightScreen } from './ui/FightScreen';
import { litRows, playbackFrame, startPlayback, stepDelay, turnSummary, type Playback, type SummaryLine } from './ui/playback';
import { MapScreen } from './ui/MapScreen';
import { Modal } from './ui/Modal';
import { ViewMapOverlay } from './ui/ViewMapOverlay';
import { RunSummary } from './ui/RunSummary';
import { FallingLeaves } from './ui/FallingLeaves';
import { DeckOverlay, RestScreen, RewardScreen, TraderScreen } from './ui/StopScreens';
import { FeedbackButton, FeedbackNotice } from './feedback/Feedback';

/** A new run: from the first act, or for `?start=` from the area it names, so that area can be played again. */
export function freshRun(search: string, seed: number): RunState {
  const start = startRequested(search);
  return (start === 'house' ? newHouseRun : start === 'wildwood' ? newWildwoodRun : newRun)(seed);
}

export function debugStart(search: string): RunState | null {
  if (!startRequested(search)) return null;
  const seed = new URLSearchParams(search).get('seed');
  return freshRun(search, seed ? seedFromText(seed) : randomSeed());
}

export function App({ slot }: { slot?: SaveSlot }) {
  const [save] = useState(() => slot ?? openSaveSlot());
  const { run, setRun, menu, saved, resume, resumeLocal, notice } = useRunSave(save, () => debugStart(save.search));
  const [showDeck, setShowDeck] = useState(false);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [highlightLog, setHighlightLog] = useState(false);
  const [reviewResult, setReviewResult] = useState(false);
  const [showMap, setShowMap] = useState(false);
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
          setRun(freshRun(save.search, seed));
        }}
      />
    );
  }

  const screen = run.screen;
  const area = areaFor(run), next = nextArea(run);
  const shownFight = playback ? playbackFrame(playback) : run.fight;
  const currentEvent = playback?.after.lastTurnEvents?.[playback.index - 1];
  const ended = screen.type === 'victory' || screen.type === 'defeat';

  return (
    <div className="app">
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
          <FightScreen onHelpChange={setHelpOpen} firstFight={run.fightsWon === 0} fight={shownFight} playedFrom={playback?.before} litRows={playback ? litRows(playback) : undefined} boardBackground={(['dusk', 'night'].includes(shownFight.time) && area.nightBackground) || area.boardBackground} areaName={actTitle(area)} carriedOver={run.fightsWon > 0 || run.burdock.health < run.burdock.maxHealth} locked={!!playback || reviewResult} event={currentEvent} reducedMotion={!!playback?.reduced}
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
        {!playback && !reviewResult && screen.type === 'transition' && next?.entry && (
          <section className="stop end">
            <span className="eyebrow">Act {area.act} complete · {area.victoryTitle}</span>
            <h2>{next.entry.title}</h2>
            <p className="stop-lede">{area.victoryText} The journey continues: act {next.act} of {ACTS}.</p>
            <RunSummary run={run} />
            <p>{entryHealAmount(run) > 0 ? `Burdock rests before ${next.entry.rest}: ${run.burdock.health} → ${run.burdock.health + entryHealAmount(run)} health (+${entryHealAmount(run)})` : 'Burdock is rested and ready.'}</p>
            <div className="stop-actions"><button type="button" className="btn primary" onClick={() => update(enterNextArea)}>Continue</button></div>
          </section>
        )}
        {!playback && !reviewResult && (screen.type === 'reward' || screen.type === 'lostFound') && (
          <RewardScreen screen={screen} onTake={(id) => update((r) => takeCard(r, id))} />
        )}
        {screen.type === 'rest' && (
          <RestScreen run={run} onHeal={() => update(restHeal)} onRemove={(uid) => update(r => restRemove(r, uid))} onUpgrade={(uid) => update((r) => restUpgrade(r, uid))} />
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
            onAgain={() => { resetPlayback(); setRun(freshRun(save.search, randomSeed())); }}
            onMenu={() => {
              resetPlayback();
              menu();
            }}
          />
        )}
      </main>

      {(screen.type === 'trader' || screen.type === 'lostFound') && <button type="button" className="btn view-map-button" onClick={event => { event.currentTarget.focus(); setShowMap(true); }}>View map</button>}
      {showMap && <ViewMapOverlay run={run} onClose={() => setShowMap(false)} />}
      {showDeck && <DeckOverlay deck={run.deck} onClose={() => setShowDeck(false)} />}
    </div>
  );
}

function TitleScreen({ saved, notice, resumeLocal, onContinue, onStart }: { saved: RunState | null; notice: string | null; resumeLocal: (() => void) | null; onContinue: () => void; onStart: (seed: number) => void }) {
  const [seedText, setSeedText] = useState('');
  // Never start over a resumable run (even one only in this tab) until confirmed.
  const canResume = !!(saved || resumeLocal);
  const [confirming, setConfirming] = useState(false);
  const start = () => onStart(seedText.trim() ? seedFromText(seedText) : randomSeed());
  // A parked pointer must not override Tab, or a prior click override hover.
  const [helpSource, setHelpSource] = useState<'pointer' | 'focus'>('pointer');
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
            className={canResume ? 'btn' : 'btn primary'}
            aria-haspopup={canResume ? 'dialog' : undefined}
            onClick={event => {
              if (!canResume) return start();
              event.currentTarget.focus();
              setConfirming(true);
            }}
          >
            {canResume ? 'Start a new run' : 'Begin a run'}
          </button>
          <label className="seed-field">
            <span>Seed (optional)</span>
            <input id="seed" value={seedText} onChange={(e) => setSeedText(e.target.value)} placeholder="random" inputMode="text" />
          </label>
          <FeedbackButton scene="title" />
        </div>
        {confirming && (
          <Modal className="overlay" label="Replace your current run?" labelledBy="replace-run" onClose={() => setConfirming(false)}>
            <div className="overlay-panel" style={{ maxWidth: '26rem', alignSelf: 'center' }}>
              <h2 id="replace-run">Replace your current run?</h2>
              <p>You’ll lose your progress.</p>
              <div className="stop-actions">
                <button type="button" className="btn primary" onClick={() => setConfirming(false)}>Cancel</button>
                <button type="button" className="btn" onClick={start}>Replace run</button>
              </div>
            </div>
          </Modal>
        )}
      </div>
      <div className="title-art">
        <img className="title-burdock" src={artUrl('burdock') ?? ''} alt="" />
        <div className="title-fan" data-help={helpSource}
          onFocus={() => setHelpSource('focus')}
          onPointerMove={() => setHelpSource('pointer')}>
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
        <p className="fine">Starting deck: {STARTING_DECK.length} cards.</p>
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
      {won && <FallingLeaves />}
      <span className="eyebrow">{won ? 'Victory' : 'The run is over'}</span>
      <h2 className={won ? "victory-title" : undefined}>{won ? area.victoryTitle : 'Burdock falls'}</h2>
      {won && <p className="victory-support">{area.victoryText}</p>}
      <p className="stop-lede">
        {won ? 'Burdock and friends have saved the forest.' : defeat}
      </p>
      <RunSummary run={run} />
      {!won && <p>{foe && enemyDef(foe.defId).traits.includes('toll') ? `Hint: nothing blocks a toll. Drive off ${enemyDef(foe.defId).name} before it tolls.` : 'Hint: place sturdy creatures in front to protect Burdock.'}</p>}
      <div className="stop-actions">
        <button type="button" className="btn" aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); onViewDeck(); }}>View deck</button>
        <button type="button" className="btn primary" onClick={onAgain}>New run</button>
        <button type="button" className="btn" onClick={onMenu}>Back to the start</button>
      </div>
    </section>
  );
}
