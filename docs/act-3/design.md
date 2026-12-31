# Act 3: The Old House

Status: draft for the owner. Theme and art are not approved yet. Exact numbers live in `src/game/enemies.ts` and `src/game/cards.ts`; the ones here match them as of this draft.

## The place

Past the Wildwood stands an empty cottage. The thimbles, buttons and pins the band fights with all came from here. Everything is huge: a teacup is a bath, a hearthrug is a field. Dusty moonlight comes through broken panes with ivy in them, and one ember still glows in the grate.

The three rows are the same as in the first two acts: Canopy, Undergrowth and Roots. Only the picture behind them and the small captions on the signs change: "Cobwebs in the rafters", "Ferns and moss through the floor" and "Under the floorboards". A card that says "Roots" must match the sign on the row.

## How the run changes

- Act 1 is The Hedge, Act 2 The Wildwood, Act 3 The Old House. The act number shows on the map, in fights and on the crossing screens.
- Beating Mother Morel opens a crossing screen to Act 3 instead of ending the run. Beating Cinder wins the run.
- Deck, health, hazelnuts and the acorn pouch carry over. Burdock rests at the crossing for up to 12 health, against 6 at the first one.
- The map uses the same generator as the first two acts: one opener, four columns of branching stops, one boss. It always has a trader, and may have one risky fight that can always be avoided.
- House fights pay 14 to 18 hazelnuts and the risky one 24, against 10 to 16 in the Wildwood. Trader prices stay at the Wildwood's.
- Stops have house names, for example Sewing box (lost and found), Ember hearth (rest) and Dresser trader.

## Enemies

Each asks the deck one new question.

| Enemy | Rule on the card | The question |
|---|---|---|
| Web spider | Web: a creature it strikes misses its next attack. | Can you win when your front creature does not hit back? |
| Pot spider | Lurk: takes no damage unless one of your creatures is in its row. | Will you put a creature in harm's way to reach it? |
| Clothes moth | Flutter: strikes the creature at the back of its row. | Is your back spot safe? |
| Silverfish | Slippery: takes at most 2 damage from each hit. | Have you more than one big hitter? (Braced asks the opposite.) |
| House rat | Skitter: after each enemy turn, moves to the row with the fewest of your creatures. | Can you cover every row? |
| Deathwatch beetle | Never strikes. Toll: every third enemy turn, deals 3 damage straight to Burdock. | Can you win quickly, or reach the back? |
| Mousetrap | Never strikes. Snap: the first creature to enter its row takes 4 damage, and the trap is spent. | What do you send in first? |

## Boss: Cinder, the house cat

Cinder repeats three moves. Her intent shows the move for this turn and names the one after it.

1. **Stalk.** She does not strike. She picks the row with the most of your creatures and marks it; between equal rows, the topmost.
2. **Pounce.** She lands in the marked row and hits its front creature for 6. Damage left over carries on to Burdock. The player has a whole turn to put someone sturdy there, use a guard or move the weak away.
3. **Swipe.** The front creature of every row takes 2. If her own row is empty, Burdock takes it.

**Nine lives:** the first time she is beaten she springs up again with 18 health. Glint grows bolder and Mother Morel regrows; Cinder has to be beaten twice.

Two more bosses can join later. The house keeps a list of boss fights (`HOUSE_BOSSES` in `src/game/mapgen.ts`) and the map picks one; the map stores its choice, so a saved run keeps its boss. This work adds only Cinder.

## New cards

All appear only in the Old House.

| Card | Kind | Text | Why it earns a place |
|---|---|---|---|
| Crickle, house cricket | Creature, undergrowth, 2 | When played, every creature in its row gets +1 attack for this fight. | Turns many small creatures into an answer to silverfish. |
| Umber, long-eared bat | Creature, canopy, 3 | Scurry. Pierce. | Chases rats and cuts through screens. |
| Sardine Tin | Gear, 2 | Ignores the first 2 hits it takes. | Holds the row Cinder marks. |
| Dust Sheet | Trick, 1 | A creature ignores the next hit it takes. | A direct reply to an announced pounce. |
| Struck Match | Trick, 2 | Deal 2 damage to an enemy and every other enemy in its row. | Clears crowded rows; full value against silverfish. |

