# Decisions

A short running list of decisions, so they can be revisited. Newest first. "Owner" means the repository owner; "orchestrator" means the planning agent.

| Date | Decision | Why | Who | Revisit when |
| --- | --- | --- | --- | --- |
| 2026-12-31 | Fights have three rows in every act: Canopy, Undergrowth and Roots. Understory and Forest floor became the Undergrowth. An unfinished run from an older version is set aside with a message; it is not converted. | The owner chose three rows after a trial beside the four-row game. Fewer rows also leave more room for portraits. | Owner | After the Act 3 playtest |
| 2026-12-30 | The approved drawings replace the placeholder creature, enemy and fight-background art, and Magpie and Barn rat get portraits. The script that drew the Wildwood placeholders is removed, and a test stops any art script from changing a committed picture. Supersedes the 2026-12-25 fight-token row. | The owner approved the drawings batch by batch; rerunning the script would have overwritten them. | Owner (art); Orchestrator (script) | A picture is redrawn |
| 2026-12-28 | Both areas use random maps: shape and stops are drawn from the seed. A route holds 1–3 fights after the opener and each map has a route with at most 2; no fight repeats on a map; no route holds the same side stop twice in a row; a map may lack a trader or a rest, but every run has at least one trader. Seeds give different maps from before; saved runs keep their map. Supersedes the fixed Hedge and Wildwood layouts, and earlier route measurements no longer describe the game. | The owner found the path always the same and asked for random maps and random stops. | Owner (random maps); Orchestrator (limits) | After the playtest build |
| 2026-12-27 | Economy: Wildwood traders charge 20 for a common card, 24 for gear, 28 for an uncommon card, 25 to remove a card and 35 for the acorn pouch. Hedge prices and all payouts are unchanged. | Hazelnuts were plentiful by the Wildwood. | Owner | Owner playtest |
| 2026-12-27 | Hedge Mend is a purchase, not a card: it heals Burdock 5 at once, costs 12 (Hedge) or 22 (Wildwood), and cannot be bought at full health. It is no longer a card reward. Copies already in a saved deck stay playable cards. | Healing should be a single use and cost more. | Owner | Owner playtest |
| 2026-12-25 | Branch protection is enforced by GitHub on the public repository: `main` requires a pull request and an up-to-date `check`; `develop` requires `check`. Exact-head approvals remain a process rule. Supersedes the 2026-12-02 branch-protection row. See [Actions hardening](actions-hardening.md). | The repository is now public, which was that row's condition to revisit. | Recorded from repository settings | Protection settings or repository visibility change |
| 2026-12-25 | CI runs automatically on pull requests into `develop` and `main` and on pushes to `develop`, `main` and `release/**`; manual dispatch stays available. Supersedes the 2026-12-02 manual-dispatch incident row. | That rule applied only while the incident lasted; pull request and push runs are triggering again. | Recorded from `.github/workflows/ci.yml` and the run history | CI triggers change |
| 2026-12-25 | Fight tokens show placeholder portraits where art exists (Magpie and Barn rat have none). Supersedes only the “no art until then” clause of the 2026-12-02 option B row; paintings are still the final art. | Portraits were added to fight slots and, later, to Wildwood cards and enemies. | Recorded from #65, #109 and the code | The paintings arrive |
| 2026-12-25 | Acorn pouch: an occasional seeded offer, sold by a trader on about half of visits (20 hazelnuts) or free as one of the Lost and found choices on about a third; never offered once owned. Supersedes how the pouch is obtained in both the 2026-12-03 acorn economy row (“at a rest or trader”, a predictable upgrade) and the 2026-12-04 row (“trader-only”). | Changed so the pouch is a find rather than a promise (#96). | Recorded from #96, #101 and the code | Owner playtest or further balance evidence |
| 2026-12-05 | Wildwood route fairness (#112): entry heal 7 → 6; Sunken hollow has a Shieldback and rear Puffcap, and heals up to 8 after victory while retaining its uncommon card and 16 hazelnuts. | Keep the risky stop a viable choice while preserving the Volley lesson. See route measurements below. | Orchestrator | Owner playtest or new balance evidence |
| 2026-12-05 | Wildwood tuning (#107): entering restores up to 7 health; Morel health 22 → 18. Conditional targets among Hedge survivors: normal 70–80%; no Volley ≥55%; no pouch ≥55%; neither ≥45%; non-boss fights together ≥10% of Wildwood losses. See measurements below. | Hedge balance stays fixed; Glint caused 43.0% of all two-area losses at baseline, so overall loss concentration cannot measure Wildwood fairness. | Orchestrator | Owner playtest or new balance evidence |
| 2026-12-04 | Acorn pouch (#54): trader-only (superseded by the 2026-12-25 pouch row) for 20 hazelnuts; Glint health 21 → 25. This DEVIATES from the owner's “rest or trader” decision: the rest-stop offer was dropped after variants with it produced 66–79% bot wins. In 120 seeded runs the default bot wins 71 (59.2%) and gets the pouch in 31.7%; a trader is reachable on 64.2% of maps. The decision is reversible. | Keep the upgrade reachable while returning the default bot to the 50–60% target. | Owner approval, 2026-12-04 | Owner playtest or further balance evidence |
| 2026-12-03 | Acorn economy (#54): option (a). Add a predictable upgrade to 4 acorns per turn at a rest or trader (how it is obtained is superseded by the 2026-12-25 pouch row), as one simple rule, before any 4-cost card appears. No carry-over of unspent acorns and no keeping chosen cards. Rewards stay at cost 3 or less until a seeded playthrough shows a 4-cost card in hand that is affordable and legal to play. Built after the clarity and art pass (#49–#53) is verified. Before it reaches a playtest file, the owner sees a screenshot, one line of copy, and how often seeded runs reach it and at which stop. | The game refills 3 acorns and redraws the whole hand each turn, so a 4-cost card can't be played today. One upgrade is easier to teach and balance than banking plus retaining. | Owner | Bot stats or a playtest show the upgrade is too rare or too strong |
| 2026-12-03 | v1 is desktop browser only. Phone and touch sizes are dropped from the playtest-readiness check, the scripted runs, screenshots and rendered checks. No more work on phone layout or performance (#7 is done). Desktop windows from small laptops (1280x600) up to large monitors (about 2956x1644) must work. Existing phone code stays but isn't extended or tested. | Focus the first release on where the owner plays. | Owner | Mobile becomes a goal |
| 2026-12-02 | Art grounds (placeholder pass 3): grounds are not all dark green. Warm dusk brown and dusk blue-grey are allowed alongside the moss, sand and bark grounds, and the subject must still contrast with its ground in value, in either direction. | Four dark-green grounds in a row made the creatures look alike; the blue-grey and brown grounds separate them. | Art developer | The paintings arrive |
| 2026-12-02 | Art direction (2026-12-02): option B. PR #30 pieces merged as placeholders; one consistent placeholder pass; real paintings from the owner or an artist are the final art; fight tokens show no art until then (superseded by the 2026-12-25 fight-token row); nothing more on art style after the pass until paintings arrive. | Placeholders are enough to test the frame and the screens; polishing code-drawn art would be wasted once real paintings arrive. | Owner | The paintings arrive |
| 2026-12-02 | Balance nudge for 0.2.0: Glint health 24 → 21; greedy bot wins 59/120 (49.2%) → 63/120 (52.5%). | Owner asked to land inside 50–60% before her playtest | Owner | After the owner’s playtest |
| 2026-12-02 | Card art (#1) waits until fights feel right. Then a small Claude-drawn style test of a few cards. The owner or an artist may supply paintings instead. | Art is costly to redo while the cards still change. | Owner | Burrow and balance have settled |
| 2026-12-02 | (Superseded by the 2026-12-25 branch-protection row.) Branch protection is kept by agreement: no GitHub Pro, and the repo stays private. The orchestrator checks CI and approvals on the exact head by hand before every merge. | GitHub won't enforce protection on private repos on the free plan. | Owner | The repo goes public or moves to a paid plan |
| 2026-12-02 | Balance target: the greedy test bot wins 50–60% of runs. The first pass (#14) heals Burdock 1 after each won non-boss fight, for 66/120. Burrow then brought it to 59/120. | A thoughtful player should beat the greedy bot comfortably. | Owner confirmed the orchestrator's proposal | After the owner's playtest |
| 2026-12-02 | Dropped the goal that Glint causes no more than 60% of losses. After the heal, every bot loss is at Glint. | With only three fights before the boss, the boss being the main threat is reasonable. | Orchestrator | Playtest feedback, or when The Wildwood (#4) adds more fights |
| 2026-12-02 | Burrow design: a creature tucked under an ally in the same row can't be hit or strike, doesn't count for Den, and is skipped by tricks. It comes out into the host's spot at full health when the host is knocked out, moves with the host on Scurry, and one fits per host. Delve has it. | Simple rules that keep card counting safe. | Orchestrator | Before release: flatten the saved shape (#20) |
| 2026-12-02 | (Superseded by the 2026-12-25 CI row.) While GitHub's Actions/Webhooks incident lasts, CI is run by manual dispatch on the exact PR head. The branch must sit on the develop tip so the run matches the merge result. | PR and push events weren't triggering runs. | Orchestrator | The incident is resolved |
| 2026-12-02 | On phones the map scrolls sideways inside its own frame instead of shrinking. Labels are at least 12px and tap targets at least 44px. | A shrunk map was unreadable and too small to tap. | Orchestrator (from design review) | A vertical phone map is designed |
| 2026-12-02 | Combat playback shows only numbers the log states. Steps with no number in the log show no number. | The screen must never disagree with the log. | Orchestrator (from QA) | |
| 2026-12-02 | Codex is the default for development, QA and judging. Claude is for design or visual judgement and cross-model review of risky changes. | Codex credits are plentiful, and the Claude limit is often hit. | Owner | Usage limits change |

## Wildwood route fairness measurements

1,000 seeds per strategy and route on the approved tuning. Conditional wins divide wins by runs reaching Wildwood; arrival statistics count only runs reaching Morel. `sunken-only` takes Sunken hollow then salvage; `risky` takes both available fights. Baseline is route `first` at 9953517. Entry mean is compared with that baseline for each strategy.

| Strategy | Route | Conditional wins | Morel mean (baseline) | Median | Morel reached |
| --- | --- | --- | --- | --- | --- |
| Normal | first | 77.0% (511/664) | 14.25 (12.64) | 14 | 609 |
| Normal | safe | 86.3% (573/664) | 16.57 (12.64) | 16 | 609 |
| Normal | sunken-only | 80.3% (533/664) | 16.86 (12.64) | 16 | 585 |
| Normal | risky | 72.1% (479/664) | 14.35 (12.64) | 14 | 585 |
| No Volley | first | 79.0% (354/448) | 14.64 (11.89) | 15 | 402 |
| No Volley | safe | 86.6% (388/448) | 16.65 (11.89) | 16 | 403 |
| No Volley | sunken-only | 83.5% (374/448) | 17.01 (11.89) | 16.5 | 394 |
| No Volley | risky | 75.4% (338/448) | 14.69 (11.89) | 14 | 391 |
| No pouch | first | 58.1% (326/561) | 11.95 (10.84) | 12 | 486 |
| No pouch | safe | 73.3% (411/561) | 15.21 (10.84) | 15 | 487 |
| No pouch | sunken-only | 62.0% (348/561) | 14.81 (10.84) | 14 | 452 |
| No pouch | risky | 50.1% (281/561) | 11.35 (10.84) | 11 | 450 |
| Neither | first | 60.6% (186/307) | 11.87 (10.13) | 11 | 250 |
| Neither | safe | 70.4% (216/307) | 15.26 (10.13) | 15 | 251 |
| Neither | sunken-only | 65.8% (202/307) | 14.97 (10.13) | 14 | 238 |
| Neither | risky | 53.1% (163/307) | 11.58 (10.13) | 11 | 233 |

The first-route wins meet the 70–80% normal and ≥55%/≥55%/≥45% other targets, and its mean arrival health exceeds baseline for every strategy. Sunken-only trails safe by 6.0, 3.1, 11.3 and 4.6 percentage points, respectively, within the revised 20/20/30/30-point limits and the +5-point upper bound.

## Wildwood tuning measurements

1,000 seeded bot runs per strategy, after #108. Normal uses `pouch: 'take'`: the bot takes a free pouch or buys one when affordable. The plain default bot, which always chooses the first Lost and found offer, wins 68.3% conditional on reaching the Wildwood. Wildwood-conditional wins use runs reaching the transition as the denominator; overall wins use all seeds. Non-boss share uses Wildwood losses only.

| Strategy | Conditional before → after | Overall before → after | Non-boss share after |
| --- | --- | --- | --- |
| Normal | 35.2% (234/664) → 72.1% (479/664) | 23.4% → 47.9% | 14.6% (27/185) |
| No Volley | 32.1% (144/448) → 69.2% (310/448) | 14.4% → 31.0% | 15.9% (22/138) |
| No pouch | 15.7% (88/561) → 56.7% (318/561) | 8.8% → 31.8% | 13.6% (33/243) |
| Neither | 14.3% (44/307) → 49.5% (152/307) | 4.4% → 15.2% | 16.1% (25/155) |

Hedge-only remains 62.2%. The private Wildwood debug start rose from 93.5% to 97.1%; it uses a stronger testing deck.
