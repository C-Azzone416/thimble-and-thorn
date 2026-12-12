// Invoke under the repository heavy-job lock. Fetch only HEAD's history, never all refs.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { publicMarkers, SDK_ENV } from './feedback-sdk.mjs';
import { isolatedGitEnv } from './git-environment.mjs';

const workspace = process.cwd();
const git = (...args) => execFileSync('git', args, { cwd: workspace, env: isolatedGitEnv(), encoding: 'utf8' }).trim();
const head = git('rev-parse', 'HEAD');
if (git('status', '--porcelain')) throw new Error('Commit the exact head before the clean-clone proof');
console.log(`Proof source: ${head}; ${git('branch', '--show-current') || 'detached HEAD'}`);
const parent = resolve('.feedback-clean'); mkdirSync(parent, { recursive: true });
const clone = join(mkdtempSync(join(parent, 'proof-')), 'checkout');
const env = { ...isolatedGitEnv(), FEEDBACK_CHECK_BUILT: '1' }; delete env[SDK_ENV];
const run = (command, args) => execFileSync(command, args, { cwd: clone, env, stdio: 'inherit' });
mkdirSync(clone);
run('git', ['init', '--quiet']);
run('git', ['fetch', '--no-tags', workspace, head]);
run('git', ['checkout', '--detach', head]);
if (execFileSync('git', ['rev-parse', 'HEAD'], { cwd: clone, env, encoding: 'utf8' }).trim() !== head) throw new Error('Wrong cloned head');
const excluded = spawnSync('git', ['cat-file', '-e', '40f0c9d'], { cwd: clone, stdio: 'ignore', env });
if (excluded.error || (excluded.status !== 1 && excluded.status !== 128)) throw new Error('Excluded PR object is present or object absence could not be verified');
console.log('Excluded PR object 40f0c9d is absent; no unrelated refs fetched.');
run('npm', ['ci']);
run('npm', ['run', 'build']);
let files = 0;
function scan(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) scan(path);
    else {
      if (!item.isFile()) throw new Error('Unexpected output link');
      if (publicMarkers(readFileSync(path).toString('utf8')).length) throw new Error(`Private marker in ${path}`);
      files++;
    }
  }
}
scan(join(clone, 'dist'));
run('npx', ['playwright', 'test', 'e2e/feedback.spec.ts']);
console.log(`CLEAN-CHECKOUT PASS: ${head}; ${files} artifacts scanned; export/network browser tests passed; ${clone}`);
