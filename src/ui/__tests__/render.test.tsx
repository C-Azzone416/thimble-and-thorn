import { act, create } from 'react-test-renderer';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { App, EndScreen, debugStart, freshRun } from '../../App';
import { botRun, botTurn } from '../../game/bot';
import { seedFromText } from '../../game/rng';
import { STOP_NAMES, chooseNode, newRun, newWildwoodRun, nextChoices, takeCard, POST_FIGHT_HEAL, REST_HEAL, type MapNode, type RunState } from '../../game/run';
import { FightScreen } from '../FightScreen';
import { playbackFrame, playbackNumber, startPlayback } from '../playback';
import { endTurn, playCard, foeIntents, createAlly } from '../../game/fight';
import { MapScreen } from '../MapScreen';
import { RunSummary } from '../RunSummary';
import { DeckOverlay, RestScreen, RewardScreen, TraderScreen } from '../StopScreens';
import { oldRun, oldWildwoodRun } from '../../game/__tests__/oldMaps';

const noop = () => {};

/** The summary list as [label, value] text pairs. */
function summaryOf(html: string) {
  const list = html.split('aria-label="Run summary"')[1].split('</ul>')[0];
  return [...list.matchAll(/<li[^>]*><span>(.*?)<\/span><b>(.*?)<\/b><\/li>/g)].map((m) => [m[1], m[2]].map((t) => t.replace(/<!-- -->/g, '')));
}

function expectSummaryMatches(run: RunState, html: string) {
  const pairs = Object.fromEntries(summaryOf(html));
  const kinds = run.path.map((id) => run.map.find((n) => n.id === id)!.kind);
  expect(pairs['Fights won (whole run)']).toBe(String(run.fightsWon));
  expect(pairs['Deck']).toBe(`${run.deck.length} cards`);
  expect(pairs['Hazelnuts']).toBe(String(run.hazelnuts));
  expect(pairs[`Route through ${run.area}`]).toBe(kinds.map((k) => STOP_NAMES[k]).join(' → '));
}

