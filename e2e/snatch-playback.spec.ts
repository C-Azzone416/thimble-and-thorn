import { expect, test } from '@playwright/test';
import { createAlly, endTurn, playCard } from '../src/game/fight';
import { stepDelay } from '../src/ui/playback';
import { card, firstFight, loadRunWithFonts } from './support';

for (const height of [600, 720]) {
  for (const reduced of [false, true]) {
    test(`1280x${height}: two snatched gear cues persist in playback (reduced motion: ${reduced})`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height });
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      const run = firstFight(21);
      let fight = run.fight!;
      const hob = createAlly('hob', card('hob', 'hob-card'), 'undergrowth', 0);
      const pebble = createAlly('pebble', card('pebble', 'pebble-card'), 'roots', 0);
      hob.gear = card('pinLance', 'pin');
      fight.allies = [hob, pebble];
      fight.foes = [
        { uid: 'magpie1', defId: 'magpie', layer: 'undergrowth', slot: 0, attack: 1, health: 20, maxHealth: 20, snared: false },
        { uid: 'magpie2', defId: 'magpie', layer: 'roots', slot: 0, attack: 1, health: 20, maxHealth: 20, snared: false },
      ];
      fight = playCard(fight, fight.hand.findIndex(c => c.defId === 'thimbleHelm'), { allyUid: pebble.uid });
      run.fight = fight;
      const after = endTurn(fight);
      const events = after.lastTurnEvents!;
      const second = events.findIndex(event => event.kind === 'snatch' && event.target === 'pebble');
      expect(second).toBeGreaterThan(events.findIndex(event => event.kind === 'snatch' && event.target === 'hob'));
      const now = new Date('2025-01-01T00:00:00Z');
      await page.clock.install({ time: now });
      await page.clock.pauseAt(now);
      await loadRunWithFonts(page, run);
      await page.clock.runFor(100);
      const board = page.locator('.board-rows');
      const before = await board.boundingBox();
      const hobCue = page.locator('[data-uid="hob"] .snatch-cue');
      const pebbleCue = page.locator('[data-uid="pebble"] .snatch-cue');
      const bearer = page.locator('[data-uid="pebble"]');
      await expect(bearer).toHaveAccessibleName(/9 of 9 health, carrying Thimble Helm/);
      await page.getByRole('button', { name: 'End turn' }).click();
      for (let index = 0; index <= second; index++) {
        await page.clock.runFor(stepDelay({ before: fight, after, index, reduced }));
      }
      expect(await page.locator('.hand-bar.is-playing').count()).toBe(1);
      expect(await hobCue.count()).toBe(1);
      expect(await hobCue.getAttribute('title')).toContain('Pin Lance');
      expect(await pebbleCue.count()).toBe(1);
      expect(await pebbleCue.getAttribute('title')).toContain('Thimble Helm');
      expect(await bearer.getAttribute('aria-label')).toContain('6 of 6 health');
      expect(await bearer.locator('.hp.hurt').count()).toBe(0);
      expect(await board.boundingBox()).toEqual(before);
      for (let index = second + 1; index <= events.length; index++) {
        await page.clock.runFor(stepDelay({ before: fight, after, index, reduced }));
      }
      await expect(page.getByRole('button', { name: 'End turn' })).toBeEnabled();
      await expect(hobCue).toBeVisible();
      await expect(pebbleCue).toBeVisible();
      expect(await board.boundingBox()).toEqual(before);
    });
  }
}

for (const status of ['won', 'lost'] as const) {
  test(`finished ${status} fight hides the re-equip cue and note`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const run = firstFight(21);
    const fight = run.fight!;
    const hob = createAlly('hob', card('hob', 'hob-card'), 'undergrowth', 0);
    hob.gear = card('thimbleHelm', 'helm');
    hob.maxHealth += 3;
    hob.health += 3;
    fight.allies = [hob];
    fight.foes = [{ uid: 'magpie1', defId: 'magpie', layer: 'undergrowth', slot: 0, attack: 3, health: status === 'won' ? 4 : 20, maxHealth: status === 'won' ? 4 : 20, snared: false }];
    if (status === 'lost') {
      fight.burdock.health = run.burdock.health = 1;
      fight.foes.push({ uid: 'magpie2', defId: 'magpie', layer: 'roots', slot: 0, attack: 3, health: 20, maxHealth: 20, snared: false });
    }
    const after = endTurn(fight);
    expect(after.status).toBe(status);
    expect(after.lastTurnEvents?.some(event => event.kind === 'snatch' && event.target === 'hob')).toBe(true);
    await loadRunWithFonts(page, run);
    await page.getByRole('button', { name: 'End turn' }).click();
    await page.getByRole('button', { name: 'Fast-forward' }).click();
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
    await expect(page.locator('[data-uid="hob"] .snatch-cue')).toHaveCount(0);
    await page.getByRole('button', { name: /Inspect Hob/ }).click();
    const preview = page.getByRole('region', { name: 'Unit preview' });
    await expect(preview).toBeVisible();
    await expect(preview.locator('.snatch-note')).toHaveCount(0);
  });
}
