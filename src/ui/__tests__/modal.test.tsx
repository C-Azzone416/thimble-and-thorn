import { act, create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { Modal } from '../Modal';

it('opens in the top layer, focuses Close and closes before unmount for native focus restoration', () => {
  const button = { focus: vi.fn() };
  const dialog = { showModal: vi.fn(), close: vi.fn(), querySelector: vi.fn(() => button) };
  let view!: ReturnType<typeof create>;
  act(() => { view = create(<Modal label="Help" labelledBy="help-title" className="help-backdrop" onClose={() => {}}><button>Close</button></Modal>,
    { createNodeMock: el => el.type === 'dialog' ? dialog : null }); });
  expect(dialog.showModal).toHaveBeenCalledOnce();
  expect(button.focus).toHaveBeenCalledOnce();
  expect(view.root.findByType('dialog').props['aria-labelledby']).toBe('help-title');
  act(() => view.unmount());
  expect(dialog.close).toHaveBeenCalledOnce();
});

it('wraps both Tab directions at the ends, while leaving interior Tab movement to the browser', () => {
  const first = { focus: vi.fn() }, middle = { focus: vi.fn() }, last = { focus: vi.fn() };
  const dialog = { querySelectorAll: () => [first, middle, last] };
  const view = create(<Modal label="Test" className="overlay" onClose={() => {}}><button>Close</button></Modal>);
  const key = (target: object, shiftKey: boolean) => {
    const event = { key: 'Tab', target, currentTarget: dialog, shiftKey, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    view.root.findByType('dialog').props.onKeyDown(event);
    return event;
  };
  expect(key(last, false).preventDefault).toHaveBeenCalledOnce();
  expect(first.focus).toHaveBeenCalledOnce();
  expect(key(first, true).preventDefault).toHaveBeenCalledOnce();
  expect(last.focus).toHaveBeenCalledOnce();
  expect(key(middle, false).preventDefault).not.toHaveBeenCalled();
  expect(key(middle, true).preventDefault).not.toHaveBeenCalled();
  act(() => view.unmount());
});

it.each([false, true])('keeps panel clicks separate from optional scrim dismissal (%s) and handles Escape cancellation', dismissOutside => {
  const close = vi.fn();
  const view = create(<Modal label="Test" className="overlay" onClose={close} dismissOutside={dismissOutside}><button>Close</button></Modal>);
  const dialog = view.root.findByType('dialog');
  const scrim = {}, content = {};
  dialog.props.onClick({ currentTarget: scrim, target: content });
  expect(close).not.toHaveBeenCalled();
  dialog.props.onClick({ currentTarget: scrim, target: scrim });
  expect(close).toHaveBeenCalledTimes(dismissOutside ? 1 : 0);
  const preventDefault = vi.fn();
  dialog.props.onCancel({ preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledTimes(dismissOutside ? 2 : 1);
  const stopPropagation = vi.fn();
  dialog.props.onKeyDown({ key: ' ', stopPropagation });
  dialog.props.onKeyUp({ stopPropagation });
  expect(stopPropagation).toHaveBeenCalledTimes(2);
  act(() => view.unmount());
});
