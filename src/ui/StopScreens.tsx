import { useState } from 'react';
import { effectiveDef } from '../game/cards';
import { ACORNS_PER_TURN } from '../game/fight';
import { HEDGE_MEND, HEDGE_MEND_HEAL, POUCH_OFFER, REST_HEAL, SKIP_HAZELNUTS, stopEffect, areaFor, pricesFor, type RunState, type Screen } from '../game/run';
import type { CardInstance } from '../game/types';
import { CardAction, CardView } from './CardView';
import { CloseButton } from './CloseButton';
import { Modal } from './Modal';

type Of<T extends Screen['type']> = Extract<Screen, { type: T }>;

function tempCard(defId: string): CardInstance {
  return { uid: `offer-${defId}`, defId, upgraded: false };
}

export function RewardScreen({ screen, onTake }: { screen: Of<'reward'> | Of<'lostFound'>; onTake: (id: string | null) => void }) {
  const isReward = screen.type === 'reward';
  return (
    <section className="stop">
      <span className="eyebrow">{isReward ? 'The way is clear' : 'Lost and found'}</span>
      <h2>{isReward ? 'Choose one card to add to your deck.' : 'Something people dropped'}</h2>
      <p className="stop-lede">
        {isReward && screen.sunkenHeal === 0 && 'Burdock is already at full health. '}
        {isReward
          ? `You gather ${screen.hazelnuts} hazelnuts.${screen.sunkenHeal ? ` Burdock recovered ${screen.sunkenHeal} health.` : ''} Ordinary fights do not heal Burdock; a rest can heal up to ${REST_HEAL}. Health does not reset between fights. Hazelnuts are run money for the trader; acorns refill each fight turn.`
          : 'A tangle of thread, a gate latch, a bottle cap. Take one found thing for your deck.'}
      </p>
      <div className="offer">
        {screen.choices.map((id) => (
          id === POUCH_OFFER ? (
            <div key={id} className="card card-large pouch-offer">
              <span className="inner"><span className="name">Acorn pouch</span><span className="species">Run upgrade</span><span className="text">+1 acorn every turn for the rest of the run.</span></span>
              <CardAction name="Acorn pouch" verb="Take" price={0} onCommit={() => onTake(id)} />
            </div>
          ) : <CardView key={id} card={tempCard(id)} size="large" action={{ verb: 'Take', onCommit: () => onTake(id) }} />
        ))}
      </div>
      <button type="button" className="btn" aria-label={`Skip card: gain ${SKIP_HAZELNUTS} hazelnuts`} onClick={() => onTake(null)}>Skip card: gain {SKIP_HAZELNUTS} hazelnuts</button>
    </section>
  );
}

