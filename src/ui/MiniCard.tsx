import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export interface KeywordChip {
  label: string;
  className?: string;
  title?: string;
}

interface Props {
  def: { name: string; species: string };
  artUrl: string | null;
  /** The left and right edge, in percent, of the part of the picture to keep in view. */
  frame?: readonly [number, number];
  attack: number;
  homeAttack?: boolean;
  hp: number;
  hurt?: boolean;
  headingBadge?: ReactNode;
  gearSlot?: string | null;
  snatchLabel?: string;
  /** Keyword names (gear-granted included) or enemy traits, in display order. */
  keywords?: KeywordChip[];
  intent?: ReactNode;
  /** Combat playback cue (damage number, "Guarded", "KO"), drawn over the upper portrait. */
  playback?: ReactNode;
}

/**
 * How many keyword names fit on one line, given each name's width (separator included),
 * the row width, the gap between names and the full outer width of the "+N" count (its
 * margin included). Every name if they all fit; otherwise as many leading names as fit
 * beside the count, so the count itself is never clipped.
 */
export function fitCount(widths: number[], available: number, gap: number, moreWidth: number): number {
  const span = (n: number) => widths.slice(0, n).reduce((sum, w) => sum + w, 0) + gap * Math.max(0, n - 1);
  if (span(widths.length) <= available) return widths.length;
  let n = widths.length - 1;
  while (n > 0 && span(n) + gap + moreWidth > available) n--;
  return n;
}

/** The same over several lines: names fill each line in turn, and any count sits on the last one. */
export function fitLines(widths: number[], available: number, moreWidth: number, lines: number): number {
  let from = 0;
  for (let line = 1; line < lines && from < widths.length; line++) {
    let used = 0, n = 0;
    while (from + n < widths.length && (n === 0 || used + widths[from + n] <= available)) used += widths[from + n++];
    from += n;
  }
  return from + fitCount(widths.slice(from), available, 0, moreWidth);
}

/** Type sizes to try, largest first, before any name folds into the count. */
const KEYWORD_SCALES = [1, .92, .84, .76, .7];

/** The largest type size that shows every name in the row's box; at the smallest, as many as fit. Sizes are at scale 1. */
export function fitBox(widths: number[], lineHeight: number, box: { width: number; height: number }, moreWidth: number): { scale: number; fit: number } {
  let scale = 1, fit = 0;
  for (scale of KEYWORD_SCALES) {
    // Half a pixel of slack, so rounding never costs a line.
    const lines = Math.max(1, Math.floor((box.height + .5) / (lineHeight * scale)));
    fit = fitLines(widths.map(w => w * scale), box.width, moreWidth * scale, lines);
    if (fit === widths.length) break;
  }
  return { scale, fit };
}

/** Rendered width plus horizontal margins, in viewport pixels (margins scaled by any CSS zoom). */
export function outerWidth(el: HTMLElement): number {
  const rect = el.getBoundingClientRect().width;
  const style = getComputedStyle(el);
  const local = parseFloat(style.width);
  const scale = local > 0 ? rect / local : 1;
  return rect + ((parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0)) * scale;
}

/** The names shown on the row and the ones folded into the "+N" count. */
export function splitKeywords<T>(items: T[], fit: number): { shown: T[]; hidden: T[] } {
  const n = Math.max(0, Math.min(items.length, Math.floor(fit)));
  return { shown: items.slice(0, n), hidden: items.slice(n) };
}

