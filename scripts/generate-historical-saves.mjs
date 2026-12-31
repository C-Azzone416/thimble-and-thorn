// Opt-in only: npm ci, then node scripts/generate-historical-saves.mjs [output.json] [build ...].
// src/game/__tests__/saves-0.4.0.json is this script's output for the 0.4.0 tag alone, and
// saves-both-areas.json its output for 0.3.0-areas and 0.4.0-areas: a fight in the Hedge and one in the Wildwood.
// saves-old-house.json is its output for 8436c0d-house: two Old House fights from before the rows kept their
// forest names there, one of them with Cinder about to pounce.
// saves-four-rows.json is its output for 0.4.0-crowded and 5463f61-crowded, the last rules with four rows: for each act,
// a fight with five or more creatures in the two middle rows, some carrying gear.
// Requires this repository's full history (git fetch --unshallow origin).
// Uses each build's OWN rules, normal initial health, and legal actions. No save
// is relabelled as genuine if it was constructed from a documented shape.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer } from 'vite';
const known = ['d943379', '8104a91', 'd1a99ee', '7207a2e', '89d46c2', 'f2b21d1', '3218800', '0.4.0', '0.3.0-areas', '0.4.0-areas', '8436c0d-house', '0.4.0-crowded', '5463f61-crowded'];
const builds = process.argv.length > 3 ? process.argv.slice(3) : known;
for (const build of builds) if (!known.includes(build)) throw new Error(`Unknown build ${build}; choose from ${known.join(', ')}`);
// Most builds need one snapshot; these need two different screens.
const byArea = build => build.endsWith('-areas');
const inHouse = build => build.endsWith('-house');
const crowded = build => build.endsWith('-crowded');
const middle = f => f.allies.filter(a => a.layer === 'understory' || a.layer === 'floor');
const needed = build => crowded(build) ? (build.startsWith('0.4.0') ? 2 : 3) : byArea(build) || inHouse(build) || ['d943379', '0.4.0'].includes(build) ? 2 : 1;
const root = process.cwd(), temp = mkdtempSync(join(root, '.save-fixtures-'));
const output = resolve(process.argv[2] ?? 'historical-saves.json'), saves = [];
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
try {
  for (const build of builds) {
    const dir = join(temp, build); mkdirSync(dir);
    const archive = execFileSync('git', ['archive', build.replace(/-(areas|house|crowded)$/, ''), 'src/game'], { maxBuffer: 16 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', dir], { input: archive });
    const R = await server.ssrLoadModule(join(dir, 'src/game/run.ts'));
    const F = await server.ssrLoadModule(join(dir, 'src/game/fight.ts'));
    const T = await server.ssrLoadModule(join(dir, 'src/game/types.ts'));
    const found = new Set();
    for (let seed = 1; seed <= (crowded(build) ? 3000 : 200); seed++) {
      let entropy = seed;
      const pick = a => { entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0; return a[entropy % a.length]; };
      // Crowded saves start in each act in turn, so every act gives one.
      const starts = [R.newRun, R.newWildwoodRun, R.newHouseRun].filter(Boolean);
      let run = (crowded(build) ? starts[seed % starts.length] : inHouse(build) ? R.newHouseRun : R.newRun)(seed);
      for (let step = 0; step < 900 && !['victory', 'defeat'].includes(run.screen.type); step++) {
        const s = run.screen, f = run.fight;
        const wanted = crowded(build) ? s.type === 'fight' && middle(f).length >= 5 && middle(f).filter(a => a.gear).length >= 1 && f.foes.length >= 2
          : inHouse(build) ? s.type === 'fight' && f.allies.length && f.discard.length && (f.encounterId === 'cindersHearth' ? f.foes.some(foe => foe.mark) : run.path.length >= 2)
          : byArea(build) ? s.type === 'fight' && f.allies.length && f.discard.length && run.path.length >= 2
          : build === 'd943379' ? (s.type === 'trader' || (s.type === 'fight' && f.allies.length && f.discard.length))
          : build === '8104a91' ? s.type === 'fight' && f.allies.length && f.discard.length
          : build === 'd1a99ee' ? s.type === 'fight' && f.allies.some(a => a.burrowed?.card)
          : build === '7207a2e' ? s.type === 'lostFound' && s.choices.includes('__pouch__')
          : build === '89d46c2' ? s.type === 'transition'
          : build === 'f2b21d1' ? s.type === 'reward' && s.sunkenHeal !== undefined
          // Both renamed cards in sight: in a fight, and in the deck when one is offered as a reward.
          : build === '0.4.0' ? (s.type === 'fight' && f.allies.some(a => a.card.defId === 'thistledown') && f.hand.some(c => c.defId === 'dewfall'))
            || (s.type === 'reward' && s.choices.includes('thistledown') && run.deck.some(c => c.defId === 'dewfall')) : true;
        const kind = byArea(build) || crowded(build) ? run.area : inHouse(build) ? f?.encounterId === 'cindersHearth' : s.type;
        if (wanted && !found.has(kind)) {
          // Revision is UI metadata, introduced in 3218800; game state is untouched.
          // 0.4.0 also leaves the log out of what it stores.
          const raw = JSON.stringify(build.startsWith('0.4.0') || inHouse(build) || crowded(build) ? { ...run, log: undefined, saveRevision: randomUUID() }
            : build === '3218800' || build.startsWith('0.3.0') ? { ...run, saveRevision: randomUUID() } : run);
          saves.push({ build, seed, step, screen: s.type, raw }); found.add(kind);
        }
        if (s.type === 'map') {
          const options = R.nextChoices(run);
          run = R.chooseNode(run, (options.find(n => n.encounterId === 'sunkenHollow') ?? pick(options)).id);
        } else if (s.type === 'fight') {
          const actions = [], targets = [{}, ...f.allies.map(a => ({ allyUid: a.uid })), ...f.foes.map(a => ({ foeUid: a.uid })), ...T.LAYERS.flatMap(layer => [0, 1, 2].map(slot => ({ layer, slot })))];
          f.hand.forEach((_, handIndex) => { for (const target of targets) if (!F.cannotPlayReason(f, handIndex, target)) actions.push({ type: 'play', handIndex, target }); });
          if (!f.burdock.abilityUsed && f.allies.length) actions.push({ type: 'burdock', allyUid: f.allies[0].uid });
          // Still legal play, but keen to fill the middle rows.
          const filling = crowded(build) ? actions.filter(a => ['understory', 'floor'].includes(a.target?.layer)) : [];
          const equipping = crowded(build) ? actions.filter(a => a.type === 'play' && f.allies.some(x => x.uid === a.target.allyUid && middle(f).includes(x))) : [];
          const options = filling.length ? filling : equipping.length ? equipping : actions;
          run = R.fightAction(run, options.length ? pick(options) : { type: 'endTurn' });
        } else if (s.type === 'transition') run = (R.enterNextArea ?? R.enterWildwood)(run);
        else if (s.type === 'reward' || s.type === 'lostFound') run = R.takeCard(run, s.choices.length ? pick(s.choices) : null);
        else if (s.type === 'rest') run = R.restHeal(run);
        else if (s.type === 'trader') run = R.leaveStop(run);
      }
      if (found.size >= needed(build)) break;
    }
    if (found.size < needed(build)) throw new Error(`No qualifying genuine snapshot for ${build}; expand the legal-play seed search`);
  }
  writeFileSync(output, JSON.stringify(saves, null, 2) + '\n');
  console.log(`Wrote ${saves.length} labelled genuine snapshots to ${output}`);
} finally {
  await server.close();
  rmSync(temp, { recursive: true });
}