No fight needs any one of them. The balance bot checks a deck that never takes them.

## Scenarios

Each has a test in `src/game/__tests__/act3.test.ts` that runs the product code. The test names start with these headings. The browser tests `e2e/old-house.spec.ts` and `e2e/run-journeys.spec.ts` cover the screens and one full run through all three acts.

**Beating Mother Morel leads to Act 3**
Given a run in the Wildwood's boss fight, when the last enemy is driven off, then the crossing screen for the Old House shows, and continuing opens the house map with the same deck, hazelnuts and pouch and with the rest applied.

**Beating Cinder wins the run**
Given a run in the house's boss fight, when the last enemy is driven off, then the run ends in victory.

**An unfinished run from an older version is set aside**
Given an unfinished run saved while fights had four rows, when the game opens, then no part of it loads, the title screen says it is from an older version, and a new run can be started. (`older-runs.test.ts`, `e2e/save.spec.ts`)

**A three-row run saves and resumes**
Given a run in any act, when it is saved, loaded and played on, then everyone stands where they stood and it ends as it would have without the save. (`three-rows-saves.test.ts`)

**A saved Act 3 fight resumes**
Given an Act 3 fight with a webbed creature or a marked row, when it is saved, loaded and played on, then it goes exactly as it would have without the save.

**Rows keep one name in every act**
Given a fight in any act, when the board, a message, the combat log or an enemy's intent names a row, then it says Canopy, Undergrowth or Roots.

**The same seed gives the same map**
Given one seed, when two runs reach Act 3 by the same play, then their maps are identical. The Hedge and Wildwood maps for a seed do not change.

**Web**
Given a spider facing a creature that survives its strike, when the next turn ends, then that creature does not attack that turn, and attacks again the turn after if it was not struck again. A guarded hit does not web.

**Flutter**
Given two creatures in a moth's row, when it strikes, then the back one takes the hit.

**Slippery**
Given a silverfish, when a hit of 5 lands, then it loses 2. A hit of 1 costs it 1.

**Lurk**
Given a pot spider in a row where you have no creature, when anything hits it, then it takes no damage and the log says why. Once a creature of yours stands in its row, however it got there, every hit counts in full. When the last one there is knocked out, it is safe again. Its card says Hidden or Lurk to match, and a damage trick is refused when it is aimed at a hidden spider, or when hidden spiders are all it would hit, so the card is not wasted.

**Spiders are met often**
Given the house's fights, then more than half have a spider, and each kind is in at least three.

**Skitter**
Given a rat in a row you hold and an empty row, when the enemy turn ends, then the rat is in the emptier row. It stays if no other row has fewer of your creatures.

**Toll**
Given a deathwatch beetle, when the third enemy turn ends, then Burdock loses health even with every row blocked. On other turns nothing happens.

**Snap**
Given a mousetrap, when a creature is played or moved into its row, then it takes 4 damage and the trap is gone. A creature burrowed under another does not set it off.

**Cinder announces her moves**
Given Cinder, when she stalks, then she marks the row with the most of your creatures, and the next turn's intent names that row. When she pounces, damage beyond the front creature's health reaches Burdock.

**Her card says what she does this turn and next**
Given Cinder, when it is your turn, then her card names both moves and her attack number is what she deals this turn: 0 when she marks a row, 6 when she pounces, 2 when she swipes. The row she will mark is outlined, the marked row is filled in and signed, and the rows she hits light up for as long as she acts.

**A swipe reads as one move**
Given Cinder's third turn, when she swipes, then the log opens with "Cinder swipes every row." and every hit, guard and blow to Burdock after it is worded as part of the swipe. A row with nobody in it adds no line, unless it is her own, where the swipe reaches Burdock.

**A snared pounce is lost**
Given a marked row, when Cinder is snared, then the mark goes, she loses the pounce, and no row is marked while she swipes and then stalks.

**Nine lives**
Given Cinder at 1 health, when she is hit, then she is back with part of her health and the fight goes on. When that is gone too, she is driven off.

**A basic deck can finish**
Given bots that never take a house card, or never use Volley, when they play many seeds, then some of them win the run.