export function KeywordRow({ keywords }: { keywords: KeywordChip[] }) {
  const row = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(keywords.length);
  const [scale, setScale] = useState(1);
  const shownScale = useRef(1);
  shownScale.current = scale;
  const signature = keywords.map(k => k.label).join('|');

  useLayoutEffect(() => {
    const el = row.current;
    if (!el || typeof el.querySelectorAll !== 'function') return;
    // Widths come from every chip (hidden ones keep their natural size off-flow), so the
    // result never depends on the current fit: one pass settles it and resizes cannot ping-pong.
    const measure = () => {
      // Fractional widths in one unit (the viewport's), so rounding can't hide a sub-pixel clip.
      // They are taken back to full size, so the result never depends on the size showing now.
      const now = shownScale.current;
      const rects = [...el.querySelectorAll<HTMLElement>('[data-kw]')].map(chip => chip.getBoundingClientRect());
      const measureEl = el.querySelector<HTMLElement>('.tok-more-measure');
      const next = fitBox(rects.map(r => r.width / now), Math.max(1, ...rects.map(r => r.height / now)), el.getBoundingClientRect(), measureEl ? outerWidth(measureEl) / now : 0);
      setFit(next.fit);
      setScale(next.scale);
    };
    measure();
    // A font swap can change every chip's width without resizing the row.
    const fonts = el.ownerDocument?.fonts;
    fonts?.addEventListener('loadingdone', measure);
    let frame = 0;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer?.observe(el);
    return () => {
      fonts?.removeEventListener('loadingdone', measure);
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [signature]);

  const { hidden } = splitKeywords(keywords, fit);
  const also = hidden.map(k => k.label).join(', ');
  return (
    <span className="tok-kw" ref={row} style={scale === 1 ? undefined : { '--kw-scale': scale } as CSSProperties}>
      {keywords.map((k, i) => (
        <span key={k.label} data-kw="" className={`kw${k.className ? ` ${k.className}` : ''}${i >= fit ? ' is-folded' : ''}`} title={k.title} aria-hidden={i >= fit || undefined}>{k.label}</span>
      ))}
      {hidden.length > 0 && <b className="tok-more" data-also={also} title={`Also: ${also}`} aria-label={`Also: ${also}`}>+{hidden.length}</b>}
      {keywords.length > 0 && <b className="tok-more tok-more-measure" aria-hidden="true">+{keywords.length}</b>}
    </span>
  );
}

export function MiniCard({ def, artUrl, frame = [0, 100], attack, homeAttack, hp, hurt, headingBadge, gearSlot, snatchLabel, keywords = [], intent, playback }: Props) {
  return (
    <>
      <span className="tok-heading">
        <span className="tok-name" data-long={def.name.length > 10 ? '' : undefined} data-snug={def.name.length === 9 || def.name.length === 10 ? '' : undefined}>{def.name}</span>
        {gearSlot && <svg className="gear-icon" viewBox="-1 -1 26 26" role="img" aria-label={`Gear: ${gearSlot}`}><title>{`Gear: ${gearSlot}`}</title><path fill="currentColor" d="M4 2.5H20V10C20 15.5 16.2 19.6 12 21.5C7.8 19.6 4 15.5 4 10Z" /><g className="gear-sword" fill="currentColor" strokeWidth="1.5" strokeLinejoin="round" paintOrder="stroke" transform="rotate(45 12 12)"><path d="M12 -1 13.5 1.6V15.6H10.5V1.6Z" /><rect x="7" y="15.6" width="10" height="2.6" rx="1.3" /><rect x="10.8" y="18.2" width="2.4" height="3.2" /><circle cx="12" cy="22.6" r="1.8" /></g></svg>}
        {headingBadge}
      </span>
      <KeywordRow keywords={keywords} />
      {snatchLabel && <span className="gear-slot snatch-cue" title={snatchLabel} aria-label={snatchLabel}>Snatched → deck</span>}
      {gearSlot && !snatchLabel && <span className="tok-gear" title={`Gear: ${gearSlot}`} aria-hidden="true">{gearSlot}</span>}
      {intent}
      {artUrl && <span className="tok-art" style={{ '--from': frame[0] / 100, '--to': frame[1] / 100 } as CSSProperties}>
        <i className="portrait-sky" style={{ backgroundImage: `url("${artUrl}")` }} aria-hidden="true" />
        <img className="mini-card-portrait" src={artUrl} alt="" draggable={false} />
      </span>}
      {playback}
      <span className="tok-stats">
        <span className="atk">{attack}</span>
        {homeAttack && <span className="home-attack" aria-label="Home: +1 attack (included)" title="Home: +1 attack (included)">+1</span>}
        <span className={`hp${hurt ? ' hurt' : ''}`}>{Math.max(0, hp)}</span>
      </span>
    </>
  );
}
