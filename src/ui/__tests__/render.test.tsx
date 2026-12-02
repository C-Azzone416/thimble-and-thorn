import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import { botTurn } from '../../game/bot';
import { chooseNode, newRun, nextChoices, takeCard, type RunState } from '../../game/run';
import { FightScreen } from '../FightScreen';
import { MapScreen } from '../MapScreen';
import { DeckOverlay, RestScreen, RewardScreen, TraderScreen } from '../StopScreens';

const noop = () => {};

describe('screens render without errors', () => {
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
