import { NINE_LIVES_HEALTH, POUNCE_DAMAGE, SLIPPERY_MAX, SNAP_DAMAGE, SWIPE_DAMAGE, TOLL_DAMAGE } from './enemies';
import type { Keyword } from './types';

export const KEYWORD_NAMES: Record<Keyword, string> = {
  burrow: 'Burrow',
  den: 'Den',
  scurry: 'Scurry',
  prickly: 'Prickly',
  thickSkin: 'Thick skin',
  pierce: 'Pierce',
  volley: 'Volley',
};

export const KEYWORD_HELP: Record<Keyword, string> = {
  burrow: 'Can be played tucked under an ally in any row, and comes out when that ally is knocked out.',
  den: '+1 attack for each other creature in its row.',
  scurry: 'Once per turn, may move to a neighbouring row.',
  prickly: 'Deals 1 damage back to whatever strikes it.',
  thickSkin: 'Takes 1 less damage from each hit.',
  pierce: 'Extra damage carries on to the next enemy in the row.',
  volley: 'Shoots past the enemy front and strikes the enemy at the back of the row.',
};

export const WAKE_HELP = 'Gains the listed attack bonus when the fight is at this time of day.';

export const TRAIT_NAMES: Record<keyof typeof ENEMY_TRAIT_HELP, string> = {
  snatch: 'Snatch',
  hoard: 'Hoard',
  creeping: 'Creeping',
  captain: 'Captain',
  braced: 'Braced',
  spores: 'Spores',
  regrow: 'Regrow',
  web: 'Web',
  lurk: 'Lurk',
  flutter: 'Flutter',
  slippery: 'Slippery',
  skitter: 'Skitter',
  toll: 'Toll',
  snap: 'Snap',
  prowl: 'Prowl',
  nineLives: 'Nine lives',
};

export const ENEMY_TRAIT_HELP = {
  snatch: "when it strikes a creature that survives, it knocks that creature's gear into your discard pile.",
  hoard: '+1 attack each time a magpie snatches gear.',
  creeping: 'Grows +1 health after each enemy turn.',
  captain: 'Every third turn, calls a magpie into the row with the most room.',
  braced: 'Takes 1 less damage from each hit, to a minimum of 0.',
  spores: 'Never strikes. After each enemy turn, deals 1 damage to the front creature in its row, or Burdock if the row is empty.',
  regrow: 'Never strikes. Every third enemy turn, grows a Stalk in front if none stands there, then deals 1 damage to the front creature of each occupied row.',
  web: 'A creature it strikes, and that survives without a guard, misses its next attack.',
  lurk: 'Takes no damage from anything while none of your creatures is in its row.',
  flutter: 'Strikes the creature at the back of its row instead of the front.',
  slippery: `Takes at most ${SLIPPERY_MAX} damage from each hit.`,
  skitter: 'After each enemy turn, moves to the row with the fewest of your creatures, if there is room.',
  toll: `Never strikes. Every third enemy turn, deals ${TOLL_DAMAGE} damage straight to Burdock.`,
  snap: `Never strikes. The first creature played or moved into its row takes ${SNAP_DAMAGE} damage, and the trap is spent.`,
  prowl: `Three moves in turn. Stalk: marks the row with the most of your creatures. Pounce: ${POUNCE_DAMAGE} damage to the front creature there, and any left over to Burdock. Swipe: ${SWIPE_DAMAGE} damage to the front creature of every row, and to Burdock if her own row is empty.`,
  nineLives: `The first time she is beaten, she springs up again with ${NINE_LIVES_HEALTH} health.`,
};
