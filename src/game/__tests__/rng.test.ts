import { describe, expect, it } from 'vitest';
import { Rng, seedFromText } from '../rng';

describe('seeded rng', () => {
  it('repeats exactly from the same seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it('shuffles the same way from the same seed and keeps every item', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const first = new Rng(7).shuffle(items);
    expect(new Rng(7).shuffle(items)).toEqual(first);
    expect([...first].sort((x, y) => x - y)).toEqual(items);
    expect(new Rng(8).shuffle(items)).not.toEqual(first);
  });

  it('turns typed seeds into stable numbers', () => {
    expect(seedFromText('badger')).toBe(seedFromText('badger'));
    expect(seedFromText('123')).toBe(123);
  });
});
