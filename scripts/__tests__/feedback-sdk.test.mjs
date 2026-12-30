import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, linkSync, realpathSync, renameSync, existsSync, readFileSync, truncateSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import { build } from 'vite';
import { digest, feedbackSdkPlugin, PIN_ENV, pinnedSource, publicMarkers, readPin, scanPublicOutput, SDK_ENV, verifyDirectory } from '../feedback-sdk.mjs';
import { checkFeedbackReport } from '../check-feedback-report.mjs';
import { isolatedGitEnv } from '../git-environment.mjs';
import { reportFixtures } from './report-fixtures.mjs';

const reportHtml = (zip = reportFixtures.clean) => `<template id="playwrightReportBase64">data:application/zip;base64,${zip}</template>`;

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
test('no pin is committed; an SDK selection needs an absolute out-of-tree pin', () => {
  assert.equal(existsSync(new URL('../feedback-pin.json', import.meta.url)), false);
  const { root, app, manifest } = fixture();
  assert.throws(() => readPin(), /THIMBLE_FEEDBACK_PIN/);
  assert.throws(() => readPin('pin.json'), /THIMBLE_FEEDBACK_PIN/);
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: root }, cwd: app }), /THIMBLE_FEEDBACK_PIN/);
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: root, [PIN_ENV]: 'relative.json' }, cwd: app }), /THIMBLE_FEEDBACK_PIN/);
  const inside = join(app, 'pin.json'); writeFileSync(inside, readFileSync(manifest));
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: root, [PIN_ENV]: inside }, cwd: app }), /outside the worktree/);
  assert.equal(feedbackSdkPlugin({ env: { [SDK_ENV]: root, [PIN_ENV]: manifest }, cwd: app }).config().build.outDir, 'dist-private');
});
test('pin aliases, case variants, links and other work trees cannot smuggle an in-tree pin', () => {
  const { root, app, manifest } = fixture();
  const plugin = pin => () => feedbackSdkPlugin({ env: { [SDK_ENV]: root, [PIN_ENV]: pin }, cwd: app });
  const inside = join(app, 'pin.json'); writeFileSync(inside, readFileSync(manifest));
  const alias = join(app, '..', 'alias'); symlinkSync(app, alias);
  assert.throws(plugin(join(alias, 'pin.json')), /links/);
  assert.throws(plugin(`${app}/../app/pin.json`), /traversal/);
  // Case-insensitive volumes canonicalize the variant back into the tree; case-sensitive ones lack the path.
  assert.throws(plugin(inside.replace(/\/app\/pin\.json$/, '/APP/pin.json')), /outside the worktree|ENOENT/);
  const outsideLink = join(app, '..', 'linked-pin.json'); symlinkSync(inside, outsideLink);
  assert.throws(plugin(outsideLink), /links/);
  const other = join(app, '..', 'other-repo'); mkdirSync(other);
  execFileSync('git', ['init', '--quiet'], { cwd: other, env: isolatedGitEnv() });
  const inOther = join(other, 'pin.json'); writeFileSync(inOther, readFileSync(manifest));
  assert.throws(plugin(inOther), /git work tree/);
  const hardLinked = join(app, '..', 'hard-pin.json'); linkSync(inside, hardLinked);
  assert.throws(plugin(hardLinked), /hard-linked/);
  assert.equal(plugin(manifest)().config().build.outDir, 'dist-private');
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
  for (const source of ['THIMBLE_FEEDBACK_PIN', 'createPlaytestAccess', '/v1/reports', 'example.azurewebsites.net']) {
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
  writeFileSync(join(output, 'copied.txt'), 'createDurableFeedback');
  assert.throws(() => scanPublicOutput(output), /Private SDK marker/);
});

function replacePinned(fixtureData, suffix) {
  const path = join(fixtureData.root, 'access.mjs');
  const source = readFileSync(path, 'utf8') + '\n' + suffix;
  writeFileSync(path, source);
  fixtureData.pin.files['access.mjs'] = digest(source);
  writeFileSync(fixtureData.manifest, JSON.stringify(fixtureData.pin));
}
function bundle(fixtureData) {
  return build({ configFile: false, root: fixtureData.app, logLevel: 'silent', plugins: [fixtureData.plugin()],
    build: { write: false, rollupOptions: { input: join(fixtureData.app, 'entry.js') } } });
}
test('pinned URL assets, workers, globs and env cannot bypass the closure', async () => {
  for (const source of [
    'console.log(new URL("./unpinned.txt", import.meta.url));',
    'new Worker(new URL("./worker.mjs", import.meta.url), {type:"module"});',
    'new SharedWorker("./worker.mjs");',
    'console.log(import.meta.glob("./*"));',
    'console.log(import.meta.env.MODE);',
    'console.log(import /* comment */ . meta ["url"]);',
  ]) {
    const data = fixture();
    writeFileSync(join(data.root, 'unpinned.txt'), 'SYNTHETIC UNPINNED ASSET');
    writeFileSync(join(data.root, 'worker.mjs'), 'postMessage("SYNTHETIC WORKER");');
    replacePinned(data, source);
    await assert.rejects(() => bundle(data), /import.meta and worker APIs are forbidden/);
  }
});
test('private worker sub-builds outside the package are also forbidden', async () => {
  const data = fixture();
  writeFileSync(join(data.app, 'worker.js'), 'postMessage("SYNTHETIC WORKER");');
  writeFileSync(join(data.app, 'entry.js'), 'new Worker(new URL("./worker.js", import.meta.url), {type:"module"});');
  await assert.rejects(() => bundle(data), /Workers are forbidden/);
});
test('private output guard verifies all package module and asset origins', () => {
  const data = fixture(), plugin = data.plugin();
  const guard = plugin.generateBundle.handler;
  const context = { error(message) { throw new Error(message); } };
  guard.call(context, {}, { chunk: { type: 'chunk', moduleIds: [join(data.root, 'access.mjs')] } });
  for (const item of [{ type: 'chunk', moduleIds: [join(data.root, 'unpinned.mjs')] },
    { type: 'asset', originalFileNames: [join(data.root, 'unpinned.txt')] }]) {
    assert.throws(() => guard.call(context, {}, { item }), /Unpinned/);
  }
});
test('case-variant package inside the checkout is rejected', t => {
  const data = fixture(), inside = join(data.app, 'sdk'); renameSync(data.root, inside);
  const variant = inside.toUpperCase();
  if (!existsSync(variant)) { t.skip('Case-sensitive filesystem; APFS variant exercised on macOS'); return; }
  assert.equal(realpathSync.native(variant), realpathSync.native(inside));
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: variant }, manifest: data.manifest, cwd: data.app }), /outside/);
});
test('a main-checkout sibling of a nested worktree and any Git worktree are rejected', () => {
  const data = fixture(), inside = join(data.app, 'sdk'); renameSync(data.root, inside);
  const nested = join(data.app, '.clubhouse', 'agents', 'synthetic'); mkdirSync(nested, { recursive: true });
  execFileSync('git', ['init', '--quiet', data.app], { env: isolatedGitEnv() });
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: inside }, manifest: data.manifest, cwd: nested }), /every git work tree/);
  // The .git ancestor check also refuses nonfunctional worktree marker files.
  rmSync(join(data.app, '.git'), { recursive: true }); writeFileSync(join(data.app, '.git'), 'SYNTHETIC NONFUNCTIONAL MARKER');
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: inside }, manifest: data.manifest, cwd: nested }), /every git work tree/);
});
test('package roots that contain cwd are rejected', () => {
  const data = fixture(), nested = join(data.root, 'app'); mkdirSync(nested);
  assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: data.root }, manifest: data.manifest, cwd: nested }), /ancestors/);
});
test('Git overrides cannot redirect the production isolation check', () => {
  const data = fixture(), inside = join(data.app, 'sdk'); renameSync(data.root, inside);
  execFileSync('git', ['init', '--quiet', data.app], { env: isolatedGitEnv() });
  const unrelated = join(data.app, 'unrelated'); mkdirSync(unrelated);
  execFileSync('git', ['init', '--quiet', unrelated], { env: isolatedGitEnv() });
  const overrides = { GIT_DIR: join(unrelated, '.git'), GIT_WORK_TREE: unrelated,
    GIT_INDEX_FILE: join(unrelated, 'index'), GIT_COMMON_DIR: join(unrelated, '.git'),
    GIT_CONFIG_COUNT: '0', GIT_CEILING_DIRECTORIES: data.app };
  const previous = Object.fromEntries(Object.keys(overrides).map(name => [name, process.env[name]]));
  try {
    Object.assign(process.env, overrides);
    assert.equal(Object.keys(isolatedGitEnv()).some(name => name.startsWith('GIT_')), false);
    assert.throws(() => feedbackSdkPlugin({ env: { [SDK_ENV]: inside }, manifest: data.manifest, cwd: unrelated }), /every git work tree/);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
test('missing Git makes production directory isolation fail closed', () => {
  const data = fixture(), previous = process.env.PATH;
  try {
    process.env.PATH = data.app;
    assert.throws(data.plugin, /Git could not verify/);
  } finally {
    if (previous === undefined) delete process.env.PATH; else process.env.PATH = previous;
  }
});
test('Playwright refuses private selections before starting any preview or reporter', () => {
  const result = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--list'],
    { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env, [SDK_ENV]: '' } });
  assert.equal(result.error, undefined); assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /Private feedback builds cannot run through Playwright/);
});
test('upload guard rejects private output and SDK markers in reports', () => {
  const { app } = fixture();
  checkFeedbackReport(app);
  const report = join(app, 'playwright-report'); mkdirSync(report);
  writeFileSync(join(report, 'index.html'), reportHtml()); checkFeedbackReport(app);
  writeFileSync(join(report, 'index.html'), '<p>prepareLocalFeedback</p>');
  assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
  writeFileSync(join(report, 'index.html'), reportHtml());
  mkdirSync(join(app, 'dist-private'));
  assert.throws(() => checkFeedbackReport(app), /report upload is forbidden/);
});

