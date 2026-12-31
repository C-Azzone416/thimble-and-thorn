import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allyKeywords, createAlly } from '../../game/fight';
import { KEYWORD_NAMES } from '../../game/keywords';
import { fitCount, KeywordRow, MiniCard, outerWidth, splitKeywords, type KeywordChip } from '../MiniCard';

const base = { def: { name: 'Tansy', species: 'Wren' }, artUrl: null, attack: 1, hp: 2 };
const chips = (view: ReactTestRenderer) => view.root.findAll(n => typeof n.props.className === 'string' && n.props.className.split(' ').includes('kw'));
const visible = (view: ReactTestRenderer) => chips(view).filter(n => !n.props.className.includes('is-folded')).map(n => n.children.join(''));
const more = (view: ReactTestRenderer) => view.root.findAll(n => n.props.className === 'tok-more');

const rect = (width: number) => ({ getBoundingClientRect: () => ({ width }) });
afterEach(() => { vi.unstubAllGlobals(); });

/**
 * Lays the row out like a browser would: each name is 8px per character (plus a 10px "·"
 * separator after the first), the "+N" is 16px wide with a 6px left margin.
 */
function rendered(keywords: KeywordChip[], rowWidth: number, moreMargin = 6) {
  vi.stubGlobal('getComputedStyle', () => ({ width: '16px', marginLeft: `${moreMargin}px`, marginRight: '0px', getPropertyValue: () => '' }));
  let view!: ReactTestRenderer;
  const widths = keywords.map((k, i) => k.label.length * 8 + (i ? 10 : 0));
  act(() => {
    view = create(<KeywordRow keywords={keywords} />, {
      createNodeMock: () => ({
        ...rect(rowWidth),
        querySelectorAll: () => widths.map(rect),
        querySelector: () => rect(16),
      }),
    });
  });
  return view;
}

describe('fitCount', () => {
  it('keeps every name when they all fit', () => {
    expect(fitCount([40, 50], 90, 0, 16)).toBe(2);
    expect(fitCount([], 0, 0, 16)).toBe(0);
  });
  it('drops trailing names to make room for the count', () => {
    expect(fitCount([40, 50, 60], 120, 0, 16)).toBe(2);
    expect(fitCount([40, 50, 60], 100, 0, 16)).toBe(1);
    expect(fitCount([40, 50, 60], 100, 4, 16)).toBe(1);
  });
  it('counts the "+N" margin, so the count is never clipped at the boundary', () => {
    // Names 40 + 50, count 16 wide with a 6px margin = 112 > 108: only one name may stay.
    // Ignoring the margin (16 alone: 106 <= 108) would keep two and clip the count by 4px.
    expect(fitCount([40, 50, 60], 108, 0, 16)).toBe(2);
    expect(fitCount([40, 50, 60], 108, 0, 16 + 6)).toBe(1);
  });
  it('shows only the count when not even the first name fits beside it', () => {
    expect(fitCount([80, 50], 60, 0, 16)).toBe(0);
  });
});

describe('outerWidth', () => {
  it('adds margins scaled by zoom to the rendered width', () => {
    vi.stubGlobal('getComputedStyle', () => ({ width: '10px', marginLeft: '4px', marginRight: '1px' }));
    expect(outerWidth(rect(12) as unknown as HTMLElement)).toBeCloseTo(12 + 5 * 1.2);
  });
});

describe('splitKeywords', () => {
  it('splits shown and folded names', () => {
    expect(splitKeywords(['a', 'b', 'c'], 1)).toEqual({ shown: ['a'], hidden: ['b', 'c'] });
    expect(splitKeywords(['a', 'b'], 5)).toEqual({ shown: ['a', 'b'], hidden: [] });
    expect(splitKeywords(['a'], -1)).toEqual({ shown: [], hidden: ['a'] });
  });
});

