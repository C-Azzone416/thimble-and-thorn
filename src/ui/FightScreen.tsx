import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { effectiveDef } from '../game/cards';
import { ENEMY_TRAIT_HELP, KEYWORD_HELP, KEYWORD_NAMES, TRAIT_NAMES, WAKE_HELP } from '../game/keywords';
import { ENCOUNTERS, enemyDef } from '../game/enemies';
import { allyAttack, allyKeywords, canMove, cannotPlayReason, foeAttack, foesIn, frontAlly, isHidden, isHome, openSlots, targetKindFor, BURDOCK_BOOST, HOME_BONUS, SLOT_NAMES } from '../game/fight';
import type { FightAction } from '../game/run';
import { LAYERS, LAYER_NAMES, ROW_SLOTS, TIME_NAMES, type Ally, type CardInstance, type EnemyTrait, type FightState, type Foe, type Layer, type TurnEvent } from '../game/types';
import { artUrl, enemyArtUrl, pictureUrl } from './art';
import { frameOf } from './framing';
import { CardView } from './CardView';
import { MiniCard } from './MiniCard';
import { CardInspect, type InspectState, type InspectUnit } from './CardInspect';
import { HelpPanel } from './HelpPanel';
import { TimeIcon } from './icons';
import { FOE_HINTS } from './hints';
import { attribution, playbackNumber, type Attribution } from './playback';
import { isKeyEvent } from './hints';
import { forecastTurn, type ForecastIntent } from './forecast';
import { LogDialog } from './LogDialog';

const LAYER_CAPTIONS: Record<Layer, string> = {
  canopy: 'High branches',
  undergrowth: 'Ferns and leaf litter',
  roots: 'Under the soil',
};
const HOUSE_CAPTIONS: Record<Layer, string> = {
  canopy: 'Cobwebs in the rafters',
  undergrowth: 'Ferns and moss through the floor',
  roots: 'Under the floorboards',
};

type Selection =
  | { kind: 'hand'; index: number }
  | { kind: 'ally'; uid: string }
  | { kind: 'move'; uid: string; to: Layer }
  | { kind: 'foe'; uid: string }
  | { kind: 'burdock' }
  | null;

interface Props {
  fight: FightState;
  boardBackground?: string;
  areaName?: string;
  carriedOver?: boolean;
  /** No fight won yet this run: name the rows that hold enemies. */
  firstFight?: boolean;
  onAction: (action: FightAction) => void;
  locked: boolean;
  event?: TurnEvent;
  /** While a turn plays back: the board it started from, and the rows a prowling boss is acting on right now. */
  playedFrom?: FightState;
  litRows?: readonly Layer[];
  onSkip?: () => void;
  skipLabel?: string;
  highlightLog?: boolean;
  onHelpChange?: (open: boolean) => void;
  /** Step without movement: same outlines and numbers, no nudge. */
  reducedMotion?: boolean;
  /** Reduced motion: the turn in short, e.g. "Fennick → Bindweed 3". */
  summary?: string[];
}

/** How far an attacker leans toward its target, in px. */
export const NUDGE_PX = 10;
const NUDGE_MS = 220;

/** Offset of at most NUDGE_PX from one box's centre toward another's. */
export function nudgeVector(from: DOMRect, to: DOMRect): [number, number] {
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const length = Math.hypot(dx, dy);
  if (length < 1) return [0, 0];
  const scale = Math.min(NUDGE_PX, length) / length;
  return [Math.round(dx * scale * 10) / 10, Math.round(dy * scale * 10) / 10];
}

/** The class names a board token gets for the current playback event. */
export function playbackClasses(attr: Attribution | null, uid: string, nudging: boolean): string {
  if (!attr) return '';
  let out = '';
  if (attr.source === uid) out += ` playback-attacker${attr.role === 'return' ? ' is-return' : ''}${nudging && attr.motion ? ' playback-nudge' : ''}`;
  if (attr.target === uid && (attr.role === 'attack' || attr.role === 'return' || attr.role === 'guard')) out += ' playback-target';
  if (attr.target === uid && attr.role === 'ko') out += ' playback-depart';
  return out;
}

const GEAR_FULL = 'That creature already carries gear.';

