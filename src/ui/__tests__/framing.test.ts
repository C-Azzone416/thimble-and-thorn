import { expect, it } from 'vitest';
import { CARDS } from '../../game/cards';
import { ENEMIES } from '../../game/enemies';
import { artUrl, enemyArtUrl } from '../art';
import { frameOf, lookOf } from '../framing';

it('says which part of its picture every creature and enemy needs', () => {
  const drawn = [
    ...Object.values(CARDS).filter(c => c.kind === 'creature' && artUrl(c.art ?? c.id)).map(c => c.art ?? c.id),
    ...Object.keys(ENEMIES).filter(id => enemyArtUrl(id)),
  ];
  for (const id of drawn) {
    const [left, right] = frameOf(id);
    expect([left, right], id).not.toEqual([0, 100]);
    expect(left, id).toBeGreaterThanOrEqual(0);
    expect(right, id).toBeLessThanOrEqual(100);
    expect(right - left, id).toBeGreaterThan(25);
  }
});

it('aims every creature card at its face', () => {
  for (const card of Object.values(CARDS)) expect(lookOf(card.art ?? card.id) !== undefined, card.id).toBe(card.kind === 'creature');
});
