import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { createAlly } from '../../game/fight';
import { chooseNode, newRun, nextChoices } from '../../game/run';
import { FightScreen } from '../FightScreen';

vi.mock('../CardInspect', () => ({ CardInspect: ({ close }: { close: () => void }) => <button onClick={close}>Close preview</button> }));
afterEach(() => vi.unstubAllGlobals());

for (const mode of ['placing', 'keeper', 'target', 'playback'] as const) {
  it(`inspection preserves ${mode} mode and fight state`, () => {
    vi.stubGlobal('document', { activeElement: null, addEventListener: () => {}, removeEventListener: () => {} });
    const run = newRun(21);
    const fight = chooseNode(run, nextChoices(run)[0].id).fight!;
    fight.hand = [{ uid: 'hand', defId: mode === 'target' ? 'pinLance' : 'sloe', upgraded: false }];
    fight.allies = [createAlly('ally', { uid: 'ally-card', defId: 'hob', upgraded: false }, 'undergrowth', 0)];
    const before = structuredClone(fight);
    const action = vi.fn();
    let view!: ReturnType<typeof create>;
    act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={action} />); });
    const selected = () => mode !== 'keeper'
      ? view.root.findAllByType('button').find(b => b.props.className?.includes('card-hand'))!
      : view.root.findAllByType('button').find(b => String(b.props.title).startsWith("Burdock's ability"))!;
    act(() => selected().props.onClick());
    if (mode === 'playback') act(() => view.update(<FightScreen fight={fight} locked onAction={action} />));
    const selection = () => mode !== 'keeper' ? selected().props['aria-pressed'] : selected().props.className;
    const initialSelection = selection();
    const unchanged = () => { expect(selection()).toEqual(initialSelection); expect(fight).toEqual(before); expect(action).not.toHaveBeenCalled(); };
    const slot = view.root.findAllByProps({ className: 'inspect-slot' }).find(s => s.findAllByProps({ 'aria-label': 'Inspect Hob, Undergrowth, front' }).length)!;
    const anchor = {};
    act(() => slot.props.onMouseEnter({ currentTarget: anchor }));
    expect(view.root.findAllByProps({ children: 'Close preview' })).toHaveLength(1);
    unchanged();
    const preventDefault = vi.fn(), stopPropagation = vi.fn();
    act(() => slot.findByProps({ 'aria-label': 'Inspect Hob, Undergrowth, front' }).props.onClick({ preventDefault, stopPropagation, currentTarget: { parentElement: anchor } }));
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(stopPropagation).toHaveBeenCalledOnce();
    unchanged();
    act(() => view.root.findByProps({ children: 'Close preview' }).props.onClick());
    unchanged();
    act(() => view.unmount());
  });
}
