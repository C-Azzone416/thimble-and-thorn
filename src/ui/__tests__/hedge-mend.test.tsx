import { act, create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { newRun, newWildwoodRun, type RunState, type Screen } from '../../game/run';
import { TraderScreen } from '../StopScreens';

function show(run: RunState, sold = false) {
  const screen: Extract<Screen, { type: 'trader' }> = { type: 'trader', nodeId: 'x', removed: false, stock: [{ kind: 'card', defId: 'hedgeMend', price: 12, sold }] };
  run.hazelnuts = 50;
  const onBuy = vi.fn();
  let view!: ReturnType<typeof create>;
  act(() => { view = create(<TraderScreen run={run} screen={screen} onBuy={onBuy} onRemove={() => {}} onLeave={() => {}} />); });
  const buy = view.root.findAll(n => n.type === 'button' && /Hedge Mend/.test(n.props['aria-label'] ?? ''))[0];
  const note = view.root.findByProps({ id: buy.props['aria-describedby'] }).children.join('');
  act(() => buy.props.onClick());
  return { view, buy, note, onBuy };
}

it('says Hedge Mend heals at once, and can be bought when Burdock is hurt', () => {
  const run = newRun(3);
  run.burdock.health = 10;
  const { buy, note, onBuy } = show(run);
  expect(note).toBe('Heals 5 at once. Not added to your deck.');
  expect(buy.props['aria-disabled']).toBe(false);
  expect(onBuy).toHaveBeenCalledWith(0);
});

it('reads as an instant heal, not a card with an acorn cost', () => {
  const { view } = show(newRun(3));
  const text = JSON.stringify(view.toJSON());
  expect(text).toContain('Instant heal');
  expect(text).not.toContain('Trick');
  expect(text).not.toContain('Costs 1 acorns');
});

it('gives the reason on the button when Burdock is at full health', () => {
  const { buy, note, onBuy } = show(newRun(3));
  expect(note).toContain('Burdock is at full health.');
  expect(buy.props['aria-disabled']).toBe(true);
  expect(onBuy).not.toHaveBeenCalled();
});

it('shows the initial run-wide removal price in Wildwood', () => {
  const { view } = show(newWildwoodRun(3));
  expect(view.root.findAllByType('button').some(b => b.children.join('').includes('8 hazelnuts'))).toBe(true);
});
