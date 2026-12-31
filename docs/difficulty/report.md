# Difficulty measurements (31 December 2026)

Baseline source: 43ea442129e80284670cacefac7eded3dd9e61cf, three rows. Only installed tools; no builds, downloads, full suite, save access, or play-copy changes.

## Method

`difficulty-study.test.ts` is an opt-in harness. Run from this worktree:

```
DIFFICULTY_STUDY=recheck STUDY_SEEDS=60 node_modules/.bin/vitest run --config docs/difficulty/vitest.config.mjs --configLoader native src/game/__tests__/difficulty-study.test.ts
```

This command measures the currently checked-out fight numbers and writes `recheck.json`; it does not recreate the baseline. To recreate `before.json`, use the baseline enemies file from 43ea442 together with this harness and bot in an isolated authorized checkout. Preserve `before.json` rather than overwriting it during final checks. 60 matched seeds (1–60), three route policies (safe, random, risky), both players. This is 360 complete runs. Safe prefers noncombat stops, risky prefers fights with higher payouts, random uses independent deterministic route randomness. Reward/rest/shop policies are identical. All runs finish; none are silently counted as losses on timeout.

The additional controlled comparison uses 40 seeds per encounter, evenly across dawn/day/dusk/night. Within each act every encounter gets exactly the same reference deck at 24 health, without cumulative damage or rewards: the existing starter 10 cards; `newWildwoodRun`'s 15 cards; `newHouseRun`'s 18 cards with preset Sloe/Pebble upgrades. These are plausible reference decks, not measured median human decks. This avoids pretending survival-biased whole-run decks are comparable. Actual run data also records each fight by act, map column and encounter, including sample counts and deck size; all three acts and every available fight are covered in the controlled data.

Health cost is entry health minus final fight health, before postfight healing, including in-fight healing and capped death at zero. Creature cost counts ally knockouts on each committed action, including traps and enemy turns. It is not permanent card loss: knocked-out cards go to discard and may return in the same fight. Turns count committed enemy-turn advances only. Defeat samples are included, not dropped.

The extra player searches legal plays and targets plus Burdock's boost, rolls each candidate forward through greedy completion of the current turn and the next enemy turn, and scores health, living allies and remaining enemies. It does not search routes, future turns or move actions. It uses the deterministic simulator; this is a stronger test player, not a human skill estimate. Neither player tests economical deck purging. The greedy player still behaves exactly as before by default.

## Baseline

| Player | Safe | Random | Risky |
|---|---:|---:|---:|
| Greedy | 31/60 (52%) | 15/60 (25%) | 14/60 (23%) |
| One-turn planner | 60/60 | 60/60 | 60/60 |

Greedy fixed-deck health costs: Hedge opener 2.0, early forks 3.5–4.0, late forks 4.9–6.7, Glint 7.6. Wildwood opener 2.3, normal forks 4.5–6.0, Morel 11.6. House opener 2.9, early forks 5.2–5.7, late forks 8.8–9.2, Cinder 7.4. Sunken Hollow costs only 2.3 before its up-to-8 heal; Locked Pantry costs 15.7 before its up-to-8 heal. Both later openers are difficulty resets and Cinder is not the final act's peak. Every encounter's health, knockouts, turns, wins and sample counts is in `before.json`; summary chart in `index.html`.

A large deck is forgiving because each encounter freshly shuffles it, draws five each turn, uses only a few turns, and knocks creatures into discard rather than removing them. A 24-card deck mostly delays reshuffling rather than imposing an explicit cost. Cheap early purchases, free card offers, no payment for skipping, and recovery (rest 8; entry 6/12; special fights 8) reduce pressure further. This is an explanation from rules, not a controlled causal estimate. Proposed removal/skip/economy/time changes are **not implemented**.

## Targets and acceptance limits

The page's numerical health bands are suggestions translating the owner's curve, not owner-specified exact numbers. Scout's whole-run greedy goal is roughly 15–20%, with 10–25% a broad tuning band. Do not require every route or small sample to fall in it. Aim for successive fight steps to cost more, each boss to be the act peak, and next act's opener to approximate the preceding act's last ordinary fights. Same-column normal choices should be comparable; explicitly risky detours can differ. Check creature costs and lengths as well as health; avoid buying difficulty with health inflation. Planner wins expose weaknesses the greedy metric misses.

Final tuning and acceptance gaps follow below. Owner review is required before implementing any proposed economy/time/new rules. The parent publishes the proposal because this sandbox cannot write the shared artifact directory.

## Final number changes (complete list)

