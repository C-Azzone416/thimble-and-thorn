// Build-only dependency boundary. No package installation or network access.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { isolatedGitEnv } from './git-environment.mjs';

export const SDK_ENV = 'THIMBLE_FEEDBACK_SDK';
// The pin (identity and hashes) lives beside the package, never in this repository.
export const PIN_ENV = 'THIMBLE_FEEDBACK_PIN';
const virtual = 'virtual:thimble-feedback-sdk';
const resolved = '\0' + virtual;
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const safePath = value => typeof value === 'string' && value.length > 0 &&
  /^[A-Za-z0-9._/-]+$/.test(value) && !isAbsolute(value) &&
  value.split('/').every(part => part && part !== '.' && part !== '..');

export function readPin(path) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error(`${PIN_ENV} must be an absolute path to an out-of-tree pin`);
  const pin = JSON.parse(readFileSync(path, 'utf8'));
  if (!pin || typeof pin.package !== 'string' || !pin.package || typeof pin.version !== 'string' ||
      !pin.version || typeof pin.tag !== 'string' || !pin.tag || !/^[a-f0-9]{40}$/.test(pin.commit) ||
      !pin.files || Array.isArray(pin.files) || typeof pin.files !== 'object' || !pin.entries ||
      !Object.hasOwn(pin.files, 'package.json')) throw new Error('Invalid feedback SDK pin');
  for (const [path, hash] of Object.entries(pin.files)) {
    if (!safePath(path) || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid pinned file');
  }
  for (const name of ['playtestAccess', 'durableFeedback', 'localExport']) {
    if (!safePath(pin.entries[name]) || !Object.hasOwn(pin.files, pin.entries[name])) throw new Error('Invalid pinned entry');
  }
  return pin;
}

// Native canonical paths normalize case on APFS; lstat separately rejects links.
function regularPath(path, directory = false) {
  const absolute = resolve(path);
  for (let part = absolute; ; part = dirname(part)) {
    if (lstatSync(part).isSymbolicLink()) throw new Error('SDK links are forbidden');
    if (dirname(part) === part) break;
  }
  const stat = lstatSync(absolute);
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile())) throw new Error('Invalid SDK path');
  return realpathSync.native(absolute);
}

const contains = (parent, child) => {
  const path = relative(parent, child);
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep));
};
function outsideGit(root, cwd, label = 'SDK directory', file = null) {
  const working = realpathSync.native(cwd);
  // A directory may not contain the worktree; a single file only has to sit outside it.
  if (file ? contains(working, file) : (contains(working, root) || contains(root, working))) throw new Error(file ? `${label} must be outside the worktree` : `${label} must be outside the worktree and its ancestors`);
  // Also catches sibling paths in a checkout containing nested Clubhouse worktrees.
  for (let part = root; ; part = dirname(part)) {
    try { lstatSync(join(part, '.git')); throw new Error(`${label} must be outside every git work tree`); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (dirname(part) === part) break;
  }
  let inWorktree = false;
  try {
    execFileSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { env: isolatedGitEnv(), stdio: 'ignore' });
    inWorktree = true;
  } catch (error) {
    if (error.status !== 128) throw new Error(`Git could not verify ${label} isolation`);
  }
  if (inWorktree) throw new Error(`${label} must be outside every git work tree`);
}

export function pinnedSource(root, pin, id) {
  const path = relative(root, id).split(sep).join('/');
  if (!safePath(path) || !Object.hasOwn(pin.files, path)) throw new Error('Unpinned SDK module');
  regularPath(id);
  const bytes = readFileSync(id);
  if (digest(bytes) !== pin.files[path]) throw new Error(`SDK integrity mismatch: ${path}`);
  return bytes.toString('utf8');
}

export function verifyDirectory(directory, pin) {
  if (typeof directory !== 'string' || !isAbsolute(directory)) throw new Error('SDK directory must be absolute');
  if (directory.split(/[\\/]/).includes('..')) throw new Error('SDK traversal is forbidden');
  const root = regularPath(directory, true);
  for (const path of Object.keys(pin.files)) pinnedSource(root, pin, join(root, path));
  const pkg = JSON.parse(pinnedSource(root, pin, join(root, 'package.json')));
  if (pkg.name !== pin.package || pkg.version !== pin.version) throw new Error('SDK package identity mismatch');
  return root;
}

// sha256 of private package-name words, so the names themselves never enter the tree.
export const NAME_DIGESTS = new Set([
  'feea9c0b4aa45ea79371f4f157f844fc6a23b8e605d0d4e96b0425b5fd2deeb5',
  '31f6d4be70220a33098d97450bd511549ce1b800d8fade7a039bcca5da33ef39',
]);
export function nameMarkers(text, digests = NAME_DIGESTS) {
  const seen = new Set();
  for (const word of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!word || seen.has(word)) continue;
    seen.add(word);
    if (digests.has(digest(word))) return ['private package name'];
  }
  return [];
}

export function publicMarkers(text) {
  return [...nameMarkers(text), ...[/azurewebsites\.net/i, /\/v1\/(?:access|reports)(?:\/|\b)/,
    /createPlaytestAccess/, /supportedPlaytestOrigin/, /createDurableFeedback/, /prepareLocalFeedback/, /playtest-access/i,
    /virtual:thimble-feedback-sdk/, /THIMBLE_FEEDBACK_SDK/, /THIMBLE_FEEDBACK_PIN/].filter(pattern => pattern.test(text))];
}

