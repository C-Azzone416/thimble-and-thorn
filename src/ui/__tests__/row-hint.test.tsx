import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cardDef } from '../../game/cards';
import { chooseNode, newRun } from '../../game/run';
import { FightScreen } from '../FightScreen';

const fight = () => chooseNode(newRun(21), 'c0r0').fight!;
const html = (state: ReturnType<typeof fight>, firstFight: boolean, locked = false) =>
  renderToString(<FightScreen fight={state} firstFight={firstFight} locked={locked} onAction={() => {}} />).replaceAll('<!-- -->', '');

describe('first-fight row hint', () => {
  it('names the rows that hold enemies', () => {
    expect(html(fight(), true)).toContain('Enemies are in the understory and forest floor rows.');
  });
  it('follows the enemies that are left', () => {
    const state = fight();
    state.foes = state.foes.filter(f => f.layer === 'floor');
    expect(html(state, true)).toContain('Enemies are in the forest floor row.');
  });
  it('is absent after the first fight and hidden while the turn plays out', () => {
    expect(html(fight(), false)).not.toContain('Enemies are in the');
    // Kept in the page but visually hidden, so it is not announced again when the turn returns.
    expect(html(fight(), true, true)).toContain('class="row-hint is-quiet"');
    expect(html(fight(), true)).toContain('class="row-hint"');
  });
});

it('says Morning Dew heals the row in a dawn fight', () => {
  expect(cardDef('dewfall').text).toBe('Heal a creature 3. In a dawn fight, heal every creature in its row.');
});
