import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { act, create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { newRun } from '../../game/run';
import { MapScreen } from '../MapScreen';
import { RestScreen, RewardScreen } from '../StopScreens';
import { CardView } from '../CardView';

it('Given a map, when read before travel, then health, boss time, rests and all stop effects are present', () => {
  const run = newRun(7); run.burdock.health = 13;
  const html = renderToStaticMarkup(createElement(MapScreen,{run,onChoose:vi.fn()}));
  expect(html).toContain('Burdock: 13 / 24 health.');
  expect(html).toContain('Glint: Day');
  expect(html).toContain('Effects at every stop');
  expect(html).toContain('remove one card free');
  expect(html).toContain('Next stop effects');
});
it('Given a rest, when choosing free removal, then original card previews commit only that choice', () => {
  const run = newRun(7), remove = vi.fn(), heal = vi.fn(), upgrade = vi.fn();
  const view = create(createElement(RestScreen,{run,onRemove:remove,onHeal:heal,onUpgrade:upgrade}));
  act(() => view.root.findAllByType('button').find(b => b.children.join('') === 'Remove a card free')!.props.onClick());
  const cards = view.root.findAllByType(CardView);
  expect(cards.map(c => c.props.card)).toEqual(run.deck);
  act(() => cards[0].props.action.onCommit());
  expect(remove).toHaveBeenCalledWith(run.deck[0].uid);
  expect(heal).not.toHaveBeenCalled(); expect(upgrade).not.toHaveBeenCalled(); view.unmount();
});
it('Given a reward, when read, then skip income and no ordinary healing are explicit', () => {
  const html = renderToStaticMarkup(createElement(RewardScreen,{screen:{type:'reward',nodeId:'c0r0',hazelnuts:10,choices:['wick']},onTake:vi.fn()}));
  expect(html).toContain('Skip card: gain 2 hazelnuts');
  expect(html).toContain('Ordinary fights do not heal Burdock');
});
