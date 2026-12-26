type Rect = Pick<DOMRectReadOnly, 'left' | 'top' | 'right' | 'bottom'>;

/** Prefer less overlap with the inspected unit, controls and other units, then a shorter distance. */
export function bestPlacement(width: number, height: number, vw: number, vh: number, gap: number,
  units: Rect[], chrome: Rect[], anchor: Rect): { left: number; top: number } {
  const ax = (anchor.left + anchor.right) / 2, ay = (anchor.top + anchor.bottom) / 2;
  const maxLeft = Math.max(gap, vw - width - gap), maxTop = Math.max(gap, vh - height - gap);
  const step = 12;
  const obstacles = [
    ...units.map(rect => ({ rect, weight: 1 })),
    ...chrome.map(rect => ({ rect, weight: 20 })),
    { rect: anchor, weight: 100 },
  ];
  let best = { left: gap, top: gap, score: Infinity };
  const considerRow = (top: number, start: number) => {
    // Every placement on this row has the same vertical overlap.
    const row = [];
    for (const { rect, weight } of obstacles) {
      const dy = Math.min(top + height, rect.bottom) - Math.max(top, rect.top);
      if (dy > 0) row.push({ left: rect.left, right: rect.right, dy, weight });
    }
    for (let left = start; left <= maxLeft; left += step) {
      let overlap = 0;
      for (const item of row) {
        const dx = Math.min(left + width, item.right) - Math.max(left, item.left);
        if (dx > 0) overlap += dx * item.dy * item.weight;
      }
      // Distance is nonnegative and ties keep the first spot in scan order.
      if (overlap * 1000 >= best.score) continue;
      const score = overlap * 1000 + Math.hypot(left + width / 2 - ax, top + height / 2 - ay);
      if (score < best.score) best = { left, top, score };
    }
  };
  for (let top = gap; top <= maxTop; top += step) considerRow(top, gap);
  considerRow(maxTop, maxLeft); // Always try the far corner even when it falls between steps.
  return { left: best.left, top: best.top };
}
