"""Rebuild owner page from measured baseline; Python standard library only."""
import json
from pathlib import Path
root = Path(__file__).parent
b = json.loads((root/'before.json').read_text())
groups = [
 ('1 · First fight',['creep'],(1,3)), ('1 · Early forks',['magpieRaid','barnRats','scatteredThieves'],(3,5)),
 ('1 · Late forks',['tangleThief','chokedHollow','brambleScreen'],(4,7)), ('1 · Glint',['glintsHoard'],(6,10)),
 ('2 · First fight',['mossyHollow'],(4,7)), ('2 · Forks',['sporeRing','beetleWall','weaselRun'],(6,9)), ('2 · Morel',['morelsRing'],(8,12)),
 ('3 · First fight',['brokenWindow'],(6,9)), ('3 · Early forks',['skirtingRun','mothWardrobe','cobwebStair'],(8,11)),
 ('3 · Late forks',['stoppedClock','baitedCellar','linenChest'],(9,13)), ('3 · Cinder',['cindersHearth'],(11,16))]
rows=[]
for name,ids,(lo,hi) in groups:
    values=[]
    for player in ['greedy','lookahead']:
        fs=[f for f in b[player]['fixed'] if f['id'] in ids]
        values.append(tuple(sum(f[k] for f in fs)/len(fs) for k in ['health','creatures']))
    h,c=values[0]; ph,pc=values[1]
    rows.append(f'<tr><td>{name}</td><td>{h:.1f} / {c:.1f}</td><td>{ph:.1f} / {pc:.1f}</td><td><span class="bar" style="width:{h*7}px"></span> {lo}–{hi}</td></tr>')
rates=[]
for p in ['greedy','lookahead']:
    rates.append(p+': '+', '.join(f'{r["route"]} {r["wins"]}/{r["runs"]}' for r in b[p]['routes']))
