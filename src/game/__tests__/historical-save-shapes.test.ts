import { expect, it } from 'vitest';
import { CARDS } from '../cards';
import { createAlly } from '../fight';
import { chooseNode, loadRun, newRun, newWildwoodRun } from '../run';
import realWildwood from './wildwood-9953517-save.json';

// Constructed compatibility examples, NOT saves emitted by those builds.
// Shape provenance: issue #151, comment 8079965324 (all 27 historical builds).
const builds = ['8104a91', '81969e5', 'd943379', '51bf854', 'a28cd76', '8ba3250',
  'd1a99ee', '734625d', 'c856d70', '2bd696d', '50cafd8', '713e530', 'd548cc3',
  '18f0151', '7207a2e', '89d46c2', '760ab0c', 'f70d935', 'd19624e', '4b339c1',
  '69a4031', '9953517', 'ad1df5d', 'cabb170', 'f2b21d1', '5a2fce3', '3218800'];
for (const [i, build] of builds.entries()) it(`accepts the constructed ${build} shape with only established normalization`, () => {
  const save: any = chooseNode(newRun(42), 'c0r0');
  save.fight.allies = [createAlly('a1', save.deck[0], 'canopy', 0)];
  if (i === 0) delete save.fight.allies[0].slot;
  if (i < 12) delete save.acornPouch;
  if (i >= 3) save.fight.lastTurnEvents = [{ kind: 'turn', source: null, target: null, text: 'Turn 2', ...(i >= 4 ? { shown: 2 } : {}) }];
  if (i >= 6) {
    const hidden = createAlly('a2', { uid: 'k99', defId: 'delve', upgraded: false }, 'canopy', 0);
    save.fight.allies[0].burrowed = i === 6 ? hidden : { uid: hidden.uid, card: hidden.card };
  }
  if (i >= 15) {
    const wild = newWildwoodRun(42);
    save.area = wild.area; save.map = wild.map; save.path = []; save.screen = { type: 'map' };
    if (i >= 16) save.startArea = 'wildwood';
    if (i < 22) { save.map = structuredClone(realWildwood.map); }
    if (i >= 20) save.log = ['Burdock rests before the deep woods: +6 health'];
  }
  if (i === 26) save.saveRevision = 'historical-revision';
  const expected = structuredClone(save);
  delete expected.saveRevision; expected.acornPouch ??= false;
  expected.fight.allies[0].slot ??= 0;
  if (expected.fight.allies[0].burrowed) {
    const { uid, card } = expected.fight.allies[0].burrowed;
    expected.fight.allies[0].burrowed = { uid, card };
  }
  expect(loadRun(JSON.stringify(save))).toEqual(expected);
});
it('accepts the existing real 9953517 save unchanged', () => {
  expect(loadRun(JSON.stringify(realWildwood))).toEqual(realWildwood);
});
it('accepts old stock, pouch stock, nullable gear and won backdrops', () => {
  const save: any = chooseNode(newRun(42), 'c0r0');
  save.fight.status = 'won'; save.fight.foes = [];
  save.screen = { type: 'trader', nodeId: 'c2r0', removed: false,
    stock: [{ defId: 'delve', price: 3, sold: false }, { kind: 'pouch', price: 20, sold: false }] };
  const expected = structuredClone(save); expected.screen.stock[0].kind = 'card';
  expect(loadRun(JSON.stringify(save))).toEqual(expected);
  save.screen = { type: 'reward', nodeId: 'c0r0', choices: ['delve'], hazelnuts: 6 };
  expect(loadRun(JSON.stringify(save))).toEqual(save);
  save.screen = { type: 'transition' };
  expect(loadRun(JSON.stringify(save))).toEqual(save);
});
it('loads an old save holding the thistledown card and names it Sedge', () => {
  const save: any = chooseNode(newRun(42), 'c0r0');
  save.deck[0] = { uid: save.deck[0].uid, defId: 'thistledown', upgraded: false };
  const loaded = loadRun(JSON.stringify(save));
  expect(loaded?.deck[0].defId).toBe('thistledown');
  expect(CARDS[loaded!.deck[0].defId].name).toBe('Sedge');
});
it('loads an old save holding the dewfall card and names it Morning Dew', () => {
  const save: any = chooseNode(newRun(42), 'c0r0');
  save.deck[0] = { uid: save.deck[0].uid, defId: 'dewfall', upgraded: false };
  const loaded = loadRun(JSON.stringify(save));
  expect(loaded?.deck[0].defId).toBe('dewfall');
  expect(CARDS[loaded!.deck[0].defId].name).toBe('Morning Dew');
});
