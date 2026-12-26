import { expect, it } from 'vitest';
import { bestPlacement } from '../inspect-placement';

const box = (left: number, top: number, width = 10, height = 10) =>
  ({ left, top, right: left + width, bottom: top + height });

it('breaks equal scores in row order and never covers the anchor just to be closer', () => {
  // The four adjacent positions tie. The one above is first in row order.
  expect(bestPlacement(10, 10, 50, 50, 8, [], [], box(20, 20))).toEqual({ left: 20, top: 8 });
  expect(bestPlacement(10, 10, 50, 26, 8, [], [], box(20, 8))).toEqual({ left: 8, top: 8 });
});

it('weighs the area actually covered on units, controls and the inspected card', () => {
  // The only possible left edges are 8 and 20. A 100px² unit costs the same
  // as 5px² of controls. The closer right position wins only up to the tie.
  for (const [width, left] of [[0.49, 20], [0.5, 20], [0.51, 8]]) {
    expect(bestPlacement(10, 10, 38, 26, 8, [box(8, 8)], [box(20, 8, width)], box(32, 8)))
      .toEqual({ left, top: 8 });
  }
  // The anchor on the right outweighs four times as much control area on the left.
  expect(bestPlacement(10, 10, 38, 26, 8, [], [box(8, 8, 4)], box(29, 8, 1)))
    .toEqual({ left: 8, top: 8 });
});

it('tries the exact bottom-right corner and keeps the inset when the panel is oversized', () => {
  const anchor = box(70, 60);
  expect(bestPlacement(10, 10, 51.5, 45.25, 8, [], [], anchor)).toEqual({ left: 33.5, top: 27.25 });
  expect(bestPlacement(200, 300, 100, 120, 8, [], [], anchor)).toEqual({ left: 8, top: 8 });
});
