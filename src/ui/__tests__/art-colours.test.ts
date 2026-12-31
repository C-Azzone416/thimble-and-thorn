import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the drawings', () => {
  it('give every fill, line and shade a real colour: a bare number draws black', () => {
    const dir = new URL('../../art/', import.meta.url);
    const wrong = readdirSync(dir).filter(file => file.endsWith('.svg')).flatMap(file =>
      (readFileSync(new URL(file, dir), 'utf8').match(/\b(?:fill|stroke|stop-color)="-?[\d.]+"/g) ?? []).map(found => `${file}: ${found}`));
    expect(wrong).toEqual([]);
  });
});