test('upload guard reads deflated and stored reports without extracting files', () => {
  const { app } = fixture(), report = join(app, 'playwright-report'); mkdirSync(report);
  for (const zip of [reportFixtures.clean, reportFixtures.stored]) {
    writeFileSync(join(report, 'index.html'), reportHtml(zip)); checkFeedbackReport(app);
    assert.equal(existsSync(join(report, 'report.json')), false);
  }
});

function publicReport() {
  const { app } = fixture();
  const report = join(app, 'playwright-report'), data = join(report, 'data');
  mkdirSync(data, { recursive: true });
  const index = join(report, 'index.html');
  writeFileSync(index, reportHtml());
  return { app, report, data, index };
}

// Synthetic 1 × 1 RGB image with a single IDAT chunk.
const screenshot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC', 'base64');
const malformed = /Malformed or unsupported embedded Playwright report/;

// Replace the sole report.json in our uncompressed fixture. Update the two
// checksums, lengths and directory offset so failures exercise the text guard.
function embeddedJson(value) {
  const archive = Buffer.from(reportFixtures.stored, 'base64');
  const header = archive.subarray(0, 30 + archive.readUInt16LE(26) + archive.readUInt16LE(28));
  const directory = archive.subarray(archive.readUInt32LE(archive.length - 6));
  const body = Buffer.from(JSON.stringify(value));
  for (const [record, offset] of [[header, 14], [directory, 16]]) {
    record.writeUInt32LE(crc32(body), offset);
    record.writeUInt32LE(body.length, offset + 4);
    record.writeUInt32LE(body.length, offset + 8);
  }
  directory.writeUInt32LE(header.length + body.length, directory.length - 6);
  return reportHtml(Buffer.concat([header, body, directory]).toString('base64'));
}

