import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { createAlly, endTurn } from '../../game/fight';
import { chooseNode, newRun } from '../../game/run';
import { FightScreen } from '../FightScreen';
import { RewardScreen } from '../StopScreens';
import { stepDelay } from '../playback';

let view: ReturnType<typeof create>;
const screen = () => view.root.findByType(FightScreen).props;
function click(label: string) {
  const button = view.root.findAllByType('button').find(b => (b.props['aria-label'] ?? b.props.children) === label)!;
  expect(button.props.disabled).not.toBe(true);
  act(() => { button.props.onClick({ currentTarget: { focus: vi.fn() } }); });
}

function resume(run = chooseNode(newRun(21), 'c0r0')) {
  localStorage.setItem('thimble-and-thorn/run', JSON.stringify(run));
  act(() => { view = create(<App />); });
  click('Continue run');
}

beforeEach(() => {
  vi.useFakeTimers();
  const events = { addEventListener() {}, removeEventListener() {} };
  vi.stubGlobal('window', {
    ...events, setTimeout, clearTimeout, matchMedia: () => ({ matches: false }),
    navigator: { locks: { request: async (_key: string, save: () => void) => save() } },
  });
  vi.stubGlobal('document', { ...events, activeElement: null });
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
});
afterEach(() => {
  act(() => view?.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('App playback lifecycle', () => {
  it('keeps the fight and its exact save when starting over is cancelled', () => {
    resume();
    const before = screen().fight;
    const checkpoint = localStorage.getItem('thimble-and-thorn/run');
    click('Menu');
    click('Start a new run');
    expect(view.root.findByType('dialog')).toBeDefined();
    click('Cancel');
    expect(view.root.findAllByType('dialog')).toHaveLength(0);
    expect(localStorage.getItem('thimble-and-thorn/run')).toBe(checkpoint);
    click('Continue run');
    expect(screen().fight).toEqual(before);
  });

  it('finishes playback after the final timed step', () => {
    resume();
    const before = screen().fight;
    const after = endTurn(before);
    const events = after.lastTurnEvents!;
    click('End turn');
    for (let index = 0; index < events.length; index++) {
      act(() => { vi.advanceTimersByTime(stepDelay({ before, after, index })); });
      expect(screen().event).toEqual(events[index]);
    }
    act(() => { vi.advanceTimersByTime(stepDelay({ before, after, index: events.length }) - 1); });
    expect(screen().locked).toBe(true);
    expect(screen().onSkip).toBeDefined();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen().locked).toBe(false);
    expect(screen().onSkip).toBeUndefined();
    expect(screen().fight).toEqual(after);
  });

  it('pauses the current playback frame while Help is open and resumes on close', () => {
    resume();
    const after = endTurn(screen().fight);
    click('End turn');
    const frame = structuredClone(screen().fight);
    click('Help');
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen().locked).toBe(true);
    expect(screen().event).toBeUndefined();
    expect(screen().fight).toEqual(frame);
    click('Close');
    act(() => { vi.advanceTimersByTime(450); });
    expect(screen().event).toEqual(after.lastTurnEvents![0]);
  });

  it('does not offer Skip when playback is not running', () => {
    resume();
    expect(screen().locked).toBe(false);
    expect(screen().onSkip).toBeUndefined();
  });

  for (const next of ['Continue run', 'Start a new run']) {
    it(`clears fight review through Menu and ${next}`, () => {
      const run = chooseNode(newRun(21), 'c0r0');
      const fight = run.fight!;
      fight.foes = [{ ...fight.foes[0], health: 1 }];
      fight.allies = [createAlly('ally', { uid: 'card', defId: 'tansy', upgraded: false }, fight.foes[0].layer, 0)];
      resume(run);
      click('End turn');
      click('Fast-forward');
      expect(screen().locked).toBe(true);
      expect(screen().skipLabel).toBe('Continue');
      click('Menu');
      expect(view.root.findAllByType(FightScreen)).toHaveLength(0);
      act(() => { view.root.findByProps({ id: 'seed' }).props.onChange({ target: { value: '42' } }); });
      click(next);
      if (next === 'Continue run') {
        expect(view.root.findAllByType(FightScreen)).toHaveLength(0);
        expect(view.root.findByType(RewardScreen).props.screen.type).toBe('reward');
      } else {
        expect(view.root.findByType('dialog')).toBeDefined();
        click('Replace run');
        act(() => { view.root.findByProps({ 'data-node': 'c0r0' }).props.onClick(); });
        expect(screen().fight).toEqual(chooseNode(newRun(42), 'c0r0').fight);
        expect(screen().locked).toBe(false);
        expect(screen().onSkip).toBeUndefined();
      }
    });
  }
});