export function RestScreen({ run, onHeal, onUpgrade, onRemove }: { run: RunState; onHeal: () => void; onUpgrade: (uid: string) => void; onRemove: (uid: string) => void }) {
  const [choosing, setChoosing] = useState<'improve' | 'remove' | null>(null);
  const upgradable = run.deck.filter((c) => !c.upgraded);
  return (
    <section className="stop">
      <span className="eyebrow">Rest</span>
      <h2>{areaFor(run).id === 'house' ? 'A warm corner out of the draught' : 'A dry hollow under the hawthorn'}</h2>
      <p className="stop-lede">Burdock has {run.burdock.health} of {run.burdock.maxHealth} health. Ordinary fights do not heal Burdock; a rest can heal up to {REST_HEAL}. {run.burdock.health < run.burdock.maxHealth && 'The button shows the exact amount this stop gives. '}Health does not reset between fights. {run.burdock.health >= run.burdock.maxHealth ? 'Burdock is at full health. Improve a card or remove one free instead.' : 'Heal, improve one card, or remove one card free.'}</p>
      {!choosing ? (
        <div className="stop-actions">
          <button type="button" className="btn primary" onClick={onHeal} disabled={run.burdock.health >= run.burdock.maxHealth}>
            {run.burdock.health >= run.burdock.maxHealth ? 'Rest: already at full health' : `Rest: heal ${Math.min(REST_HEAL, run.burdock.maxHealth - run.burdock.health)}`}
          </button>
          <button type="button" className="btn" onClick={() => setChoosing('improve')} disabled={upgradable.length === 0}>
            Improve a card
          </button>
          <button type="button" className="btn" onClick={() => setChoosing('remove')} disabled={run.deck.length <= 5}>Remove a card free</button>
          {run.burdock.health >= run.burdock.maxHealth && !upgradable.length && run.deck.length <= 5 && <button type="button" className="btn" onClick={onHeal}>Move on</button>}
        </div>
      ) : (
        <>
          <p>{choosing === 'improve' ? 'Choose a card to improve. Each preview shows its upgraded stats and effect.' : 'Remove one card permanently; trader removal prices stay the same.'}</p>
          <div className="offer deck-grid">
            {(choosing === 'improve' ? upgradable : run.deck).map((card) => (
              <CardView key={card.uid} card={choosing === 'improve' ? { ...card, upgraded: true } : card} action={{ verb: choosing === 'improve' ? 'Improve' : 'Remove', onCommit: () => choosing === 'improve' ? onUpgrade(card.uid) : onRemove(card.uid) }} />
            ))}
          </div>
          <button type="button" className="btn" onClick={() => setChoosing(null)}>Back</button>
        </>
      )}
    </section>
  );
}

interface TraderProps {
  run: RunState;
  screen: Of<'trader'>;
  onBuy: (i: number) => void;
  onRemove: (uid: string) => void;
  onLeave: () => void;
}

