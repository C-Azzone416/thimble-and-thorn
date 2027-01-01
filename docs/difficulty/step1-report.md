# Step 1: approved difficulty, deck and time rules

Implemented in `act3/difficulty`; uncommitted for coordinator review. The owner approved this step. Step 2 remains unbuilt. Baseline is the assigned branch before these edits (prior fight-number tuning plus merged card pictures/house v3). No branch switch, commit, push, merge, build, browser execution, save-folder or main-checkout write.

## Whole-run before → after (60 seeds per row)

Money is mean hazelnuts remaining at the end, including defeats; the next column separates winning runs so early losses cannot hide a large winning wallet. Rest counts are heal / improve / free removal totals across all 60 runs. Both combat players share the same route and deck-choice policies within each version.

| Player / route | Wins before → after | End money before → after | Winning-run money before → after | Rest choices before → after | Paid removals before → after | Skips after |
|---|---:|---:|---:|---|---:|---:|
| greedy / safe | 15/60 → 7/60 | 27.3 → 28.1 | 32.5 → 41.4 | 48 / 42 / 0 → 82 / 48 / 7 | 0 → 0 | 31 |
| greedy / random | 6/60 → 6/60 | 37.3 → 39.2 | 38.2 → 62.7 | 30 / 23 / 0 → 85 / 33 / 4 | 0 → 0 | 30 |
| greedy / risky | 0/60 → 2/60 | 35.3 → 43.4 | — → 47.0 | 13 / 15 / 0 → 71 / 28 / 5 | 0 → 0 | 25 |
| lookahead / safe | 58/60 → 58/60 | 32.9 → 30.8 | 32.6 → 31.6 | 6 / 128 / 0 → 70 / 67 / 80 | 0 → 20 | 75 |
| lookahead / random | 60/60 → 55/60 | 55.6 → 50.5 | 55.6 → 48.8 | 4 / 83 / 0 → 66 / 60 / 79 | 0 → 11 | 84 |
| lookahead / risky | 57/60 → 50/60 | 66.3 → 80.8 | 65.1 → 77.8 | 9 / 71 / 0 → 66 / 57 / 71 | 0 → 6 | 104 |

Money left is still substantial for some successful routes, especially the fight-heavy planner. This does not prove money is tight enough for the owner. Many routes avoid shops. The 10–25% simple-bot guide is roughly met by safe/random routes; risky is below it in this cohort. Planner results remain much higher; human play decides.

The after bots use a small shared deck policy to exercise the new choices: at 16+ cards, skip an ordinary first offer; at 14+ cards, thin an unseasoned Thrown Acorn, Thimble Helm, Pin Lance or Fennick when available. At a rest heal at 16 health or less, otherwise thin, otherwise improve a creature. At a trader prefer the pouch, keep 10 nuts after a removal and only thin while less than 5 health is missing. This is deliberately simple and makes zero paid removals for the simple bot in this cohort; the planner exercises paid removals. Before used the old take-all/no-removal policy. These are version comparisons, not an isolated causal estimate of combat tuning.

## Fight costs: fixed reference decks, before → after

Each cell is **health lost / creature knockouts / turns**. Knockouts put the creature back in discard, not permanently out of the deck. Same 40 seeds and equally represented four times per encounter, same full 24 starting health, same 10/15/18-card reference decks in each act. Baseline fixed results are preserved in `after.json` from the previous tuning pass, whose fight definitions match this assignment’s starting point; new results are `step1-combat-after.json`. These controlled samples do not include new shop/rest decisions or cumulative losses. Actual-route health costs, boss arrival health, defeats and fight lengths are in `step1-before.json` and `step1-after.json`.