describe('keyword row', () => {
  it('refits after fonts load even when the row never resizes, and stops on unmount', () => {
    const fonts = new EventTarget();
    const measure = vi.fn(() => [rect(60), rect(60)]);
    const row = { ...rect(100), ownerDocument: { fonts }, querySelectorAll: measure, querySelector: () => null };
    let view!: ReactTestRenderer;
    act(() => {
      view = create(<KeywordRow keywords={[{ label: 'Scurry' }, { label: 'Volley' }]} />, {
        createNodeMock: () => row,
      });
    });
    expect(visible(view)).toEqual(['Scurry']);
    measure.mockReturnValue([rect(40), rect(50)]);
    act(() => { fonts.dispatchEvent(new Event('loadingdone')); });
    expect(visible(view)).toEqual(['Scurry', 'Volley']);
    expect(more(view)).toEqual([]);
    measure.mockReturnValue([rect(45), rect(56)]);
    act(() => { fonts.dispatchEvent(new Event('loadingdone')); });
    expect(visible(view)).toEqual(['Scurry']);
    act(() => view.unmount());
    measure.mockClear();
    fonts.dispatchEvent(new Event('loadingdone'));
    expect(measure).not.toHaveBeenCalled();
  });

  it('stays an empty row with no chips or count when there are no keywords', () => {
    const view = create(<MiniCard {...base} />);
    const row = view.root.findByProps({ className: 'tok-kw' });
    expect(row.children).toEqual([]);
    expect(more(view)).toEqual([]);
  });

  it('shows a single keyword name without a count', () => {
    const view = rendered([{ label: 'Pierce' }], 100);
    expect(visible(view)).toEqual(['Pierce']);
    expect(more(view)).toEqual([]);
  });

  it('shows several names, including gear-granted ones, when they fit', () => {
    const ally = createAlly('a', { uid: 'c', defId: 'tansy', upgraded: false }, 'canopy', 0);
    ally.gear = { uid: 'g', defId: 'buttonShield', upgraded: false };
    const keywords = allyKeywords(ally).map(k => ({ label: KEYWORD_NAMES[k] }));
    expect(keywords.map(k => k.label)).toEqual(['Scurry', 'Volley', 'Thick skin']);
    const view = rendered(keywords, 400);
    expect(visible(view)).toEqual(['Scurry', 'Volley', 'Thick skin']);
    expect(more(view)).toEqual([]);
  });

  it('folds what does not fit into a "+N" count that names them', () => {
    const view = rendered([{ label: 'Snatch' }, { label: 'Captain' }, { label: 'Hoard' }], 70);
    expect(visible(view)).toEqual(['Snatch']);
    const [count] = more(view);
    expect(count.children.join('')).toBe('+2');
    expect(count.props.title).toBe('Also: Captain, Hoard');
    expect(count.props['aria-label']).toBe('Also: Captain, Hoard');
  });

  it('keeps the "+N" whole at a boundary width where its margin decides', () => {
    // Snatch 48 + "· Captain" 66 = 114; the count is 16 wide plus a 6px margin = 136 in all.
    // At 134 the old margin-free fit (130) kept both names and clipped the count by 2px.
    const keywords = [{ label: 'Snatch' }, { label: 'Captain' }, { label: 'Hoard' }];
    expect(visible(rendered(keywords, 134))).toEqual(['Snatch']);
    expect(more(rendered(keywords, 134))[0].children.join('')).toBe('+2');
    expect(visible(rendered(keywords, 134, 0))).toEqual(['Snatch', 'Captain']);
    expect(visible(rendered(keywords, 136))).toEqual(['Snatch', 'Captain']);
  });

  it('carries no equipment label, definitions or stats', () => {
    const view = create(<MiniCard {...base} gearSlot="Pin Lance" keywords={[{ label: 'Pierce' }]} />);
    const row = view.root.findByProps({ className: 'tok-kw' });
    const text = row.findAll(n => typeof n.children?.[0] === 'string').map(n => n.children.join('')).join(' ');
    expect(text).not.toMatch(/Pin Lance|Gear|damage|attack|health/i);
    expect(view.root.findAll(n => n.props.className === 'tok-sub')).toEqual([]);
    expect(view.root.findAll(n => n.props.className === 'gear-icon')).toHaveLength(1);
  });
});
