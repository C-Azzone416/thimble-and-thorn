# Act 3 art list

Every picture Act 3 needs. All are drawn and in `src/art/`; the owner has not approved them yet.

**To change one:** replace `src/art/<name>.svg`. The game finds it by its file name, with no code change. The [art notes](../art-notes.md) say which way creatures face and what must stay in view.

Setting: a tiny-hero view of a woodland cottage in disarray, at night, with the forest taking it back. Dusty blue moonlight, warm ember light, ivy through broken windows, moss, ferns and roots among things knocked over. Household things tower over the animals.

## Enemy portraits

`viewBox="0 0 200 150"`, `width="200" height="150"`, `preserveAspectRatio="xMidYMid slice"`, like `weasel.svg`. Shown small, so one clear figure with its face away from the edges.

| File | Shows |
|---|---|
| `webSpider.svg` | A long-legged house spider hanging in a corner web, silk between the front legs |
| `potSpider.svg` | A stout, dark violet spider with orange knees, facing us from the mouth of a clay flowerpot tipped on its side. Must not look like the web spider: round, low and front-on, not long-legged and hanging. Exactly eight legs, each jointed and clearly joined to the body, all in view. Two large amber eyes; no clusters of eyes, eggs or dots, and no small spiders |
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
| `map-house.svg` | `viewBox="0 0 1000 360"`, `preserveAspectRatio="none"` | The cottage inside, seen from above and a little aside, with the forest moving in: ivy pouring through the broken window on the left; a torn rug and broken floorboards with moss, seedlings and thick roots across the middle; a fallen shelf with tipped jars and books along the far wall; ferns, mushrooms and knocked-over things along the near edge; the glowing hearth on the right behind the boss stop |

Stops can sit almost anywhere, as on `map-wildwood-open.svg`, so the whole middle must be quiet and low in contrast: keep bright greens, mushrooms and knocked-over things to the edges, and roots darker than the route lines. The first stop is near x 70, y 180 and the boss near x 930, y 180. Lines and names are drawn by the game; put no text in the picture. One file is enough: the Wildwood's second map file only serves old saves.

## Fight backgrounds

`viewBox="0 0 1200 800"`, `preserveAspectRatio="none"`, like `forest-tiers-wildwood.svg`. Three equal bands that meet the three rows: Canopy 0–267, Undergrowth 267–533, Roots 533–800. Cards cover the middle, so keep it dark and calm and put detail at the band edges.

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
| `struckMatch.svg` | Struck Match | A burning match held up like a torch in a small paw, sparks flying |

Total: 16 files.