| Act / fight | Simple before → after | Planner before → after |
|---|---|---|
| 1 / creep | 2.0 / 0.0 / 2.2 → 2.0 / 0.0 / 2.2 | 0.5 / 0.0 / 2.0 → 0.5 / 0.0 / 2.0 |
| 1 / magpieRaid | 4.0 / 1.1 / 2.2 → 4.0 / 1.1 / 2.2 | 0.0 / 0.7 / 2.1 → 0.0 / 0.7 / 2.1 |
| 1 / barnRats | 3.6 / 0.0 / 2.0 → 3.6 / 0.0 / 2.0 | 0.2 / 0.2 / 2.0 → 0.2 / 0.2 / 2.0 |
| 1 / scatteredThieves | 3.5 / 0.7 / 2.1 → 3.5 / 0.7 / 2.1 | 2.5 / 0.1 / 2.0 → 2.5 / 0.1 / 2.0 |
| 1 / tangleThief | 6.1 / 1.5 / 3.0 → 6.1 / 1.5 / 3.0 | 3.1 / 0.9 / 2.6 → 3.1 / 0.9 / 2.6 |
| 1 / chokedHollow | 4.9 / 1.3 / 3.6 → 4.9 / 1.3 / 3.6 | 2.7 / 1.3 / 3.3 → 2.7 / 1.3 / 3.3 |
| 1 / brambleScreen | 6.7 / 0.9 / 3.2 → 6.7 / 0.9 / 3.2 | 1.6 / 1.8 / 3.2 → 1.6 / 1.8 / 3.2 |
| 1 / glintsHoard | 8.0 / 4.7 / 5.0 → 8.0 / 4.7 / 5.0 | 3.5 / 3.4 / 4.7 → 3.5 / 3.4 / 4.7 |
| 2 / mossyHollow | 4.5 / 0.3 / 2.0 → 4.5 / 0.3 / 2.0 | 3.3 / 0.0 / 2.0 → 3.3 / 0.0 / 2.0 |
| 2 / sporeRing | 7.0 / 0.1 / 2.9 → 7.0 / 0.1 / 2.9 | 0.6 / 0.9 / 2.9 → 0.6 / 0.9 / 2.9 |
| 2 / beetleWall | 7.8 / 0.5 / 3.3 → 7.8 / 0.5 / 3.3 | 3.5 / 0.5 / 3.0 → 3.5 / 0.5 / 3.0 |
| 2 / weaselRun | 4.5 / 0.3 / 2.0 → 7.2 / 0.5 / 2.6 | 3.3 / 0.0 / 2.0 → 3.4 / 0.5 / 2.1 |
| 2 / sunkenHollow | 4.7 / 0.5 / 2.9 → 4.7 / 0.5 / 2.9 | 0.5 / 0.7 / 2.6 → 0.5 / 0.7 / 2.6 |
| 2 / morelsRing | 11.6 / 0.7 / 4.4 → 11.6 / 0.7 / 4.4 | 3.3 / 0.9 / 4.1 → 3.3 / 0.9 / 4.1 |
| 3 / brokenWindow | 8.6 / 0.7 / 3.5 → 8.6 / 0.7 / 3.5 | 2.5 / 1.0 / 3.1 → 2.5 / 1.0 / 3.1 |
| 3 / skirtingRun | 8.2 / 0.5 / 3.2 → 8.2 / 0.5 / 3.2 | 1.3 / 0.9 / 2.7 → 1.3 / 0.9 / 2.7 |
| 3 / mothWardrobe | 6.2 / 0.5 / 3.1 → 8.8 / 0.9 / 3.6 | 2.4 / 0.6 / 2.9 → 3.0 / 1.5 / 3.5 |
| 3 / cobwebStair | 9.2 / 1.6 / 3.9 → 9.2 / 1.6 / 3.9 | 3.9 / 1.4 / 3.3 → 3.9 / 1.4 / 3.3 |
| 3 / stoppedClock | 11.6 / 1.0 / 4.0 → 11.6 / 1.0 / 4.0 | 4.4 / 1.6 / 3.9 → 4.4 / 1.6 / 3.9 |
| 3 / baitedCellar | 12.4 / 0.6 / 3.7 → 12.4 / 0.6 / 3.7 | 5.3 / 1.5 / 3.3 → 5.3 / 1.5 / 3.3 |
| 3 / linenChest | 12.4 / 0.9 / 3.7 → 12.4 / 0.9 / 3.7 | 3.0 / 1.8 / 3.6 → 3.0 / 1.8 / 3.6 |
| 3 / lockedPantry | 12.2 / 0.4 / 3.9 → 12.2 / 0.4 / 3.9 | 1.7 / 0.7 / 3.2 → 1.7 / 0.7 / 3.2 |
| 3 / cindersHearth | 12.4 / 3.1 / 6.4 → 12.4 / 3.1 / 6.4 | 3.1 / 1.7 / 5.5 → 3.1 / 1.7 / 5.5 |

