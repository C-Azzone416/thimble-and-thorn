import { describe, expect, it } from 'vitest';
import { botRun } from '../../game/bot';
import { endTurn, playCard, startFight, type Target } from '../../game/fight';
import { chooseNode, fightAction, newRun } from '../../game/run';
import type { FightState } from '../../game/types';
import { forecastTurn } from '../forecast';

function play(fight: FightState, id: string, target: Target) {
  return playCard(fight, fight.hand.findIndex(card => card.defId === id), target);
}

function barn(health = 24, blocker = 'tansy') {
  const fight = startFight({
    seed: 1, encounterId: 'barnRats', time: 'day', burdockHealth: health, burdockMax: 24, maxAcorns: 4,
    deck: [blocker, 'thimbleHelm', 'delve'].map(defId => ({ uid: defId, defId, upgraded: false })),
  });
  return play(fight, blocker, { layer: 'undergrowth', slot: 0 });
}

function morelTurn(count: number, stalk = false) {
  let fight = startFight({
    seed: 1, encounterId: 'morelsRing', time: 'day', burdockHealth: 24, burdockMax: 24,
    deck: ['tansy', 'fennick'].map(defId => ({ uid: defId, defId, upgraded: false })),
  });
  fight.foes = fight.foes.filter(foe => foe.defId === 'motherMorel' || (stalk && foe.defId === 'stalk'));
  fight.turn = 3;
  fight.enemyTurns = 2;
  if (count >= 1) fight = play(fight, 'tansy', { layer: 'undergrowth' });
  if (count >= 2) fight = play(fight, 'fennick', { layer: 'roots' });
  return fight;
}

