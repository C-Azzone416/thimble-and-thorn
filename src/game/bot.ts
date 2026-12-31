import { CARDS, effectiveDef } from './cards';
import { ENCOUNTERS } from './enemies';
import { allyAttack, cannotPlayReason, foeIntents, frontAlly, foesIn, isHidden, openSlots, targetKindFor, type Target } from './fight';
import { Rng } from './rng';
import { HEDGE_MEND, HEDGE_MEND_HEAL, POUCH_OFFER, areaFor, chooseNode, enterNextArea, fightAction, nextChoices, restHeal, restRemove, removeCard, pricesFor, restUpgrade, takeCard, buy, leaveStop, type FightAction, type MapNode, type RunState } from './run';
import { LAYERS, type FightState } from './types';

export interface BotStrategy {
  /** Test-only planner: tries one action, then greedy play through the next enemy turn. */
  player?: 'greedy' | 'lookahead';
  volley?: 'normal' | 'never';
  pouch?: 'take' | 'never';
  route?: 'first' | 'safe' | 'risky' | 'random' | 'sunken-only';
  /** 'never': no card that only the Old House offers. */
  houseCards?: 'normal' | 'never';
}

function routeChoice(choices: MapNode[], policy: BotStrategy['route'], rng: Rng): MapNode {
  if (policy === 'random') return rng.pick(choices);
  if (policy === 'sunken-only') return choices.find(node => node.encounterId === 'sunkenHollow') ?? choices.find(node => ['rest', 'lostFound', 'trader'].includes(node.kind)) ?? choices[0];
  if (policy === 'safe') return choices.find(node => ['rest', 'lostFound', 'trader'].includes(node.kind)) ?? choices[0];
  if (policy === 'risky') {
    return [...choices].sort((a, b) => {
      const fight = Number(b.kind === 'fight') - Number(a.kind === 'fight');
      return fight || (ENCOUNTERS[b.encounterId ?? '']?.hazelnuts ?? 0) - (ENCOUNTERS[a.encounterId ?? '']?.hazelnuts ?? 0);
    })[0];
  }
  return choices[0];
}

function isVolley(defId: string): boolean {
  const def = CARDS[defId];
  return !!def && (def.keywords?.includes('volley') || def.gear?.keywords?.includes('volley')) === true;
}

const allowed = (id: string, strategy: BotStrategy) =>
  (strategy.volley !== 'never' || !isVolley(id)) && (strategy.houseCards !== 'never' || CARDS[id]?.area !== 'house');

// A simple greedy player. Used by tests to check that runs finish and to watch balance.
// It is not smart, so a human should do better than its win rate.

function bestTarget(fight: FightState, handIndex: number): Target | null {
  const card = fight.hand[handIndex];
  const def = effectiveDef(card);
  const kind = targetKindFor(card);
  if (kind === 'none') return {};
  if (kind === 'slot') {
    if (def.keywords?.includes('burrow')) {
      const intents = foeIntents(fight);
      const hosts = LAYERS.flatMap(layer => { const ally = frontAlly(fight, layer); return ally && !ally.burrowed ? [ally] : []; });
      hosts.sort((a, b) => {
        const threat = (uid: string) => intents.filter(i => i.target === uid).reduce((sum, i) => sum + i.damage, 0);
        return threat(b.uid) - threat(a.uid);
      });
      if (hosts[0]) return { allyUid: hosts[0].uid };
    }
    // A row where a foe hides comes first: nothing else can reach it. Then the home layer if there's room, else the first other layer with room (enemies' rows first).
    // Sturdy creatures (4+ health) take the front-most open spot, small ones the back-most.
    const layers = [...LAYERS.filter(l => foesIn(fight, l).some(f => isHidden(fight, f))), def.layer!, ...LAYERS.filter((l) => l !== def.layer).sort((x, y) => foesIn(fight, y).length - foesIn(fight, x).length)];
    const layer = layers.find((l) => openSlots(fight, l).length > 0);
    if (!layer) return null;
    const open = openSlots(fight, layer);
    return { layer, slot: (def.health ?? 0) >= 4 ? open[0] : open[open.length - 1] };
  }
  if (kind === 'foe') {
    const intents = foeIntents(fight);
    const sorted = fight.foes.filter(f => def.trick?.type === 'snare' || !isHidden(fight, f)).sort((a, b) => {
      if (def.trick?.type === 'snare') {
        const da = intents.find((i) => i.foeUid === a.uid)?.damage ?? 0;
        const db = intents.find((i) => i.foeUid === b.uid)?.damage ?? 0;
        return db - da;
      }
      return a.health - b.health;
    });
    return sorted[0] ? { foeUid: sorted[0].uid } : null;
  }
  // ally targets
  let allies = [...fight.allies];
  if (def.kind === 'gear') allies = allies.filter((a) => !a.gear);
  if (def.trick?.type === 'healAlly') {
    allies = allies.filter((a) => a.health < a.maxHealth).sort((a, b) => (a.health - a.maxHealth) - (b.health - b.maxHealth));
  } else {
    allies.sort((a, b) => allyAttack(fight, b) - allyAttack(fight, a));
  }
  return allies[0] ? { allyUid: allies[0].uid } : null;
}