Hedge opening fight is unchanged. The added canopy weasel brings Weasel Run to 7.2 health cost versus Spore Ring 7.1, followed by Beetle Wall 7.8 in later Wildwood columns. The added canopy moth brings Moth Wardrobe to 8.8, close to Skirting Run 8.2 and Cobweb Stair 9.2. Neither adds enemy health. Length rises about 0.6 turns for Weasel Run and 0.5 for Moth Wardrobe. Bosses peak in combined health/knockout cost for the simple reference decks; Cinder essentially ties the hardest ordinary House fight on health alone and loses more creatures. This is an improved approximate curve, not a proof that every draw, fork or skilled-player sequence is strictly harder. The planner’s curve still has dips.

## Disjoint seeds 1001–1080: restricted-deck checks

| Route | Restriction | Wins / 80 |
|---|---|---:|
| safe | normal | 21 |
| safe | {'volley': 'never'} | 13 |
| safe | {'pouch': 'never'} | 9 |
| safe | {'houseCards': 'never'} | 20 |
| random | normal | 9 |
| random | {'volley': 'never'} | 8 |
| random | {'pouch': 'never'} | 2 |
| random | {'houseCards': 'never'} | 9 |
| risky | normal | 6 |
| risky | {'volley': 'never'} | 8 |
| risky | {'pouch': 'never'} | 1 |
| risky | {'houseCards': 'never'} | 7 |

All 960 runs terminated. No-Volley disables Volley play and selection; no-pouch forbids it; no-house-cards excludes House-only card selections. The matched 360-run cohorts are correlated across routes; 60 seeds do not establish a precise win probability, and changed map generation means same seed does not mean same route.

## Every Step 1 rule/number change

| Rule | Before | After |
|---|---|---|
| Skipping reward/found card | 0 nuts | 2 nuts |
| Trader removal | Hedge 8; later 25 | 8,12,16,20,24,24… across all acts |
| Free rest removal | unavailable | one card instead of heal/improve; no paid-price increase |
| Rest healing | up to 8 | up to 8, unchanged |
| Hedge common / gear / uncommon prices | 6 / 7 / 9 | 10 / 12 / 16 |
| Later ordinary prices | 20 / 24 / 28 | unchanged |
| Ordinary fight healing | 1 | 0 |
| Act-entry heal into Wildwood / House | 6 / 12 | 3 / 4 |
| Weasel Run enemy count | 3 | 4 (one canopy weasel at slot 1) |
| Moth Wardrobe enemy count | 3 | 4 (one canopy moth at slot 1) |
| Wildwood normal middle fights | shared pool across columns | Spore Ring/Weasel Run early; Beetle Wall late |
| Glint / Morel / Cinder time | night / night / night | day / dusk / night |
| Ordinary time draws | equal chances | weights 50% day,20% dawn,20% dusk,10% night, then distinct forks |
| Dawn removal | ordinary | half price, rounded up; one paid removal per shop |
| Dusk stock | ordinary | one item 25% cheaper, rounded up |
| Night stock | random | guaranteed uncommon + gear, those two 25% dearer, rounded up |
| Creature shop offers | random | existing matching wake creatures favored; at least one off-time creature |
| Route healing | rests could be absent | every route has a rest in column 2 or later |
| Save rule version | 2 | 3; older runs declined with restart notice |

All enemy health/attacks and other payouts stay at the previously tuned numbers. Special marked fights keep their up-to-3 healing. Shop prices and bargain/premium flags are stored in the checkpoint. Tansy/Sloe may return at dawn/dusk shops, because no new wake creatures are in this step; day has no matching wake creature yet. Night can offer two matching creatures plus an off-time creature; dawn/dusk have only one distinct matching creature available.

## Times after the fork constraint

Exact independent 50/20/20/10 frequencies cannot coexist with requiring three simultaneous alternatives to have different times. The implementation uses those draw weights, then assigns different times to each fork destination, including shortcuts. Openers stay dawn to preserve the opening fight; boss times are fixed. These measured middle-stop percentages exclude both.