describe('screens render without errors', () => {
  it('recognizes the private Wildwood URL and uses its seed', () => {
    const run = debugStart('?start=wildwood&seed=123')!;
    expect(run.area).toBe('The Wildwood');
    expect(run.seed).toBe(123);
    expect(debugStart('?start=wildwood&seed=abc')!.seed).toBe(seedFromText('abc'));
    expect(debugStart('?start=wildwood&seed=%2012')!.seed).toBe(12);
    expect(debugStart('?seed=123')).toBeNull();
    expect(['?start=house', '?start=wildwood', '', '?seed=5'].map(search => freshRun(search, 5).area)).toEqual(['The Old House', 'The Wildwood', 'The Hedge', 'The Hedge']);
    const victory = renderToString(<EndScreen won run={run} onAgain={noop} onMenu={noop} onViewDeck={noop} />);
    expect(victory).toContain('The Wildwood is safe!');
    expect(victory).toContain('Run summary');
    expect(victory).toContain('Route through <!-- -->The Wildwood');
    expect(victory).not.toContain('The Hedge and the Wildwood');
  });
  it('isolates the debug save and resumes it on reload', () => {
    const main = JSON.stringify(newRun(44));
    const data: Record<string, string> = { 'thimble-and-thorn/run': main };
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data[key] ?? null,
      setItem: (key: string, value: string) => { data[key] = value; },
      removeItem: (key: string) => { delete data[key]; },
    });
    vi.stubGlobal('window', {
      location: { search: '?start=wildwood&seed=abc' },
      navigator: { locks: { request: async (_key: string, save: () => void) => save() } },
    });
    try {
      let view: ReturnType<typeof create>;
      act(() => { view = create(<App />); });
      expect(data['thimble-and-thorn/run']).toBe(main);
      const saved = JSON.parse(data['thimble-and-thorn/debug-wildwood']);
      expect(saved.seed).toBe(seedFromText('abc'));
      act(() => view!.unmount());
      saved.hazelnuts = 37;
      data['thimble-and-thorn/debug-wildwood'] = JSON.stringify(saved);
      act(() => { view = create(<App />); });
      expect(JSON.parse(data['thimble-and-thorn/debug-wildwood']).hazelnuts).toBe(37);
      expect(data['thimble-and-thorn/run']).toBe(main);
      act(() => view!.unmount());
    } finally { vi.unstubAllGlobals(); }
  });
  it('marks only the snatched ally until the next turn, including unparseable events', () => {
    const run = newRun(21);
    const fight = chooseNode(run, nextChoices(run)[0].id).fight!;
    fight.allies = ['tansy', 'fennick'].map((defId, i) => createAlly(`ally-${i}`, { uid: `card-${i}`, defId, upgraded: false }, 'canopy', i));
    fight.foes = [];
    fight.lastTurnEvents = [{ kind: 'snatch', source: 'gone', target: 'ally-0', text: 'Glint snatches the Thimble Helm.' }];
    const render = () => renderToString(<FightScreen fight={fight} locked={false} onAction={noop} />);
    expect(render()).toContain('aria-label="Glint knocked the Thimble Helm into your deck. Draw it to re-equip."');
    expect(render().match(/Snatched → deck/g)).toHaveLength(1);
    expect(render()).not.toContain('gear-icon');
    fight.lastTurnEvents[0].text = 'Unexpected event text';
    expect(render()).toContain('aria-label="Gear knocked into your deck. Draw it to re-equip."');
    expect(render()).toContain('Snatched → deck');
    const next = endTurn(fight);
    expect(renderToString(<FightScreen fight={next} locked={false} onAction={noop} />)).not.toContain('Snatched → deck');
  });

  it('shows the pouch, affordability and ownership in trader stock', () => {
    const run = newRun(21);
    const screen = { type: 'trader' as const, nodeId: 'x', stock: [{ kind: 'pouch' as const, price: 20, sold: false }], removed: false };
    const render = (hazelnuts: number, owned = false) => renderToString(<TraderScreen run={{ ...run, hazelnuts, acornPouch: owned, screen }} screen={screen} onBuy={noop} onRemove={noop} onLeave={noop} />);
    const affordable = render(20);
    expect(affordable).toContain('Acorn pouch');
    expect(affordable.replace(/<!-- -->/g, '')).toContain('+1 acorn every turn for the rest of the run (4 instead of 3).');
    expect(affordable).toContain('20 hazelnuts');
    expect(affordable).toContain('card-note');
    expect(affordable).not.toContain('disabled=""');
    expect(render(10)).toContain('Need <!-- -->10<!-- --> more hazelnuts');
    expect(render(20, true)).toContain('Owned');
    expect(render(20, true)).not.toContain('20 hazelnuts');
    const onBuy = vi.fn();
    const view = create(<TraderScreen run={{ ...run, hazelnuts: 10, screen }} screen={screen} onBuy={onBuy} onRemove={noop} onLeave={noop} />);
    const button = view.root.findByProps({ className: 'card card-large pouch-offer is-disabled' }).findByType('button');
    expect(button.props['aria-disabled']).toBe(true);
    expect(button.props.disabled).toBeUndefined();
    act(() => button.props.onClick());
    expect(onBuy).not.toHaveBeenCalled();
  });
  it('explains recovery on reward and rest screens', () => {
    const run = newRun(21);
    const reward = renderToString(<RewardScreen screen={{ type: 'reward', nodeId: 'x', choices: [], hazelnuts: 10 }} onTake={noop} />);
    const rest = renderToString(<RestScreen run={run} onHeal={noop} onUpgrade={noop} />);
    const recovery = `Burdock recovers up to ${POST_FIGHT_HEAL} health after a normal fight, and up to ${REST_HEAL} at a rest stop.`;
    for (const html of [reward, rest]) expect(html.replace(/<!-- -->/g, '').split(recovery)).toHaveLength(2);
    expect(rest).not.toContain('At a rest stop Burdock heals');
    for (const html of [reward, rest]) expect(html).toContain('Health does not reset between fights.');
  });
  it('reports capped Sunken healing and explains a zero gain at full health', () => {
    for (const healthRecovered of [8, 3, 0]) {
      const screen = { type: 'reward' as const, nodeId: 'x', choices: [], hazelnuts: 16, healthRecovered };
      expect(renderToString(<RewardScreen screen={screen} onTake={noop} />)).not.toContain('Burdock recovered');
      const html = renderToString(<RewardScreen screen={{ ...screen, sunkenHeal: healthRecovered }} onTake={noop} />);
      expect(html.includes(`Burdock recovered ${healthRecovered} health.`)).toBe(healthRecovered > 0);
      expect(html.includes('Burdock is already at full health.')).toBe(healthRecovered === 0);
    }
  });
  it('clamps the incoming damage segment to current health', () => {
    const run = newRun(21);
    const fight = chooseNode(run, nextChoices(run)[0].id).fight!;
    fight.allies = [];
    fight.burdock.health = 1;
    const threat = foeIntents(fight).filter(i => i.target === 'burdock').reduce((sum, i) => sum + i.damage, 0);
    expect(threat).toBeGreaterThan(fight.burdock.health);
    const html = renderToString(<FightScreen fight={fight} onAction={noop} locked={false} />);
    const ghost = html.match(/<span class="hp-ghost" style="([^"]*)"/);
    expect(ghost).not.toBeNull();
    expect(ghost![1].match(/(?:^|;)width:([^;]+)/)?.[1]).toBe(`${Math.min(threat, fight.burdock.health) / fight.burdock.maxHealth * 100}%`);
    fight.foes = [];
    expect(renderToString(<FightScreen fight={fight} onAction={noop} locked={false} />)).not.toContain('hp-ghost');
  });
  it('renders the map legend and end-screen recaps', () => {
    const run = newRun(21);
    const map = renderToString(<MapScreen run={run} onChoose={noop} />);
    for (const label of ['Fight', 'Boss', 'Dawn', 'Day', 'Dusk', 'Night', 'Map key', 'Stops', 'Time of day', 'Route status', 'Open', 'Visited', 'Not yet', 'Gold ring', 'wake bonuses']) expect(map).toContain(label);
    for (const kind of ['trader', 'rest', 'lostFound'] as const) expect(map.split('aria-label="Map key"')[1].includes(kind === 'lostFound' ? 'Lost and found' : kind === 'rest' ? 'Rest' : 'Trader')).toBe(run.map.some(node => node.kind === kind));
    const fightRun = chooseNode(run, nextChoices(run)[0].id);
    const fight = fightRun.fight!;
    fight.foes[0].defId = 'glint';
    fight.encounterId = 'glintsHoard';
    fight.turn = 4;
    fight.lastTurnEvents = [{ kind: 'fall', source: fight.foes[0].uid, target: 'burdock', text: 'Burdock falls.' }];
    const props = { run: { ...fightRun, fightsWon: 3, hazelnuts: 12 }, onAgain: noop, onMenu: noop, onViewDeck: noop };
    const defeat = renderToString(<EndScreen {...props} won={false} />);
    expect(defeat).toContain('Felled by Glint at Glint&#x27;s hoard, turn 4.');
    expect(defeat).toContain('Fights won (whole run)</span><b>3</b>');
    expect(defeat).toContain('Hazelnuts</span><b>12</b>');
    expect(defeat).toContain('View deck');
    const victory = renderToString(<EndScreen {...props} won />);
    expect(victory).toContain('<h2 class="victory-title">The Hedge is safe!</h2>');
    expect(victory).toContain('Glint flees the hedge.');
    expect(victory).toContain('Burdock and friends have saved the forest.');
    expect(victory).toContain('Deck</span>');
  });
  it('title screen', () => {
    const html = renderToString(<App />);
    for (const copy of ['Thimble', 'unless they are knocked out', 'Unplayed hand cards are discarded', 'nearest row with enemies', 'role="tooltip"']) expect(html).toContain(copy);
  });

  it('keeps the Hedge map free of Wildwood additions', () => {
    const html = renderToString(<MapScreen run={oldRun(21)} onChoose={noop} />).replaceAll('<!-- -->', '');
    expect(html).toContain('viewBox="0 0 1000 320"');
    expect(html).toContain('<title>Creeping bindweed · Dawn</title>');
    expect(html).toContain('aria-label="Creeping bindweed, Dawn, go here"');
    expect(html).toContain('<title>Trader · ');
    for (const extra of ['hazelnuts', 'lane-', 'risky', 'node-sub', 'lane-labels', 'map-wildwood']) expect(html).not.toContain(extra);
  });

  it('draws a legacy Wildwood run (4 columns, no links) on the Hedge geometry with all-to-all lines', () => {
    const run = newWildwoodRun(21);
    const node = (id: string, col: number, kind: MapNode['kind']): MapNode => ({ id, col, kind, time: 'day', encounterId: kind === 'boss' ? 'morelsRing' : kind === 'fight' ? 'mossyHollow' : undefined });
    run.map = [node('c0r0', 0, 'fight'), node('c1r0', 1, 'fight'), node('c1r1', 1, 'trader'), node('c2r0', 2, 'fight'), node('c2r1', 2, 'rest'), node('c3r0', 3, 'boss')];
    run.path = [];
    const html = renderToString(<MapScreen run={run} onChoose={noop} />).replaceAll('<!-- -->', '');
    expect(html).toContain('viewBox="0 0 1000 320"');
    expect(html.match(/class="map-path/g)).toHaveLength(8);
    for (const extra of ['lane-boardwalk', 'lane-reed', 'lane-cross', 'lane-labels', 'node-sub']) expect(html).not.toContain(extra);
  });

  it('draws the read-only Wildwood map with the same lines and lanes and nothing clickable', () => {
    const run = oldWildwoodRun(21);
    const normal = renderToString(<MapScreen run={run} onChoose={noop} />).replaceAll('<!-- -->', '');
    const ro = renderToString(<MapScreen run={run} onChoose={noop} readOnly />).replaceAll('<!-- -->', '');
    const paths = (html: string) => html.match(/<g class="map-path[^"]*"/g);
    expect(paths(ro)).toEqual(paths(normal));
    expect(paths(ro)).toHaveLength(16);
    expect(paths(ro)!.some((p) => p.includes('lane-boardwalk')) && paths(ro)!.some((p) => p.includes('lane-reed')) && paths(ro)!.some((p) => p.includes('lane-cross'))).toBe(true);
    expect(normal).toContain('role="button"');
    expect(ro).not.toContain('role="button"');
    expect(ro).not.toContain('tabindex');
  });

  it('names the current area on the map and fight headers', () => {
    const hedge = oldRun(21);
    const hedgeMap = renderToString(<MapScreen run={hedge} onChoose={noop} />).replaceAll('<!-- -->', '');
    expect(hedgeMap).toContain('Choose one path through the hedge: 3 fights stand between Burdock and Glint. At each fork, the other stops are skipped.');
    expect(hedgeMap).toContain('aria-label="Map of The Hedge"');
    expect(renderToString(<FightScreen fight={chooseNode(hedge, nextChoices(hedge)[0].id).fight!} onAction={noop} locked={false} />)).toContain('>The Hedge<');
    const wild = oldWildwoodRun(21);
    const wildMap = renderToString(<MapScreen run={wild} onChoose={noop} />).replaceAll('<!-- -->', '');
    expect(wildMap).toContain('<span class="act">Act 2</span> The Wildwood</h2>');
    expect(wildMap).toContain('Choose one path through the wildwood: 2–4 fights, depending on your route, stand between Burdock and Mother Morel. At each fork, the other stops are skipped.');
    expect(wildMap).toContain('aria-label="Map of The Wildwood"');
    expect(wildMap).not.toContain('Glint');
    const fight = renderToString(<FightScreen fight={chooseNode(wild, nextChoices(wild)[0].id).fight!} areaName="The Wildwood" boardBackground="forest-tiers-wildwood" onAction={noop} locked={false} />);
    expect(fight).toContain('>The Wildwood<');
    expect(fight).not.toContain('>The Hedge<');
  });
  it('map, fight, reward, stops and deck', () => {
    let run: RunState = newRun(21);
    expect(renderToString(<MapScreen run={run} onChoose={noop} />)).toContain('The Hedge');
    run = chooseNode(run, nextChoices(run)[0].id);
    const fightHtml = renderToString(<FightScreen fight={run.fight!} onAction={noop} locked={false} />);
    expect(fightHtml).toContain('Creeping bindweed');
    expect(fightHtml).toContain('Bindweed');
    expect(fightHtml).toContain('Grows +1 health after each enemy turn.');
    const glint = { ...run.fight!, foes: run.fight!.foes.map((foe, i) => i === 0 ? { ...foe, defId: 'glint' } : foe) };
    const tags = renderToString(<FightScreen fight={glint} onAction={noop} locked={false} />);
    for (const tag of ['when it strikes a creature that survives', 'Hoard', 'Captain']) expect(tags).toContain(tag);
    expect(renderToString(<FightScreen fight={glint} onAction={noop} locked event={{ kind: 'snatch', source: 'foe', target: 'ally', text: 'Glint snatches the Pin lance.' }} />)).toContain('Glint snatches the Pin lance. It&#x27;s back in your deck.');
    // play a few turns and render mid-fight
    run = botTurn(run);
    if (run.fight) renderToString(<FightScreen fight={run.fight} onAction={noop} locked={false} />);
    run = { ...run, screen: { type: 'reward', nodeId: 'c0r0', choices: ['wick', 'gust', 'latchHammer'], hazelnuts: 10 } };
    expect(renderToString(<RewardScreen screen={run.screen as never} onTake={noop} />)).toContain('Wick');
    run = takeCard(run, 'wick');
    const rest = renderToString(<RestScreen run={{ ...run, burdock: { ...run.burdock, health: run.burdock.maxHealth }, screen: { type: 'rest', nodeId: 'x' } }} onHeal={noop} onUpgrade={noop} />);
    expect(rest).toMatch(/disabled=""[^>]*>Rest: already at full health/);
    const trader = { type: 'trader' as const, nodeId: 'x', stock: [{ kind: 'card' as const, defId: 'hush', price: 9, sold: false }], removed: false };
    expect(renderToString(<TraderScreen run={{ ...run, screen: trader }} screen={trader} onBuy={noop} onRemove={noop} onLeave={noop} />)).toContain('Hush');
    expect(renderToString(<DeckOverlay deck={run.deck} onClose={noop} />)).toContain('Tansy');
  });
});