const base64Text = text => 'data:text/plain;charset=utf-8;base64,' + Buffer.from(text).toString('base64');
const network = body => ({ name: 'network-proof.json', contentType: 'application/json; charset=utf-8', body });

test('accept summary-only attachments, inline bodies, normal output and nested public URLs', () => {
  const { app, index, data } = publicReport();
  const urls = ['https://example.org/test%20a%2Fb', 'data:application/json,%7B%22ok%22%3Atrue%7D', 'data:,hello%20world'];
  writeFileSync(index, embeddedJson({
    attachments: [
      { name: 'network-proof.json', contentType: 'application/json' },
      network(JSON.stringify({ urls, nested: JSON.stringify({ name: 'test' }) })),
      { name: 'stdout', contentType: 'text/plain', body: '50% done, 100% ready, ' + base64Text('fine') },
    ],
    steps: [{ attachments: [0, 1] }], hash: 'bad9a04cda54', message: '[chromium] ordinary data: example',
  }));
  writeFileSync(join(data, 'log.md'), '[chromium] output\n[details](' + base64Text('a%20b') + ')\n50% done');
  checkFeedbackReport(app);
});

test('preserve parentheses in standalone and linked JSON data without losing adjacent links', () => {
  const { app, data } = publicReport();
  const link = note => 'data:application/json,' + encodeURIComponent(JSON.stringify({ note }));
  const file = join(data, 'context.md');
  writeFileSync(file, 'data:application/json,%22ok(1)%22');
  checkFeedbackReport(app);
  writeFileSync(file, 'data:application/json,true)extra');
  assert.throws(() => checkFeedbackReport(app), malformed);
  for (const note of ['ok (1)', "Burdock's turn (1 (of 3))"]) {
    const url = link(note);
    writeFileSync(file, url + '\n[details](' + url + ')[next](' + base64Text('clean') + ').');
    checkFeedbackReport(app);
    writeFileSync(file, '[details](' + url + ')[next](' + base64Text('prepareLocalFeedback') + ')');
    assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
  }
});

