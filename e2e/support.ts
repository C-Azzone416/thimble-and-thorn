import type { Page } from '@playwright/test';
import { chooseNode, nextChoices } from '../src/game/run';
import type { CardInstance, Foe } from '../src/game/types';
import { oldRun } from '../src/game/__tests__/oldMaps';

export const SAVE_KEY = 'thimble-and-thorn/run';
export const DEBUG_SAVE_KEY = 'thimble-and-thorn/debug-wildwood';
export const SIZES = Object.freeze([
  Object.freeze([1280, 600] as const),
  Object.freeze([1440, 900] as const),
  Object.freeze([1280, 720] as const),
  Object.freeze([2956, 1644] as const),
]);

// No state is retained between calls, pages or shards. Keep navigation and
// readiness separate so callers preserve their existing waits and ordering.
export async function setRunAndReload(page: Page, run: unknown, key = SAVE_KEY) {
  await page.evaluate(({ key, run }) => localStorage.setItem(key, JSON.stringify(run)), { key, run });
  await page.reload();
}

export async function plantRun(page: Page, run: unknown) {
  await page.goto('/');
  await setRunAndReload(page, run);
}

export async function loadRun(page: Page, run: unknown) {
  await plantRun(page, run);
  await page.getByRole('button', { name: 'Continue run' }).click();
}

export async function loadRunWithFonts(page: Page, run: unknown) {
  await loadRun(page, run);
  await page.evaluate(() => document.fonts.ready);
}

export function firstFight(seed: number) {
  return chooseNode(oldRun(seed), nextChoices(oldRun(seed))[0].id);
}

export const card = (defId: string, uid: string): CardInstance => ({ uid, defId, upgraded: false });

export function morelAndStalk(base: Foe, stalkSlot: number, morelSlot: number): [Foe, Foe] {
  return [
    { ...base, uid: 'stalk-1', defId: 'stalk', layer: 'undergrowth', slot: stalkSlot, attack: 0, health: 5, maxHealth: 5 },
    { ...base, uid: 'morel-1', defId: 'motherMorel', layer: 'undergrowth', slot: morelSlot, attack: 0, health: 18, maxHealth: 18 },
  ];
}
