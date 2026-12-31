import type { ReactElement } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { newRun, POUCH_OFFER, type Screen } from '../../game/run';
import { Acorn, CardView } from '../CardView';
import { DeckOverlay, RestScreen, RewardScreen, TraderScreen } from '../StopScreens';

const mounted: ReactTestRenderer[] = [];
afterEach(() => { for (const view of mounted.splice(0)) view.unmount(); });

function mount(element: ReactElement) {
  const view = create(element);
  mounted.push(view);
  return view;
}

const button = (view: ReactTestRenderer, name: string) =>
  view.root.find(n => n.type === 'button' && (n.props['aria-label'] ?? n.props.children) === name);
const click = (item: ReactTestInstance) => act(() => { item.props.onClick(); });
const lede = (view: ReactTestRenderer) => view.root.findByProps({ className: 'stop-lede' }).children.join('');

it('explains full health and offers the exact missing health up to the rest limit', () => {
  const run = newRun(21);
  const onHeal = vi.fn();
  const rest = () => <RestScreen run={run} onHeal={onHeal} onUpgrade={vi.fn()} onRemove={vi.fn()} />;
  const view = mount(rest());
  expect(lede(view)).toContain('Burdock is at full health. Improve a card or remove one free instead.');
  expect(lede(view)).not.toContain('The button shows the exact amount this stop gives.');
  expect(button(view, 'Rest: already at full health').props.disabled).toBe(true);
  for (const [health, amount] of [[23, 1], [12, 8]]) {
    run.burdock.health = health;
    view.update(rest());
    expect(lede(view)).toContain(`Burdock has ${health} of 24 health.`);
    expect(lede(view)).toContain('Heal, improve one card, or remove one card free.');
    expect(lede(view)).toContain('The button shows the exact amount this stop gives.');
    expect(lede(view)).not.toContain('Burdock is at full health. Improve a card or remove one free instead.');
    expect(button(view, 'Rest: heal ' + amount).props.disabled).toBe(false);
  }
  click(button(view, 'Rest: heal 8'));
  expect(onHeal).toHaveBeenCalledTimes(1);
});

it('previews upgrades without changing the deck and commits only the chosen copy', () => {
  const run = newRun(21);
  const [first, second] = run.deck.filter(c => c.defId === 'fennick');
  first.upgraded = true;
  const original = structuredClone(run.deck);
  const onUpgrade = vi.fn(), onHeal = vi.fn();
  const rest = () => <RestScreen run={run} onUpgrade={onUpgrade} onHeal={onHeal} onRemove={vi.fn()} />;
  const view = mount(rest());
  click(button(view, 'Improve a card'));
  const previews = view.root.findAllByType(CardView);
  expect(previews.map(card => card.props.card.uid)).toEqual(run.deck.filter(c => c.uid !== first.uid).map(c => c.uid));
  expect(previews.every(card => card.props.card.upgraded)).toBe(true);
  click(button(view, 'Back'));
  expect(view.root.findAllByType(CardView)).toHaveLength(0);
  expect(onUpgrade).not.toHaveBeenCalled();
  click(button(view, 'Improve a card'));
  click(button(view, 'Improve Fennick+'));
  expect(onUpgrade.mock.calls).toEqual([[second.uid]]);
  expect(onHeal).not.toHaveBeenCalled();
  expect(run.deck).toEqual(original);
  run.deck = run.deck.map(c => ({ ...c, upgraded: c.uid !== second.uid }));
  view.update(rest());
  click(button(view, 'Back'));
  expect(button(view, 'Improve a card').props.disabled).toBe(false);
  run.deck = run.deck.map(c => ({ ...c, upgraded: true }));
  view.update(rest());
  expect(button(view, 'Improve a card').props.disabled).toBe(true);
});

it('explains reward currency and recovery and distinguishes taking a card from skipping', () => {
  const screen = { type: 'reward' as const, nodeId: 'c0r0', choices: ['tansy', 'hob'], hazelnuts: 6 };
  const onTake = vi.fn();
  const view = mount(<RewardScreen screen={screen} onTake={onTake} />);
  expect(view.root.findByProps({ className: 'eyebrow' }).children).toEqual(['The way is clear']);
  expect(view.root.findByType('h2').children).toEqual(['Choose one card to add to your deck.']);
  expect(lede(view)).toContain('You gather 6 hazelnuts.');
  expect(lede(view)).not.toContain('already at full health');
  expect(lede(view)).toContain('Hazelnuts are run money for the trader');
  expect(lede(view)).toContain('Ordinary fights do not heal Burdock');
  const scurry = button(view, 'Scurry');
  const focus = vi.fn();
  scurry.props.onClick({ currentTarget: { focus } });
  expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  expect(scurry.props['aria-describedby']).toBe(scurry.findByProps({ role: 'tooltip' }).props.id);
  expect(onTake).not.toHaveBeenCalled();
  click(button(view, 'Take Hob'));
  click(button(view, 'Skip card: gain 2 hazelnuts'));
  expect(onTake.mock.calls).toEqual([['hob'], [null]]);
});