test('reject overwritten JSON members, including escaped names, without confusing sibling objects', () => {
  const { app, index, data } = publicReport();
  const file = join(data, 'example.json');
  const siblings = [{ note: 'key: "value": \\: 1' }, { note: { note: 'ok' } }];
  writeFileSync(file, JSON.stringify(siblings));
  writeFileSync(index, embeddedJson({ attachments: [network(JSON.stringify(siblings))] }));
  checkFeedbackReport(app);
  for (const duplicate of [
    '{"key":"%70repareLocalFeedback","key":"ok"}',
    '{"outer":[{"key":{"nested":true},"\\u006bey":"ok"}]}',
    '{"\\u0061":false,"a":true}',
  ]) {
    writeFileSync(index, reportHtml());
    writeFileSync(file, duplicate);
    assert.throws(() => checkFeedbackReport(app), malformed);
    writeFileSync(file, '{}');
    for (const value of [network(duplicate), { stdout: duplicate }]) {
      writeFileSync(index, embeddedJson({ attachments: [value] }));
      assert.throws(() => checkFeedbackReport(app), malformed);
    }
  }
});

test('inspect nested JSON keys, values, inline data and percent-encoded output', () => {
  const { app, index } = publicReport();
  for (const value of [
    network('{"\\u0070repareLocalFeedback":true}'),
    network('{"urls":["https://example.org/%25761%252Freports"]}'),
    { stdout: 'ordinary text ' + base64Text('prepareLocalFeedback') },
    { 'prepareLocal%46eedback': 0 },
    { data: JSON.stringify({ key: JSON.stringify({ nested: base64Text('%70repareLocalFeedback') }) }) },
    { url: 'data:application/json,%7B%22message%22%3A%22prepareLocal%46eedback%22%7D' },
    { log: 'Event: {"text":"prepareLocal\\u0046eedback"}' },
  ]) {
    writeFileSync(index, embeddedJson({ attachments: [value] }));
    assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
  }
});

test('use the same nested checks for separate JSON, plain text and Markdown', () => {
  for (const ext of ['json', 'txt', 'md']) {
    const { app, data } = publicReport();
    const body = 'safe\n' + base64Text('https://example.org/%76%31%2Freports') + '\nmore';
    writeFileSync(join(data, 'unreferenced.' + ext), ext === 'json' ? JSON.stringify({ body }) : body);
    assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
  }
});

test('reject malformed declared bodies and encodings with a fixed message', () => {
  const { app, index } = publicReport();
  for (const value of [
    network('{"SYNTHETIC_CONTENT":}'), network(null), network({}),
    { contentType: 'application/octet-stream', body: 'opaque' },
    { contentType: 'text/plain', name: 'test.json', body: 'invalid' },
    { contentType: 'application/problem+json', body: 'invalid' },
    'data:text/plain;base64,!!!!', 'data:text/plain;base64,YQ', 'data:text/plain;base64,/w==',
    'data:application/json,broken', 'data:application/zip;base64,UEsDBA==', 'data:text/plain,%zz',
    'data:text/plain;charset=unknown,test', 'data:text/plain;base64', 'data:text/plain,%00',
  ]) {
    writeFileSync(index, embeddedJson({ attachments: [value] }));
    assert.throws(() => checkFeedbackReport(app), error => malformed.test(error.message) && !error.message.includes('SYNTHETIC'));
  }
});

