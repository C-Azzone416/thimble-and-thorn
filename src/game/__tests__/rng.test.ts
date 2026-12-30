import { describe, expect, it, vi } from 'vitest';
import { randomSeed, Rng, seedFromText } from '../rng';

describe('seeded rng', () => {
  it('replays seed 42 from the start and from a signed save checkpoint', () => {
    const rng = new Rng(42);
    // Compare the exact 32-bit draws so a change to both sides of a replay
    // cannot silently change existing seeds.
    const draw = (source: Rng) => source.next() * 2 ** 32;
    expect([draw(rng), draw(rng)]).toEqual([2581720956, 1925393290]);
    expect(rng.state).toBe(-631835628);
    const resumed = new Rng(rng.state);
    expect([draw(rng), draw(resumed)]).toEqual([3661312704, 3661312704]);
  });

  it('shuffles the same way from the same seed and keeps every item', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const first = new Rng(7).shuffle(items);
    expect(new Rng(7).shuffle(items)).toEqual(first);
    expect([...first].sort((x, y) => x - y)).toEqual(items);
    expect(new Rng(8).shuffle(items)).not.toEqual(first);
  });

  it('preserves the deck and consumes exactly one draw per shuffle swap', () => {
    const rng = new Rng(7);
    const deck = Object.freeze(['A', 'B', 'C', 'D', 'E']);
    expect(rng.shuffle(deck)).toEqual(['D', 'B', 'C', 'E', 'A']);
    expect(rng.state).toBe(-1263671333);
    expect(new Rng(7).sample(deck, 2)).toEqual(['D', 'B']);
    expect(new Rng(7).sample(deck, 8)).toEqual(['D', 'B', 'C', 'E', 'A']);
  });

  it('declines an empty pick without consuming the next draw', () => {
    const rng = new Rng(42);
    expect(() => rng.pick([])).toThrow('pick from empty list');
    expect(rng.state).toBe(42);
    expect(rng.pick(['A', 'B', 'C', 'D'])).toBe('C');
  });

  it.each([
    ['123', 123], ['  0042 ', 42], ['4294967295', 4294967295], ['4294967296', 0],
    [' badger ', 389592510], ['badger-42', 1451696591], ['42badger', 2936651872],
  ])('keeps the replay seed for "%s"', (input, seed) => {
    expect(seedFromText(input)).toBe(seed);
  });

  it('generates whole seeds from zero through 999999999', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(1 - Number.EPSILON);
    try {
      expect([randomSeed(), randomSeed()]).toEqual([0, 999999999]);
    } finally {
      random.mockRestore();
    }
  });
});