export function scanPublicOutput(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) scanPublicOutput(path);
    else if (!item.isFile() || publicMarkers(readFileSync(path).toString('utf8')).length) {
      throw new Error(`Private SDK marker or link in public artifact: ${path}`);
    }
  }
}

// The pin is checked like the SDK root: no links anywhere on its path, canonical
// (case-normalized) location, and outside the worktree and every git work tree.
function outOfTreePin(manifest, cwd) {
  if (typeof manifest !== 'string' || !isAbsolute(manifest)) throw new Error(`${PIN_ENV} must be an absolute path to an out-of-tree pin`);
  if (manifest.split(/[\\/]/).includes('..')) throw new Error('SDK pin traversal is forbidden');
  const path = regularPath(manifest);
  outsideGit(dirname(path), cwd, 'SDK pin', path);
  return path;
}

export function feedbackSdkPlugin({ env = process.env, manifest = env[PIN_ENV], cwd = process.cwd() } = {}) {
  const requested = Object.hasOwn(env, SDK_ENV);
  const pin = requested ? readPin(outOfTreePin(manifest, cwd)) : null;
  const root = requested ? verifyDirectory(env[SDK_ENV], pin) : null;
  if (root) outsideGit(root, cwd);
  let output, buildRoot = realpathSync.native(cwd);
  const checkOrigin = id => {
    if (typeof id !== 'string' || id.startsWith('\0')) return;
    let file = resolve(buildRoot, id.split(/[?#]/)[0]);
    try { file = realpathSync.native(file); } catch { /* Missing pinned origins fail below. */ }
    if (contains(root, file)) pinnedSource(root, pin, file);
  };
  return {
    name: 'thimble-feedback-boundary', enforce: 'pre',
    config() {
      return {
        define: { __PRIVATE_FEEDBACK__: JSON.stringify(root !== null) },
        ...(root ? {
          build: { outDir: 'dist-private' }, server: { fs: { allow: [resolve(cwd), root] } },
          worker: { plugins: () => [{ name: 'forbid-private-workers', buildStart() { this.error('Workers are forbidden in private feedback builds'); } }] },
        } : {}),
      };
    },
    configResolved(config) {
      output = resolve(config.root, config.build.outDir);
      buildRoot = realpathSync.native(config.root);
      if (root && output !== resolve(config.root, 'dist-private')) throw new Error('Private output must be dist-private');
    },
    resolveId(id, importer) {
      if (id === virtual) return resolved;
      if (root && importer?.startsWith(root + sep)) {
        // No package, external URL, query or unpinned dependency may escape the closure.
        if (!id.startsWith('.') || id.includes('?') || id.includes('#')) throw new Error('Unpinned SDK import');
        const target = resolve(dirname(importer), id);
        pinnedSource(root, pin, target);
        return target;
      }
      return null;
    },
    load(id) {
      if (id === resolved) {
        if (!root) return 'export const sdk = null;';
        const at = name => JSON.stringify(join(root, pin.entries[name]));
        return `import { createPlaytestAccess, supportedPlaytestOrigin } from ${at('playtestAccess')};
import { createDurableFeedback } from ${at('durableFeedback')};
import { prepareLocalFeedback } from ${at('localExport')};
export const sdk = { createPlaytestAccess, supportedPlaytestOrigin, createDurableFeedback, prepareLocalFeedback };`;
      }
      if (root && id.startsWith(root + sep)) return pinnedSource(root, pin, id);
      return null;
    },
    transform(code, id) {
      if (!root || !contains(root, id.split(/[?#]/)[0])) return null;
      // Parse before Vite rewrites URL assets, globs, env values or worker entries.
      // All import.meta forms are forbidden, including computed/escaped properties.
      const nodes = [this.parse(code)];
      while (nodes.length) {
        const node = nodes.pop();
        if ((node.type === 'MetaProperty' && node.meta?.name === 'import') ||
            ((node.type === 'Identifier' || node.type === 'Literal') &&
              ['Worker', 'SharedWorker'].includes(node.name ?? node.value))) {
          this.error('SDK import.meta and worker APIs are forbidden');
        }
        for (const value of Object.values(node)) {
          if (Array.isArray(value)) nodes.push(...value.filter(item => item && typeof item === 'object'));
          else if (value && typeof value === 'object') nodes.push(value);
        }
      }
      return null;
    },
    generateBundle: { order: 'post', handler(_options, bundle) {
      if (root) {
        for (const asset of Object.values(bundle)) {
          for (const id of asset.type === 'chunk' ? asset.moduleIds : asset.originalFileNames) checkOrigin(id);
        }
        return;
      }
      for (const asset of Object.values(bundle)) {
        const content = asset.type === 'chunk' ? asset.code : Buffer.from(asset.source).toString('utf8');
        if (publicMarkers(content).length || (asset.map && publicMarkers(JSON.stringify(asset.map)).length)) {
          this.error(`Private SDK marker in public artifact: ${asset.fileName}`);
        }
      }
    } },
    // Also covers files copied from public/, which are outside Rollup's bundle object.
    writeBundle: { order: 'post', handler() { if (!root) scanPublicOutput(output); } },
  };
}