test('bound decoded layers and JSON nesting across a report', () => {
  const { app, index, data } = publicReport();
  const repeated = (count, wrap) => Array.from({ length: count }).reduce(wrap, 'ok');
  const fourth = repeated(4, base64Text), nested = repeated(127, v => [v]);
  writeFileSync(index, embeddedJson({ fourth, nested }));
  checkFeedbackReport(app);
  for (const value of [base64Text(fourth), [nested]]) {
    writeFileSync(index, embeddedJson({ value }));
    assert.throws(() => checkFeedbackReport(app), malformed);
  }
  writeFileSync(index, reportHtml());
  const many = '[' + '0,'.repeat(510000) + '0]';
  writeFileSync(join(data, 'a.json'), many);
  checkFeedbackReport(app);
  writeFileSync(join(data, 'b.json'), many);
  assert.throws(() => checkFeedbackReport(app), malformed);
});

test('inspect all attachment contents, including unreferenced files and escaped JSON keys', () => {
  const { app, data } = publicReport();
  writeFileSync(join(data, 'shot.png'), screenshot);
  writeFileSync(join(data, 'details.md'), '# Error context\n\n- text: ordinary example');
  writeFileSync(join(data, 'stdout.txt'), '60% finished');
  const file = join(data, 'payload.JSON');
  writeFileSync(file, JSON.stringify({ urls: ['https://example.org/a%20b'] }));
  checkFeedbackReport(app);
  for (const contents of ['{"\\u0070repareLocalFeedback":1}', '{"s":"\\/v1\\/reports"}']) {
    writeFileSync(file, contents);
    assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
  }
  writeFileSync(file, '{}');
  writeFileSync(join(data, 'details.md'), 'ordinary text\nprepareLocalFeedback');
  assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
});

test('reject damaged or unsupported files without printing contents or paths', () => {
  const corrupt = Buffer.from(screenshot);
  corrupt[42] ^= 1;
  for (const [name, contents] of [
    ['a.png', 'ordinary text'], ['b.png', screenshot.subarray(0, 32)], ['c.png', corrupt],
    ['d.png', Buffer.concat([screenshot, Buffer.from('extra')])],
    ['a.txt', Buffer.from([0xff])], ['a.md', 'text\0binary'],
    ['a.zip', Buffer.from(reportFixtures.clean, 'base64')], ['a.txt', Buffer.from(reportFixtures.clean, 'base64')],
    ['a.json', '{"SYNTHETIC_PAYLOAD": invalid}'],
  ]) {
    const { app, data } = publicReport();
    writeFileSync(join(data, 'SYNTHETIC_PATH-' + name), contents);
    assert.throws(() => checkFeedbackReport(app), error => malformed.test(error.message) && !error.message.includes('SYNTHETIC'));
  }
});

test('reject links to and inside report trees including dangling and hard links', () => {
  for (const link of [
    ({ index, data }) => symlinkSync(index, join(data, 'link.txt')),
    ({ index, data }) => linkSync(index, join(data, 'link.txt')),
    ({ data }) => symlinkSync(data, join(data, 'cycle')),
    ({ data }) => symlinkSync('missing', join(data, 'dangling')),
    ({ report, app }) => { renameSync(report, join(app, 'elsewhere')); symlinkSync('elsewhere', report); },
  ]) {
    const report = publicReport();
    link(report);
    assert.throws(() => checkFeedbackReport(report.app), malformed);
  }
});

test('apply attachment byte and directory limits before reading even the index', () => {
  const { app, data, index } = publicReport();
  writeFileSync(index, 'prepareLocalFeedback'); // Reaching the first content scan gives a distinct error.
  const max = 32 * 1024 * 1024;
  for (let i = 0; i < 16; i++) {
    const file = join(data, i + '.txt');
    writeFileSync(file, '');
    if (i === 0) {
      truncateSync(file, max + 1);
      assert.throws(() => checkFeedbackReport(app), malformed);
    }
    truncateSync(file, max);
  }
  assert.throws(() => checkFeedbackReport(app), /Private SDK marker/); // Exactly 512 MiB.
  const extra = join(data, 'extra.txt');
  writeFileSync(extra, 'x');
  assert.throws(() => checkFeedbackReport(app), malformed);
  rmSync(extra);
  const deep = join(data, ...Array(7).fill('dir'));
  mkdirSync(deep, { recursive: true });
  assert.throws(() => checkFeedbackReport(app), /Private SDK marker/);
  mkdirSync(join(deep, 'extra'));
  assert.throws(() => checkFeedbackReport(app), malformed);
});