| Act | Day | Dawn | Dusk | Night |
|---|---:|---:|---:|---:|
| hedge | 41.6% | 23.5% | 23.6% | 11.3% |
| wildwood | 43.4% | 22.2% | 21.7% | 12.7% |
| house | 42.9% | 22.1% | 22.8% | 12.2% |

300 maps per act; day remains commonest and night rarest. Map generation retains the one-game-RNG-draw invariant. Every route’s rest and all fork times are checked, including 80 seeds in the House. Rest guarantees slightly change map variety: average Wildwood routes 4.17 rather than the old test’s arbitrary 4.2 minimum; the broad variety assertion now requires >4 while exact 2–8 route and per-route fight limits remain.

## Proof and browser handoff

Given/When/Then was written first in `step1-scenarios.md` and `step1.test.ts`, initially 9 missing-behavior failures and one pass. Final focused checks cover actual mutations and errors, rounding, persisted stock, price growth/cap across acts, free thinning, malformed counters, new save/resume, older-save notice, UI choices, map geometry/RNG/route rules and existing combat forecasts/logs. Focused run: 239 passed, 1 intentionally skipped. Additional measurement tests passed. `tsc --noEmit --incremental false -p e2e/tsconfig.json` (includes app/unit/browser specs) and `git diff --check` pass. Installed Vite/Vitest/TypeScript versions only; no downloads or full suite/build.

Browsers were not run, as requested. Coordinator should run:

- New `e2e/difficulty-step1.spec.ts`: map health/rest/boss/effects; four shop times and persisted prices; rest thinning/save-resume; card names and rule text ranges, at **1280×600 and 1440×900**.
- Expanded `e2e/hand-readable.spec.ts`: ordinary/seasoned full hand and trader/reward pictures, names and rules at both sizes.
- Updated `e2e/stop-copy.spec.ts`, `reward-health.spec.ts`, `first-fight-hint.spec.ts`, `run-journeys.spec.ts`, `wildwood-services.spec.ts` for no ordinary healing / free rest removal / skip income.
- Existing map-random/map-followups/view-map and save specs: integration regression checks for the new map text and restart behavior. No screenshots or visual pass is claimed.

Need independent review of the final uncommitted diff and coordinator-run browsers before integration. Step 2 remains absent: no additional wake creatures/abilities, no time effects at rest/lost-and-found, no night-fight surcharge/reward. No art files changed.

## Reproduce measurements

```sh
STEP1_STUDY=recheck node_modules/.bin/vitest run --config docs/difficulty/vitest.config.mjs --configLoader native src/game/__tests__/step1-study.test.ts
STEP1_STUDY=recheck node_modules/.bin/vitest run --config docs/difficulty/vitest.config.mjs --configLoader native src/game/__tests__/step1-map-study.test.ts
DIFFICULTY_STUDY=step1-combat-recheck STUDY_FIXED_ONLY=1 STUDY_SEEDS=60 node_modules/.bin/vitest run --config docs/difficulty/vitest.config.mjs --configLoader native src/game/__tests__/difficulty-study.test.ts
DIFFICULTY_STRESS=step1 node_modules/.bin/vitest run --config docs/difficulty/vitest.config.mjs --configLoader native src/game/__tests__/difficulty-stress.test.ts
```

A recheck measures current rules; it does not recreate the frozen pre-Step-1 baseline. Do not overwrite baseline files.

Final gameplay source SHA-256:

- `src/game/run.ts`: `6934427be3a18131dcad44749b06464ef3533589b26ca49669772a6a943bdbd2`
- `src/game/mapgen.ts`: `fcbed09d173b56b3e2cc7d7082d3e80b8db022ad7b0508eb76a149478ca8fd66`
- `src/game/enemies.ts`: `c6d06a7657470b81ac1989e48493b1eb21312908da5a418153c458ee68c0fb1f`
- `src/game/bot.ts`: `c75fc271056f3aceb1043d345294d9d58ca55f456897210ffb88c4697b156dec`
- `src/game/balance.ts`: `84e83f00149949b85991b524b31ae9104ba6dab0f917e3cdb29cfea39d67db33`
- `src/game/save-validation.ts`: `7075bfceae8bbf58b3bb05740e7e30a7cbd4e2a424a3951fcbae10fc66002df3`