export function TraderScreen({ run, screen, onBuy, onRemove, onLeave }: TraderProps) {
  const [removing, setRemoving] = useState(false);
  const removePrice = pricesFor(run).remove;
  const fullHealth = run.burdock.health >= run.burdock.maxHealth;
  return (
    <section className="stop trader">
      <div className="stop-kicker">
        <span className="eyebrow">Trader</span>
        <span className="stop-time-effect">{stopEffect(run.map.find(n => n.id === screen.nodeId) ?? {id:screen.nodeId,col:0,kind:'trader',time:'day'})}</span>
      </div>
      <h2>A vole with a barrow of odds and ends</h2>
      <p className="stop-lede">You have <b>{run.hazelnuts}</b> hazelnuts. Remove a card permanently from your deck to draw your other cards more often.</p>
      {!removing ? (
        <>
          <div className="offer">
            {screen.stock.map((item, i) => item.kind === 'card' && item.defId === HEDGE_MEND ? (
              <div className={item.price > run.hazelnuts && !item.sold ? "unaffordable-offer" : undefined} key={`${item.defId}-${i}`}><CardView
                card={tempCard(item.defId)}
                size="large"
                instant
                disabled={item.sold || fullHealth || item.price > run.hazelnuts}
                note={item.sold ? 'Used.' : `Heals ${HEDGE_MEND_HEAL} at once. Not added to your deck.${item.bargain ? ' Dusk bargain: 25% less.' : ''}${fullHealth ? ' Burdock is at full health.' : ''}`}
                action={{ verb: 'Buy', price: item.price, status: item.sold ? 'Sold' : undefined, onCommit: () => onBuy(i) }}
              /></div>
            ) : item.kind === 'card' ? (
              <div className={item.price > run.hazelnuts && !item.sold ? "unaffordable-offer" : undefined} key={`${item.defId}-${i}`}><CardView
                card={tempCard(item.defId)}
                size="large"
                disabled={item.sold || item.price > run.hazelnuts}
                note={item.bargain ? 'Dusk bargain: 25% less.' : item.premium ? 'Night offer: 25% more.' : undefined}
                action={{ verb: 'Buy', price: item.price, status: item.sold ? 'Sold' : undefined, onCommit: () => onBuy(i) }}
              /></div>
            ) : (
              <div key={`pouch-${i}`} className={`card card-large pouch-offer${item.sold || run.acornPouch || item.price > run.hazelnuts ? ' is-disabled' : ''}`}>
                <span className="inner">
                  <span className="name"><span>Acorn pouch</span><small>Upgrade</small></span>
                  <span className="art"><svg viewBox="0 0 180 135" aria-hidden="true">
                    <rect width="180" height="135" fill="#a8b18a" />
                    <path d="M63 31 Q58 17 65 12 L90 19 L115 12 Q122 17 117 31 L110 40 Q133 55 136 92 Q139 121 90 123 Q41 121 44 92 Q47 55 70 40 Z" fill="#b7834f" stroke="#553a25" strokeWidth="4" />
                    <path d="M65 35 Q90 44 115 35" fill="none" stroke="#624329" strokeWidth="5" strokeLinecap="round" />
                    <path d="M89 57 V63 M76 72 Q76 62 90 62 Q104 62 104 72 Z" fill="#6b4a26" stroke="#3b2a17" strokeWidth="2" />
                    <path d="M78 72 Q78 91 90 96 Q102 91 102 72 Z" fill="#d7a75c" stroke="#3b2a17" strokeWidth="2" />
                    <path d="M79 68 H101 M82 64 H98" stroke="#4e3519" strokeWidth="1" />
                  </svg></span>
                  <span className="species">Run upgrade{item.bargain ? ' · Dusk bargain' : ''}</span>
                  <span className="text">+1 acorn every turn for the rest of the run ({ACORNS_PER_TURN + 1} instead of {ACORNS_PER_TURN}).{(item.sold || run.acornPouch) ? <b className="pouch-status">Owned</b> : item.price > run.hazelnuts ? <b className="pouch-status">Need {item.price - run.hazelnuts} more hazelnuts</b> : null}</span>
                </span>
                <CardAction name="Acorn pouch" verb="Buy" price={item.price} disabled={item.price > run.hazelnuts}
                  status={item.sold || run.acornPouch ? 'Owned' : undefined} onCommit={() => onBuy(i)} />
              </div>
            ))}
          </div>
          <div className="stop-actions">
            <button
              type="button"
              className="btn"
              disabled={screen.removed || run.hazelnuts < removePrice || run.deck.length <= 5}
              onClick={() => setRemoving(true)}
            >
              {screen.removed ? 'Card already removed' : `Remove a card from your deck (🌰 ${removePrice} hazelnuts)`}
            </button>
            <button type="button" className="btn primary" onClick={onLeave}>Move on</button>
          </div>
        </>
      ) : (
        <>
          <p>The trader will take one card off your hands.</p>
          <div className="offer deck-grid">
            {run.deck.map((card) => (
              <CardView key={card.uid} card={card}
                action={{ verb: 'Remove', price: removePrice, onCommit: () => { onRemove(card.uid); setRemoving(false); } }} />
            ))}
          </div>
          <button type="button" className="btn" onClick={() => setRemoving(false)}>Back</button>
        </>
      )}
    </section>
  );
}

export function DeckOverlay({ deck, onClose }: { deck: CardInstance[]; onClose: () => void }) {
  const sorted = [...deck].sort((a, b) => {
    const da = effectiveDef(a);
    const db = effectiveDef(b);
    return da.kind.localeCompare(db.kind) || da.cost - db.cost || da.name.localeCompare(db.name);
  });
  return (
    <Modal className="overlay" label="Your deck" onClose={onClose} dismissOutside>
      <div className="overlay-panel">
        <div className="overlay-head">
          <h2>Your deck · {deck.length} cards</h2>
          <CloseButton onClose={onClose} />
        </div>
        <div className="deck-grid">
          {sorted.map((card) => <CardView key={card.uid} card={card} />)}
        </div>
      </div>
    </Modal>
  );
}