it('offers a free pouch at lost and found without buying it as a deck card', () => {
  const screen = { type: 'lostFound' as const, nodeId: 'x', choices: ['pinLance', POUCH_OFFER] };
  const onTake = vi.fn();
  const view = mount(<RewardScreen screen={screen} onTake={onTake} />);
  expect(view.root.findByProps({ className: 'eyebrow' }).children).toEqual(['Lost and found']);
  expect(view.root.findByType('h2').children).toEqual(['Something people dropped']);
  expect(lede(view)).toContain('Take one found thing for your deck.');
  expect(lede(view)).not.toContain('You gather');
  const pouch = button(view, 'Take Acorn pouch · Free');
  expect(pouch.children).toEqual(['Take · Free']);
  click(pouch);
  expect(onTake.mock.calls).toEqual([[POUCH_OFFER]]);
});

function trader(hazelnuts: number, owned = false, sold = false) {
  const screen: Extract<Screen, { type: 'trader' }> = { type: 'trader', nodeId: 'x', removed: false, stock: [
    { kind: 'card', defId: 'tansy', sold: true, price: 10 },
    { kind: 'pouch', sold, price: 20 },
    { kind: 'card', defId: 'hob', sold: false, price: 12 },
  ] };
  const run = { ...newRun(21), screen, hazelnuts, acornPouch: owned };
  const onBuy = vi.fn(), onRemove = vi.fn(), onLeave = vi.fn();
  const render = () => <TraderScreen run={run} screen={screen} onBuy={onBuy} onRemove={onRemove} onLeave={onLeave} />;
  return { run, screen, onBuy, onRemove, onLeave, render };
}

const pouchClasses = (view: ReactTestRenderer) => view.root.find(n =>
  n.type === 'div' && n.props.className?.split(' ').includes('pouch-offer')).props.className.split(' ');

it('buys the selected stock index only when affordable and unsold', () => {
  const { run, onBuy, onLeave, render } = trader(11);
  const view = mount(render());
  const pouch = () => button(view, 'Buy Acorn pouch · 20 hazelnuts');
  expect(pouchClasses(view)).toContain('is-disabled');
  expect(view.root.findByProps({ className: 'pouch-status' }).children.join('')).toBe('Need 9 more hazelnuts');
  for (const text of ['Sold Tansy', 'Buy Hob · 12 hazelnuts', 'Buy Acorn pouch · 20 hazelnuts']) {
    const action = button(view, text);
    expect(action.props['aria-disabled']).toBe(true);
    click(action);
  }
  expect(onBuy).not.toHaveBeenCalled();
  expect(view.root.findAllByProps({ className: 'unaffordable-offer' })).toHaveLength(1);
  run.hazelnuts = 12;
  view.update(render());
  expect(view.root.findAllByProps({ className: 'unaffordable-offer' })).toHaveLength(0);
  expect(button(view, 'Buy Hob · 12 hazelnuts').props['aria-disabled']).toBe(false);
  click(button(view, 'Buy Hob · 12 hazelnuts'));
  run.hazelnuts = 20;
  view.update(render());
  expect(view.root.findAllByProps({ className: 'pouch-status' })).toHaveLength(0);
  expect(pouchClasses(view)).not.toContain('is-disabled');
  expect(pouch().props['aria-disabled']).toBe(false);
  click(pouch());
  click(button(view, 'Move on'));
  expect(onBuy.mock.calls).toEqual([[2], [1]]);
  expect(onLeave).toHaveBeenCalledTimes(1);
});

it.each([[true, false], [false, true]])('blocks pouch purchase when owned=%s or sold=%s', (owned, sold) => {
  const { render, onBuy } = trader(20, owned, sold);
  const view = mount(render());
  const action = button(view, 'Owned Acorn pouch');
  expect(action.props['aria-disabled']).toBe(true);
  expect(pouchClasses(view)).toContain('is-disabled');
  expect(view.root.findByProps({ className: 'pouch-status' }).children).toEqual(['Owned']);
  click(action);
  expect(onBuy).not.toHaveBeenCalled();
});

it('permits one removal at the exact deck and money boundaries and cancels without committing', () => {
  const { run, screen, onRemove, onBuy, render } = trader(7);
  const view = mount(render());
  const remove = () => button(view, 'Remove a card from your deck (🌰 8 hazelnuts)');
  expect(remove().props.disabled).toBe(true);
  run.hazelnuts = 8;
  const sixth = run.deck[5];
  run.deck = run.deck.slice(0, 5);
  view.update(render());
  expect(remove().props.disabled).toBe(true);
  run.deck.push(sixth);
  view.update(render());
  expect(remove().props.disabled).toBe(false);
  click(remove());
  click(button(view, 'Back'));
  expect(onRemove).not.toHaveBeenCalled();
  click(remove());
  const copies = view.root.findAllByProps({ 'aria-label': 'Remove Fennick · 8 hazelnuts' });
  expect(copies).toHaveLength(2);
  click(copies[1]);
  expect(onRemove.mock.calls).toEqual([[run.deck.filter(c => c.defId === 'fennick')[1].uid]]);
  expect(onBuy).not.toHaveBeenCalled();
  expect(remove().props.disabled).toBe(false);
  screen.removed = true;
  view.update(render());
  expect(button(view, 'Card already removed').props.disabled).toBe(true);
});

