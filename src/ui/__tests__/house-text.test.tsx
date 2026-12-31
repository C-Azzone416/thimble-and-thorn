import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EndScreen } from '../../App';
import { ENEMIES, enemyDef } from '../../game/enemies';
import { createAlly, endTurn, startFight } from '../../game/fight';
import { TRAIT_NAMES } from '../../game/keywords';
import { newHouseRun } from '../../game/run';
import type { FightState, Foe, Layer } from '../../game/types';
import { FightScreen } from '../FightScreen';
import { forecastTurn } from '../forecast';

vi.mock('react-dom', () => ({ createPortal: (node: unknown) => node }));
beforeEach(() => {
  vi.stubGlobal('document', { body: {}, activeElement: null, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720, addEventListener() {}, removeEventListener() {} });
});
afterEach(() => vi.unstubAllGlobals());

const foe = (defId: string, layer: Layer, slot = 0): Foe => ({ uid: defId, defId, layer, slot, attack: enemyDef(defId).attack, health: 50, maxHealth: 50, snared: false });
const ally = (defId: string, slot: number, layer: Layer = 'undergrowth') => createAlly(defId, { uid: `${defId}-card`, defId, upgraded: false }, layer, slot);
function board(foes: Foe[], allies = [ally('moss', 0), ally('fennick', 1)]): FightState {
  return { ...startFight({ deck: [], encounterId: 'brokenWindow', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 }), foes, allies };
}
function open(fight: FightState): ReactTestRenderer {
  let view!: ReactTestRenderer;
  act(() => { view = create(<FightScreen fight={fight} locked={false} onAction={() => {}} />, { createNodeMock: () => null }); });
  return view;
}
const words = (node: unknown): string => typeof node === 'string' ? node : Array.isArray(node) ? node.map(words).join('') : node ? words((node as { children: unknown }).children) : '';
const info = (view: ReactTestRenderer) => words(view.root.findAll(n => n.type === 'div' && String(n.props.className).startsWith('info-line')).map(n => n.children.map(function text(c): string { return typeof c === 'string' ? c : c.children.map(text).join(''); })));
const select = (view: ReactTestRenderer, uid: string) => act(() => view.root.find(n => n.type === 'button' && n.props['data-uid'] === uid).props.onClick({ stopPropagation() {}, preventDefault() {}, currentTarget: {} }));

it('names every enemy rule in the pop-up the way the rest of the game does', () => {
  const anchor = { getBoundingClientRect: () => ({ top: 100, left: 100, right: 200, bottom: 180 }), contains: () => false };
  for (const enemy of Object.values(ENEMIES)) {
    const view = open(board([foe(enemy.id, 'undergrowth')]));
    act(() => view.root.find(n => n.type === 'button' && String(n.props['aria-label']).startsWith(`Inspect ${enemy.name},`)).props.onClick({ preventDefault() {}, stopPropagation() {}, currentTarget: { parentElement: anchor } }));
    const labels = view.root.findByProps({ className: 'inspect-details' }).findAllByType('b').map(b => b.children.join(''));
    for (const trait of enemy.traits) {
      expect(labels).toContain(`${TRAIT_NAMES[trait]}:`);
      expect(labels).not.toContain(`${trait}:`);
    }
    act(() => view.unmount());
  }
});

it('says in the help line that moths strike the back, but only when a moth is there', () => {
  const plain = open(board([foe('silverfish', 'undergrowth')])), moth = open(board([foe('silverfish', 'undergrowth'), foe('clothesMoth', 'canopy')]));
  expect(info(plain)).toContain('enemies strike whoever stands at the front of their row.');
  expect(info(moth)).toContain('enemies strike the front of their row, but moths strike the back.');
  expect(info(moth)).not.toContain('whoever stands at the front');
});

it('says who enemies strike while a creature is being placed, moths included', () => {
  const placing = (foes: Foe[]) => {
    const view = open({ ...board(foes, []), hand: [{ uid: 'hob-card', defId: 'hob', upgraded: false }], acorns: 3 });
    act(() => view.root.find(n => n.type === 'button' && String(n.props.className).split(' ').includes('card')).props.onClick({ stopPropagation() {}, preventDefault() {}, currentTarget: {} }));
    return info(view);
  };
  expect(placing([foe('silverfish', 'undergrowth')])).toContain('Enemies strike whoever stands at the front of their row.');
  const moth = placing([foe('silverfish', 'canopy'), foe('clothesMoth', 'undergrowth')]);
  expect(moth).toContain('Choose a spot for Hob.');
  expect(moth).toContain('Enemies strike the front of their row, but moths strike the back.');
});

it('tells a selected creature in a moth row who takes the hits', () => {
  const say = (fight: FightState, uid: string) => { const view = open(fight); select(view, uid); return info(view); };
  const moth = board([foe('clothesMoth', 'undergrowth')]);
  // What the rules do: the moth strikes the back creature.
  expect(endTurn(moth).lastTurnEvents!.filter(e => e.source === 'clothesMoth' && e.kind === 'strike').map(e => e.target)).toEqual(['fennick']);
  expect(say(moth, 'moss')).toContain('taking the hits for this row, except from moths.');
  expect(say(moth, 'fennick')).toContain('where moths strike.');
  // Alone it takes everything, and a moth in another row changes nothing.
  expect(say(board([foe('clothesMoth', 'undergrowth')], [ally('moss', 0)]), 'moss')).toContain('taking the hits for this row.');
  const away = board([foe('clothesMoth', 'canopy')]);
  expect(say(away, 'moss')).toContain('taking the hits for this row.');
  expect(say(away, 'fennick')).not.toContain('moths');
});

it('counts down to a toll in plain words, and gives a toll its own defeat hint', () => {
  const toll = (enemyTurns: number) => forecastTurn({ ...board([foe('deathwatch', 'undergrowth')], []), enemyTurns }).intents.get('deathwatch')!.text;
  expect([toll(0), toll(1)]).toEqual(['Tolls in 3 turns', 'Tolls in 2 turns']);
  const dying = { ...board([foe('silverfish', 'canopy'), foe('deathwatch', 'undergrowth')], []), enemyTurns: 2 };
  dying.burdock.health = 1;
  expect(forecastTurn(dying).intents.get('deathwatch')!.text).toBe('Tolls in 1 turn');

  const end = (fight: FightState) => renderToString(<EndScreen won={false} run={{ ...newHouseRun(1), fight: endTurn(fight) }} onAgain={() => {}} onMenu={() => {}} onViewDeck={() => {}} />);
  const tolled = { ...board([foe('deathwatch', 'undergrowth')], []), enemyTurns: 2 };
  tolled.burdock.health = 1;
  expect(end(tolled)).toContain('Hint: nothing blocks a toll. Drive off Deathwatch before it tolls.');
  expect(end(tolled)).not.toContain('place sturdy creatures in front');
  expect(end(dying)).toContain('place sturdy creatures in front');
});

it('shows whether a pot spider can be hurt right now, on its card and to a screen reader', () => {
  const spider = (fight: FightState) => open(fight).root.find(n => n.type === 'button' && n.props['data-uid'] === 'potSpider');
  const look = (fight: FightState) => { const token = spider(fight); return [token.props['aria-label'].match(/Traits: (.+)$/)[1], words(token.findAll(n => n.props['data-kw'] === '').map(n => n.props.children))]; };
  expect(look(board([foe('potSpider', 'canopy')]))).toEqual(['Hidden', expect.stringContaining('Hidden')]);
  expect(look(board([foe('potSpider', 'undergrowth')]))).toEqual(['Lurk', expect.stringContaining('Lurk')]);
});
