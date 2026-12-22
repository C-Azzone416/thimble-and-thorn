# Thimble & Thorn

A woodland roguelike deckbuilder. Burdock the badger leads a small band from the hedge at a field's edge into the old forest, arming small creatures with things people dropped.

This is the first playable slice: **The Hedge**, one area with three fights, one other stop and a boss.

## Play it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run hooks:install  # enable pre-push checks
npm test           # rules tests, a bot that plays 120 runs, and screen smoke tests
npm run build      # production build in dist/
npm run build:preview  # one self-contained HTML page in dist-single/
```

Add a seed on the title screen (or leave it blank) to replay the same run.

## How a fight works

- **Rows are forest layers:** canopy, understory, forest floor and roots, painted as one scene behind the board. Each row has three spots on each side: front, middle and back.
- **Placing creatures:** you choose the row and the spot. A creature can stand in any layer, but gets +1 attack in its home layer (printed on the card). Put tough creatures at the front and small ones behind them.
- **Burdock is your life total.** He sits in his den below the board. An enemy with no creature in front of it strikes Burdock.
- **Acorns** pay for cards. You get 3 a turn and draw 5 cards.
- **End turn:** your creatures strike first, row by row, hitting the front enemy in their row (or the nearest row that has one); Volley creatures hit the enemy at the back instead. Then each enemy strikes the creature at the front of its row, or Burdock if the row is empty.
- **Gear** goes on one creature. If the creature is knocked out, its gear goes back to your discard pile.
- **Hedge-keeper:** once per fight Burdock can give a creature +2 health.
- **After a non-boss victory**, Burdock recovers 1 health, up to his maximum.

### Keywords

| Keyword | Meaning |
| --- | --- |
| Burrow | May be played under an ally; emerges when its host is knocked out |
| Den | +1 attack for each other creature in its row |
| Scurry | Once per turn, may move to a neighbouring row |
| Prickly | Deals 1 damage back to whatever strikes it |
| Thick skin | Takes 1 less damage from each hit |
| Pierce | Extra damage carries on to the next enemy in the row |
| Volley | Shoots past the enemy front and strikes the enemy at the back of the row |
| Dawn/Day/Dusk/Night-wake | A bonus that only applies at stops of that time of day |

**Hazelnuts** are run money, earned in fights and spent at the trader.

## The Hedge

- Map: Fight → Fight (pick one of two) → Lost and found / Rest / Trader (two offered) → Fight (pick one of two) → Boss. Every path has three fights.
- Enemies: Bindweed (grows each turn), Magpies (snatch gear), Barn rats.
- Boss: **Glint**, the magpie captain (21 health). Calls a magpie every third turn and gains 1 attack each time a magpie snatches gear.
- Starting deck (10): Tansy (wren), Sloe (stoat), Fennick ×2 (dormouse), Pebble (toad), Hob (hedgehog), Pin Lance, Thimble Helm, Dewfall, Thrown Acorn.

## Code layout

```
src/game/   rules engine, plain TypeScript, no DOM
  rng.ts      seeded random numbers (every shuffle and map roll)
  cards.ts    all player cards and rest-stop upgrades
  enemies.ts  enemies and encounters
  fight.ts    fight rules: play, scurry, Burdock's ability, end turn
  run.ts      the map, rewards, rest, trader
  bot.ts      a greedy test player used to check runs finish and to watch balance
src/ui/     React screens
src/art/    placeholder art for nine cards and enemies
```

All rules functions take a state and return a new one, so they are easy to test and to save. The run autosaves to this browser's local storage when Web Locks and storage are available. Continue reads the latest save. If another tab advances first, return to Menu and continue from there. If autosave is unavailable, stay in the tab to keep playing. Reloading may lose progress.

## Art

Thirty pieces have code-drawn **placeholders**: twenty-eight cards (the creatures Burdock, Tansy, Sloe, Delve, Fennick, Pebble, Hob, Wick, Bracken, Ash, Clover, Hush, Thistledown and Sorrel; the gear Pin Lance, Thimble Helm, Button Shield, Wool Cloak, Latch Hammer, Bottlecap Buckler and Hazel Sling; and the tricks Dewfall, Thrown Acorn, Forage, Rally Call, Bramble Snare, Hedge Mend and Gust) and the enemies Glint and Bindweed. They share one flat style (one soft light from the upper left, one earth-tone palette plus one accent colour per piece, a single outline weight, no textures). They are placeholders until real paintings arrive from the owner or an artist, and then the paintings replace them. Glint and Bindweed art isn't shown anywhere yet, because fight tokens show no art. Every card now has a placeholder; the layered "painting to come" fallback only shows for cards added later. The target look for the final art is painted storybook realism: upright animal folk in cloaks and armour with weapons made from found human things, not cartoon.

Everything here is original: names, keywords, currency, card frame and characters.

## Later

Desktop and Steam builds are planned through Tauri once the web version settles.
