import { describe, expect, it } from 'vitest';
import { CARDS } from '../cards';
import { ENCOUNTERS, ENEMIES } from '../enemies';
import { Rng } from '../rng';
import { generateMap, ordinaryTime } from '../mapgen';
import { AREAS, chooseNode, enterNextArea, fightAction, loadRun, newRun, newWildwoodRun, newHouseRun, pricesFor, removeCard, restHeal, restRemove, restUpgrade, savedByOlderVersion, takeCard, type RunState } from '../run';
import { RUN_VERSION } from '../save-validation';

const starts = [newRun, newWildwoodRun, newHouseRun];
function shop(run: RunState, time: 'day' | 'dawn' | 'dusk' | 'night' = 'day') {
  run.map = [{ id: 'c0r0', col: 0, kind: 'trader', time, next: ['c1r0'] }, { id: 'c1r0', col: 1, kind: 'boss', time: 'night', encounterId: 'cindersHearth', next: [] }];
  run.path = []; run.screen = { type: 'map' }; run.hazelnuts = 200;
  return chooseNode(run, 'c0r0');
}
describe('Step 1: approved economy and time rules', () => {
  it('Given a card offer, when skipped, then it pays two once and adds no card', () => {
    for (const type of ['reward','lostFound'] as const) {
      const run = newRun(1);
      run.screen = { type, nodeId: 'c0r0', choices: ['wick'], hazelnuts: 10 };
      const end = takeCard(run, null);
      expect(end.hazelnuts).toBe(2); expect(end.deck).toEqual(run.deck);
      expect(() => takeCard(end, null)).toThrow();
    }
  });
  it('Given any act, when paying repeatedly, then removal rises across the run and caps at 24', () => {
    for (const start of starts) {
      let run = start(1);
      for (const price of [8,12,16,20,24,24]) {
        // replenish this test deck so its size guard does not hide the price cap
        run.deck.push({ uid: `extra${price}-${run.deck.length}`, defId: 'wick', upgraded: false });
        run = shop(run);
        expect(pricesFor(run).remove).toBe(price);
        expect(() => removeCard(run, 'missing')).toThrow();
        const before = run.hazelnuts;
        run = removeCard(run, run.deck[0].uid);
        expect(run.hazelnuts).toBe(before - price);
        expect(() => removeCard(run, run.deck[0].uid)).toThrow();
      }
    }
  });
  it('Given a rest, when using any choice, then exactly one choice is used and free removal leaves trader price alone', () => {
    const run = newRun(2); run.screen = { type: 'rest', nodeId: 'c0r0' }; run.burdock.health = 10;
    expect(restHeal(run).burdock.health).toBe(18);
    expect(restUpgrade(run, run.deck[0].uid).deck[0].upgraded).toBe(true);
    const thin = restRemove(run, run.deck[0].uid);
    expect(thin.deck.length).toBe(9); expect(thin.paidRemovals).toBe(0);
    expect(pricesFor(shop(thin)).remove).toBe(8);
    expect(() => restRemove(thin, thin.deck[0].uid)).toThrow();
    expect(() => restRemove(run, 'missing')).toThrow();
    const tiny = {...run, deck:run.deck.slice(0,5)};
    expect(() => restRemove(tiny,tiny.deck[0].uid)).toThrow('too small');
    expect(() => removeCard(shop(tiny),tiny.deck[0].uid)).toThrow('too small');
  });
  it('Given day shops in all acts, when stock appears, then ordinary buying prices match the approved numbers', () => {
    for (const [i,start] of starts.entries()) {
      const run = shop(start(1));
      expect(pricesFor(run)).toMatchObject(i ? {common:20,gear:24,uncommon:28,remove:8} : {common:10,gear:12,uncommon:16,remove:8});
    }
  });
  it('Given the shop time, when entering, then dawn removal/dusk bargain/night premium are saved correctly', () => {
    for (let seed = 1; seed <= 20; seed++) for (const start of starts) {
      const day = shop(start(seed)); const dawn = shop(start(seed), 'dawn');
      expect(pricesFor(dawn).remove).toBe(4);
      expect(removeCard(dawn, dawn.deck[0].uid).paidRemovals).toBe(1);
      const dusk = shop(start(seed), 'dusk'), night = shop(start(seed), 'night');
      for (const run of [dusk,night]) {
        if (run.screen.type !== 'trader') throw Error('shop');
        expect(loadRun(JSON.stringify(run))).toEqual(run);
        for (const item of run.screen.stock) {
          const p = pricesFor(run);
          const base = item.kind === 'pouch' ? p.pouch : item.defId === 'hedgeMend' ? p.mend : CARDS[item.defId].kind === 'gear' ? p.gear : CARDS[item.defId].rarity === 'uncommon' ? p.uncommon : p.common;
          expect(item.price).toBe(Math.ceil(base * (item.bargain ? .75 : item.premium ? 1.25 : 1)));
        }
        const discounted = run.screen.stock.filter(s => s.bargain);
        if (run === dusk) expect(discounted).toHaveLength(1);
        if (run === night) {
          const cards = run.screen.stock.filter(s => s.kind === 'card');
          expect(cards.some(s => s.kind === 'card' && CARDS[s.defId].rarity === 'uncommon')).toBe(true);
          expect(cards.some(s => s.kind === 'card' && CARDS[s.defId].kind === 'gear')).toBe(true);
          expect(cards.filter(s => s.premium)).toHaveLength(2);
        }
      }
      expect(day.paidRemovals).toBe(0);
    }
  });
  it('Given matching and off-time creatures, when shops offer them, then a matching lean retains an off-time choice', () => {
    for (const start of starts) for (const time of ['dawn','dusk','night'] as const) {
      const run = shop(start(5), time);
      if (run.screen.type !== 'trader') throw Error('shop');
      const creatures = run.screen.stock.flatMap(s => s.kind === 'card' && CARDS[s.defId].kind === 'creature' ? [CARDS[s.defId]] : []);
      expect(creatures.some(c => c.wake?.time !== time)).toBe(true);
      // Existing Tansy/Sloe may return to a matching shop; wake itself is unchanged.
      expect(creatures.some(c => c.wake?.time === time)).toBe(true);
    }
  });
  it('Given hurt Burdock, when ordinary fight ends and areas change, then healing is zero, three, then four', () => {
    const run = chooseNode(newRun(1), 'c0r0'); run.burdock.health = 10; run.fight!.burdock.health = 10;
    run.fight!.foes = [{...run.fight!.foes[0], health:1}];
    run.fight!.hand = [{uid:'test',defId:'thrownAcorn',upgraded:false}];
    const end = fightAction(run,{type:'play',handIndex:0,target:{foeUid:run.fight!.foes[0].uid}});
    expect(end.burdock.health).toBe(10);
    end.paidRemovals = 2;
    end.screen = {type:'transition'};
    const wild = enterNextArea(end); expect(wild.burdock.health).toBe(13);
    expect(pricesFor(wild).remove).toBe(16);
    wild.screen = {type:'transition'};
    expect(enterNextArea(wild).burdock.health).toBe(17);
    expect(AREAS.wildwood.entry.heal).toBe(3); expect(AREAS.house.entry.heal).toBe(4);
  });
  it('Given generated maps, when inspecting every route, then a rest is reachable and bosses/forks show their times', () => {
    for (const area of ['hedge','wildwood','house'] as const) for (let seed = 1; seed <= 80; seed++) {
      const map = generateMap(area,new Rng(seed));
      expect(map.find(n => n.kind === 'boss')!.time).toBe({hedge:'day',wildwood:'dusk',house:'night'}[area]);
      for (const node of map) {
        const times = node.next!.map(id => map.find(n => n.id === id)!.time);
        expect(new Set(times).size).toBe(times.length);
      }
      const walk = (id: string, rested: boolean): void => {
        const n = map.find(n => n.id === id)!;
        if (n.kind === 'boss') { expect(rested).toBe(true); return; }
        for (const next of n.next!) walk(next, rested || (n.kind === 'rest' && n.col >= 2));
      };
      walk(map[0].id,false);
    }
  });
  it('Given staged fights, when inspecting pressure, then the Hedge opener is unchanged and late Wildwood fights use the late pool', () => {
    expect(ENCOUNTERS.creep.enemies).toEqual([{defId:'bindweed',layer:'undergrowth'},{defId:'bindweed',layer:'roots'}]);
    expect(ENEMIES.bindweed).toMatchObject({attack:2,health:6});
    expect(ENCOUNTERS.weaselRun.enemies).toHaveLength(4);
    expect(ENCOUNTERS.mothWardrobe.enemies).toHaveLength(4);
    for (let seed = 1; seed <= 40; seed++) for (const n of generateMap('wildwood',new Rng(seed))) {
      if (n.kind !== 'fight' || !n.col || n.encounterId === 'sunkenHollow') continue;
      expect(n.col <= 2 ? ['sporeRing','weaselRun'] : ['beetleWall']).toContain(n.encounterId);
    }
  });
  it('Given ordinary time weights, when drawing, then the unconstrained mix is 50/20/20/10', () => {
    const rng = new Rng(97531), counts = {day:0,dawn:0,dusk:0,night:0};
    for (let i = 0; i < 10000; i++) counts[ordinaryTime(rng)]++;
    for (const [key,share] of Object.entries({day:.5,dawn:.2,dusk:.2,night:.1})) expect(counts[key as keyof typeof counts]/10000).toBeCloseTo(share,1);
  });
  it('Given a new checkpoint, when resumed, then counters and fight state survive; older versions restart', () => {
    let run = shop(newRun(11)); run = removeCard(run,run.deck[0].uid);
    expect(loadRun(JSON.stringify(run))).toEqual(run);
    expect(loadRun(JSON.stringify({...run,paidRemovals:-1}))).toBeNull();
    const old = {...run,version:RUN_VERSION-1};
    expect(savedByOlderVersion(JSON.stringify(old))).toBe(true); expect(loadRun(JSON.stringify(old))).toBeNull();
    const fight = chooseNode(newRun(2),'c0r0');
    expect(loadRun(JSON.stringify(fight))).toEqual(fight);
  });
});
