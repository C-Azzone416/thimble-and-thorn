import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import { botTurn } from '../../game/bot';
import { chooseNode, newRun, nextChoices, takeCard, type RunState } from '../../game/run';
import { FightScreen } from '../FightScreen';
import { playbackFrame, playbackNumber, startPlayback } from '../playback';
import { endTurn } from '../../game/fight';
import { MapScreen } from '../MapScreen';
import { DeckOverlay, RestScreen, RewardScreen, TraderScreen } from '../StopScreens';

const noop = () => {};

describe('screens render without errors', () => {
  it('shows the actual recovery on rewards and supports old saves', () => {
    const screen = { type: 'reward' as const, nodeId: 'x', choices: [], hazelnuts: 10 };
    expect(renderToString(<RewardScreen screen={{ ...screen, healthRecovered: 1 }} onTake={noop} />)).toContain('Burdock recovers 1 health.');
    expect(renderToString(<RewardScreen screen={{ ...screen, healthRecovered: 0 }} onTake={noop} />)).toContain('Burdock is at full health.');
    expect(renderToString(<RewardScreen screen={screen} onTake={noop} />)).not.toContain('Burdock recovers');
  });
  it('title screen', () => {
    expect(renderToString(<App />)).toContain('Thimble');
  });

  it('map, fight, reward, stops and deck', () => {
    let run: RunState = newRun(21);
    expect(renderToString(<MapScreen run={run} onChoose={noop} />)).toContain('The Hedge');
    run = chooseNode(run, nextChoices(run)[0].id);
    const fightHtml = renderToString(<FightScreen fight={run.fight!} onAction={noop} locked={false} />);
    expect(fightHtml).toContain('Creeping bindweed');
    expect(fightHtml).toContain('Bindweed');
    // play a few turns and render mid-fight
    run = botTurn(run);
    if (run.fight) renderToString(<FightScreen fight={run.fight} onAction={noop} locked={false} />);
    run = { ...run, screen: { type: 'reward', nodeId: 'c0r0', choices: ['wick', 'gust', 'latchHammer'], hazelnuts: 10 } };
    expect(renderToString(<RewardScreen screen={run.screen as never} onTake={noop} />)).toContain('Wick');
    run = takeCard(run, 'wick');
    expect(renderToString(<RestScreen run={{ ...run, screen: { type: 'rest', nodeId: 'x' } }} onHeal={noop} onUpgrade={noop} />)).toContain('Rest');
    const trader = { type: 'trader' as const, nodeId: 'x', stock: [{ defId: 'hush', price: 9, sold: false }], removed: false };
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
    expect(renderToString(<FightScreen fight={stepped} locked onSkip={noop} onAction={noop} />)).toContain('Skip');
    expect(renderToString(<FightScreen fight={before} locked onAction={noop} />)).toMatch(/<button[^>]*disabled[^>]*>End turn/);
  });

  it('shows the final state with a highlighted log for reduced motion', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const after = endTurn(run.fight!);
    expect(startPlayback(run.fight!, after, true)).toBeNull();
    const html = renderToString(<FightScreen fight={after} locked={false} highlightLog onAction={noop} />);
    expect(html).toContain('playback-log');
    expect(html).toContain('open=""');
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
