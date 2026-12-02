import { useMemo, useState } from 'react';
import { effectiveDef } from '../game/cards';
import { ENCOUNTERS, enemyDef } from '../game/enemies';
import { allyAttack, allyKeywords, canMove, cannotPlayReason, foeIntents, targetKindFor, BURDOCK_BOOST } from '../game/fight';
import type { FightAction } from '../game/run';
import { LAYERS, LAYER_NAMES, ROW_SLOTS, TIME_NAMES, type Ally, type FightState, type Foe, type Keyword, type Layer } from '../game/types';
import { artUrl } from './art';
import { CardView } from './CardView';
import { TimeIcon } from './icons';

const KEYWORD_NAMES: Record<Keyword, string> = {
  den: 'Den',
  scurry: 'Scurry',
  prickly: 'Prickly',
  thickSkin: 'Thick skin',
  pierce: 'Pierce',
};

export const KEYWORD_HELP: Record<Keyword, string> = {
  den: '+1 attack for each other creature in its row.',
  scurry: 'Once per turn, may move to a neighbouring row.',
  prickly: 'Deals 1 damage back to whatever strikes it.',
  thickSkin: 'Takes 1 less damage from each hit.',
  pierce: 'Extra damage carries on to the next enemy in the row.',
};

type Selection = { kind: 'hand'; index: number } | { kind: 'ally'; uid: string } | { kind: 'foe'; uid: string } | { kind: 'burdock' } | null;

interface Props {
  fight: FightState;
  onAction: (action: FightAction) => void;
  locked: boolean;
}