export function FightScreen({ fight, boardBackground = 'forest-tiers', areaName = 'The Hedge', carriedOver, onAction, locked, event, onSkip, skipLabel = 'Fast-forward', highlightLog, onHelpChange, reducedMotion, summary, firstFight, playedFrom, litRows = [] }: Props) {
  const [inspect, setInspect] = useState<InspectState | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const attr = event ? attribution(event) : null;
  const nudging = !!attr?.motion && !reducedMotion;
  // The attacker leans toward its true target and back. A transform only, so nothing reflows;
  // cancelled on the next step, Skip, leaving the fight or unmount, so it never sticks.
  useLayoutEffect(() => {
    if (!event || !nudging || !attr?.source || !attr.target || typeof CSS === 'undefined') return;
    const find = (uid: string) => root.current?.querySelector<HTMLElement>(`[data-uid="${CSS.escape(uid)}"]`);
    const source = find(attr.source), target = find(attr.target);
    if (!source || !target || typeof source.animate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const [x, y] = nudgeVector(source.getBoundingClientRect(), target.getBoundingClientRect());
    source.style.setProperty('--nudge-x', `${x}px`);
    source.style.setProperty('--nudge-y', `${y}px`);
    const lean = `translate(${x}px, ${y}px)`;
    const animation = source.animate([{ transform: 'none' }, { transform: lean, offset: 0.45 }, { transform: 'none' }], { duration: NUDGE_MS, easing: 'ease-out' });
    return () => {
      animation.cancel();
      source.style.removeProperty('--nudge-x');
      source.style.removeProperty('--nudge-y');
    };
  }, [event, nudging]);
  const handSlots = useRef<{ turn: number; encounter: string; cards: CardInstance[] }>({ turn: fight.turn, encounter: fight.encounterId, cards: [...fight.hand] });
  if (handSlots.current.turn !== fight.turn || handSlots.current.encounter !== fight.encounterId) {
    handSlots.current = { turn: fight.turn, encounter: fight.encounterId, cards: [...fight.hand] };
  }
  for (const card of fight.hand) {
    if (!handSlots.current.cards.some(slot => slot.uid === card.uid)) handSlots.current.cards.push(card);
  }
  const [helpOpen, setHelpOpen] = useState(false);
  const [logFull, setLogFull] = useState(false);
  const pendingSpaceFocus = useRef(false);
  const endTurn = useRef<HTMLButtonElement>(null);
  const logList = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const list = logList.current;
    if (!list) return;
    const showWholeEntries = () => {
      const bounds = list.getBoundingClientRect();
      for (const child of Array.from(list.children) as HTMLElement[]) {
        const rect = child.getBoundingClientRect();
        // A wrapped entry taller than the pane can only be read by scrolling through it.
        const clipped = rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1;
        child.style.visibility = clipped && rect.height <= bounds.height ? 'hidden' : '';
      }
    };
    list.scrollTop = list.scrollHeight;
    showWholeEntries();
    list.addEventListener('scroll', showWholeEntries);
    const observer = new ResizeObserver(showWholeEntries);
    observer.observe(list);
    return () => { list.removeEventListener('scroll', showWholeEntries); observer.disconnect(); };
  }, [fight.log, event, locked]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const release = (event: KeyboardEvent) => {
      if (event.key === ' ' && pendingSpaceFocus.current) {
        pendingSpaceFocus.current = false;
        endTurn.current?.focus();
      }
    };
    window.addEventListener('keyup', release);
    return () => window.removeEventListener('keyup', release);
  }, []);
  useEffect(() => {
    if (helpOpen || logFull || !locked || !onSkip || skipLabel === 'Continue') return;
    const skip = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (document.querySelector?.('dialog[open]') || (event.key === ' ' && target?.getAttribute?.('aria-haspopup') === 'dialog')) return;
      if (event.repeat || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable) return;
      if (event.key === ' ' || event.key === 'Escape') {
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        pendingSpaceFocus.current = event.key === ' ';
        onSkip();
      }
    };
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [locked, onSkip, skipLabel, helpOpen, logFull]);
  const [selection, setSelection] = useState<Selection>(null);
  const [message, setMessage] = useState<string | null>(null);
  // A click on something the selected card can't target: flash it and say what to choose.
  const [rejected, setRejected] = useState<{ uid: string; n: number } | null>(null);
  useEffect(() => {
    if (!rejected) return;
    const timer = setTimeout(() => setRejected(null), 700);
    return () => clearTimeout(timer);
  }, [rejected]);
  const reject = (uid: string | null, text: string) => {
    setMessage(text);
    if (uid) setRejected(current => ({ uid, n: (current?.n ?? 0) + 1 }));
  };
  const chooseText = (index: number) => {
    const card = fight.hand[index];
    const name = effectiveDef(card).name;
    const kind = targetKindFor(card);
    return kind === 'foe' ? `${name} needs an enemy. Choose one of the highlighted enemies.` : kind === 'ally' ? `${name} needs one of your creatures. Choose a highlighted creature.` : `${name} goes in an open spot. Choose a highlighted spot.`;
  };
  const encounter = ENCOUNTERS[fight.encounterId];
  const winRuleBoss = ({ morelsRing: 'Mother Morel', cindersHearth: 'Cinder' } as Record<string, string>)[fight.encounterId];
  const live = fight.status === 'player' && !locked;
  const forecast = useMemo(() => live ? forecastTurn(fight) : null, [fight, live]);
  // A prowling boss says what she is doing while the turn plays, too.
  const announced = useMemo(() => playedFrom && new Map([...forecastTurn(playedFrom).intents].filter(([, intent]) => intent.after)), [playedFrom]);
  const playing = locked && skipLabel !== 'Continue';

  const unspent = live && fight.hand.some(card => effectiveDef(card).cost <= fight.acorns) ? fight.acorns : 0;
  const knockedOut = (fight.lastTurnEvents ?? []).filter(e => e.kind === 'knockout').map(e => e.text.replace(/ is knocked out\.$/, ''));
  // A trap springs during the player's own move, which has no playback: say so until the log moves on.
  const snapped = live ? fight.log.slice(-4).find(line => /The trap is spent\.$/.test(line)) : undefined;
  const logLines = fight.log.filter(line => line.trim());
  const keyLines = logLines.filter(isKeyEvent);
  const keeperReason = fight.burdock.abilityUsed ? 'Used this fight.' : fight.allies.length === 0 ? 'No creatures on the board.' : !live ? 'Available on your turn.' : null;
  const handTarget = selection?.kind === 'hand' ? targetKindFor(fight.hand[selection.index]) : null;
  const wantsAlly = (selection?.kind === 'hand' && handTarget === 'ally') || selection?.kind === 'burdock';
  const burrowSelection = selection?.kind === 'hand' && handTarget === 'slot' && effectiveDef(fight.hand[selection.index]).keywords?.includes('burrow');
  const wantsFoe = selection?.kind === 'hand' && handTarget === 'foe';
  const placingDef = selection?.kind === 'hand' && handTarget === 'slot' ? effectiveDef(fight.hand[selection.index]) : null;
  /** Rows whose open spots can be clicked right now. A creature can stand in any layer. */
  const placingLayers: Layer[] =
    live && placingDef && placingDef.cost <= fight.acorns
      ? [...LAYERS]
      : live && selection?.kind === 'move'
        ? [selection.to]
        : [];
  const homeLayer = placingDef?.layer ?? null;
  const enemyRows = LAYERS.filter(layer => fight.foes.some(f => f.layer === layer)).map(layer => LAYER_NAMES[layer].toLowerCase());
  // Shown only while choosing where to play: other details keep the whole info line.
  const showRowHint = live && (!selection || handTarget === 'slot');

  const allyTargets = !live ? [] : selection?.kind === 'burdock' ? fight.allies.map(a => a.uid)
    : selection?.kind === 'hand' && handTarget === 'ally' ? fight.allies.filter(a => !cannotPlayReason(fight, selection.index, { allyUid: a.uid })).map(a => a.uid) : [];
  const foeTargets = live && selection?.kind === 'hand' && handTarget === 'foe' ? fight.foes.filter(f => !cannotPlayReason(fight, selection.index, { foeUid: f.uid })).map(f => f.uid) : [];

  function clickSlot(layer: Layer, slot: number) {
    if (selection?.kind === 'hand' && handTarget === 'slot' && placingLayers.includes(layer)) {
      return act({ type: 'play', handIndex: selection.index, target: { layer, slot } });
    }
    if (selection?.kind === 'move' && selection.to === layer) {
      return act({ type: 'move', allyUid: selection.uid, to: layer, slot });
    }
  }

  function act(action: FightAction) {
    if (locked) return false;
    try {
      onAction(action);
      setSelection(null);
      setMessage(null);
      return true;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  function clickHand(index: number) {
    if (!live) return;
    if (selection?.kind === 'hand' && selection.index === index) {
      setSelection(null);
      setMessage(null);
      return;
    }
    const card = fight.hand[index];
    if (targetKindFor(card) === 'slot') {
      const def = effectiveDef(card);
      setMessage(
        def.cost > fight.acorns
          ? 'Not enough acorns.'
          : `${def.keywords?.includes('burrow') ? 'Choose a spot or an ally to burrow under' : 'Choose a spot'} for ${def.name}. Any layer works; in the ${LAYER_NAMES[def.layer!].toLowerCase()}, its home, it gets +${HOME_BONUS} attack. Enemies ${whoIsStruck(fight)}.`,
      );
      setSelection({ kind: 'hand', index });
      return;
    }
    if (targetKindFor(card) === 'none') {
      const reason = cannotPlayReason(fight, index);
      if (reason) {
        setMessage(reason);
        setSelection({ kind: 'hand', index });
        return;
      }
      const def = effectiveDef(card);
      if (act({ type: 'play', handIndex: index })) setMessage(`${def.name}: ${def.text}`);
      return;
    }
    const def = effectiveDef(card);
    if (def.cost > fight.acorns) {
      setMessage('Not enough acorns.');
    } else {
      const full = def.kind === 'gear' ? fight.allies.filter(a => a.gear) : [];
      setMessage(targetKindFor(card) === 'ally' ? `Choose a creature for ${def.name}.${full.length ? ` ${full.map(a => effectiveDef(a.card).name).join(', ')} already ${full.length === 1 ? 'carries' : 'carry'} gear: one per creature.` : ''}` : `Choose an enemy for ${def.name}.`);
    }
    setSelection({ kind: 'hand', index });
  }

  function clickAlly(ally: Ally) {
    if (locked) return;
    if (!live) {
      setSelection({ kind: 'ally', uid: ally.uid });
      return;
    }
    if (selection?.kind === 'hand' && (handTarget === 'ally' || burrowSelection)) {
      const reason = cannotPlayReason(fight, selection.index, { allyUid: ally.uid });
      if (reason) return reject(ally.uid, reason === GEAR_FULL ? `${effectiveDef(ally.card).name} already carries gear: one per creature.` : reason);
      return act({ type: 'play', handIndex: selection.index, target: { allyUid: ally.uid } });
    }
    if (selection?.kind === 'hand' && (handTarget === 'ally' || handTarget === 'foe')) return reject(ally.uid, chooseText(selection.index));
    if (selection?.kind === 'burdock') return act({ type: 'burdock', allyUid: ally.uid });
    setMessage(null);
    setSelection(selection?.kind === 'ally' && selection.uid === ally.uid ? null : { kind: 'ally', uid: ally.uid });
  }

  function clickFoe(foe: Foe) {
    if (locked) return;
    if (live && selection?.kind === 'hand' && handTarget === 'foe') {
      const reason = cannotPlayReason(fight, selection.index, { foeUid: foe.uid });
      if (reason) return reject(foe.uid, reason);
      return act({ type: 'play', handIndex: selection.index, target: { foeUid: foe.uid } });
    }
    if (live && selection?.kind === 'hand' && handTarget === 'ally') return reject(foe.uid, chooseText(selection.index));
    setMessage(null);
    setSelection(selection?.kind === 'foe' && selection.uid === foe.uid ? null : { kind: 'foe', uid: foe.uid });
  }

  const selectedAlly = selection?.kind === 'ally' ? fight.allies.find((a) => a.uid === selection.uid) : undefined;
  const selectedFoe = selection?.kind === 'foe' ? fight.foes.find((f) => f.uid === selection.uid) : undefined;
  const infoLine = useRef<HTMLDivElement>(null);
  const [infoOverflows, setInfoOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = infoLine.current;
    if (!el) return;
    const update = () => setInfoOverflows(!!selectedFoe && !!el.querySelector('.foe-intent-detail') && el.scrollHeight > el.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener('resize', update);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); };
  }, [selectedFoe, forecast, message]);
  const healthPct = Math.max(0, (fight.burdock.health / fight.burdock.maxHealth) * 100);
  const burdockThreat = forecast?.damage ?? 0;
  const warning = forecast?.lethal ? 'lethal' : 'incoming';

  return (
    <div className="fight" ref={root}>
      <header className="fight-head">
        <div className="fight-title">
          <span className="eyebrow">{areaName}</span>
          <h2>{encounter.name}</h2>
        </div>
        <span className={`time-badge t-${fight.time}`} title="Creatures with a matching Wake bonus are stronger here.">
          <TimeIcon time={fight.time} /> {TIME_NAMES[fight.time]}
        </span>
        <span className="turn">Turn {fight.turn}</span>
        <span className="acorn-pool" aria-label={`${fight.acorns} of ${fight.maxAcorns} acorns left`}>
          {Array.from({ length: Math.max(fight.maxAcorns, fight.acorns) }, (_, i) => (
            <span key={i} className={i < fight.acorns ? 'pip on' : 'pip'} />
          ))}
          <b>{fight.acorns}</b> {fight.acorns === 1 ? 'acorn' : 'acorns'}
        </span>
          <div className={`den${attr?.role === 'ko' && attr.target === 'burdock' ? ' playback-fallen' : playbackClasses(attr, 'burdock', nudging)}`} data-uid="burdock">
            <span className="den-portrait-wrap">
              <img className="den-portrait" src={artUrl('burdock') ?? ''} alt="" />
              {event?.target === 'burdock' && (attr?.role === 'ko'
                ? <span className="playback-cue playback-ko den-cue">Falls</span>
                : playbackNumber(event) && <span className={`playback-cue playback-number den-cue ${(event.amount ?? 0) > 0 ? 'is-heal' : 'is-damage'}`}>{playbackNumber(event)}</span>)}
            </span>
            <div className="den-body">
              <div className="den-line">
                <b>Burdock's den</b>
                <span className="den-hp" title="Burdock’s health carries between fights.">{Math.max(0, fight.burdock.health)} / {fight.burdock.maxHealth}</span>
                {burdockThreat > 0 && <span className="threat" title="Health Burdock will lose if you end your turn now">−{burdockThreat} {warning}</span>}
              </div>
              <div className="hpbar"><span style={{ width: `${healthPct}%` }} />{burdockThreat > 0 && fight.burdock.health > 0 && <span className="hp-ghost" style={{ left: `${Math.max(0, healthPct - burdockThreat / fight.burdock.maxHealth * 100)}%`, width: `${Math.min(burdockThreat, fight.burdock.health) / fight.burdock.maxHealth * 100}%` }} />}</div>
              {fight.turn === 1 && carriedOver && <div className="health-carry">Burdock {Math.max(0, fight.burdock.health)}/{fight.burdock.maxHealth}, health carries between fights</div>}
            </div>
            <span className="keeper-help"><span id="keeper-explanation">{keeperReason ?? `Once per fight: +${BURDOCK_BOOST} health to a creature`}</span>
            <button
              type="button"
              aria-describedby="keeper-explanation"
              aria-pressed={selection?.kind === 'burdock'}
              className={`btn small${selection?.kind === 'burdock' ? ' is-on' : ''}`}
              disabled={!live || fight.burdock.abilityUsed || fight.allies.length === 0}
              onClick={() => {
                setSelection(selection?.kind === 'burdock' ? null : { kind: 'burdock' });
                setMessage(selection?.kind === 'burdock' ? null : `Choose a creature for Burdock to give +${BURDOCK_BOOST} health.`);
              }}
              title={`Burdock's ability, once per fight: +${BURDOCK_BOOST} health to one creature`}
            >
              {fight.burdock.abilityUsed ? 'Hedge-keeper used' : `Hedge-keeper: +${BURDOCK_BOOST} health`}
            </button></span>
          </div>
      </header>

      <div className="board-wrap">
        <div className="board" role="group" aria-label="Fight board">
          <div className="board-grid board-heads">
            <div className="side-head" style={{ gridColumn: '2 / span 3' }}>Your band</div>
            <div className="side-head" style={{ gridColumn: '6 / span 3' }}>Enemies{winRuleBoss && <span className="win-rule">Drive off every one to win, not just {winRuleBoss}.</span>}</div>
            <div className="spot-head" style={{ gridColumn: 2 }}>Back</div>
            <div className="spot-head" style={{ gridColumn: 3 }}>Middle</div>
            <div className="spot-head front" style={{ gridColumn: 4 }}>Front</div>
            <div className="spot-head front" style={{ gridColumn: 6 }}>Front</div>
            <div className="spot-head" style={{ gridColumn: 7 }}>Middle</div>
            <div className="spot-head" style={{ gridColumn: 8 }}>Back</div>
          </div>
          <div className="board-grid board-rows" style={{ backgroundImage: `url("${pictureUrl(boardBackground) ?? pictureUrl('forest-tiers')}")` }}>
          {LAYERS.map((layer) => (
            <Row
              key={layer}
              layer={layer}
              fight={fight}
              intents={forecast?.intents ?? announced}
              lit={litRows.includes(layer)}
              selection={selection}
              placing={placingLayers.includes(layer)}
              home={homeLayer === layer}
              onSlot={(slot) => clickSlot(layer, slot)}
              wantsAlly={wantsAlly}
              allyTargets={allyTargets}
              foeTargets={foeTargets}
              rejected={rejected}
              onBadSlot={() => { if (live && selection?.kind === 'hand') reject(null, chooseText(selection.index)); }}
              hostTargets={burrowSelection && selection?.kind === 'hand' ? fight.allies.filter(a => !cannotPlayReason(fight, selection.index, { allyUid: a.uid })).map(a => a.uid) : []}
              wantsFoe={wantsFoe}
              onAlly={clickAlly}
              onFoe={clickFoe}
              event={event}
              attr={attr}
              nudging={nudging}
              number={playbackNumber(event)}
              locked={locked}
              setInspect={setInspect}
            />
          ))}
          </div>

        </div>
      </div>

      <div className="info-row">
      <div ref={infoLine} className="info-line" aria-live="polite" tabIndex={infoOverflows ? 0 : undefined}
        role={infoOverflows ? 'region' : undefined} aria-label={infoOverflows ? 'Selected enemy details' : undefined}>
        {/* Out of sight, but still mounted, while a card is being placed: its text needs the room. */}
        {!locked && knockedOut.length > 0 && <span className={`ko-note${selection?.kind === 'hand' ? ' is-quiet' : ''}`} role="status"><b>Knocked out last turn:</b> {knockedOut.join(', ')}.</span>}
        {snapped && <span className="ko-note" role="status"><b>{snapped}</b></span>}
        {/* Stays mounted so the live region does not announce it again every turn. */}
        {firstFight && enemyRows.length > 0 && <span className={`row-hint${showRowHint ? '' : ' is-quiet'}`} aria-atomic="true">Enemies are in the {new Intl.ListFormat('en-GB').format(enemyRows)} {enemyRows.length === 1 ? 'row' : 'rows'}.</span>}
        {selection?.kind === 'hand' && <span><b>{effectiveDef(fight.hand[selection.index]).name}:</b> {effectiveDef(fight.hand[selection.index]).text} </span>}
        {message ??
          (selectedAlly ? (
            <AllyInfo
              ally={selectedAlly}
              fight={fight}
              live={live}
              onMove={(to) => {
                setSelection({ kind: 'move', uid: selectedAlly.uid, to });
                setMessage(`Choose a spot in the ${LAYER_NAMES[to].toLowerCase()} for ${effectiveDef(selectedAlly.card).name}.`);
              }}
            />
          ) : null) ??
          (selectedFoe ? <FoeInfo foe={selectedFoe} intent={forecast?.intents.get(selectedFoe.uid)} /> : null) ??
          (summary ? <TurnSummary lines={summary} latest={locked} /> : null) ??
          (fight.status === 'player' ? <span className="fight-help">Play creatures into any spot. Each gets +{HOME_BONUS} attack in its home layer, and enemies {whoIsStruck(fight)}. Tap anything on the board to read it.</span> : null)}
      </div>
      {/* Three rows leave room to keep the log in view all the time. */}
      <details className={`log${highlightLog ? ' playback-log' : ''}`} open>
        <summary>Combat log</summary>
        <button type="button" className="btn small log-expand" aria-label={`Log${keyLines.length ? `, ${keyLines.length} key event${keyLines.length === 1 ? '' : 's'}` : ''}: expand`} title="Open the full combat log" aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); setLogFull(true); }}>Log{keyLines.length > 0 && <span className="key-count"> ★{keyLines.length}</span>}</button>
        <ol ref={logList}>
          {logLines.slice(-14).map((line, i) => (
            <li key={`${fight.log.length}-${i}`} className={`${event?.text === line ? 'current-event' : ''}${isKeyEvent(line) ? ' key-event' : ''}`.trim() || undefined}>{line}</li>
          ))}
        </ol>
      </details>
      </div>

      <div className={`hand-bar${locked ? ' is-playing' : ''}`} data-phase={playing ? 'enemies' : live ? 'player' : undefined}>
        <div className="piles">
          <span title="Draw pile">Draw {fight.drawPile.length}</span>
          <span title="Discard pile">Discard {fight.discard.length}</span>
          {playing && onSkip && <button type="button" className="btn fast-forward" onClick={onSkip}>Fast-forward</button>}
        </div>
        <div className="hand" aria-label="Your hand">
          {handSlots.current.cards.map((slot) => {
            const i = fight.hand.findIndex(card => card.uid === slot.uid);
            if (i < 0) return <div key={slot.uid} className="hand-placeholder" aria-hidden="true"><CardView card={slot} /></div>;
            const card = fight.hand[i];
            const def = effectiveDef(card);
            return (
              <CardView
                key={card.uid}
                card={card}
                selected={selection?.kind === 'hand' && selection.index === i}
                disabled={locked || def.cost > fight.acorns}
                unaffordable={def.cost > fight.acorns}
                onClick={() => clickHand(i)}
              />
            );
          })}
          {fight.hand.length === 0 && <p className="empty-hand">Your hand is empty.</p>}
        </div>
      {logFull && <LogDialog lines={logLines} onClose={() => setLogFull(false)} />}
        <div className="phone-turn-bar">
        {(playing || live) && <span className={`turn-phase ${playing ? 'is-enemies' : 'is-player'}`} role="status" aria-live="polite">
              <b>{playing ? 'Enemies acting…' : 'Your turn'}</b>
              {playing && event && (event.kind === 'advance' || event.kind === 'snatch') && <small>{event.kind === 'advance' ? 'An enemy advances' : `${event.text} It's back in your deck.`}</small>}
            </span>}
        <span className="end-turn-hint">{playing ? 'Enemies are striking…' : live ? 'Your creatures attack, then enemies strike.' : ''}</span>
        {unspent > 0 && <span className="unspent-hint">{unspent} {unspent === 1 ? 'acorn' : 'acorns'} unspent</span>}
        <span className="phone-den">Burdock {Math.max(0, fight.burdock.health)}/{fight.burdock.maxHealth}{forecast && ` · ${burdockThreat} ${warning}`}{event?.target === 'burdock' && playbackNumber(event) && <strong className="phone-den-number"> {playbackNumber(event)}</strong>}</span>
        {onSkip && !playing
          ? <button type="button" className="btn primary end-turn" onClick={onSkip}>{skipLabel}</button>
          : <button ref={endTurn} type="button" className="btn primary end-turn" disabled={!live} onClick={() => act({ type: 'endTurn' })}>
            End turn
          </button>}
        <button type="button" className="btn help-button" aria-label="Help" aria-haspopup="dialog" title="Help" onClick={event => { event.currentTarget.focus(); setInspect(null); setHelpOpen(true); onHelpChange?.(true); }}>?</button>
        </div>
      </div>
      {inspect && <CardInspect inspect={inspect} fight={fight} close={() => setInspect(null)} />}
      {helpOpen && <HelpPanel maxAcorns={fight.maxAcorns} onClose={() => { setHelpOpen(false); onHelpChange?.(false); }} />}
    </div>
  );
}