// Bounded one-turn rollout; no future draws, rewards or route decisions are searched.
function plannedAction(run: RunState, strategy: BotStrategy): FightAction {
  const fight = run.fight!;
  const actions: FightAction[] = [{ type: 'endTurn' }];
  if (!fight.burdock.abilityUsed) for (const a of fight.allies) actions.push({ type: 'burdock', allyUid: a.uid });
  fight.hand.forEach((card, handIndex) => {
    if (strategy.volley === 'never' && isVolley(card.defId)) return;
    const kind = targetKindFor(card);
    const targets: Target[] = kind === 'slot'
      ? [...LAYERS.flatMap(layer => openSlots(fight, layer).map(slot => ({ layer, slot }))),
        ...fight.allies.map(a => ({ allyUid: a.uid }))]
      : kind === 'foe' ? fight.foes.map(f => ({ foeUid: f.uid }))
      : kind === 'ally' ? fight.allies.map(a => ({ allyUid: a.uid })) : [{}];
    for (const target of targets) if (!cannotPlayReason(fight, handIndex, target)) actions.push({ type: 'play', handIndex, target });
  });
  let best = actions[0], value = -Infinity;
  for (const action of actions) {
    let next = fightAction(run, action);
    if (action.type !== 'endTurn' && next.screen.type === 'fight') next = botTurn(next, undefined, undefined, { ...strategy, player: 'greedy' });
    const f = next.fight!;
    const score = (f.status === 'won' ? 10000 : f.status === 'lost' ? -10000 : 0)
      + 12 * f.burdock.health + f.allies.reduce((n, a) => n + 3 * allyAttack(f, a) + a.health, 0)
      - f.foes.reduce((n, foe) => n + foe.health + 2 * foe.attack, 0);
    if (score > value) { value = score; best = action; }
  }
  return best;
}

// Expose the decision so browser journeys can replay it without guessing from hand or board changes.
type ActionObserver = (before: FightState, after: FightState, action: FightAction) => void;

export function botTurn(run: RunState, onEndTurn?: (before: FightState, after: FightState) => void, onAction?: ActionObserver, strategy: BotStrategy = {}): RunState {
  let guard = 0;
  while (run.screen.type === 'fight' && run.fight && guard++ < 30) {
    const fight: FightState = run.fight;
    if (strategy.player === 'lookahead') {
      const action = plannedAction(run, strategy);
      run = fightAction(run, action);
      onAction?.(fight, run.fight!, action);
      if (action.type === 'endTurn') { onEndTurn?.(fight, run.fight!); return run; }
      continue;
    }
    if (!fight.burdock.abilityUsed && fight.allies.length > 0) {
      const action: FightAction = { type: 'burdock', allyUid: fight.allies[0].uid };
      run = fightAction(run, action);
      onAction?.(fight, run.fight!, action);
      continue;
    }
    // creatures first, then everything else, most expensive first
    const order = fight.hand
      .map((card, i) => ({ i, def: effectiveDef(card), defId: card.defId }))
      .filter(({ defId }) => strategy.volley !== 'never' || !isVolley(defId))
      .sort((a, b) => (a.def.kind === 'creature' ? -10 : 0) - (b.def.kind === 'creature' ? -10 : 0) || b.def.cost - a.def.cost);
    let played = false;
    for (const { i } of order) {
      const target = bestTarget(fight, i);
      if (!target) continue;
      if (cannotPlayReason(fight, i, target)) continue;
      const action: FightAction = { type: 'play', handIndex: i, target };
      run = fightAction(run, action);
      onAction?.(fight, run.fight!, action);
      played = true;
      break;
    }
    if (!played) {
      const action: FightAction = { type: 'endTurn' };
      const result = fightAction(run, action);
      onEndTurn?.(fight, result.fight!);
      onAction?.(fight, result.fight!, action);
      return result;
    }
  }
  return run;
}

