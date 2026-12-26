import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { GameBoundary } from '../GameBoundary';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it.each(['', '?start=wildwood'])('logs renders and recovers only the active save slot (%s)', search => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const removeItem = vi.fn(), assign = vi.fn(), reload = vi.fn();
  vi.stubGlobal('localStorage', { removeItem });
  vi.stubGlobal('window', { location: { pathname: '/game/', search, assign, reload } });
  function Broken(): never { throw new Error('broken render'); }
  let view!: ReturnType<typeof create>;
  act(() => { view = create(<GameBoundary><Broken /></GameBoundary>); });
  expect(error).toHaveBeenCalledWith('The game could not be displayed.', expect.any(Error), expect.anything());
  expect(JSON.stringify(view.toJSON())).toContain('unexpected error');
  expect(JSON.stringify(view.toJSON())).toContain('Starting a new run will replace the saved run in this browser.');
  const buttons = view.root.findAllByType('button');
  act(() => buttons[1].props.onClick()); expect(reload).toHaveBeenCalledOnce();
  act(() => buttons[0].props.onClick());
  expect(removeItem.mock.calls).toEqual([[search ? 'thimble-and-thorn/debug-wildwood' : 'thimble-and-thorn/run']]);
  expect(assign).toHaveBeenCalledWith('/game/');
});
