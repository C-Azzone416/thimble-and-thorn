// Opt-in only: npm ci, then node scripts/generate-historical-saves.mjs [output.json].
// Requires this repository's full history (git fetch --unshallow origin).
// Uses each build's OWN rules, normal initial health, and legal actions. No save
// is relabelled as genuine if it was constructed from a documented shape.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer } from 'vite';
const builds = ['d943379', '8104a91', 'd1a99ee', '7207a2e', '89d46c2', 'f2b21d1', '3218800'];
const root = process.cwd(), temp = mkdtempSync(join(root, '.save-fixtures-'));
const output = resolve(process.argv[2] ?? 'historical-saves.json'), saves = [];
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
try {
  for (const build of builds) {
    const dir = join(temp, build); mkdirSync(dir);
    const archive = execFileSync('git', ['archive', build, 'src/game'], { maxBuffer: 16 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', dir], { input: archive });
    const R = await server.ssrLoadModule(join(dir, 'src/game/run.ts'));
    const F = await server.ssrLoadModule(join(dir, 'src/game/fight.ts'));
    const T = await server.ssrLoadModule(join(dir, 'src/game/types.ts'));
    const found = new Set();
    for (let seed = 1; seed <= 200; seed++) {
      let entropy = seed;
      const pick = a => { entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0; return a[entropy % a.length]; };
      let run = R.newRun(seed);
      for (let step = 0; step < 900 && !['victory', 'defeat'].includes(run.screen.type); step++) {
        const s = run.screen, f = run.fight;
        const wanted = build === 'd943379' ? (s.type === 'trader' || (s.type === 'fight' && f.allies.length && f.discard.length))
          : build === '8104a91' ? s.type === 'fight' && f.allies.length && f.discard.length
          : build === 'd1a99ee' ? s.type === 'fight' && f.allies.some(a => a.burrowed?.card)
          : build === '7207a2e' ? s.type === 'lostFound' && s.choices.includes('__pouch__')
          : build === '89d46c2' ? s.type === 'transition'
          : build === 'f2b21d1' ? s.type === 'reward' && s.sunkenHeal !== undefined : true;
        if (wanted && !found.has(s.type)) {
          // Revision is UI metadata, introduced in 3218800; game state is untouched.
          const raw = JSON.stringify(build === '3218800' ? { ...run, saveRevision: randomUUID() } : run);
          saves.push({ build, seed, step, screen: s.type, raw }); found.add(s.type);
        }
        if (s.type === 'map') {
          const options = R.nextChoices(run);
          run = R.chooseNode(run, (options.find(n => n.encounterId === 'sunkenHollow') ?? pick(options)).id);
        } else if (s.type === 'fight') {
          const actions = [], targets = [{}, ...f.allies.map(a => ({ allyUid: a.uid })), ...f.foes.map(a => ({ foeUid: a.uid })), ...T.LAYERS.flatMap(layer => [0, 1, 2].map(slot => ({ layer, slot })))];
          f.hand.forEach((_, handIndex) => { for (const target of targets) if (!F.cannotPlayReason(f, handIndex, target)) actions.push({ type: 'play', handIndex, target }); });
          if (!f.burdock.abilityUsed && f.allies.length) actions.push({ type: 'burdock', allyUid: f.allies[0].uid });
          run = R.fightAction(run, actions.length ? pick(actions) : { type: 'endTurn' });
        } else if (s.type === 'transition') run = R.enterWildwood(run);
        else if (s.type === 'reward' || s.type === 'lostFound') run = R.takeCard(run, s.choices.length ? pick(s.choices) : null);
        else if (s.type === 'rest') run = R.restHeal(run);
        else if (s.type === 'trader') run = R.leaveStop(run);
      }
      if (found.size >= (build === 'd943379' ? 2 : 1)) break;
    }
    if (found.size < (build === 'd943379' ? 2 : 1)) throw new Error(`No qualifying genuine snapshot for ${build}; expand the legal-play seed search`);
  }
  writeFileSync(output, JSON.stringify(saves, null, 2) + '\n');
  console.log(`Wrote ${saves.length} labelled genuine snapshots to ${output}`);
} finally {
  await server.close();
  rmSync(temp, { recursive: true });
}
