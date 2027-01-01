import { test, expect, type Page } from '@playwright/test';
import { endTurn } from '../src/game/fight';
import type { RunState } from '../src/game/run';
import { busyTurnRun } from '../src/ui/__tests__/busyTurn';
import { loadRunWithFonts } from './support';

// Combat attribution at laptop size (#91): on a busy seeded turn, the attacker leans toward its
// true target, the target is outlined, the number stays readable inside the target card clear of
// its name, "i" and HP pill, and nothing reflows. Reduced motion: no movement, same outlines,
// plus a turn summary. Skip cancels cleanly.
const STEP_MS = 50;
const READ_MS = 500;

async function load(page: Page, run: RunState) {
  // Record every nudge the page starts, so a 220ms animation can't slip between samples.
  await page.addInitScript(() => {
    const w = window as unknown as { __nudges: { uid: string | null; to: string }[] };
    w.__nudges = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, frames, options) {
      const list = Array.isArray(frames) ? frames : [];
      w.__nudges.push({ uid: this.getAttribute('data-uid'), to: String((list[1] as Keyframe | undefined)?.transform ?? '') });
      return animate.call(this, frames, options);
    };
  });
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:00Z'));
  await loadRunWithFonts(page, run);
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.mini-card-portrait')].every(img => img.complete));
  await page.clock.runFor(100);
}

interface Sample {
  t: number;
  playing: boolean;
  caption: string | null;
  attackers: string[];
  targets: string[];
  nudging: string[];
  cues: { uid: string; text: string; inside: boolean; clear: string[] }[];
  layout: Record<string, number[]>;
  cells: number[][];
  transformed: string[];
  summary: string | null;
  summaryLines: number;
  badges: string[];
  badgeOverlaps: string[];
  chips: { text: string; color: string; background: string; border: string }[];
  fits: { kind: string; text: string; uid: string; inside: boolean; scrollFits: boolean; coversName: boolean }[];
}

function sample(page: Page, t: number): Promise<Sample> {
  return page.evaluate((t) => {
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    const textRect = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    const uids = (sel: string) => [...document.querySelectorAll(sel)].map(el => el.getAttribute('data-uid')!).sort();
    const cues = [...document.querySelectorAll<HTMLElement>('.playback-cue')].map(cue => {
      const card = cue.closest<HTMLElement>('[data-uid]')!;
      const r = cue.getBoundingClientRect();
      const clear: string[] = [];
      if (card.classList.contains('tok')) {
        const name = card.querySelector('.tok-name'), hp = card.querySelector('.tok-stats .hp'), pin = card.parentElement!.querySelector('.inspect-pin-glyph');
        if (name && hit(r, textRect(name))) clear.push('name');
        if (hp && hit(r, hp.getBoundingClientRect())) clear.push('hp');
        if (pin && hit(r, pin.getBoundingClientRect())) clear.push('i');
      } else {
        const hp = card.querySelector('.den-hp'), title = card.querySelector('.den-line b');
        if (hp && hit(r, textRect(hp))) clear.push('hp');
        if (title && hit(r, textRect(title))) clear.push('name');
      }
      return { uid: card.getAttribute('data-uid')!, text: cue.textContent!, inside: inside(r, card.getBoundingClientRect()) && r.top >= 0, clear };
    });
    // Moved: a transform, or a script-driven animation (the nudge). Outline/glow transitions don't count.
    // Layout boxes ignore transforms: offset geometry for tokens, rects for the grid cells.
    const layout: Record<string, number[]> = {};
    for (const tok of document.querySelectorAll<HTMLElement>('.tok[data-uid]')) {
      const slot = tok.parentElement!.getBoundingClientRect();
      layout[tok.dataset.uid!] = [slot.left + tok.offsetLeft, slot.top + tok.offsetTop, tok.offsetWidth, tok.offsetHeight].map(n => Math.round(n));
    }
    const cells = [...document.querySelectorAll('.board-rows > *')].map(el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(n => Math.round(n)); });
    const transformed = [...document.querySelectorAll<HTMLElement>('.tok, .den')].filter(el => getComputedStyle(el).transform !== 'none' || el.getAnimations().some(a => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)) || el.style.getPropertyValue('--nudge-x')).map(el => el.dataset.uid ?? el.className);
    return {
      t, playing: !!document.querySelector('.hand-bar.is-playing'), caption: document.querySelector('.turn-phase')?.textContent ?? null,
      attackers: uids('.playback-attacker'), targets: uids('.playback-target'), nudging: uids('.playback-nudge'),
      cues, layout, cells, transformed, summary: document.querySelector('.turn-summary')?.textContent ?? null,
      summaryLines: (() => {
        const el = document.querySelector<HTMLElement>('.turn-summary');
        return el ? Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)) : 0;
      })(),
      badgeOverlaps: [...document.querySelectorAll<HTMLElement>('.attacker-badge')].flatMap(badge => {
        const r = badge.getBoundingClientRect();
        // The card fills its slot, and the slot never moves (the card's lean is a transform), so
        // the slot's rect inset 2px is the card's resting box: the chip sits wholly inside it.
        const tok = badge.parentElement!.querySelector<HTMLElement>('.tok')!;
        const slot = badge.parentElement!.getBoundingClientRect();
        const card = { left: slot.left + 2, top: slot.top + 2, right: slot.right - 2, bottom: slot.bottom - 2 };
        const outside = r.left < card.left || r.top < card.top || r.right > card.right || r.bottom > card.bottom ? [`${tok.dataset.uid} outside card`] : [];
        return [...outside, ...[...document.querySelectorAll('.board .tok-stats > *, .board .tok-name, .board .inspect-pin-glyph')].filter(el => hit(r, el.getBoundingClientRect())).map(el => `${el.closest('.inspect-slot')!.querySelector('.tok')!.getAttribute('data-uid')} ${el.className}`)];
      }),
      badges: [...document.querySelectorAll('.attacker-badge')].map(b => b.parentElement!.querySelector('.tok')!.getAttribute('data-uid')!),
      fits: [...document.querySelectorAll<HTMLElement>('.playback-cue')].map(cue => {
        // Every chip kind sits wholly inside its card (or the den panel) and never clips its own text.
        const card = cue.closest<HTMLElement>('.den, .tok')!;
        const r = cue.getBoundingClientRect(), box = card.getBoundingClientRect();
        const isDen = card.classList.contains('den');
        const kind = (isDen ? 'den-' : '') + (cue.classList.contains('playback-ko') ? 'ko' : cue.classList.contains('playback-guarded') ? 'guarded' : cue.classList.contains('is-heal') ? 'heal' : 'damage');
        const name = card.querySelector('.tok-name');
        return {
          kind, text: cue.textContent!, uid: card.getAttribute('data-uid') ?? 'den',
          inside: r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1,
          scrollFits: cue.scrollWidth <= cue.clientWidth + 1,
          coversName: !isDen && !!name && hit(r, textRect(name)),
        };
      }),
      chips: [...document.querySelectorAll<HTMLElement>('.playback-cue')].map(c => { const st = getComputedStyle(c); return { text: c.textContent!, color: st.color, background: st.backgroundColor, border: st.borderTopColor }; }),
    };
  }, t);
}

