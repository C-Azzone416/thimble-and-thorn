import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseNode, newRun, nextChoices } from '../../game/run';
import { endTurn } from '../../game/fight';

// Exercise App's state and effect transitions without requiring a browser DOM.
const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0, effects: [] as Array<(() => void) | undefined> }));
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      const i = hooks.cursor++;
      if (!(i in hooks.values)) hooks.values[i] = typeof initial === 'function' ? (initial as () => unknown)() : initial;
      return [hooks.values[i], (next: unknown) => { hooks.values[i] = typeof next === 'function' ? (next as (old: unknown) => unknown)(hooks.values[i]) : next; }];
    },
    useRef: (initial: unknown) => {
      const i = hooks.cursor++;
      if (!(i in hooks.values)) hooks.values[i] = { current: initial };
      return hooks.values[i];
    },
    useEffect: (effect: () => void | (() => void)) => {
      const i = hooks.cursor++;
      hooks.effects[i]?.();
      const cleanup = effect();
      hooks.effects[i] = cleanup || undefined;
    },
  };
});
import { App } from '../../App';
import { FightScreen } from '../FightScreen';
import { stepDelay, type Playback } from '../playback';

function render() { hooks.cursor = 0; return App(); }
function find(node: any, predicate: (element: any) => boolean): any {
  if (!node || typeof node !== 'object') return undefined;
  if (predicate(node)) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = find(child, predicate);
    if (found) return found;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false }) });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  hooks.values = [];
  hooks.effects = [];
});
afterEach(() => { hooks.effects.forEach(cleanup => cleanup?.()); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('App playback lifecycle', () => {
  it('finishes playback after the final timed step', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const after = endTurn(run.fight!);
    hooks.values[1] = run;
    hooks.values[4] = { before: run.fight, after, index: after.lastTurnEvents!.length };
    render();
    vi.advanceTimersByTime(stepDelay(hooks.values[4] as Playback) - 1);
    expect(hooks.values[4]).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(hooks.values[4]).toBeNull();
    expect(find(render(), e => e.type === FightScreen).props.locked).toBe(false);
  });

  it('pauses the current playback frame while Help is open and resumes on close', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const after = endTurn(run.fight!);
    hooks.values[1] = run;
    hooks.values[4] = { before: run.fight, after, index: 0 };
    let screen = find(render(), e => e.type === FightScreen);
    const frame = structuredClone(screen.props.fight);
    const playback = structuredClone(hooks.values[4]);
    screen.props.onHelpChange(true);
    screen = find(render(), e => e.type === FightScreen);
    vi.advanceTimersByTime(5000);
    expect(hooks.values[4]).toEqual(playback);
    expect(find(render(), e => e.type === FightScreen).props.fight).toEqual(frame);
    screen.props.onHelpChange(false);
    render();
    vi.advanceTimersByTime(450);
    expect((hooks.values[4] as { index: number }).index).toBe(1);
  });

  it('does not offer Skip when playback is not running', () => {
    hooks.values[1] = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    const screen = find(render(), e => e.type === FightScreen);
    expect(screen.props.locked).toBe(false);
    expect(screen.props.onSkip).toBeUndefined();
  });

  it('clears fight review when leaving for the menu and starting a run', () => {
    const run = chooseNode(newRun(21), nextChoices(newRun(21))[0].id);
    hooks.values[1] = run;
    hooks.values[6] = true;
    const menu = find(render(), e => e.type === 'button' && e.props.children === 'Menu');
    menu.props.onClick();
    expect(hooks.values[4]).toBeNull();
    expect(hooks.values[6]).toBe(false);
    const title = render();
    hooks.values[6] = true;
    title.props.onContinue();
    expect(hooks.values[6]).toBe(false);
    hooks.values[1] = null;
    hooks.values[6] = true;
    render().props.onStart(42);
    expect(hooks.values[6]).toBe(false);
    const next = chooseNode(hooks.values[1] as ReturnType<typeof newRun>, nextChoices(hooks.values[1] as ReturnType<typeof newRun>)[0].id);
    hooks.values[1] = next;
    expect(find(render(), e => e.type === FightScreen).props.locked).toBe(false);
  });
});