describe('combat playback', () => {
  it('starts from the old board, steps through events, and skips to the engine state', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const before = run.fight!;
    const after = endTurn(before);
    const playback = startPlayback(before, after, false)!;
    expect(playbackFrame(playback)).toEqual(before);
    const stepped = playbackFrame({ ...playback, index: 1 });
    expect(stepped.burdock.health).toBeLessThan(before.burdock.health);
    // Skip uses the authoritative result directly.
    expect(after.burdock.health).toBeLessThanOrEqual(stepped.burdock.health);
    expect(renderToString(<FightScreen fight={stepped} locked onSkip={noop} onAction={noop} />)).toContain('Fast-forward');
    expect(renderToString(<FightScreen fight={before} locked onAction={noop} />)).toMatch(/<button[^>]*disabled[^>]*>End turn/);
  });

  it('steps without motion and keeps a highlighted log for reduced motion', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const after = endTurn(run.fight!);
    expect(startPlayback(run.fight!, after, true)).toMatchObject({ index: 0, reduced: true });
    const html = renderToString(<FightScreen fight={after} locked={false} highlightLog onAction={noop} />);
    expect(html).toContain('playback-log');
    expect(html).toContain('open=""');
  });

  it('shows and highlights an advancing enemy without repeating its caption', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const fight = run.fight!;
    const foe = fight.foes[0];
    const event = { kind: 'advance' as const, source: foe.uid, target: foe.uid, text: 'Bindweed steps up to the front of the floor.' };
    const after = { ...fight, lastTurnEvents: [event] };
    const frame = playbackFrame({ before: fight, after, index: 1 });
    const html = renderToString(<FightScreen fight={frame} event={event} locked onAction={noop} />);
    expect(html).toContain('playback-advance');
    expect(html).toContain('Enemies acting…');
    expect(html).toContain('<small>An enemy advances</small>');
    expect(html).toContain(`class="current-event">${event.text}</li>`);
    expect(html.split(event.text).length - 1).toBe(1);
  });

  it('uses the logged damage and displays growth', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const before = run.fight!;
    before.foes[0].health = 2;
    expect(playbackNumber({ kind: 'strike', source: 'a', target: before.foes[0].uid, amount: -5, shown: 2, text: 'strike for 2' })).toBe('−2');
    before.burdock.health = 1;
    const hit = endTurn(before).lastTurnEvents!.find(e => e.target === 'burdock' && e.kind === 'strike')!;
    expect(hit.shown).toBe(2);
    expect(playbackNumber(hit)).toBe('−2');
    expect(playbackNumber({ kind: 'growth', source: 'f', target: before.foes[0].uid, amount: 1, shown: 1, text: '' })).toBe('+1');
  });
});