/** How far to play: to the end of the Hedge, of the Wildwood, or of the run. */
export type Areas = 'hedge' | 'both' | 'all';

/** Deliberately simple deck policy shared by both combat players. */
function thinningCandidate(run: RunState) {
  if (run.deck.length < 14) return undefined;
  return run.deck.find(c => !c.upgraded && ['thrownAcorn','thimbleHelm','pinLance','fennick'].includes(c.defId));
}

export function botRun(start: RunState, maxSteps = 2000, onEndTurn?: (before: FightState, after: FightState) => void, onStep?: (before: RunState, after: RunState) => void, onAction?: ActionObserver, areas: Areas = 'all', strategy: BotStrategy = {}): RunState {
  let run = start;
  // Route draws are independent of the game's RNG and deterministic for this seed.
  const routeRng = new Rng(start.seed ^ 0x726f7574);
  for (let step = 0; step < maxSteps; step++) {
    const before = run;
    const s = run.screen;
    if (s.type === 'victory' || s.type === 'defeat') return run;
    if (s.type === 'transition') {
      if (areas !== 'all' && areaFor(run).act === (areas === 'hedge' ? 1 : 2)) return run;
      run = enterNextArea(run);
    }
    else if (s.type === 'map') run = chooseNode(run, routeChoice(nextChoices(run), strategy.route, routeRng).id);
    else if (s.type === 'fight') run = botTurn(run, onEndTurn, onAction, strategy);
    else if (s.type === 'reward' || s.type === 'lostFound') {
      const pouch = strategy.pouch === 'take' && s.choices.includes(POUCH_OFFER);
      const choice = pouch ? POUCH_OFFER : s.choices.find(id =>
        (id !== POUCH_OFFER || strategy.pouch !== 'never') && allowed(id, strategy));
      const skip = run.deck.length >= 16 && choice && choice !== POUCH_OFFER && CARDS[choice]?.rarity !== 'uncommon';
      run = takeCard(run, skip ? null : choice ?? null);
    }
    else if (s.type === 'rest') {
      const card = run.deck.find((c) => !c.upgraded && effectiveDef(c).kind === 'creature');
      const thin = thinningCandidate(run);
      run = run.burdock.health <= 16 ? restHeal(run) : thin ? restRemove(run, thin.uid) : card ? restUpgrade(run, card.uid) : restHeal(run);
    } else if (s.type === 'trader') {
      const pouch = strategy.pouch === 'never' ? -1 : s.stock.findIndex((it) => it.kind === 'pouch' && !it.sold && !run.acornPouch && it.price <= run.hazelnuts);
      // Hedge Mend is a heal, not a card: worth buying only when none of it would be wasted.
      const hurt = run.burdock.maxHealth - run.burdock.health >= HEDGE_MEND_HEAL;
      const idx = pouch >= 0 ? pouch : s.stock.findIndex((it) => it.kind === 'card' && !it.sold && it.price <= run.hazelnuts && (it.defId !== HEDGE_MEND || hurt) && allowed(it.defId, strategy));
      const thin = thinningCandidate(run);
      if (!s.removed && thin && run.hazelnuts >= pricesFor(run).remove + 10 && pouch < 0 && !hurt) run = removeCard(run, thin.uid);
      else run = idx >= 0 ? buy(run, idx) : leaveStop(run);
    }
    onStep?.(before, run);
  }
  return run;
}