/**
 * The reduced-motion turn summary, at most two lines: when the whole turn doesn't fit, the
 * earliest entries fold into a leading "…" (the combat log keeps every line).
 */
function TurnSummary({ lines, latest }: { lines: string[]; latest: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const [skip, setSkip] = useState(0);
  const signature = lines.join('\n');
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof getComputedStyle !== 'function' || !el.parentElement) return;
    const measure = () => {
      // Measure a detached copy built from the data, so React's own nodes are never touched.
      const probe = el.cloneNode(false) as HTMLElement;
      probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${el.offsetWidth}px`;
      const label = document.createElement('b');
      label.textContent = 'This turn:';
      const more = document.createElement('span');
      more.className = 'summary-more';
      more.textContent = '…';
      const items = lines.map(text => { const span = document.createElement('span'); span.textContent = text; return span; });
      if (latest && items.length) items[items.length - 1].className = 'is-latest';
      probe.append(label, ' ', more, ...items);
      const info = el.parentElement!;
      info.append(probe);
      // The row hint and knockout note can leave room for only one line.
      // Compare rendered heights so desktop zoom applies to both measurements.
      const room = getComputedStyle(info).overflowY === 'hidden'
        ? info.getBoundingClientRect().bottom - el.getBoundingClientRect().top
        : Infinity;
      const style = getComputedStyle(probe);
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35;
      let next = 0;
      const show = (n: number) => { more.style.display = n > 0 ? '' : 'none'; items.forEach((item, i) => { item.style.display = i < n ? 'none' : ''; }); };
      show(0);
      while (next < items.length - 1 &&
        (probe.offsetHeight > lineHeight * 2.5 || probe.getBoundingClientRect().height > room + 1)) show(++next);
      probe.remove();
      setSkip(current => current === next ? current : next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); });
    observer.observe(el.parentElement);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [signature, latest]);
  const shown = lines.slice(Math.min(skip, Math.max(0, lines.length - 1)));
  return (
    <span className="turn-summary" ref={box}>
      <b>This turn:</b>{' '}
      {shown.length < lines.length && <span className="summary-more" title="Earlier events are in the combat log">…</span>}
      {lines.length ? shown.map((line, i) => <span key={lines.length - shown.length + i} className={i === shown.length - 1 && latest ? 'is-latest' : undefined}>{line}</span>) : <span>…</span>}
    </span>
  );
}

/** Mother Morel is shielded while a Stalk stands in front of her in the same row. */
function shielded(foe: Foe, row: Foe[]) {
  if (foe.defId !== 'motherMorel') return false;
  const at = (f: Foe) => f.slot ?? row.indexOf(f);
  return row.some(f => f.defId === 'stalk' && at(f) < at(foe));
}

/** A small non-colour mark on whoever dealt the blow, on the edge facing the other side. */
function attackerBadge(attr: Attribution | null, uid: string) {
  if (!attr || attr.source !== uid || !(attr.role === 'attack' || attr.role === 'return' || attr.role === 'guard')) return null;
  return <span className={`attacker-badge${attr.role === 'return' ? ' is-return' : ''}`} aria-hidden="true">{attr.role === 'return' ? '✹' : '⚔\uFE0E'}</span>;
}

interface RowProps {
  layer: Layer;
  fight: FightState;
  intents?: ReadonlyMap<string, ForecastIntent>;
  lit: boolean;
  selection: Selection;
  placing: boolean;
  home: boolean;
  onSlot: (slot: number) => void;
  wantsAlly: boolean;
  allyTargets: string[];
  foeTargets: string[];
  rejected: { uid: string; n: number } | null;
  onBadSlot: () => void;
  hostTargets: string[];
  wantsFoe: boolean;
  onAlly: (a: Ally) => void;
  onFoe: (f: Foe) => void;
  event?: TurnEvent;
  attr: Attribution | null;
  nudging: boolean;
  number: string | null;
  locked: boolean;
  setInspect: React.Dispatch<React.SetStateAction<InspectState | null>>;
}

function Row({ layer, fight, intents, lit, selection, placing, home, onSlot, wantsAlly, allyTargets, foeTargets, rejected, onBadSlot, hostTargets, wantsFoe, onAlly, onFoe, event, attr, nudging, number, locked, setInspect }: RowProps) {
  /** The cue drawn over the target's upper portrait: the number, "Guarded" or the KO mark. */
  const cue = (uid: string, side: 'ally' | 'foe') => {
    if (!event || event.target !== uid) return null;
    if (attr?.role === 'guard') return <span className="playback-cue playback-guarded">Guarded</span>;
    if (attr?.role === 'ko') return <span className="playback-cue playback-ko">{side === 'ally' ? 'Knocked out' : 'Driven off'}</span>;
    if (!number) return null;
    return <span className={`playback-cue playback-number ${(event.amount ?? 0) > 0 ? 'is-heal' : 'is-damage'}`}>{number}</span>;
  };
  const preview = (unit: InspectUnit, anchor: HTMLElement) => setInspect(current => current?.pinned ? current : { unit, anchor, pinned: false });
  const leave = () => setInspect(current => current?.pinned ? current : null);
  const pin = (unit: InspectUnit, anchor: HTMLElement) => setInspect({ unit, anchor, pinned: true });
  const open = new Set(openSlots(fight, layer));
  const position = (slot: number) => `${LAYER_NAMES[layer]}, ${SLOT_NAMES[slot]}`;
  const targeting = selection?.kind === 'hand' || selection?.kind === 'move' || selection?.kind === 'burdock';
  const targetState = (valid: boolean) => !targeting ? '' : valid ? ', valid target' : ', invalid target';
  const frontUid = frontAlly(fight, layer)?.uid;
  const foes = foesIn(fight, layer);
  const marker = fight.foes.find(f => f.mark === layer && !f.snared);
  const marking = fight.foes.find(f => intents?.get(f.uid)?.marks === layer);
  const sign = marker ? { text: 'Pounces here', title: `${enemyDef(marker.defId).name} pounces here next` }
    : marking ? { text: 'Marks this row', title: `${enemyDef(marking.defId).name} marks this row at the end of the turn. She does not attack this turn.` } : null;
  return (
    <>
      {(sign || lit) && <i className={`row-light${lit ? ' is-lit' : marker ? ' is-marked' : ''}`} style={{ gridRow: `${LAYERS.indexOf(layer) + 1} / span 1` }} aria-hidden="true" />}
      <div className={`rowlbl${marker ? ' is-marked' : marking ? ' is-marking' : ''}`}>
        <span className="plaque">
          <b>{LAYER_NAMES[layer]}</b>
          <small>{(ENCOUNTERS[fight.encounterId].house ? HOUSE_CAPTIONS : LAYER_CAPTIONS)[layer]}</small>
          {sign && <span className="mark-tag" title={sign.title}>{sign.text}</span>}
        </span>
      </div>
      {Array.from({ length: ROW_SLOTS }, (_, i) => {
        // Drawn back to front, so the front spot sits next to the enemies.
        const slot = ROW_SLOTS - 1 - i;
        const ally = fight.allies.find((a) => a.layer === layer && a.slot === slot);
        if (!ally) {
          const valid = selection?.kind === 'hand' ? !cannotPlayReason(fight, selection.index, { layer, slot }) : selection?.kind === 'move' && canMove(fight, selection.uid, layer, slot);
          if (placing && open.has(slot) && valid) {
            return (
              <button key={`a${slot}`} type="button" aria-label={`${position(slot)}, valid target${home ? `, Home +${HOME_BONUS} attack` : ''}`} className={`slot is-open${home ? ' is-home' : ''}`} onClick={() => onSlot(slot)}>
                <span>{SLOT_NAMES[slot][0].toUpperCase() + SLOT_NAMES[slot].slice(1)}</span>
                {home && <span className="home-tag">Home +{HOME_BONUS}</span>}
              </button>
            );
          }
          return <div key={`a${slot}`} className="slot" onClick={onBadSlot} />;
        }
        const def = effectiveDef(ally.card);
        const snatch = fight.status === 'player' ? fight.lastTurnEvents?.find(e => e.kind === 'snatch' && e.target === ally.uid) : undefined;
        const match = snatch?.text.match(/^(.+?) snatches the (.+)\.$/);
        const source = fight.foes.find(foe => foe.uid === snatch?.source);
        const enemy = source ? enemyDef(source.defId).name : match?.[1];
        const snatchLabel = snatch ? (enemy && match ? `${enemy} knocked the ${match[2]} into your deck. Draw it to re-equip.` : "Gear knocked into your deck. Draw it to re-equip.") : undefined;
        const kws = allyKeywords(ally);
        // Every keyword, including any the token folds into a "+N" chip, reaches the accessible name.
        const allyWords = [...kws.map(k => KEYWORD_NAMES[k]), ...(def.wake ? [`${TIME_NAMES[def.wake.time]}-wake: +${def.wake.attack} attack at ${TIME_NAMES[def.wake.time].toLowerCase()}`] : []), ...(ally.guard > 0 ? ['Guard'] : []), ...(ally.webbed ? ['Webbed: misses its next attack'] : [])];
        const selected = selection?.kind === 'ally' && selection.uid === ally.uid;
        const valid = allyTargets.includes(ally.uid) || hostTargets.includes(ally.uid);
        return (
          <div key={`ally-${ally.uid}`} className="inspect-slot" onMouseEnter={e => preview({ side: 'ally', uid: ally.uid }, e.currentTarget)} onMouseLeave={leave} onFocus={e => preview({ side: 'ally', uid: ally.uid }, e.currentTarget)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) leave(); }}>
          <button
            type="button"
            disabled={locked}
            data-uid={ally.uid}
            className={`tok${playbackClasses(attr, ally.uid, nudging)} ally c-${def.layer}${selected ? ' is-selected' : ''}${valid ? ' is-target' : wantsAlly ? ' is-invalid' : ''}${rejected?.uid === ally.uid ? ` is-rejected r${rejected.n % 2}` : ''}${ally.uid === frontUid ? ' is-front' : ''}`}
            onClick={() => onAlly(ally)}
            aria-pressed={targeting ? undefined : selected}
            aria-label={`${def.name}, ${position(slot)}${targetState(valid)}, ${allyAttack(fight, ally)} attack, ${ally.health} of ${ally.maxHealth} health${ally.gear ? `, carrying ${effectiveDef(ally.gear).name}` : ''}${allyWords.length ? `. Keywords: ${allyWords.join(', ')}` : ''}`}
          >
            <MiniCard
              def={def}
              artUrl={artUrl(def.art ?? def.id)}
              frame={frameOf(def.art ?? def.id)}
              attack={allyAttack(fight, ally)}
              homeAttack={isHome(ally)}
              hp={ally.health}
              hurt={ally.health < ally.maxHealth}
              headingBadge={ally.burrowed && <span className="burrow-badge" aria-label={`Burrowed: ${effectiveDef(ally.burrowed.card).name}`}>↓<span className="burrow-name"> {effectiveDef(ally.burrowed.card).name}</span></span>}
              gearSlot={ally.gear ? effectiveDef(ally.gear).name : null}
              snatchLabel={snatchLabel}
              keywords={[...(ally.webbed ? [{ label: 'Webbed', className: 'webbed', title: 'Misses its next attack.' }] : []), ...kws.map(k => ({ label: KEYWORD_NAMES[k] })), ...(def.wake ? [{ label: `${TIME_NAMES[def.wake.time]}-wake`, className: def.wake.time === fight.time ? 'wake is-active' : 'wake', title: `${WAKE_HELP} +${def.wake.attack} attack at ${TIME_NAMES[def.wake.time].toLowerCase()}.` }] : []), ...(ally.guard > 0 ? [{ label: ally.guard > 1 ? `Guard ×${ally.guard}` : 'Guard', className: 'guard' }] : [])]}
              playback={cue(ally.uid, 'ally')}
            />
          </button>
          {attackerBadge(attr, ally.uid)}
          <button type="button" className="inspect-pin" aria-label={`Inspect ${def.name}, ${position(slot)}`} onClick={e => { e.preventDefault(); e.stopPropagation(); pin({ side: 'ally', uid: ally.uid }, e.currentTarget.parentElement!); }}><span className="inspect-pin-glyph" aria-hidden="true">i</span></button>
          </div>
        );
      })}
      <div className="divider" />
      {Array.from({ length: ROW_SLOTS }, (_, i) => {
        const positioned = foes.some(f => f.slot !== undefined);
        const occupiedSlots = new Set(foes.flatMap(f => f.slot === undefined ? [] : [f.slot]));
        const open = Array.from({ length: ROW_SLOTS }, (_, slot) => slot).filter(slot => !occupiedSlots.has(slot));
        const foe = positioned ? foes.find(f => f.slot === i) ?? foes.filter(f => f.slot === undefined)[open.indexOf(i)] : foes[i];
        if (!foe) return <div key={`f${i}`} className="slot foe-slot" />;
        const def = enemyDef(foe.defId);
        const intent = intents?.get(foe.uid);
        const selected = selection?.kind === 'foe' && selection.uid === foe.uid;
        const valid = foeTargets.includes(foe.uid);
        return (
          <div key={`foe-${foe.uid}`} className="inspect-slot" onMouseEnter={e => preview({ side: 'foe', uid: foe.uid }, e.currentTarget)} onMouseLeave={leave} onFocus={e => preview({ side: 'foe', uid: foe.uid }, e.currentTarget)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) leave(); }}>
          <button
            type="button"
            disabled={locked}
            data-uid={foe.uid}
            className={`tok${playbackClasses(attr, foe.uid, nudging)}${event?.target === foe.uid && event.kind === 'advance' ? ' playback-advance' : ''} foe${def.boss ? ' boss' : ''}${selected ? ' is-selected' : ''}${valid ? ' is-target' : wantsFoe ? ' is-invalid' : ''}${rejected?.uid === foe.uid ? ` is-rejected r${rejected.n % 2}` : ''}`}
            onClick={() => onFoe(foe)}
            aria-pressed={targeting ? undefined : selected}
            id={`foe-${foe.uid}`}
            aria-labelledby={`foe-${foe.uid} intent-${foe.uid}`}
            aria-label={`${def.name}, ${position(i)}${targetState(valid)}, ${foeAttack(fight, foe)} attack, ${foe.health} health${def.traits.length ? `. Traits: ${def.traits.map(t => traitLabel(fight, foe, t)).join(', ')}` : ''}`}
          >
            <MiniCard
              def={def}
              artUrl={enemyArtUrl(foe.defId)}
              frame={frameOf(foe.defId)}
              attack={foeAttack(fight, foe)}
              hp={foe.health}
              keywords={def.traits.map(trait => ({ label: traitLabel(fight, foe, trait), title: ENEMY_TRAIT_HELP[trait] }))}
              intent={<span id={`intent-${foe.uid}`} className={`intent${intent?.targetsBurdock ? ' at-burdock' : ''}`} title={intent?.detail}>
                {intent?.text}{intent?.after && <small className="intent-after"> {intent.after}</small>}
              </span>}
              playback={cue(foe.uid, 'foe')}
            />
          </button>
          {attackerBadge(attr, foe.uid)}
          {shielded(foe, foes) && <span className="shield-tag" title="A Stalk stands in front. Hit past it with Volley, Pierce or tricks.">Shielded</span>}
          <button type="button" className="inspect-pin" aria-label={`Inspect ${def.name}, ${position(i)}`} onClick={e => { e.preventDefault(); e.stopPropagation(); pin({ side: 'foe', uid: foe.uid }, e.currentTarget.parentElement!); }}><span className="inspect-pin-glyph" aria-hidden="true">i</span></button>
          </div>
        );
      })}
    </>
  );
}

/** A trait's name, or how it stands right now when that changes what the player should do. */
const traitLabel = (fight: FightState, foe: Foe, trait: EnemyTrait) =>
  trait === 'nineLives' && foe.returned ? 'Last life' : trait === 'lurk' && isHidden(fight, foe) ? 'Hidden' : TRAIT_NAMES[trait];

const strikesBack = (foe: Foe) => enemyDef(foe.defId).traits.includes('flutter');
const whoIsStruck = (fight: FightState) => fight.foes.some(strikesBack) ? 'strike the front of their row, but moths strike the back' : 'strike whoever stands at the front of their row';

function AllyInfo({ ally, fight, onMove, live }: { ally: Ally; fight: FightState; onMove: (to: Layer) => void; live: boolean }) {
  const def = effectiveDef(ally.card);
  const idx = LAYERS.indexOf(ally.layer);
  const moves = [LAYERS[idx - 1], LAYERS[idx + 1]].filter((l): l is Layer => !!l && canMove(fight, ally.uid, l));
  const row = fight.allies.filter((a) => a.layer === ally.layer).sort((a, b) => a.slot - b.slot);
  const isFront = row[0]?.uid === ally.uid, isBack = row.at(-1)?.uid === ally.uid;
  const moths = fight.foes.some(f => f.layer === ally.layer && strikesBack(f));
  const kws = allyKeywords(ally);
  const attackParts: [string, number][] = [
    ['home', isHome(ally) ? HOME_BONUS : 0],
    ['wake', def.wake?.time === fight.time ? def.wake.attack : 0],
    ['gear', ally.gear ? effectiveDef(ally.gear).gear?.attack ?? 0 : 0],
    ['den', kws.includes('den') ? fight.allies.filter(a => a.layer === ally.layer).length - 1 : 0],
    ['other', ally.bonusAttack],
  ];
  return (
    <span className="detail">
      <span className="detail-actions">{live && moves.map((to) => (
        <button key={to} type="button" className="btn small" onClick={() => onMove(to)}>
          Scurry to {LAYER_NAMES[to].toLowerCase()}
        </button>
      ))}</span>{' '}
      <span className="detail-copy"><b>{def.name}</b> ({def.species}), at the {SLOT_NAMES[ally.slot]} of the {LAYER_NAMES[ally.layer].toLowerCase()}
      {isHome(ally) ? ` (home, +${HOME_BONUS} attack)` : ` (home is the ${LAYER_NAMES[def.layer!].toLowerCase()})`}
      {isFront ? `, taking the hits for this row${moths && !isBack ? ', except from moths' : ''}` : moths && isBack ? ', where moths strike' : ''}. {def.text}
      {' '}<span>Attack {allyAttack(fight, ally)}: base {ally.baseAttack}{attackParts.filter(([, amount]) => amount !== 0).map(([name, amount]) => ` ${amount < 0 ? '-' : '+'} ${name} ${Math.abs(amount)}`)}.</span>
      {ally.burrowed && <> {effectiveDef(ally.burrowed.card).name} is burrowed underneath. It comes out if this ally is knocked out.</>}
      {ally.gear && <> Carrying {effectiveDef(ally.gear).name}: {effectiveDef(ally.gear).text.replace('Equip a creature. ', '')}</>}
      {ally.webbed && <> <b>Webbed:</b> it misses its next attack.</>}
      {kws.map((k) => (
        <span key={k} className="kw-help"> {KEYWORD_NAMES[k]}: {KEYWORD_HELP[k]}</span>
      ))}
      {def.wake && <span className="kw-help"> {TIME_NAMES[def.wake.time]}-wake: +{def.wake.attack} attack when the fight is at {TIME_NAMES[def.wake.time].toLowerCase()}{def.wake.time === fight.time ? ' (now)' : ''}.</span>}</span>
    </span>
  );
}

function FoeInfo({ foe, intent }: { foe: Foe; intent?: ForecastIntent }) {
  const def = enemyDef(foe.defId);
  return (
    <span className="detail">
      {FOE_HINTS[def.id] && <><b className="foe-hint">{FOE_HINTS[def.id]}</b>{' '}</>}
      <b>{def.name}</b> ({def.species}). {def.text}
      {def.traits.map(t => <span key={t} className="kw-help"> {TRAIT_NAMES[t]}: {ENEMY_TRAIT_HELP[t]}</span>)}
      {intent && <span className="foe-intent-detail"> <b>Next:</b> {intent.detail}{/[.!?]$/.test(intent.detail) ? '' : '.'}</span>}
    </span>
  );
}
