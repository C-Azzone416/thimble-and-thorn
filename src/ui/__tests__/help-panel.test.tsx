import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { chooseNode, newRun, nextChoices } from '../../game/run';
import { KEYWORD_HELP } from '../../game/keywords';
import { FightScreen } from '../FightScreen';

it('preserves selection and fight state while showing every keyword', () => {
  vi.stubGlobal('document', { activeElement: null, addEventListener: () => {}, removeEventListener: () => {} });
  const run = newRun(21);
  const fight = chooseNode(run, nextChoices(run)[0].id).fight!;
  fight.hand = [{ uid: 'test', defId: 'sloe', upgraded: false }];
  const before = structuredClone(fight);
  const action = vi.fn();
  let view!: ReturnType<typeof create>;
  act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={action} />); });
  const card = () => view.root.findAllByType('button').find(b => b.props.className?.includes('card-hand'))!;
  act(() => card().props.onClick());
  expect(card().props['aria-pressed']).toBe(true);
  act(() => view.root.findByProps({ 'aria-label': 'Help' }).props.onClick());
  const text = JSON.stringify(view.toJSON());
  for (const help of Object.values(KEYWORD_HELP)) expect(text).toContain(help);
  act(() => view.root.findAllByType('button').find(b => b.props.children === 'Close')!.props.onClick());
  expect(card().props['aria-pressed']).toBe(true);
  expect(fight).toEqual(before);
  expect(action).not.toHaveBeenCalled();
  act(() => view.unmount());
});
afterEach(() => vi.unstubAllGlobals());