| Existing number | Before | After |
|---|---:|---:|
| Shieldback attack | 2 | 3 |
| Glint attack | 3 | 4 |
| Web spider attack | 2 | 3 |
| Pot spider attack | 3 | 4 |
| Silverfish attack | 2 | 3 |
| House rat attack | 3 | 4 |
| Cinder pounce damage | 6 | 7 |
| Cinder swipe damage in each row | 2 | 3 |
| Sunken Hollow win healing | 8 | 3 |
| Locked Pantry win healing | 8 | 3 |
| Mossy Hollow weasels (one added in canopy) | 2 | 3 |
| Sunken Hollow enemies (one weasel added in canopy) | 2 | 3 |
| Broken Window enemies (one web spider added in roots) | 2 | 3 |
| Locked Pantry house rats (undergrowth rat removed) | 2 | 1 |

All enemy health, rewards, shop prices, ordinary healing, entry healing, cards and map rules remain unchanged. This is existing stat/encounter-count/healing tuning only. Proposed economy/time rules are not implemented. New creatures/traits/resources are not introduced. The pantry loses one rat to keep its higher attack and smaller heal from making it a disproportionate trap.

## Final whole-run results (matched seeds 1–60)

| Player | Route | Before wins | After wins | After acts reached / beaten |
|---|---|---:|---:|---|
| greedy | safe | 31/60 | 15/60 | 60/47, 47/28, 28/15 |
| greedy | random | 15/60 | 6/60 | 60/38, 38/21, 21/6 |
| greedy | risky | 14/60 | 0/60 | 60/30, 30/11, 11/0 |
| lookahead | safe | 60/60 | 58/60 | 60/60, 60/60, 60/58 |
| lookahead | random | 60/60 | 60/60 | 60/60, 60/60, 60/60 |
| lookahead | risky | 60/60 | 57/60 | 60/60, 60/59, 59/57 |

The route cohorts are correlated (the same seeds), not independent estimates. Do not pool them into a precise win probability. A 60-seed proportion has wide uncertainty (roughly ±10–13 percentage points near the middle).

## Fixed-deck before → after costs (40 samples per encounter per player)

Each cell is **health lost / creature knockouts / turns**. Ordinary fights and bosses are identified by encounter name; risky detours are Sunken Hollow and Locked Pantry. The reference decks are deliberately unchanging within an act.

