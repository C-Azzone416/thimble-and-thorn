import { expect, test } from '@playwright/test';
import { createAlly } from '../src/game/fight';
import { card, firstFight, loadRunWithFonts } from './support';

for (const height of [600, 720]) {
  for (const reduced of [false, true]) {
    test(`1280x${height}: two snatched gear cues persist in playback (reduced motion: ${reduced})`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height });
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      const run = firstFight(21);
      const fight = run.fight!;
      const hob = createAlly('hob', card('hob', 'hob-card'), 'floor', 0);
      const pebble = createAlly('pebble', card('pebble', 'pebble-card'), 'roots', 0);
      hob.gear = card('pinLance', 'pin');
      pebble.gear = card('thimbleHelm', 'helm');
      fight.allies = [hob, pebble];
      fight.foes = [
        { uid: 'magpie1', defId: 'magpie', layer: 'floor', slot: 0, attack: 1, health: 20, maxHealth: 20, snared: false },
        { uid: 'magpie2', defId: 'magpie', layer: 'roots', slot: 0, attack: 1, health: 20, maxHealth: 20, snared: false },
      ];
      await loadRunWithFonts(page, run);
      const board = page.locator('.board-rows');
      const before = await board.boundingBox();
      const hobCue = page.locator('[data-uid="hob"] .snatch-cue');
      const pebbleCue = page.locator('[data-uid="pebble"] .snatch-cue');
      await page.getByRole('button', { name: 'End turn' }).click();
      await expect(hobCue).toHaveAttribute('title', /Pin Lance/);
      await expect(pebbleCue).toHaveAttribute('title', /Thimble Helm/);
      await expect(page.locator('.hand-bar')).toHaveClass(/is-playing/);
      await expect(hobCue).toHaveAttribute('title', /Pin Lance/);
      await expect(pebbleCue).toHaveAttribute('title', /Thimble Helm/);
      await expect(page.getByRole('button', { name: 'End turn' })).toBeEnabled();
      await expect(hobCue).toBeVisible();
      await expect(pebbleCue).toBeVisible();
      expect(await board.boundingBox()).toEqual(before);
    });
  }
}
