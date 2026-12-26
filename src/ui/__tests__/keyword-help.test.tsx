import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CARDS } from '../../game/cards';
import { KEYWORD_HELP, WAKE_HELP } from '../../game/keywords';
import { CardView } from '../CardView';

describe('card keyword help', () => {
  it('renders an explanation for every keyword and wake used by cards', () => {
    for (const def of Object.values(CARDS)) {
      const html = renderToStaticMarkup(<CardView card={{ uid: 'test', defId: def.id, upgraded: false }} />);
      for (const keyword of [...(def.keywords ?? []), ...(def.gear?.keywords ?? [])]) {
        expect(KEYWORD_HELP[keyword]).toBeTruthy();
        expect(html, `${def.id}: ${keyword}`).toContain(KEYWORD_HELP[keyword]);
      }
      if (def.wake) expect(html, def.id).toContain(WAKE_HELP);
    }
  });
});
