import { create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { newRun } from '../../game/run';
import { RestScreen, RewardScreen } from '../StopScreens';

it('explains full health and offers rest when hurt', () => {
  const run = newRun(21);
  const view = create(<RestScreen run={run} onHeal={vi.fn()} onUpgrade={vi.fn()} />);
  expect(JSON.stringify(view.toJSON())).toContain('Burdock is at full health. You can improve a card instead.');
  expect(JSON.stringify(view.toJSON())).not.toContain('The button shows the exact amount this stop gives.');
  expect(view.root.findAllByType('button')[0].props.disabled).toBe(true);
  run.burdock.health--;
  view.update(<RestScreen run={run} onHeal={vi.fn()} onUpgrade={vi.fn()} />);
  expect(JSON.stringify(view.toJSON())).toContain('Rest, or spend the time improving one card.');
  expect(JSON.stringify(view.toJSON())).toContain('The button shows the exact amount this stop gives.');
  expect(JSON.stringify(view.toJSON())).not.toContain('Burdock is at full health. You can improve a card instead.');
  expect(view.root.findAllByType('button')[0].props.disabled).toBe(false);
});

it('explains reward currency and recovery', () => {
  const screen = { type: 'reward' as const, nodeId: 'c0r0', choices: [], hazelnuts: 6 };
  const text = JSON.stringify(create(<RewardScreen screen={screen} onTake={vi.fn()} />).toJSON());
  expect(text).toContain('You gather 6 hazelnuts.');
  expect(text).toContain('Hazelnuts are run money for the trader');
  expect(text).toContain('Burdock recovers up to 1 health after a normal fight');
});