/** Click End turn and sample every STEP_MS until the hand is back. */
async function playTurn(page: Page, realMs = 0): Promise<Sample[]> {
  await page.getByRole('button', { name: 'End turn' }).click();
  const samples: Sample[] = [];
  for (let t = 0; t < 15_000; t += STEP_MS) {
    samples.push(await sample(page, t));
    if (!samples[samples.length - 1].playing) break;
    await page.clock.runFor(STEP_MS);
    // Web animations (the nudge, FLIP slides) run on real time, not the fake clock: let some pass,
    // as on a slower machine, so a leaning card is sampled mid-lean rather than always at rest.
    if (realMs) await new Promise(resolve => setTimeout(resolve, realMs));
  }
  return samples;
}

const engine = busyTurnRun();
const events = endTurn(engine.fight!).lastTurnEvents!;
const blows = events.filter(e => e.kind === 'strike' || e.kind === 'prickly' || e.kind === 'guard');

test.describe('1280x720 combat attribution', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('attacker leans toward the true target; target outlined; numbers readable; no reflow', async ({ page }) => {
    await load(page, busyTurnRun());
    const before = await sample(page, -1);
    const samples = await playTurn(page, 20);
    expect(samples[samples.length - 1].playing, 'playback finished').toBe(false);

    // Every blow was shown with its engine source and target outlined.
    const pairs = new Set(samples.flatMap(s => s.attackers.flatMap(a => s.targets.map(t => `${a}>${t}`))));
    for (const e of blows) expect(pairs, e.text).toContain(`${e.source}>${e.target}`);
    // Only blows outline an attacker, and only the engine's attackers ever nudge.
    const sources = new Set(blows.map(e => e.source));
    for (const s of samples) for (const a of s.attackers) expect(sources).toContain(a);
    const strikers = new Set(events.filter(e => e.kind === 'strike').map(e => e.source));
    for (const s of samples) for (const n of s.nudging) expect(strikers).toContain(n);

    // Each nudge leans toward its target: compare the lean with the target's centre.
    const nudges = await page.evaluate(() => (window as unknown as { __nudges: { uid: string | null; to: string }[] }).__nudges);
    expect(nudges.length).toBe(events.filter(e => e.kind === 'strike').length);
    const centre = (uid: string) => {
      const box = uid === 'burdock' ? null : before.layout[uid];
      return box ? [box[0] + box[2] / 2, box[1] + box[3] / 2] : null;
    };
    const strikes = events.filter(e => e.kind === 'strike');
    nudges.forEach((nudge, i) => {
      const e = strikes[i];
      expect(nudge.uid).toBe(e.source);
      const [, x, y] = nudge.to.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/)!.map(Number);
      expect(Math.hypot(x, y), nudge.to).toBeLessThanOrEqual(12);
      expect(Math.hypot(x, y), nudge.to).toBeGreaterThan(3);
      const from = centre(e.source!), to = centre(e.target!);
      if (from && to) expect(Math.sign(x), `${e.text} ${nudge.to}`).toBe(Math.sign(to[0] - from[0]));
      else expect(y, `${e.text} leans up toward the den`).toBeLessThan(0);
    });

    // Numbers: inside the target card, clear of its name, "i" and HP pill; damage held >= READ_MS.
    for (const s of samples) {
      for (const cue of s.cues) {
        expect(cue.inside, `${cue.text} on ${cue.uid} outside its card at ${s.t}ms`).toBe(true);
        expect(cue.clear, `${cue.text} on ${cue.uid} covers ${cue.clear} at ${s.t}ms`).toEqual([]);
      }
    }
    const runs: { key: string; ms: number }[] = [];
    let previous = '';
    for (const s of samples) {
      const key = s.cues.map(c => `${c.uid}:${c.text}`).join('|');
      if (key && key === previous) runs[runs.length - 1].ms += STEP_MS;
      else if (key) runs.push({ key, ms: STEP_MS });
      previous = key;
    }
    const damage = runs.filter(r => r.key.includes('−'));
    expect(damage.length).toBeGreaterThanOrEqual(events.filter(e => e.shown !== undefined && (e.amount ?? 0) < 0).length);
    for (const r of damage) expect(r.ms, `${r.key} held`).toBeGreaterThanOrEqual(READ_MS);

    // No reflow: the grid never moves, and while the same tokens are on the board (the engine's
    // own advances and departures aside) every token keeps its layout box, nudge or not.
    let board = '';
    let boxes: Record<string, number[]> = {};
    for (const s of samples) {
      expect(s.cells).toEqual(before.cells);
      const now = Object.keys(s.layout).join(',');
      if (now === board) expect(s.layout, `layout at ${s.t}ms`).toEqual(boxes);
      board = now; boxes = s.layout;
    }
    expect(samples[0].layout).toEqual(before.layout);
    // Not colour alone: whoever is outlined as the attacker also carries the ⚔ chip.
    for (const s of samples) expect(s.badges, `badges at ${s.t}ms`).toEqual(s.attackers);
    // ...wholly inside its card, never hiding a stat pill, name or "i".
    for (const s of samples) expect(s.badgeOverlaps, `badge overlaps at ${s.t}ms`).toEqual([]);
    // Numbers and labels are cream on a dark pill.
    const chips = samples.flatMap(s => s.chips);
    expect(chips.length).toBeGreaterThan(10);
    for (const chip of chips) {
      expect(chip.color, chip.text).toBe('rgb(255, 244, 224)');
      const [r, g, b, a] = chip.background.match(/[\d.]+/g)!.map(Number);
      expect(Math.max(r, g, b), chip.text).toBeLessThan(60);
      expect(a, chip.text).toBeGreaterThanOrEqual(0.9);
    }
    // Nothing is left leaning once the turn settles.
    expect(samples[samples.length - 1].transformed).toEqual([]);
  });

  test('reduced motion: no movement, same outlines and a turn summary that stays', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await load(page, busyTurnRun());
    const samples = await playTurn(page);
    const nudges = await page.evaluate(() => (window as unknown as { __nudges: unknown[] }).__nudges);
    expect(nudges).toEqual([]);
    for (const s of samples) {
      expect(s.transformed, `transform at ${s.t}ms`).toEqual([]);
      expect(s.nudging).toEqual([]);
    }
    const pairs = new Set(samples.flatMap(s => s.attackers.flatMap(a => s.targets.map(t => `${a}>${t}`))));
    for (const e of blows) expect(pairs, e.text).toContain(`${e.source}>${e.target}`);
    const mid = samples.find(s => s.summary?.includes('Fennick → Barn rat 2'))!;
    expect(mid.caption).not.toBeNull();
    const last = samples[samples.length - 1];
    // At most two lines: the latest events, with earlier ones folded into "…" (the log keeps them).
    for (const s of samples) expect(s.summaryLines, `summary lines at ${s.t}ms: ${s.summary}`).toBeLessThanOrEqual(2);
    expect(last.summary).toMatch(/^This turn: …/);
    for (const line of ['Glint snatches Thimble Helm from Hob', 'Glint grows bolder', 'Hob → Magpie 1 (prickles)', 'Bindweed grows', 'Glint calls a magpie']) expect(last.summary).toContain(line);
    expect(last.summary!.trim().endsWith('Glint calls a magpie')).toBe(true);
    // Mid-turn the summary shows effects too, in order, never an attacker outline for them.
    const growth = samples.find(s => s.summary?.includes('Bindweed grows'))!;
    expect(growth.attackers).toEqual([]);
    // Older strikes may fold into the ellipsis in the narrower three-row info column.
    // The full log must retain them.
    await page.locator('.log-expand').click();
    await expect(page.getByRole('dialog', { name: 'Combat log' })).toContainText('Barn rat reaches Burdock for 2.');
    await page.getByRole('dialog', { name: 'Combat log' }).getByRole('button', { name: 'Close', exact: true }).click();
    // Still there after the turn, until the next action.
    await page.clock.runFor(2000);
    await expect(page.locator('.turn-summary')).toBeVisible();
    await page.getByRole('button', { name: 'End turn' }).click();
    await page.clock.runFor(100);
    await expect(page.locator('.turn-summary')).toContainText('This turn:');
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.locator('.turn-summary')).toBeVisible();
  });

  test('Skip and Escape cancel a running nudge and leave nothing transformed', async ({ page }) => {
    await load(page, busyTurnRun());
    for (const how of ['button', 'escape'] as const) {
      await page.getByRole('button', { name: 'End turn' }).click();
      // Step to the first strike, then freeze every animation mid-way: only a cancel clears it.
      for (let i = 0; i < 40 && (await page.locator('.playback-nudge').count()) === 0; i++) await page.clock.runFor(STEP_MS);
      await expect(page.locator('.playback-nudge')).toHaveCount(1);
      await page.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a.currentTime = 100; }));
      expect((await sample(page, 0)).transformed.length).toBeGreaterThan(0);
      if (how === 'button') await page.getByRole('button', { name: 'Fast-forward' }).click();
      else await page.keyboard.press('Escape');
      await page.clock.runFor(STEP_MS);
      const after = await sample(page, 1);
      expect(after.playing).toBe(false);
      expect(after.transformed, how).toEqual([]);
      expect(after.attackers).toEqual([]);
      expect(after.cues).toEqual([]);
    }
  });
});

