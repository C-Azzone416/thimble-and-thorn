import { act, create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { endTurn } from '../../game/fight';
import { LogDialog } from '../LogDialog';
import { FOE_HINTS } from '../hints';
import { busyTurnRun } from './busyTurn';

it('shows key events in engine order without dropping anything from the full log', () => {
  const before = busyTurnRun().fight!;
  const events = endTurn(before).lastTurnEvents!;
  const lines = events.map(e => e.text);
  const keyKinds = ['snatch', 'growth', 'hoard', 'summon', 'knockout', 'drivenOff', 'fall'];
  const key = events.filter(e => keyKinds.includes(e.kind)).map(e => e.text);
  expect(key.length).toBeGreaterThan(0);
  expect(key.length).toBeLessThan(lines.length);

  const close = vi.fn();
  const view = create(<LogDialog lines={[]} onClose={close} />);
  const section = (label: string) => view.root.findByProps({ 'aria-label': label });
  expect(section('Key events').findByType('p').children.join('')).toContain('Nothing yet');
  act(() => view.update(<LogDialog lines={lines} onClose={close} />));
  const items = (label: string) => section(label).findAllByType('li');
  expect(items('Key events').map(item => item.children[0])).toEqual(key);
  expect(items('Everything').map(item => item.children[0])).toEqual(lines);
  expect(items('Everything').filter(item => item.props.className === 'key-event').map(item => item.children[0])).toEqual(key);
  act(() => view.root.findByType('button').props.onClick());
  expect(close).toHaveBeenCalledOnce();
  act(() => view.unmount());
});

it('keeps the combat hints for bypassing a Stalk and reducing the effect of Braced', () => {
  expect(FOE_HINTS.motherMorel).toMatch(/Stalk.*Volley.*Pierce/);
  expect(FOE_HINTS.shieldback).toMatch(/Braced.*big hits.*Pierce/);
});
