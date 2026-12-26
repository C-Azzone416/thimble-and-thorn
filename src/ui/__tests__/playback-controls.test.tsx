import { act, create } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseNode, newRun, nextChoices } from '../../game/run';
import { playCard } from '../../game/fight';
import { FightScreen } from '../FightScreen';

const noop = () => {};
const fightForTest = () => chooseNode(newRun(21), nextChoices(newRun(21))[0].id).fight!;
afterEach(() => vi.unstubAllGlobals());

describe('playback controls', () => {
  it('ignores keys without playback and ignores repeats and editable targets during playback', () => {
    const listeners = new Set<(event: any) => void>();
    vi.stubGlobal('window', { addEventListener: (type: string, fn: (event: any) => void) => { if (type === 'keydown') listeners.add(fn); }, removeEventListener: (type: string, fn: (event: any) => void) => { if (type === 'keydown') listeners.delete(fn); } });
    vi.stubGlobal('document', { activeElement: null });
    const skip = vi.fn();
    const fight = fightForTest();
    let view!: ReturnType<typeof create>;
    act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={noop} onSkip={skip} />); });
    const key = (key: string, extra: object = {}) => { const event = { key, repeat: false, target: null, preventDefault: vi.fn(), ...extra }; listeners.forEach(fn => fn(event)); return event; };
    expect(listeners.size).toBe(0);
    key(' '); key('Escape');
    expect(skip).not.toHaveBeenCalled();
    act(() => view.update(<FightScreen fight={fight} locked onAction={noop} onSkip={skip} />));
    key(' ', { repeat: true });
    key(' ', { target: { tagName: 'INPUT' } });
    key('Escape', { target: { tagName: 'TEXTAREA' } });
    key(' ', { target: { tagName: 'DIV', isContentEditable: true } });
    expect(skip).not.toHaveBeenCalled();
    expect(key('Escape').preventDefault).toHaveBeenCalled();
    expect(skip).toHaveBeenCalledTimes(1);
    act(() => view.unmount());
  });

  it('blurs the focused skip button so a held Space cannot activate End turn', () => {
    const listeners = new Set<(event: any) => void>();
    vi.stubGlobal('window', { addEventListener: (type: string, fn: (event: any) => void) => { if (type === 'keydown') listeners.add(fn); }, removeEventListener: (type: string, fn: (event: any) => void) => { if (type === 'keydown') listeners.delete(fn); } });
    let focused = true;
    vi.stubGlobal('document', { activeElement: { blur: () => { focused = false; } } });
    const action = vi.fn();
    const fight = fightForTest();
    let view!: ReturnType<typeof create>;
    const skip = vi.fn();
    act(() => { view = create(<FightScreen fight={fight} locked onAction={action} onSkip={skip} />); });
    act(() => { listeners.forEach(fn => fn({ key: ' ', repeat: false, target: { tagName: 'BUTTON' }, preventDefault: noop })); });
    expect(skip).toHaveBeenCalledTimes(1);
    act(() => view.update(<FightScreen fight={fight} locked={false} onAction={action} />));
    listeners.forEach(fn => fn({ key: ' ', repeat: true, target: null, preventDefault: noop }));
    // Browsers activate the focused button on Space release; focus must have been cleared.
    if (focused) view.root.findAllByType('button').find(b => b.props.children === 'End turn')!.props.onClick();
    expect(focused).toBe(false);
    expect(action).not.toHaveBeenCalled();
    act(() => view.unmount());
  });

  it('Space and Escape fast-forward during playback, and are ignored while Help is open', () => {
    const listeners = new Set<(event: any) => void>();
    vi.stubGlobal('window', { addEventListener: (type: string, fn: (event: any) => void) => { if (type === 'keydown') listeners.add(fn); }, removeEventListener: (type: string, fn: (event: any) => void) => { if (type === 'keydown') listeners.delete(fn); } });
    vi.stubGlobal('document', { activeElement: null, addEventListener: noop, removeEventListener: noop, body: {} });
    const skip = vi.fn();
    const fight = fightForTest();
    let view!: ReturnType<typeof create>;
    act(() => { view = create(<FightScreen fight={fight} locked onAction={noop} onSkip={skip} />); });
    const press = (key: string) => listeners.forEach(fn => fn({ key, repeat: false, target: null, preventDefault: noop }));
    press(' ');
    expect(skip).toHaveBeenCalledTimes(1);
    press('Escape');
    expect(skip).toHaveBeenCalledTimes(2);
    act(() => { view.root.findByProps({ 'aria-label': 'Help' }).props.onClick({ currentTarget: { focus: vi.fn() } }); });
    listeners.forEach(fn => fn({ key: ' ', repeat: false, target: null, preventDefault: noop }));
    press('Escape');
    expect(skip).toHaveBeenCalledTimes(2);
    act(() => view.unmount());
  });

  it('an enabled End turn cannot end the turn while locked', () => {
    vi.stubGlobal('window', { addEventListener: noop, removeEventListener: noop });
    const action = vi.fn();
    const fight = fightForTest();
    let view!: ReturnType<typeof create>;
    act(() => { view = create(<FightScreen fight={fight} locked onAction={action} onSkip={noop} />); });
    const end = view.root.findAllByType('button').find(b => b.props.children === 'End turn' || (Array.isArray(b.props.children) && b.props.children.join('').includes('End turn')) || String(b.props.children).includes('End turn'))!;
    expect(end.props.disabled).toBe(true);
    act(() => { end.props.onClick(); });
    expect(action).not.toHaveBeenCalled();
    act(() => view.unmount());
  });

  it('preserves token identity when allies move and foes change position in their row', () => {
    let fight = fightForTest();
    fight.hand = [{ uid: 'host', defId: 'fennick', upgraded: false }];
    fight.acorns = 10;
    fight = playCard(fight, 0, { layer: fight.foes[0].layer, slot: 0 });
    const ally = fight.allies[0], foe = fight.foes[0];
    let view!: ReturnType<typeof create>;
    act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={noop} />); });
    const token = (name: string) => view.root.findAllByType('button').find(b => b.props['aria-label']?.startsWith(name))!;
    const allyToken = token('Fennick,');
    const foeToken = token('Bindweed,');
    const next = structuredClone(fight);
    next.allies.find(a => a.uid === ally.uid)!.slot = 1;
    next.foes.unshift({ ...foe, uid: 'new-foe' });
    act(() => view.update(<FightScreen fight={next} locked={false} onAction={noop} />));
    expect(token('Fennick,')).toBe(allyToken);
    const foes = view.root.findAllByType('button').filter(b => b.props['aria-label']?.startsWith('Bindweed,'));
    expect(foes[1]).toBe(foeToken);
    act(() => view.unmount());
  });
});
