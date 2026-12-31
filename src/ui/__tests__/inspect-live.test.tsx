import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { allyAttack, createAlly, playCard, endTurn } from '../../game/fight';
import { chooseNode, newRun, nextChoices } from '../../game/run';
import { LAYER_NAMES } from '../../game/types';
import { FightScreen } from '../FightScreen';

vi.mock('react-dom', () => ({ createPortal: (node: unknown) => node }));
afterEach(() => vi.unstubAllGlobals());

it('updates a pinned preview from the current fight and closes when its unit leaves', () => {
  vi.stubGlobal('document', { body: {}, activeElement: null, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720, addEventListener() {}, removeEventListener() {} });
  const run = newRun(21), fight = chooseNode(run, nextChoices(run)[0].id).fight!;
  fight.allies = [createAlly('ally', { uid: 'card', defId: 'hob', upgraded: false }, 'undergrowth', 0)];
  const anchor = { getBoundingClientRect: () => ({ top: 100, left: 100, right: 200, bottom: 180 }), contains: () => false };
  let view!: ReturnType<typeof create>;
  const action = vi.fn();
  act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={action} />, { createNodeMock: () => null }); });
  act(() => view.root.findByProps({ 'aria-label': 'Inspect Hob, Undergrowth, front' }).props.onClick({ preventDefault() {}, stopPropagation() {}, currentTarget: { parentElement: anchor } }));
  expect(JSON.stringify(view.toJSON())).toContain('none (0/1 slot)');
  const next = structuredClone(fight);
  next.allies[0].health = 1;
  next.allies[0].bonusAttack += 3;
  next.allies[0].gear = { uid: 'gear', defId: 'pinLance', upgraded: false };
  act(() => view.update(<FightScreen fight={next} locked={false} onAction={action} />));
  const preview = view.root.findByProps({ 'aria-label': 'Unit preview' });
  expect(JSON.stringify(view.toJSON())).toContain('Pin Lance (1/1 slot)');
  expect(preview.findAllByType('strong')[0].props.children.join('')).toBe(`Now: attack ${allyAttack(next, next.allies[0])} · health 1/${next.allies[0].maxHealth}`);
  const removed = structuredClone(next);
  removed.allies = [];
  act(() => view.update(<FightScreen fight={removed} locked={false} onAction={action} />));
  expect(view.root.findAllByProps({ 'aria-label': 'Unit preview' })).toHaveLength(0);
  expect(action).not.toHaveBeenCalled();
  act(() => view.unmount());
});

it('shows home attack and equipped keywords on board allies', () => {
  vi.stubGlobal('document', { body: {}, activeElement: null, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720, addEventListener() {}, removeEventListener() {} });
  const run = newRun(21), fight = chooseNode(run, nextChoices(run)[0].id).fight!;
  const ally = createAlly('ally', { uid: 'card', defId: 'hob', upgraded: false }, 'undergrowth', 0);
  ally.gear = { uid: 'gear', defId: 'pinLance', upgraded: false };
  fight.allies = [ally];
  let view!: ReturnType<typeof create>;
  act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={vi.fn()} />); });
  const token = () => view.root.findByProps({ 'aria-label': `Hob, ${LAYER_NAMES[ally.layer]}, front, ${allyAttack(fight, ally)} attack, ${ally.health} of ${ally.maxHealth} health, carrying Pin Lance. Keywords: Prickly, Pierce` });
  expect(token().findByProps({ className: 'atk' }).props.children).toBe(allyAttack(fight, ally));
  expect(token().findByProps({ 'aria-label': 'Home: +1 attack (included)' }).props.children).toBe('+1');
  expect(token().findAllByType('span').some(span => span.children.includes('Pierce'))).toBe(true);
  expect(token().findAllByProps({ className: 'home' })).toHaveLength(0);
  ally.layer = 'canopy';
  act(() => view.update(<FightScreen fight={{ ...fight }} locked={false} onAction={vi.fn()} />));
  expect(token().findAllByProps({ 'aria-label': 'Home: +1 attack (included)' })).toHaveLength(0);
  act(() => view.unmount());
});


it('reflects equip, rejected second gear, and snatch on the board', () => {
  vi.stubGlobal('document', { body: {}, activeElement: null, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720, addEventListener() {}, removeEventListener() {} });
  const run = newRun(21); let fight = chooseNode(run, nextChoices(run)[0].id).fight!;
  fight.allies = [createAlly('ally', { uid: 'card', defId: 'tansy', upgraded: false }, 'canopy', 0)];
  fight.hand = [{ uid: 'lance', defId: 'pinLance', upgraded: false }, { uid: 'helm', defId: 'thimbleHelm', upgraded: false }];
  fight.acorns = 20;
  let view!: ReturnType<typeof create>;
  const render = () => act(() => { if (view) view.update(<FightScreen fight={fight} locked={false} onAction={vi.fn()} />); else view = create(<FightScreen fight={fight} locked={false} onAction={vi.fn()} />); });
  render(); expect(view.root.findAllByProps({ className: 'gear-icon' })).toHaveLength(0);
  fight = playCard(fight, 0, { allyUid: 'ally' }); render();
  expect(view.root.findByProps({ 'aria-label': 'Gear: Pin Lance' }).type).toBe('svg');
  expect(() => playCard(fight, 0, { allyUid: 'ally' })).toThrow(/already carries gear/);
  render(); expect(view.root.findByProps({ 'aria-label': 'Gear: Pin Lance' })).toBeTruthy();
  fight.foes = [{ uid: 'foe', defId: 'magpie', layer: 'canopy', attack: 1, health: 20, maxHealth: 20, snared: false }];
  fight.allies[0].health = 20; fight.allies[0].maxHealth = 20;
  fight = endTurn(fight); render();
  expect(view.root.findAllByProps({ className: 'gear-icon' })).toHaveLength(0);
  expect(view.root.findByProps({ 'aria-label': "Magpie knocked the Pin Lance into your deck. Draw it to re-equip." }).children.join('')).toContain('Snatched → deck');
  act(() => view.unmount());
});