describe('End turn forecast', () => {
  it('seed 4 excludes a Bindweed that Sloe will drive off before it attacks', () => {
    const run = chooseNode(newRun(4), 'c0r0');
    const placed = play(run.fight!, 'sloe', { layer: 'canopy', slot: 0 });
    const foeUid = placed.foes.find(foe => foe.layer === 'undergrowth')!.uid;
    run.fight = play(placed, 'thrownAcorn', { foeUid });
    const saved = structuredClone(run);
    const result = forecastTurn(run.fight);
    expect(run).toEqual(saved);
    expect(result.damage).toBe(2);
    expect(result.intents.get(foeUid)?.text).toBe('Beaten before it attacks');
    expect(fightAction(run, { type: 'endTurn' }).fight!.burdock.health).toBe(run.burdock.health - result.damage);

    // Leave only the wounded Bindweed and confirm an ordinary victory does not heal.
    run.fight.foes = run.fight.foes.filter(foe => foe.uid === foeUid);
    run.burdock.health = run.fight.burdock.health = 20;
    const win = fightAction(run, { type: 'endTurn' });
    expect(win.burdock.health).toBe(20);
    expect(win.fight!.burdock.health).toBe(20);
    expect(forecastTurn(run.fight).damage).toBe(0);
  });

  it('does not claim a beaten Stalk, which never strikes, would have attacked', () => {
    let fight = morelTurn(0, true);
    const stalk = fight.foes.find(foe => foe.defId === 'stalk')!;
    stalk.health = 1;
    fight = play(fight, 'fennick', { layer: stalk.layer }); // Tansy's Volley would pass over the Stalk.
    expect(forecastTurn(fight).intents.get(stalk.uid)?.text).toBe('Beaten first');
  });

  it('retargets after a knockout and caps the loss at remaining HP', () => {
    const fight = barn();
    const result = forecastTurn(fight);
    expect(result.damage).toBe(6);
    expect(result.intents.get(fight.foes[1].uid)?.text).toBe('Strikes Burdock · 3');
    expect(forecastTurn(barn(5))).toMatchObject({ damage: 5, lethal: true });
    expect(endTurn(barn(5)).status).toBe('lost');
  });

  it('spends guard once, then strikes the unguarded blocker', () => {
    const base = barn();
    const fight = play(base, 'thimbleHelm', { allyUid: base.allies[0].uid });
    const { damage, intents } = forecastTurn(fight);
    expect(intents.get(fight.foes[0].uid)?.text).toBe('Guard: Tansy · 0');
    expect(intents.get(fight.foes[1].uid)?.text).toBe('Strikes Tansy · 3');
    expect(intents.get(fight.foes[1].uid)?.targetsBurdock).toBe(false);
    expect(damage).toBe(3);
    expect(fight.allies[0].guard).toBe(1);
    expect(endTurn(fight).allies[0]).toMatchObject({ guard: 0, health: 2 });
  });

  it('distinguishes a snared enemy from one whose turn never comes', () => {
    const fight = barn(1);
    fight.foes[0].snared = true;
    const [snared, attacker, late] = fight.foes;
    const { intents } = forecastTurn(fight);
    expect(intents.get(snared.uid)).toEqual({ text: 'Snared', detail: 'Snared', targetsBurdock: false });
    expect(intents.get(attacker.uid)?.text).toBe('Strikes Tansy · 3');
    expect(intents.get(late.uid)?.text).toBe('Strikes Burdock · 3');
    fight.foes[0].snared = false;
    expect(forecastTurn(fight).intents.get(late.uid)).toEqual({
      text: 'Fight ends first', detail: 'Fight ends first', targetsBurdock: false,
    });
  });

  it('names the newly emerged blocker even when absent from the original row', () => {
    const base = barn(24, 'fennick');
    const fight = play(base, 'delve', { allyUid: base.allies[0].uid });
    const { damage, intents } = forecastTurn(fight);
    expect(intents.get(fight.foes[1].uid)?.text).toBe('Strikes Delve · 3');
    expect(damage).toBe(3);
  });

  it.each([0, 1, 2])('keeps Morel’s regrowth alongside %i spore targets', count => {
    const fight = morelTurn(count);
    const intent = forecastTurn(fight).intents.get(fight.foes[0].uid)!;
    expect(intent.text).toBe(count ? `Regrows · Spores ×${count}` : 'Regrows');
    expect(intent.detail).toContain('Mother Morel grows a Stalk.');
    expect(intent.detail.match(/spores hit/g) ?? []).toHaveLength(count);
    if (count >= 1) expect(intent.detail).toContain('spores hit Tansy for 1');
    if (count >= 2) expect(intent.detail).toContain('spores hit Fennick for 1');
  });

  it('keeps the countdown but does not claim a blocked Stalk will regrow', () => {
    const fight = startFight({
      seed: 1, encounterId: 'morelsRing', time: 'day', burdockHealth: 24, burdockMax: 24, deck: [],
    });
    const morel = fight.foes.find(foe => foe.defId === 'motherMorel')!;
    fight.enemyTurns = 1;
    expect(forecastTurn(fight).intents.get(morel.uid)?.text).toBe('Never strikes · Regrows in 2');
    fight.enemyTurns = 2;
    expect(forecastTurn(fight).intents.get(morel.uid)?.text).toBe('Never strikes');
  });

  it('describes multiple spore hits when a living Stalk prevents regrowth', () => {
    const fight = morelTurn(2, true);
    const morel = fight.foes.find(foe => foe.defId === 'motherMorel')!;
    expect(forecastTurn(fight).intents.get(morel.uid)).toEqual({
      text: 'Spores ×2',
      detail: "Mother Morel's spores hit Tansy for 1. Mother Morel's spores hit Fennick for 1.",
      targetsBurdock: false,
    });
  });

  it.each([19, 57, 58])('seed %i forecasts every turn through defeat', seed => {
    let turns = 0;
    const run = botRun(newRun(seed), 2000, (before, after) => {
      turns++;
      const snapshot = structuredClone(before);
      const { damage, lethal } = forecastTurn(before);
      expect(before).toEqual(snapshot);
      expect(before.burdock.health - damage).toBe(after.burdock.health);
      expect(lethal).toBe(after.status === 'lost');
    }, undefined, undefined, 'both', { route: 'first', pouch: 'take' });
    expect(turns).toBeGreaterThan(0);
    expect(run.screen.type).toBe('defeat');
  });

  it.each([1, 2, 4])('forecasts every turn through lethal Puffcap spores from %i health', hp => {
    let fight = startFight({ seed: 1, encounterId: 'sporeRing', time: 'day', burdockHealth: hp, burdockMax: 24, deck: [] });
    fight.foes = fight.foes.filter(foe => foe.defId === 'puffcap');
    const puffcap = fight.foes[0];
    for (let turn = 0; turn < hp; turn++) {
      const before = structuredClone(fight);
      const { damage, lethal, intents } = forecastTurn(fight);
      expect(fight).toEqual(before);
      expect(damage).toBe(1);
      expect(lethal).toBe(turn === hp - 1);
      expect(intents.get(puffcap.uid)).toMatchObject({ targetsBurdock: true, text: 'Spores: Burdock · 1' });
      fight = endTurn(fight);
      expect(before.burdock.health - damage).toBe(fight.burdock.health);
      expect(lethal).toBe(fight.status === 'lost');
    }
    expect(fight.lastTurnEvents?.at(-1)).toMatchObject({ kind: 'fall', source: puffcap.uid });
  });
});