html='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thimble &amp; Thorn · difficulty proposal</title>
<style>body{max-width:960px;margin:30px auto;padding:0 22px;background:#f7f3e8;color:#263b2d;font:17px/1.45 system-ui}h1{font-size:30px}h2{font-size:21px;margin-bottom:8px}table{border-collapse:collapse;width:100%;font-size:15px}td,th{padding:5px 8px;text-align:left;border-bottom:1px solid #d5d9c9}.bar{display:inline-block;background:#748d65;height:9px}small{font-size:14px}li{margin:9px 0}.badge{background:#e4dbc0;padding:5px 10px}p{margin:10px 0}</style>
<h1>A harder journey, with useful choices</h1><p class="badge">Proposal only · new rules below have not been built · 31 December 2026</p>
<p><b>Your direction:</b> welcoming Hedge, steadily harder fights, each boss the act peak; next act opens around the last ordinary fight's difficulty. A large deck should cost consistency, money should require choices, and time should matter. <b>Scout's suggested benchmark:</b> greedy player wins roughly 15–20% of whole runs; use 10–25% as a loose working band, not a guarantee for people.</p>
<h2>Before → target curve</h2><p>Each before cell is <b>Burdock health lost / creatures knocked out</b>. A knockout returns the card to discard; it is not permanent deck loss. Bars show current greedy health cost. The last column is a <b>suggested health-cost band</b>, not a result. Aim for roughly 0–1 knockouts at the start, 1–2 late in the Hedge, 1–3 in the Wildwood and 2–4 in the House; bosses may exceed these.</p>
<table><thead><tr><th>Act and map step</th><th>Before greedy</th><th>Before one-turn planner</th><th>Before bar → target health</th></tr></thead><tbody>'''+''.join(rows)+'''</tbody></table>
<p><small>Controlled fights: starter 10-card deck in act 1; the existing 15-card Wildwood and 18-card House test decks in acts 2/3, including their preset upgrades. Same deck and full 24 health for every fight in an act; 40 seeds per fight, evenly across four times. These are reference decks, not a measured median human deck. Whole-run route tests use evolving decks; later observations favor survivors. Risky detours measured separately in the linked report.</small></p>
<p><b>Whole-run baseline:</b> '''+'; '.join(rates)+'''. <small>60 matched seeds per route and player; small samples, not precise win probabilities. Planner tries legal plays/targets and Burdock, completes the turn greedily and scores the next enemy turn; no move or route search. It can be weaker than greedy.</small></p>
<h2>Three changes with most value for least work</h2>
<ol><li><b>Fix deck decisions first (your goal; these numbers are suggestions).</b> Skipping a card pays 2 hazelnuts. Removal starts at 8 and rises by 4 after each removal, capped at 24, across the whole run; currently it costs 8 in the Hedge and 25 later. A rest offers heal 8, improve one card, <em>or</em> remove one card free. Suggest Hedge buying prices 10 common / 12 gear / 16 uncommon (now 6/7/9); keep later prices 20/24/28. A 12-nut fight then buys one common or gear, not both. Keep starters as they are at first: weak draws become costly when fights actually demand several rows. No deck-size damage tax.</li>
<li><b>Raise pressure, not a health wall (your direction).</b> First tune existing enemy numbers and reduced special-fight healing toward the chart; keep the opening Hedge fight unchanged. Separate later rule proposal: ordinary post-fight heal 1→0; act-entry heal 6→3 and 12→4. Do not build those rule changes yet. Favor multiple rows and already forecast boss attacks, then check that fight length has not grown substantially.</li>
<li><b>Make time a visible reason to choose a fork (your per-boss choices; Scout's shop framework).</b> Glint <b>day</b>, Morel <b>dusk</b>, Cinder <b>night</b>, shown from act start. Suggested ordinary-stop odds: day 50%, dawn 20%, dusk 20%, night 10%; retain distinct times at forks. Day shop ordinary; dawn one half-price removal (round up); dusk one stock item 25% cheaper (round up); night one guaranteed uncommon card and one gear offer, both 25% dearer. Lean two of three creature offers/rewards toward the stop's time when that pool exists; keep an off-time choice. Winning must not require a matching shop.</li></ol>
<h2>Make each time useful, without making one always best</h2>
<p><b>Suggestions for a later, small second slice:</b> bring wake from 4 of 19 to about 10 of 19 creatures, split roughly 3 dawn / 2 day / 2 dusk / 3 night. Keep bonuses to +1 attack, 1 guard or a once-per-fight heal of 2 at first; show exactly when each applies. Night fights: +1 attack to one visibly marked enemy, +4 nuts on winning. Rest and lost-and-found share one short time sentence: dawn heal 2, day gain 2 nuts, dusk heal 2, night offer one uncommon card instead of the normal extra benefit. Rest's ordinary choice still happens; lost-and-found still gives only one card.</p>
<p><b>Rough trade-off check:</b> dawn saves 4–12 nuts only if you want removal; dusk saves 3–7 on a purchase; day is the cheapest ordinary shopping time with no fight surcharge; night gives access and +4 fight income but costs 5–7 more on later premium stock and risks extra damage. A hurt deck, a lean deck and a rich deck favor different forks. Wake may reverse that choice. These arithmetic checks do <em>not</em> establish balance; after approval, test at least creature-heavy, gear-heavy and mixed decks across all four times, including decks without matching wake.</p>
<p><b>Leave out:</b> new resources, complicated wake effects (move/card draw/first strike), starter nerfs before evidence, gear redesign, forced matching decks, difficulty settings and unlockable levels. Keep each stop's time effect to one sentence. Economy and time rules wait for your review; plain fight-number tuning can proceed separately.</p>
<p><small>Reproducible data and caveats: <a href="report.md">measurement report</a> · <a href="before.json">raw baseline</a>. No owner saves or play copies used.</small></p></html>'''
(root/'index.html').write_text(html)
