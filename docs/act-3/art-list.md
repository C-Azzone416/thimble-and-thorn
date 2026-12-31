# Act 3 art list

Every picture Act 3 needs. The game runs today on simple stand-ins named `src/art/placeholder-<name>.svg`.

**To replace one:** add the finished picture as `src/art/<name>.svg`. The game uses it as soon as the file exists, with no code change. Then delete the placeholder.

Setting: a tiny-hero view of an abandoned cottage at night. Dusty blue moonlight, warm ember light, ivy through broken windows. Household things tower over the animals.

## Enemy portraits

`viewBox="0 0 200 150"`, `width="200" height="150"`, `preserveAspectRatio="xMidYMid slice"`, like `weasel.svg`. Shown small, so one clear figure with its face away from the edges.

| File | Shows |
|---|---|
| `webSpider.svg` | A long-legged house spider hanging in a corner web, silk between the front legs |
| `clothesMoth.svg` | A pale, dusty gold moth in flight over a chewed woollen sleeve |
| `silverfish.svg` | A sleek silver silverfish, three tail bristles, slipping between book pages |
| `houseRat.svg` | A big dark house rat squeezing out of a hole in the skirting board. Must not look like the barn rat |
| `deathwatch.svg` | A brown deathwatch beetle on the face of a mantel clock, both hands near twelve |
| `mousetrap.svg` | An old, rusty, set mousetrap with a crumb of cheese. A thing, not a creature |

## Boss portrait

Same size as the enemy portraits.

| File | Shows |
|---|---|
| `cinder.svg` | Cinder, a huge smoke-grey house cat, low by the grate, ember light in her eyes and along her back. The largest and most threatening figure in the game |

## Map

| File | Size | Shows |
|---|---|---|
| `map-house.svg` | `viewBox="0 0 1000 360"`, `preserveAspectRatio="none"` | The cottage inside, seen from above and a little aside: broken window on the left, floorboards, rug and shelves across the middle, the glowing hearth on the right behind the boss stop |

Stops can sit almost anywhere, as on `map-wildwood-open.svg`, so the whole middle must be quiet and low in contrast. The first stop is near x 70, y 180 and the boss near x 930, y 180. Lines and names are drawn by the game; put no text in the picture. One file is enough: the Wildwood's second map file only serves old saves.

## Fight backgrounds

`viewBox="0 0 1200 800"`, `preserveAspectRatio="none"`, like `forest-tiers-wildwood.svg`. Four bands that meet the four rows: rafters 0–200, shelves 200–418, floorboards 418–612, cellar 612–800. Cards cover the middle, so keep it dark and calm and put detail at the band edges.

| File | Used at | Shows |
|---|---|---|
| `forest-tiers-house.svg` | Dawn, day | Thin dusty daylight through a broken, ivy-grown window: beams, shelves of jars and books, floorboards, stone cellar |
| `forest-tiers-house-night.svg` | Dusk, night | The same room by moonlight with ember glow low on one side |

## Card art

`viewBox="0 0 200 150"`, same settings as the enemy portraits.

| File | Card | Shows |
|---|---|---|
| `crickle.svg` | Crickle, house cricket | A cheerful cricket fiddling on a warm brick by the hearth |
| `umber.svg` | Umber, long-eared bat | A brown long-eared bat swooping from a rafter, ears huge |
| `sardineTin.svg` | Sardine Tin | A sardine tin with its lid rolled back, worn as armour on a red thread strap |
| `dustSheet.svg` | Dust Sheet | A corner of a white dust sheet thrown over a small hidden animal, only its feet showing |
| `struckMatch.svg` | Struck Match | A burning match held up like a torch, sparks flying |

## Row labels

The labels are text drawn by the game (Rafters, Shelves, Floorboards, Cellar). No pictures are needed.

Total: 15 files.