test.describe('2956x1644 combat attribution', () => {
  test.use({ viewport: { width: 2956, height: 1644 } });

  test('the attacker chip sits inside its card, clear of name, stats and "i"', async ({ page }) => {
    await load(page, busyTurnRun());
    const samples = await playTurn(page, 20);
    expect(samples.some(s => s.badges.length > 0)).toBe(true);
    for (const s of samples) {
      expect(s.badges, `badges at ${s.t}ms`).toEqual(s.attackers);
      expect(s.badgeOverlaps, `badge overlaps at ${s.t}ms`).toEqual([]);
    }
  });
});

// Chips never clip (first-time-player check of 9ade118): at every laptop-to-retina size, each kind
// of playback chip in the busy turn is wholly inside its card or the den, its text fits, and a
// state chip never covers the card's name.
for (const [width, height] of [[1280, 600], [1280, 720], [1920, 1080], [2956, 1644]]) {
  test.describe(`${width}x${height} chip fit`, () => {
    test.use({ viewport: { width, height } });

    test('every chip kind is inside its card or den, unclipped, clear of the name', async ({ page }) => {
      await load(page, busyTurnRun());
      const samples = await playTurn(page);
      const fits = samples.flatMap(s => s.fits.map(f => ({ ...f, t: s.t })));
      const kinds = new Set(fits.map(f => f.kind));
      for (const kind of ['damage', 'ko', 'guarded', 'den-damage']) expect(kinds, `kinds seen: ${[...kinds]}`).toContain(kind);
      for (const f of fits) {
        expect(f.inside, `${f.kind} "${f.text}" on ${f.uid} outside its card at ${f.t}ms`).toBe(true);
        expect(f.scrollFits, `${f.kind} "${f.text}" on ${f.uid} clips its own text at ${f.t}ms`).toBe(true);
        if (f.kind === 'ko' || f.kind === 'guarded') expect(f.coversName, `${f.kind} "${f.text}" covers ${f.uid}'s name at ${f.t}ms`).toBe(false);
      }
      // The den chip sits inside .den.
      expect(fits.filter(f => f.kind.startsWith('den-')).every(f => f.inside)).toBe(true);
    });
  });
}
