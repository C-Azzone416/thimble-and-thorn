// Build-only dependency boundary. No package installation or network access.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SDK_ENV = 'THIMBLE_FEEDBACK_SDK';
const virtual = 'virtual:thimble-feedback-sdk';
const resolved = '\0' + virtual;
const pinPath = join(dirname(fileURLToPath(import.meta.url)), 'feedback-pin.json');
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const safePath = value => typeof value === 'string' && value.length > 0 &&
  /^[A-Za-z0-9._/-]+$/.test(value) && !isAbsolute(value) &&
  value.split('/').every(part => part && part !== '.' && part !== '..');

export function readPin(path = pinPath) {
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

// Check each component, including the supplied root's parents: never follow links.
function regularPath(path, directory = false) {
  const absolute = resolve(path);
  if (realpathSync(absolute) !== absolute) throw new Error('SDK links are forbidden');
  const stat = lstatSync(absolute);
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile())) throw new Error('Invalid SDK path');
  return absolute;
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

export function publicMarkers(text) {
  return [/framebriar/i, /azurewebsites\.net/i, /\/v1\/(?:access|reports)(?:\/|\b)/,
    /createPlaytestAccess/, /supportedPlaytestOrigin/, /createDurableFeedback/, /prepareLocalFeedback/, /playtest-access/i,
    /virtual:thimble-feedback-sdk/, /THIMBLE_FEEDBACK_SDK/].filter(pattern => pattern.test(text));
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

export function feedbackSdkPlugin({ env = process.env, manifest = pinPath, cwd = process.cwd() } = {}) {
  const requested = Object.hasOwn(env, SDK_ENV);
  const pin = requested ? readPin(manifest) : null;
  const root = requested ? verifyDirectory(env[SDK_ENV], pin) : null;
  if (root && (relative(resolve(cwd), root) === '' || !relative(resolve(cwd), root).startsWith('..' + sep))) {
    throw new Error('SDK directory must be outside the worktree');
  }
  let output;
  return {
    name: 'thimble-feedback-boundary', enforce: 'pre',
    config() {
      return {
        define: { __PRIVATE_FEEDBACK__: JSON.stringify(root !== null) },
        ...(root ? { build: { outDir: 'dist-private' }, server: { fs: { allow: [resolve(cwd), root] } } } : {}),
      };
    },
    configResolved(config) {
      output = resolve(config.root, config.build.outDir);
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
    generateBundle: { order: 'post', handler(_options, bundle) {
      if (root) return;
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