| Act · encounter | Greedy before | Greedy after | Planner before | Planner after |
|---|---:|---:|---:|---:|
| 1 · creep | 2.0 / 0.0 / 2.2 | 2.0 / 0.0 / 2.2 | 0.5 / 0.0 / 2.0 | 0.5 / 0.0 / 2.0 |
| 1 · magpieRaid | 4.0 / 1.1 / 2.2 | 4.0 / 1.1 / 2.2 | 0.0 / 0.7 / 2.1 | 0.0 / 0.7 / 2.1 |
| 1 · barnRats | 3.6 / 0.0 / 2.0 | 3.6 / 0.0 / 2.0 | 0.2 / 0.2 / 2.0 | 0.2 / 0.2 / 2.0 |
| 1 · scatteredThieves | 3.5 / 0.7 / 2.1 | 3.5 / 0.7 / 2.1 | 2.5 / 0.1 / 2.0 | 2.5 / 0.1 / 2.0 |
| 1 · tangleThief | 6.1 / 1.5 / 3.0 | 6.1 / 1.5 / 3.0 | 3.1 / 0.9 / 2.6 | 3.1 / 0.9 / 2.6 |
| 1 · chokedHollow | 4.9 / 1.3 / 3.6 | 4.9 / 1.3 / 3.6 | 2.7 / 1.3 / 3.3 | 2.7 / 1.3 / 3.3 |
| 1 · brambleScreen | 6.7 / 0.9 / 3.2 | 6.7 / 0.9 / 3.2 | 1.6 / 1.8 / 3.2 | 1.6 / 1.8 / 3.2 |
| 1 · glintsHoard | 7.6 / 4.6 / 5.0 | 8.0 / 4.7 / 5.0 | 2.9 / 2.7 / 4.6 | 3.5 / 3.4 / 4.7 |
| 2 · mossyHollow | 2.3 / 0.0 / 1.8 | 4.5 / 0.3 / 2.0 | 0.4 / 0.0 / 1.4 | 3.3 / 0.0 / 2.0 |
| 2 · sporeRing | 6.0 / 0.0 / 2.9 | 7.0 / 0.1 / 2.9 | 0.5 / 0.2 / 2.8 | 0.6 / 0.9 / 2.9 |
| 2 · beetleWall | 5.1 / 0.3 / 3.2 | 7.8 / 0.5 / 3.3 | 2.3 / 0.2 / 3.0 | 3.5 / 0.5 / 3.0 |
| 2 · weaselRun | 4.5 / 0.3 / 2.0 | 4.5 / 0.3 / 2.0 | 3.3 / 0.0 / 2.0 | 3.3 / 0.0 / 2.0 |
| 2 · sunkenHollow | 2.3 / 0.0 / 2.5 | 4.7 / 0.5 / 2.9 | 0.0 / 0.0 / 2.1 | 0.5 / 0.7 / 2.6 |
| 2 · morelsRing | 11.6 / 0.7 / 4.4 | 11.6 / 0.7 / 4.4 | 3.3 / 0.9 / 4.1 | 3.3 / 0.9 / 4.1 |
| 3 · brokenWindow | 2.9 / 0.2 / 2.6 | 8.6 / 0.7 / 3.5 | 0.3 / 0.2 / 2.3 | 2.5 / 1.0 / 3.1 |
| 3 · skirtingRun | 5.7 / 0.3 / 3.1 | 8.2 / 0.5 / 3.2 | 0.8 / 0.2 / 2.5 | 1.3 / 0.9 / 2.7 |
| 3 · mothWardrobe | 5.2 / 0.3 / 3.1 | 6.2 / 0.5 / 3.1 | 2.2 / 0.3 / 2.7 | 2.4 / 0.6 / 2.9 |
| 3 · cobwebStair | 5.5 / 1.1 / 3.8 | 9.2 / 1.6 / 3.9 | 2.4 / 0.9 / 3.1 | 3.9 / 1.4 / 3.3 |
| 3 · stoppedClock | 9.0 / 0.8 / 3.9 | 11.6 / 1.0 / 4.0 | 3.2 / 0.9 / 3.5 | 4.4 / 1.6 / 3.9 |
| 3 · baitedCellar | 8.8 / 0.4 / 3.7 | 12.4 / 0.6 / 3.7 | 3.3 / 0.7 / 3.2 | 5.3 / 1.5 / 3.3 |
| 3 · linenChest | 9.2 / 0.7 / 3.7 | 12.4 / 0.9 / 3.7 | 3.0 / 1.0 / 3.5 | 3.0 / 1.8 / 3.6 |
| 3 · lockedPantry | 15.7 / 0.5 / 4.3 | 12.2 / 0.4 / 3.9 | 4.1 / 1.2 / 3.7 | 1.7 / 0.7 / 3.2 |
| 3 · cindersHearth | 7.4 / 2.6 / 6.2 | 12.4 / 3.1 / 6.4 | 1.9 / 1.4 / 5.4 | 3.1 / 1.7 / 5.5 |

## Actual route steps (random route, greedy; surviving runs only)

Costs at each map column; column zero is the opener. Noncombat columns are absent. Mean health cost is before any post-fight heal. This view includes evolving decks and accumulated damage and must not be mistaken for the controlled comparison.

| Act · map step | Before samples / health / knockouts / deck | After samples / health / knockouts / deck |
|---|---:|---:|
| 1:0 | 60 / 2.0 / 0.0 / 10.0 | 60 / 2.0 / 0.0 / 10.0 |
| 1:1 | 34 / 4.0 / 0.6 / 11.0 | 34 / 4.0 / 0.6 / 11.0 |
| 1:2 | 35 / 4.1 / 0.5 / 11.9 | 35 / 4.1 / 0.5 / 11.9 |
| 1:3 | 42 / 7.4 / 1.0 / 12.7 | 42 / 7.4 / 1.0 / 12.7 |
| 1:boss | 60 / 9.7 / 2.8 / 13.8 | 60 / 10.4 / 2.9 / 13.8 |
| 2:0 | 44 / 2.6 / 0.0 / 13.8 | 38 / 4.4 / 0.5 / 13.7 |
| 2:1 | 13 / 4.3 / 0.2 / 14.8 | 12 / 4.4 / 0.5 / 14.7 |
| 2:2 | 18 / 3.8 / 0.6 / 15.6 | 15 / 4.3 / 0.5 / 15.4 |
| 2:3 | 23 / 4.0 / 0.4 / 16.2 | 21 / 4.5 / 0.6 / 16.0 |
| 2:4 | 16 / 3.9 / 0.4 / 17.2 | 12 / 4.2 / 0.5 / 17.2 |
| 2:boss | 38 / 7.0 / 0.7 / 17.9 | 28 / 7.0 / 0.5 / 17.6 |
| 3:0 | 30 / 2.1 / 0.4 / 17.7 | 21 / 5.6 / 1.0 / 17.7 |
| 3:1 | 15 / 5.1 / 0.7 / 18.8 | 9 / 6.0 / 1.1 / 19.1 |
| 3:2 | 16 / 4.9 / 0.4 / 19.4 | 11 / 7.5 / 1.1 / 19.0 |
| 3:3 | 19 / 7.3 / 0.9 / 20.4 | 13 / 7.4 / 0.9 / 20.5 |
| 3:4 | 13 / 7.0 / 0.4 / 21.2 | 8 / 6.2 / 0.2 / 20.8 |
| 3:boss | 21 / 5.8 / 2.2 / 21.9 | 10 / 6.4 / 2.0 / 21.5 |