describe('Burrow interface', () => {
  it('highlights valid hosts and places the selected card under the clicked host', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    let fight = run.fight!;
    fight.hand = [{ uid: 'host-card', defId: 'hob', upgraded: false }, { uid: 'delve-card', defId: 'delve', upgraded: false }];
    fight.acorns = 10;
    fight = playCard(fight, 0);
    const host = fight.allies[0];
    const actions: unknown[] = [];
    const view = create(<FightScreen fight={fight} locked={false} onAction={action => actions.push(action)} />);
    const delve = view.root.findAllByType('button').find(b => b.props.className?.split(' ').includes('card'))!;
    act(() => delve.props.onClick());
    const token = view.root.findAllByType('button').find(b => b.props['aria-label']?.startsWith('Hob,'))!;
    expect(token.props.className).toContain('is-target');
    expect(view.root.findAllByType('button').some(b => b.props.className?.includes('slot is-open'))).toBe(true);
    act(() => token.props.onClick());
    expect(actions).toEqual([{ type: 'play', handIndex: 0, target: { allyUid: host.uid } }]);
    fight = playCard(fight, 0, { allyUid: host.uid });
    act(() => view.update(<FightScreen fight={fight} locked={false} onAction={noop} />));
    expect(renderToString(<FightScreen fight={fight} locked={false} onAction={noop} />)).toContain('burrow-badge');
    const updated = view.root.findAllByType('button').find(b => b.props['aria-label']?.startsWith('Hob,'))!;
    act(() => updated.props.onClick());
    expect(JSON.stringify(view.toJSON())).toContain('burrowed underneath');
  });

  it('does not offer an occupied host as a Burrow target', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    let fight = run.fight!;
    fight.hand = [
      { uid: 'host-card', defId: 'hob', upgraded: false },
      { uid: 'hidden-card', defId: 'delve', upgraded: false },
      { uid: 'new-card', defId: 'delve', upgraded: false },
    ];
    fight.acorns = 20;
    fight = playCard(fight, 0);
    fight = playCard(fight, 0, { allyUid: fight.allies[0].uid });
    const actions: unknown[] = [];
    const view = create(<FightScreen fight={fight} locked={false} onAction={action => actions.push(action)} />);
    const card = view.root.findAllByType('button').find(b => b.props.className?.split(' ').includes('card'))!;
    act(() => card.props.onClick());
    const host = view.root.findAllByType('button').find(b => b.props['aria-label']?.startsWith('Hob,'))!;
    expect(host.props.className).not.toContain('is-target');
    act(() => host.props.onClick());
    expect(actions).toEqual([]);
    expect(JSON.stringify(view.toJSON())).toContain('already has a burrowed ally');
  });

  it('replays emergence into the host spot with the event caption', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    let before = run.fight!;
    before.hand = [{ uid: 'host-card', defId: 'hob', upgraded: false }, { uid: 'delve-card', defId: 'delve', upgraded: false }];
    before.acorns = 10;
    before = playCard(before, 0, { layer: 'floor' });
    before = playCard(before, 0, { allyUid: before.allies[0].uid });
    before.allies[0].health = 1;
    before.allies[0].baseAttack = 0;
    before.foes.forEach(f => { f.health = 30; f.attack = 3; });
    const after = endTurn(before);
    const index = after.lastTurnEvents!.findIndex(e => e.kind === 'emerge');
    expect(index).toBeGreaterThanOrEqual(0);
    const event = after.lastTurnEvents![index];
    const frame = playbackFrame({ before, after, index: index + 1 });
    expect(frame.allies.find(a => a.uid === event.target)).toMatchObject({ layer: 'floor', slot: 0, health: event.amount });
    expect(frame.allies.some(a => a.uid === event.source)).toBe(false);
    expect(renderToString(<FightScreen fight={frame} event={event} locked onAction={noop} />)).toContain(event.text);
  });
});