for (const kind of ['blocked', 'escaped']) test(`upload guard rejects a marker inside ${kind} compressed JSON`, () => {
  const { app } = fixture(), report = join(app, 'playwright-report'); mkdirSync(report);
  writeFileSync(join(report, 'index.html'), reportHtml(reportFixtures[kind]));
  assert.throws(() => checkFeedbackReport(app), /Private SDK marker in embedded report/);
});

test('upload guard declines missing, malformed and unreadable embedded data', () => {
  const { app } = fixture(), report = join(app, 'playwright-report'); mkdirSync(report);
  assert.throws(() => checkFeedbackReport(app)); // A partial directory must not be uploaded.
  const cases = {
    missingTemplate: '<p>Incomplete report</p>', duplicateTemplate: reportHtml() + reportHtml(),
    invalidBase64: reportHtml('%%%'), invalidPadding: reportHtml(reportFixtures.clean.slice(0, -1)),
    notZip: reportHtml(Buffer.from('not an archive').toString('base64')),
    ...Object.fromEntries(['invalidJson', 'invalidUtf8', 'missingRoot', 'traversal'].map(k => [k, reportHtml(reportFixtures[k])])),
  };
  for (const [label, html] of Object.entries(cases)) {
    writeFileSync(join(report, 'index.html'), html);
    assert.throws(() => checkFeedbackReport(app), undefined, label);
  }
});

test('upload guard declines corrupt headers, checksums, unsupported ZIP features and inflated size bombs', () => {
  const { app } = fixture(), report = join(app, 'playwright-report'); mkdirSync(report);
  const mutations = [
    zip => zip.subarray(0, zip.length - 1),
    zip => Buffer.concat([zip, Buffer.from([0])]),
    zip => { zip.writeUInt32LE(0, 0); return zip; },
    ...[1, 8].map(flags => (zip, central) => { zip.writeUInt16LE(flags, 6); zip.writeUInt16LE(flags, central + 8); return zip; }),
    (zip, central) => { zip.writeUInt16LE(99, 8); zip.writeUInt16LE(99, central + 10); return zip; },
    (zip, central) => { zip.writeUInt32LE(0, 14); zip.writeUInt32LE(0, central + 16); return zip; },
    (zip, central) => { zip.writeUInt32LE(128 * 1024 * 1024 + 1, 22); zip.writeUInt32LE(128 * 1024 * 1024 + 1, central + 24); return zip; },
  ];
  for (const mutate of mutations) {
    const zip = Buffer.from(reportFixtures.clean, 'base64');
    const damaged = mutate(zip, zip.indexOf(Buffer.from('504b0102', 'hex')));
    writeFileSync(join(report, 'index.html'), reportHtml(damaged.toString('base64')));
    assert.throws(() => checkFeedbackReport(app));
  }
});

test('upload guard terminates on many unclosed template tags', () => {
  const { app } = fixture(), report = join(app, 'playwright-report'); mkdirSync(report);
  for (const html of ['<template '.repeat(200000), '<template id="playwrightReportBase64">'.repeat(50000)]) {
    writeFileSync(join(report, 'index.html'), html);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../check-feedback-report.mjs', import.meta.url))],
      { cwd: app, encoding: 'utf8', timeout: 2000 });
    assert.equal(result.error, undefined, 'guard must finish without a timeout');
    assert.equal(result.signal, null);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Malformed or unsupported embedded Playwright report/);
  }
});

test('upload guard rejects HTML above the 72 MiB cap before reading it', () => {
  const { app } = fixture(), report = join(app, 'playwright-report'); mkdirSync(report);
  const index = join(report, 'index.html'); writeFileSync(index, reportHtml());
  truncateSync(index, 72 * 1024 * 1024 + 1); // Sparse fixture, not a large allocated payload.
  assert.throws(() => checkFeedbackReport(app), /Malformed or unsupported embedded Playwright report/);
});
