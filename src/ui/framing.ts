// Where each creature stands in its 4:3 picture: the left and right edge, in percent, of everything
// that must stay in view (face, ears, tail and whatever it holds). Board portraits are narrower than
// the picture and frame this part. Allies face right and enemies left (docs/art-notes.md), so when
// even this part is too wide, the board keeps the side with the face.
const FRAMES: Record<string, readonly [left: number, right: number]> = {
  // Allies
  tansy: [19, 82], wick: [12, 72], hush: [20, 82], quill: [2, 84], umber: [6, 90], fennick: [8, 73], rowan: [7, 97],
  sloe: [6, 80], bracken: [24, 79], thistledown: [18, 82], fern: [7, 90], crickle: [25, 90], hob: [13, 86],
  pebble: [15, 88], delve: [11, 92], moss: [4, 95], clover: [7, 77], ash: [4, 86], sorrel: [15, 90],
  // Enemies
  magpie: [10, 88], weasel: [2, 97], barnRat: [9, 95], bindweed: [16, 84], glint: [17, 92], motherMorel: [16, 85],
  shieldback: [8, 92], puffcap: [18, 81], stalk: [35, 65], webSpider: [14, 86], potSpider: [18, 89], clothesMoth: [17, 79],
  silverfish: [5, 93], houseRat: [30, 72], deathwatch: [16, 84], mousetrap: [10, 92], cinder: [13, 99],
};
export const frameOf = (art: string) => FRAMES[art] ?? [0, 100] as const;

// Cards show the full width, but a short card shows only a strip of the picture. This is where the strip
// sits, from 0 (top) to 100 (foot), so it falls on the face.
const LOOK: Record<string, number> = {
  tansy: 33, wick: 27, hush: 33, quill: 17, umber: 31, fennick: 21, rowan: 30, sloe: 19, bracken: 35, thistledown: 22,
  fern: 21, crickle: 29, hob: 33, pebble: 18, delve: 36, moss: 60, clover: 27, ash: 25, sorrel: 19,
};
export const lookOf = (art: string): number | undefined => LOOK[art];