export function FightScreen({ fight, onAction, locked }: Props) {
  const [selection, setSelection] = useState<Selection>(null);
  const [message, setMessage] = useState<string | null>(null);
  const intents = useMemo(() => foeIntents(fight), [fight]);
  const encounter = ENCOUNTERS[fight.encounterId];
  const live = fight.status === 'player' && !locked;

  const handTarget = selection?.kind === 'hand' ? targetKindFor(fight.hand[selection.index]) : null;
  const wantsAlly = (selection?.kind === 'hand' && handTarget === 'ally') || selection?.kind === 'burdock';
  const wantsFoe = selection?.kind === 'hand' && handTarget === 'foe';

  function act(action: FightAction) {
    try {
      onAction(action);
      setSelection(null);
      setMessage(null);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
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
    if (targetKindFor(card) === 'none') {
      const reason = cannotPlayReason(fight, index);
      if (reason) {
        setMessage(reason);
        setSelection({ kind: 'hand', index });
        return;
      }
      act({ type: 'play', handIndex: index });
      return;
    }
    const def = effectiveDef(card);
    if (def.cost > fight.acorns) {
      setMessage('Not enough acorns.');
    } else {
      setMessage(targetKindFor(card) === 'ally' ? `Choose a creature for ${def.name}.` : `Choose an enemy for ${def.name}.`);
    }
    setSelection({ kind: 'hand', index });
  }

  function clickAlly(ally: Ally) {
    if (!live) {
      setSelection({ kind: 'ally', uid: ally.uid });
      return;
    }
    if (selection?.kind === 'hand' && handTarget === 'ally') {
      const reason = cannotPlayReason(fight, selection.index, { allyUid: ally.uid });
      if (reason) return setMessage(reason);
      return act({ type: 'play', handIndex: selection.index, target: { allyUid: ally.uid } });
    }
    if (selection?.kind === 'burdock') return act({ type: 'burdock', allyUid: ally.uid });
    setMessage(null);
    setSelection(selection?.kind === 'ally' && selection.uid === ally.uid ? null : { kind: 'ally', uid: ally.uid });
  }

  function clickFoe(foe: Foe) {
    if (live && selection?.kind === 'hand' && handTarget === 'foe') {
      const reason = cannotPlayReason(fight, selection.index, { foeUid: foe.uid });
      if (reason) return setMessage(reason);
      return act({ type: 'play', handIndex: selection.index, target: { foeUid: foe.uid } });
    }
    setMessage(null);
    setSelection(selection?.kind === 'foe' && selection.uid === foe.uid ? null : { kind: 'foe', uid: foe.uid });
  }

  const selectedAlly = selection?.kind === 'ally' ? fight.allies.find((a) => a.uid === selection.uid) : undefined;
  const selectedFoe = selection?.kind === 'foe' ? fight.foes.find((f) => f.uid === selection.uid) : undefined;
  const healthPct = Math.max(0, (fight.burdock.health / fight.burdock.maxHealth) * 100);
  const burdockThreat = intents.filter((i) => i.target === 'burdock').reduce((sum, i) => sum + i.damage, 0);

  return (
    <div className="fight">
      <header className="fight-head">
        <div className="fight-title">
          <span className="eyebrow">The Hedge</span>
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
          <b>{fight.acorns}</b> acorns
        </span>
      </header>

      <div className="board-wrap">
        <div className="board" role="grid" aria-label="Fight board">
          <div className="side-head" style={{ gridColumn: '2 / span 3' }}>Your band</div>
          <div className="side-head" style={{ gridColumn: '6 / span 3' }}>Enemies</div>
          {LAYERS.map((layer) => (
            <Row
              key={layer}
              layer={layer}
              fight={fight}
              intents={intents}
              selection={selection}
              wantsAlly={wantsAlly}
              wantsFoe={wantsFoe}
              onAlly={clickAlly}
              onFoe={clickFoe}
            />
          ))}
          <div className="den">
            <img className="den-portrait" src={artUrl('burdock') ?? ''} alt="" />
            <div className="den-body">
              <div className="den-line">
                <b>Burdock's den</b>
                <span className="den-hp">{fight.burdock.health} / {fight.burdock.maxHealth}</span>
                {burdockThreat > 0 && <span className="threat">{burdockThreat} incoming</span>}
              </div>
              <div className="hpbar"><span style={{ width: `${healthPct}%` }} /></div>
            </div>
            <button
              type="button"
              className={`btn small${selection?.kind === 'burdock' ? ' is-on' : ''}`}
              disabled={!live || fight.burdock.abilityUsed || fight.allies.length === 0}
              onClick={() => {
                setSelection(selection?.kind === 'burdock' ? null : { kind: 'burdock' });
                setMessage(selection?.kind === 'burdock' ? null : 'Choose a creature for Burdock to steady.');
              }}
              title={`Once per fight, give a creature +${BURDOCK_BOOST} health.`}
            >
              {fight.burdock.abilityUsed ? 'Hedge-keeper used' : `Hedge-keeper: +${BURDOCK_BOOST} health`}
            </button>
          </div>
        </div>
      </div>

      <div className="info-line" aria-live="polite">
        {message ??
          (selectedAlly ? <AllyInfo ally={selectedAlly} fight={fight} onMove={(to) => act({ type: 'move', allyUid: selectedAlly.uid, to })} live={live} /> : null) ??
          (selectedFoe ? <FoeInfo foe={selectedFoe} /> : null) ??
          (fight.status === 'player' ? 'Play creatures into their own row, arm them with gear, then end your turn. Tap anything on the board to read it.' : null)}
      </div>

      <div className="hand-bar">
        <div className="piles">
          <span title="Draw pile">Draw {fight.drawPile.length}</span>
          <span title="Discard pile">Discard {fight.discard.length}</span>
        </div>
        <div className="hand" aria-label="Your hand">
          {fight.hand.map((card, i) => {
            const def = effectiveDef(card);
            return (
              <CardView
                key={card.uid}
                card={card}
                selected={selection?.kind === 'hand' && selection.index === i}
                disabled={def.cost > fight.acorns}
                onClick={() => clickHand(i)}
              />
            );
          })}
          {fight.hand.length === 0 && <p className="empty-hand">Your hand is empty.</p>}
        </div>
        <button type="button" className="btn primary end-turn" disabled={!live} onClick={() => act({ type: 'endTurn' })}>
          End turn
        </button>
      </div>

      <details className="log">
        <summary>What happened</summary>
        <ol>
          {fight.log.slice(-14).map((line, i) => (
            <li key={`${fight.log.length}-${i}`}>{line}</li>
          ))}
        </ol>
      </details>
    </div>
  );
}

interface RowProps {
  layer: Layer;
  fight: FightState;
  intents: ReturnType<typeof foeIntents>;
  selection: Selection;
  wantsAlly: boolean;
  wantsFoe: boolean;
  onAlly: (a: Ally) => void;
  onFoe: (f: Foe) => void;
}

function Row({ layer, fight, intents, selection, wantsAlly, wantsFoe, onAlly, onFoe }: RowProps) {
  const allies = fight.allies.filter((a) => a.layer === layer);
  const foes = fight.foes.filter((f) => f.layer === layer);
  return (
    <>
      <div className={`rowlbl r-${layer}`}>{LAYER_NAMES[layer]}</div>
      {Array.from({ length: ROW_SLOTS }, (_, i) => {
        const ally = allies[i];
        if (!ally) return <div key={`a${i}`} className={`slot r-${layer}-soft`} />;
        const def = effectiveDef(ally.card);
        const kws = allyKeywords(ally);
        const selected = selection?.kind === 'ally' && selection.uid === ally.uid;
        return (
          <button
            key={ally.uid}
            type="button"
            className={`tok ally c-${def.layer}${selected ? ' is-selected' : ''}${wantsAlly ? ' is-target' : ''}`}
            onClick={() => onAlly(ally)}
            aria-label={`${def.name}, ${allyAttack(fight, ally)} attack, ${ally.health} of ${ally.maxHealth} health`}
          >
            <span className="tok-name">{def.name}</span>
            <span className="tok-sub">
              {ally.gear ? <span className="gear">{effectiveDef(ally.gear).name}</span> : def.species}
            </span>
            <span className="tok-kw">
              {kws.map((k) => <span key={k}>{KEYWORD_NAMES[k]}</span>)}
              {ally.guard > 0 && <span className="guard">Guard</span>}
            </span>
            <span className="tok-stats">
              <span className="atk">{allyAttack(fight, ally)}</span>
              <span className={`hp${ally.health < ally.maxHealth ? ' hurt' : ''}`}>{ally.health}</span>
            </span>
          </button>
        );
      })}
      <div className="divider" />
      {Array.from({ length: ROW_SLOTS }, (_, i) => {
        const foe = foes[i];
        if (!foe) return <div key={`f${i}`} className="slot foe-slot" />;
        const def = enemyDef(foe.defId);
        const intent = intents.find((it) => it.foeUid === foe.uid);
        const selected = selection?.kind === 'foe' && selection.uid === foe.uid;
        return (
          <button
            key={foe.uid}
            type="button"
            className={`tok foe${def.boss ? ' boss' : ''}${selected ? ' is-selected' : ''}${wantsFoe ? ' is-target' : ''}`}
            onClick={() => onFoe(foe)}
            aria-label={`${def.name}, ${foe.attack} attack, ${foe.health} health`}
          >
            <span className="tok-name">{def.name}</span>
            <span className="tok-sub">{def.species}</span>
            <span className={`intent${intent?.target === 'burdock' ? ' at-burdock' : ''}`}>
              {intent?.target ? `Strikes ${intent.targetName} · ${intent.damage}` : intent?.targetName}
            </span>
            <span className="tok-stats">
              <span className="atk">{foe.attack}</span>
              <span className="hp">{foe.health}</span>
            </span>
          </button>
        );
      })}
    </>
  );
}

function AllyInfo({ ally, fight, onMove, live }: { ally: Ally; fight: FightState; onMove: (to: Layer) => void; live: boolean }) {
  const def = effectiveDef(ally.card);
  const idx = LAYERS.indexOf(ally.layer);
  const moves = [LAYERS[idx - 1], LAYERS[idx + 1]].filter((l): l is Layer => !!l && canMove(fight, ally.uid, l));
  const kws = allyKeywords(ally);
  return (
    <span className="detail">
      <b>{def.name}</b> ({def.species}). {def.text}
      {ally.gear && <> Carrying {effectiveDef(ally.gear).name}: {effectiveDef(ally.gear).text.replace('Equip a creature. ', '')}</>}
      {kws.map((k) => (
        <span key={k} className="kw-help"> {KEYWORD_NAMES[k]}: {KEYWORD_HELP[k]}</span>
      ))}
      {live && moves.map((to) => (
        <button key={to} type="button" className="btn small" onClick={() => onMove(to)}>
          Scurry to {LAYER_NAMES[to].toLowerCase()}
        </button>
      ))}
    </span>
  );
}

function FoeInfo({ foe }: { foe: Foe }) {
  const def = enemyDef(foe.defId);
  return (
    <span className="detail">
      <b>{def.name}</b> ({def.species}). {def.text}
    </span>
  );
}