## Disjoint seed stress checks (1001–1080)

80 runs for each restriction and route; all terminate. No-Volley disables playing, rewarding or buying Volley; no-pouch disables reward/purchase; no-house-cards disables House-only rewards/purchases. These are unchanged greedy policies, not optimized builds.

| Route | Restriction | Wins |
|---|---|---:|
| safe | normal | 19/80 |
| safe | {'volley': 'never'} | 14/80 |
| safe | {'pouch': 'never'} | 10/80 |
| safe | {'houseCards': 'never'} | 19/80 |
| random | normal | 11/80 |
| random | {'volley': 'never'} | 7/80 |
| random | {'pouch': 'never'} | 8/80 |
| random | {'houseCards': 'never'} | 13/80 |
| risky | normal | 8/80 |
| risky | {'volley': 'never'} | 4/80 |
| risky | {'pouch': 'never'} | 4/80 |
| risky | {'houseCards': 'never'} | 8/80 |

## Evidence and deferred acceptance

- Targeted checks: 60 tests in bot-strategy, three-rows and act3; 69 in wildwood, fight and economy. TypeScript `--noEmit --incremental false` and `git diff --check` pass. Stress test completes 960 full runs; matched before/after each complete 360 full runs plus 1,840 controlled fights. No builds or full suite run.
- Planner rollout callbacks are checked against replaying only committed actions, deterministic repeat and unchanged input. Cinder UI/log tests use shared damage constants; Wildwood tests identify the intended Shieldback by definition rather than the first slot-zero enemy.
- The first fight remains welcoming. Later openers are closer to the preceding act’s ordinary-fight costs on the reference decks. Glint and Morel exceed normal fights in greedy health cost; Cinder now essentially ties the hardest normal House fight on health (12.425 versus 12.375, not a meaningful margin), while costing 3.1 knockouts versus about 1. This supports a combined-cost peak, not a robust health-cost peak. Turn counts show whether changes actually lengthen fights (see table).
- This does **not** prove a strictly rising fight-by-fight curve: Wildwood uses the same pool at every middle column, side stops alter decks and health, and normal alternatives still differ by several health. Changing pools, adding stage scaling or guaranteeing equal choices is outside plain number tuning.
- Planner performance remains high. Its health-loss curve and knockout curve are not strictly increasing, so a claim that difficulty is solved for skilled humans would be unsupported. Natural-route health costs still dip at the Wildwood transition and at Cinder (survivor bias and healing also affect these comparisons). Further large increases to attack would punish greedy play disproportionately; recommend owner review of deck/economy proposal before further pressure.
- Time-of-day arithmetic on the proposal is a rough incentive check, not empirical balance validation of unbuilt rules. New-rule Given/When/Then tests wait for approval; existing fight, forecast and log tests cover implemented numbers.
- No independent review, browser test or updated standalone playable copy is claimed. Parent must preserve this uncommitted work, arrange independent review on the final diff, integrate and update a separate fresh-save playable copy. No commit, push, merge, owner save or main-checkout write occurred.

Final source fingerprints (SHA-256):

- `src/game/enemies.ts`: `970f458949bb8d90bb9a6a72f2a6c4d3ec6e325470ce5be7402972340b8b73e0`
- `src/game/bot.ts`: `a81bf76c6f3736a50538a14dcb1b7566cc31519fdfc01b8a8ff4be795a3a3f5e`
- `src/game/__tests__/difficulty-study.test.ts`: `5b5b0b09afc3f9c9bffec6f4a106b8aabd7a500591a77a205645a1c5da1d910a`
- `src/game/__tests__/difficulty-stress.test.ts`: `f69cb656516f72a0ab6da1bc439409e481c6441596f7c2575e045546530697a9`