describe('fight teaching', () => {
  it('shows the ability, turn hint, and early combat log', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const html = renderToString(<FightScreen fight={run.fight!} onAction={noop} locked={false} />);
    expect(html).toContain("Burdock&#x27;s ability, once per fight: +2 health to one creature");
    expect(html).toContain('Your creatures attack, then enemies strike.');
    expect(html).toMatch(/<details class="log" open=""><summary>Combat log/);
    for (const encounterId of ['magpieRaid', 'barnRats', 'scatteredThieves']) {
      expect(renderToString(<FightScreen fight={{ ...run.fight!, encounterId }} onAction={noop} locked={false} />)).toMatch(/<details class="log" open="">/);
    }
    expect(renderToString(<FightScreen fight={{ ...run.fight!, encounterId: 'tangleThief' }} onAction={noop} locked={false} />)).toContain('<details class="log"><summary>Combat log');
  });

  it('renders each playback event once in the DOM', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const before = run.fight!;
    const after = endTurn(before);
    const event = after.lastTurnEvents![0];
    const frame = playbackFrame({ before, after, index: 1 });
    const html = renderToString(<FightScreen fight={frame} event={event} locked onAction={noop} />);
    expect(html.split(event.text).length - 1).toBe(1);
  });

  it('shows a complete attack breakdown for a selected ally', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    let fight = run.fight!;
    fight.hand = [{ uid: 'tansy', defId: 'tansy', upgraded: false }];
    fight = playCard(fight, 0);
    const view = create(<FightScreen fight={fight} locked={false} onAction={noop} />);
    const token = view.root.findAllByType('button').find(b => b.props['aria-label']?.startsWith('Tansy,'))!;
    act(() => token.props.onClick());
    expect(view.root.findAllByType('span').find(s => s.children.join('').startsWith('Attack 4: base'))?.children.join('')).toContain('base 2 + home 1 + wake 1');
    expect(view.root.findAllByType('span').find(s => s.children.join('').startsWith('Attack 4: base'))?.children.join('')).not.toMatch(/gear|den|other/);
  });
});


