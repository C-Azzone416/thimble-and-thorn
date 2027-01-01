# Art notes

Rules for every creature, enemy and equipment picture, in every act.

## Which way they face

- **Allies face right and enemies face left**, so the two sides look at each other across the board. A creature seen from the front is fine on either side.
- **Equipment points the way its bearer does:** right. A blade, a sling or a shield face is drawn as an ally would hold it.
- The direction is part of the picture, so it is the same in the hand, on the board, in rewards, at the trader and in the deck. Never turn a picture with CSS.
- To turn a picture round, mirror all of it, light and ground included, so the light still falls from one side. Anything that must be read, such as music notes, letters or a clock face, is then turned back.
- `scripts/make-card-art.py` draws some pictures from `scripts/card-layers.json`. There, `"mirror": true` turns a drawing round. A test checks that running the scripts gives exactly the committed files.

## What must stay in view

Each fight background is one painting for all three rows. The board shows it whole, stretched to fit, never cut into strips.

On the board a portrait is narrower than its 4:3 picture. `src/ui/framing.ts` lists the left and right edge of each creature with its face, ears, tail and whatever it holds, and the board keeps that part in view. Add a line there for every new creature or enemy. Short desktop hand cards fit the whole picture beside their rules; trader and reward frames also fit the whole painting. Hovering or focusing a hand card opens a full-size copy with all its rules.
