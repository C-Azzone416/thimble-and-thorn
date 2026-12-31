# Step 1 acceptance — Given / When / Then (written before implementation)

Owner-approved scope, 31 December 2026. Browser specs are handed to the coordinator, not run here.

| Given | When | Then | Real test |
|---|---|---|---|
| A reward or found-card offer | Skip it | Gain 2 hazelnuts once; no card; leave the offer | step1.test.ts: skip |
| Paid removal count 0 through 5 in any act | Remove a real card at a day trader | Pay 8,12,16,20,24,24; increment across acts; invalid UID, small deck, insufficient funds and a second removal do not charge | step1.test.ts: paid removal |
| A rest | Choose heal, improve or remove | Exactly one choice; heal at most 8; improve one; free removal does not increase paid removal count | step1.test.ts: rest choices; step1-ui.test.tsx |
| A day shop in each act | Generate stock | Hedge prices 10/12/16; later 20/24/28 | step1.test.ts: prices |
| A dawn/dusk/night trader | Generate and visit it | Dawn removal half price once; dusk exactly one item discounted 25%, rounded up; night guarantees uncommon + gear each 25% dearer; stores prices on resume | step1.test.ts: shop times |
| Creature cards exist for both times in the act's pool | Generate a shop | Prefer matching wake creatures and always retain an off-time creature option | step1.test.ts: creature offers |
| A normal fight won while hurt | Leave it | No ordinary healing; special marked heals stay explicit | step1.test.ts: healing |
| A boss won while hurt | Enter the next act | Recover at most 3 then 4; keep money/deck/removal count | step1.test.ts: crossings |
| A fresh map in each act | Inspect it before the first choice | Glint day, Morel dusk, Cinder night; each fork's destinations have different times; each route contains a rest after the opener | step1.test.ts: map guarantees |
| Weighted ordinary-time draws | Draw many times | Before fork constraints, 50% day /20% dawn /20% dusk /10% night; fork constraints may change observed marginal shares | step1.test.ts: time weights |
| A map | Read it | Burdock health, rest locations and a plain effect sentence for every stop, boss time visible | step1-ui.test.tsx; e2e/difficulty-step1.spec.ts |
| A new run with paid removals, discounted stock or a fight | Save then resume | Preserve choices, costs and counters and continue deterministically | step1.test.ts: resume |
| An older-version run | Try to resume | Decline it with the existing short restart message | step1.test.ts: older saves; existing save-session tests |
| Both browser sizes 1280×600 and 1440×900 | Inspect all stop choices and cards | Names and rules remain visible; map details available before committing | e2e/difficulty-step1.spec.ts + hand-readable.spec.ts |
| Fixed reference decks and seeded full runs | Both bots play | Report health/creature/turn costs, wins, ending money, rest and paid-removal usage; no claim of human balance from a bot threshold | step1-study.test.ts |

Fight acceptance: opening Hedge stats unchanged; target smooth pressure across stages using existing attacks/enemy combinations, not added health; boss is the peak in combined health/creature cost. Record remaining deviations rather than silently treating approximate bands as exact proof. Step 2 (new wake creatures, rest/lost-found time perks, night fight rules) stays out.
