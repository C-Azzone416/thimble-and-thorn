import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createAlly, endTurn, playCard, startFight } from '../../game/fight';
import { FightScreen } from '../FightScreen';
import { playbackFrame } from '../playback';

const card = (defId: string, uid: string) => ({ uid, defId, upgraded: false });

for (const reduced of [false, true]) {
  describe(`two snatches in playback (reduced motion: ${reduced})`, () => {
    it('keeps each seen cue on its own ally until playback ends', () => {
      let before = startFight({ deck: [card('thimbleHelm', 'g2')], encounterId: 'creep', time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
      const hob = createAlly('hob', card('hob', 'c1'), 'undergrowth', 0);
      const pebble = createAlly('pebble', card('pebble', 'c2'), 'roots', 0);
      hob.gear = card('pinLance', 'g1');
      hob.baseAttack = pebble.baseAttack = -10;
      before.allies = [hob, pebble];
      before = playCard(before, 0, { allyUid: pebble.uid });
      before.foes = [
        { uid: 'magpie1', defId: 'magpie', layer: 'undergrowth', slot: 0, attack: 1, health: 4, maxHealth: 4, snared: false },
        { uid: 'magpie2', defId: 'magpie', layer: 'roots', slot: 0, attack: 1, health: 4, maxHealth: 4, snared: false },
      ];
      before.lastTurnEvents = [{ kind: 'snatch', source: 'magpie1', target: 'hob', text: 'Magpie snatches the old gear.' }];
      const after = endTurn(before);
      const events = after.lastTurnEvents!;
      const first = events.findIndex(event => event.kind === 'snatch' && event.target === 'hob');
      const second = events.findIndex(event => event.kind === 'snatch' && event.target === 'pebble');
      expect(first).toBeGreaterThanOrEqual(0);
      expect(second).toBeGreaterThan(first);
      const render = (index: number) => {
        const fight = playbackFrame({ before, after, index, reduced });
        return renderToStaticMarkup(<FightScreen fight={fight} locked event={events[index - 1]} reducedMotion={reduced} onAction={() => {}} />);
      };
      const cue = (html: string, uid: string) => html.match(new RegExp(`<button[^>]*data-uid="${uid}"[\\s\\S]*?</button>`))?.[0] ?? '';
      expect(cue(render(0), 'hob')).not.toContain('Snatched → deck');
      expect(cue(render(first), 'hob')).not.toContain('Snatched → deck');
      expect(cue(render(first + 1), 'hob')).toContain('Pin Lance into your deck');
      expect(cue(render(second), 'pebble')).not.toContain('Snatched → deck');
      expect(cue(render(second), 'pebble')).toContain('9 of 9 health, carrying Thimble Helm');
      for (let index = first + 1; index <= events.length; index++) {
        const html = render(index);
        expect(cue(html, 'hob')).toContain('Pin Lance into your deck');
        if (index > second) {
          expect(cue(html, 'pebble')).toContain('Thimble Helm into your deck');
          expect(cue(html, 'pebble')).toContain('6 of 6 health');
        }
      }
      for (const status of ['won', 'lost'] as const) {
        const finished = { ...after, status };
        const finalFrame = playbackFrame({ before, after: finished, index: events.length, reduced });
        expect(finalFrame.status).toBe('player');
        const playbackHtml = renderToStaticMarkup(<FightScreen fight={finalFrame} locked event={events.at(-1)} reducedMotion={reduced} onAction={() => {}} />);
        expect(cue(playbackHtml, 'hob')).toContain('Pin Lance into your deck');
        expect(cue(playbackHtml, 'pebble')).toContain('Thimble Helm into your deck');
        const html = renderToStaticMarkup(<FightScreen fight={finished} locked skipLabel="Continue" onAction={() => {}} />);
        expect(html).not.toContain('Snatched → deck');
        expect(html).not.toContain('Draw it to re-equip.');
      }
    });
  });
}