describe('read-only map', () => {
  it('does not expose route choices or mutate the run', () => {
    const run = newRun(21);
    const before = structuredClone(run);
    const view = create(<MapScreen run={run} readOnly onChoose={noop} />);
    const nodes = view.root.findAll(node => !!node.props['data-node']);
    expect(nodes.length).toBeGreaterThan(0);
    for (const node of nodes) {
      expect(node.props.onClick).toBeUndefined();
      expect(node.props.onKeyDown).toBeUndefined();
      expect(node.props.tabIndex).toBeUndefined();
    }
    view.unmount();
    expect(run).toEqual(before);
  });
});

describe('turn phase', () => {
  const fight = () => chooseNode(newRun(21), nextChoices(newRun(21))[0].id).fight!;
  it('names the phase and labels the playback button so it cannot read as skipping the turn', () => {
    const playing = renderToString(<FightScreen fight={fight()} locked onSkip={noop} onAction={noop} />);
    expect(playing).toContain('Enemies acting…');
    expect(playing).not.toContain('Your turn');
    expect(playing).toContain('data-phase="enemies"');
    expect(playing).toMatch(/<button[^>]*disabled[^>]*>End turn/);
    expect(playing).toMatch(/<button[^>]*class="btn fast-forward"[^>]*>Fast-forward/);
    expect(playing).not.toMatch(/>Skip</);
  });
  it('says Your turn when the hand is live and shows no playback button', () => {
    const live = renderToString(<FightScreen fight={fight()} locked={false} onAction={noop} />);
    expect(live).toContain('Your turn');
    expect(live).not.toContain('Enemies acting');
    expect(live).not.toContain('Fast-forward');
    expect(live).not.toMatch(/<button[^>]*disabled[^>]*>End turn/);
  });
  it('keeps Continue (fight review) separate from playback', () => {
    const review = renderToString(<FightScreen fight={fight()} locked onSkip={noop} skipLabel="Continue" onAction={noop} />);
    expect(review).toContain('>Continue<');
    expect(review).not.toContain('Enemies acting');
    expect(review).not.toContain('Fast-forward');
  });
  it('the summary matches a real run that ends in defeat', () => {
    let run: RunState | null = null;
    for (let seed = 1; seed < 200 && !run; seed++) {
      const end = botRun(newRun(seed));
      if (end.screen.type === 'defeat') run = end;
    }
    expect(run).not.toBeNull();
    const html = renderToString(<EndScreen won={false} run={run!} onAgain={noop} onMenu={noop} onViewDeck={noop} />);
    expectSummaryMatches(run!, html);
    // the lost fight is in the route but not in fights won
    const fights = run!.path.filter((id) => ['fight', 'boss'].includes(run!.map.find((n) => n.id === id)!.kind)).length;
    if (run!.area === 'The Hedge') expect(run!.fightsWon).toBe(fights - 1);
    else expect(run!.fightsWon).toBeGreaterThanOrEqual(fights - 1); // the path restarted in the Wildwood
  });
  it('the summary matches a real run at the Hedge to Wildwood transition', () => {
    let run: RunState | null = null;
    for (let seed = 1; seed < 60 && !run; seed++) {
      const end = botRun(newRun(seed), 2000, undefined, undefined, undefined, 'hedge');
      if (end.screen.type === 'transition') run = end;
    }
    expect(run).not.toBeNull();
    expect(run!.area).toBe('The Hedge');
    expectSummaryMatches(run!, renderToString(<RunSummary run={run!} />));
    const fights = run!.path.filter((id) => ['fight', 'boss'].includes(run!.map.find((n) => n.id === id)!.kind)).length;
    expect(run!.fightsWon).toBe(fights);
  });
});
