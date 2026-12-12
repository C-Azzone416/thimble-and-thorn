import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { digest, feedbackSdkPlugin, pinnedSource, publicMarkers, readPin, scanPublicOutput, SDK_ENV, verifyDirectory } from '../feedback-sdk.mjs';

const directories = [];
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });
function fixture() {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), 'synthetic-feedback-')); directories.push(directory);
  const root = join(directory, 'package'), app = join(directory, 'app'); mkdirSync(root); mkdirSync(app);
  // Deliberately synthetic, not a copy or substitute implementation of the private SDK.
  const files = { 'package.json': JSON.stringify({ name: 'synthetic-only', version: '0.0.0' }),
    'access.mjs': 'throw new Error("SYNTHETIC MUST NOT EXECUTE"); export const createPlaytestAccess = () => {}; export const supportedPlaytestOrigin = () => false;',
    'outbox.mjs': 'export const createDurableFeedback = () => {};',
    'export.mjs': 'export const prepareLocalFeedback = () => {};' };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);
  const pin = { package: 'synthetic-only', version: '0.0.0', tag: 'synthetic', commit: '0'.repeat(40),
    entries: { playtestAccess: 'access.mjs', durableFeedback: 'outbox.mjs', localExport: 'export.mjs' },
    files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, digest(text)])) };
  const manifest = join(directory, 'pin.json'); writeFileSync(manifest, JSON.stringify(pin));
  writeFileSync(join(app, 'entry.js'), 'import { sdk } from "virtual:thimble-feedback-sdk"; console.log(sdk);');
  const plugin = () => feedbackSdkPlugin({ env: { [SDK_ENV]: root }, manifest, cwd: app });
  return { root, app, pin, manifest, plugin };
}
test('production pin contains identity/hashes only and minimal closure', () => {
  const pin = readPin();
  assert.equal(pin.version, '0.10.0'); assert.equal(pin.tag, 'v0.10.0');
  assert.equal(pin.commit, '72af7f8aa7a8e3b9333b9b673828acccaed47c90');
  assert.equal(Object.keys(pin.files).length, 11);
  for (const path of Object.keys(pin.files)) assert.doesNotMatch(path, /telemetry|capture|replay|settings/);
});
test('unset SDK exports null and missing/empty/relative selections throw', () => {
  const plugin = feedbackSdkPlugin({ env: {} });
  assert.equal(plugin.config().define.__PRIVATE_FEEDBACK__, 'false');
  assert.equal(plugin.load('\0virtual:thimble-feedback-sdk'), 'export const sdk = null;');
  for (const directory of ['', 'relative', '/does-not-exist-synthetic-feedback']) {
    assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: directory } }));
  }
});
test('synthetic pin passes without executing modules; one byte invalidates build creation', async () => {
  const fixtureData = fixture(); const { root, pin, plugin } = fixtureData;
  const verified = plugin();
  assert.equal(verifyDirectory(root, pin), root); assert.equal(verified.config().build.outDir, 'dist-private');
  await build({ configFile: false, root: fixtureData.app, logLevel: 'silent', plugins: [plugin()],
    build: { write: false, rollupOptions: { input: join(fixtureData.app, 'entry.js') } } });
  writeFileSync(join(root, 'access.mjs'), 'X');
  assert.throws(plugin, /integrity/);
  await assert.rejects(async () => build({ configFile: false, root: fixtureData.app, plugins: [plugin()] }), /integrity/);
  assert.throws(() => pinnedSource(root, pin, join(root, 'access.mjs')), /integrity/);
  assert.throws(() => verified.load(join(root, 'access.mjs')), /integrity/);
});
test('links, traversal, package identity and unpinned imports fail closed', () => {
  const { root, app, pin, manifest, plugin } = fixture();
  assert.throws(() => verifyDirectory(root, { ...pin, package: 'wrong' }), /identity/);
  assert.throws(() => pinnedSource(root, pin, join(root, 'unknown.mjs')), /Unpinned/);
  assert.throws(() => plugin().resolveId('../escape.mjs', join(root, 'access.mjs')), /Unpinned/);
  assert.throws(() => plugin().resolveId('https://synthetic.invalid/a.js', join(root, 'access.mjs')), /Unpinned/);
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: root }, manifest, cwd: root }), /outside/);
  const link = join(app, 'linked'); symlinkSync(root, link);
  assert.throws(() => verifyDirectory(link, pin), /links/);
  rmSync(join(root, 'access.mjs')); symlinkSync(join(root, 'outbox.mjs'), join(root, 'access.mjs'));
  assert.throws(() => verifyDirectory(root, pin), /links/);
  for (const path of ['../escape', '/absolute', 'a/../escape', 'a\\escape']) {
    writeFileSync(manifest, JSON.stringify({ ...pin, files: { ...pin.files, [path]: '0'.repeat(64) } }));
    assert.throws(() => readPin(manifest), /Invalid/);
  }
});
test('post-generate guard checks JS, HTML, binary assets and maps', () => {
  const guard = feedbackSdkPlugin({ env: {} }).generateBundle.handler;
  const context = { error(message) { throw new Error(message); } };
  assert.deepEqual(publicMarkers('normal public game output'), []);
  for (const source of ['Framebriar', 'createPlaytestAccess', '/v1/reports', 'example.azurewebsites.net']) {
    for (const asset of [{ type: 'asset', source }, { type: 'asset', source: Buffer.from(source) },
      { type: 'chunk', code: source }, { type: 'chunk', code: 'safe', map: { sourcesContent: [source] } }]) {
      assert.throws(() => guard.call(context, {}, { item: { ...asset, fileName: 'synthetic' } }), /Private SDK marker/);
    }
  }
});
test('disk scan catches copied assets outside Rollup output', () => {
  const { app } = fixture();
  const output = join(app, 'output'); mkdirSync(output);
  writeFileSync(join(output, 'copied.txt'), 'ordinary public asset'); scanPublicOutput(output);
  writeFileSync(join(output, 'copied.txt'), 'Framebriar');
  assert.throws(() => scanPublicOutput(output), /Private SDK marker/);
});