it('orders the displayed deck by kind, cost and name while preserving the run order', () => {
  const deck = newRun(21).deck.reverse();
  const before = structuredClone(deck);
  const onClose = vi.fn();
  const view = mount(<DeckOverlay deck={deck} onClose={onClose} />);
  expect(view.root.findByType('h2').children.join('')).toBe('Your deck · 10 cards');
  expect(view.root.findAllByType(CardView).map(c => c.props.card.defId)).toEqual([
    'fennick', 'fennick', 'tansy', 'hob', 'pebble', 'sloe', 'pinLance', 'thimbleHelm', 'dewfall', 'thrownAcorn',
  ]);
  expect(deck).toEqual(before);
  click(view.root.findByType('button'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it.each([
  ['tansy', 'canopy', 'Canopy', 'Canopy', '2', '2'],
  ['sloe', 'undergrowth', 'Undergrowth', 'Under', '3', '3'],
  ['hob', 'undergrowth', 'Undergrowth', 'Under', '2', '4'],
  ['pebble', 'roots', 'Roots', 'Roots', '1', '6'],
  ['pinLance', 'gear', 'Gear', 'Gear', '+2', ''],
  ['thimbleHelm', 'gear', 'Gear', 'Gear', '', '+3'],
  ['dewfall', 'trick', 'Trick', 'Trick', '', ''],
])('shows the full and short labels and relevant stats for %s in a reward', (defId, frame, label, short, atk, hp) => {
  const screen = { type: 'reward' as const, nodeId: 'c0r0', choices: [defId], hazelnuts: 6 };
  const { root } = mount(<RewardScreen screen={screen} onTake={vi.fn()} />);
  const card = root.findByType(CardView);
  const outer = card.findByType('div');
  expect(outer.props.className.split(' ')).toEqual(expect.arrayContaining(['card', 'c-' + frame, 'card-large']));
  expect(outer.props.title).toBeUndefined();
  const tag = card.findByType('small');
  expect(tag.children).toEqual([label]);
  expect(tag.props['data-short']).toBe(short);
  const stats = (kind: string) => card.findAllByProps({ className: 'stat ' + kind }).map(n => n.children.join(''));
  expect(stats('atk')).toEqual(atk ? [atk] : []);
  expect(stats('hp')).toEqual(hp ? [hp] : []);
  expect(card.findByType('i').children.join('')).not.toBe('');
});

it('omits the flavor line for an offer without flavor text', () => {
  const card = { defId: 'fern', uid: 'fern', upgraded: false };
  const view = mount(<CardView card={card} size="large" />);
  expect(view.root.findAllByType('i')).toHaveLength(0);
});

it('keeps hand costs, selection and keyword help separate from the offer action', () => {
  const card = { defId: 'tansy', uid: 'tansy', upgraded: false };
  const select = vi.fn();
  const view = mount(<CardView card={card} onClick={select} />);
  const face = () => view.root.findByType('button');
  const cost = () => view.root.findByType(Acorn).findByType('svg');
  expect(face().props).toMatchObject({ type: 'button', 'aria-pressed': false,
    title: 'Tansy: Scurry. Volley. Dawn-wake: +1 attack.' });
  expect(face().props.className.split(' ').sort()).toEqual(['c-canopy', 'card', 'card-hand']);
  expect(cost().props).toMatchObject({ className: 'acorn', 'aria-label': 'Costs 1 acorns' });
  expect(face().findAllByType('i')).toHaveLength(0);
  const keywords = face().findAllByType('abbr');
  expect(keywords.map(word => word.children[0])).toEqual(['Scurry', 'Volley', 'Dawn-wake']);
  const ids = keywords.map(word => word.props['aria-describedby']);
  expect(new Set(ids).size).toBe(3);
  for (const word of keywords) {
    expect(word.props.tabIndex).toBe(0);
    expect(word.findByProps({ role: 'tooltip' }).props.id).toBe(word.props['aria-describedby']);
  }
  click(face());
  expect(select).toHaveBeenCalledTimes(1);
  view.update(<CardView card={{ ...card, upgraded: true }} onClick={select} selected disabled unaffordable />);
  expect(face().props).toMatchObject({ disabled: true, 'aria-pressed': true });
  expect(face().props.className.split(' ')).toEqual(expect.arrayContaining(['is-selected', 'is-disabled', 'is-upgraded']));
  expect(cost().props).toMatchObject({ className: 'acorn is-unaffordable',
    'aria-label': 'Costs 1 acorns, more than you have left' });
  expect(face().findByProps({ title: 'Attack' }).children).toEqual(['3']);
  expect(face().findByProps({ title: 'Health' }).children).toEqual(['3']);
});
