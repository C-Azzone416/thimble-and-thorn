import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const drawing = { layers: [], gradient: ['#000000', '#ffffff'], scene: '', shadow: null };

function run(names, prepare = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'card-art-'));
  mkdirSync(join(root, 'repo', 'scripts'), { recursive: true });
  mkdirSync(join(root, 'repo', 'src', 'art'), { recursive: true });
  copyFileSync(new URL('../make-card-art.py', import.meta.url), join(root, 'repo', 'scripts', 'make-card-art.py'));
  writeFileSync(join(root, 'repo', 'scripts', 'card-layers.json'), JSON.stringify(Object.fromEntries(names.map(n => [n, drawing]))));
  prepare(root);
  const result = spawnSync('python3', [join(root, 'repo', 'scripts', 'make-card-art.py')], { encoding: 'utf8' });
  return { root, status: result.status, art: join(root, 'repo', 'src', 'art') };
}

test('writes a plainly named drawing into src/art', () => {
  const { root, status, art } = run(['wick']);
  assert.equal(status, 0);
  assert.ok(existsSync(join(art, 'wick.svg')));
  rmSync(root, { recursive: true, force: true });
});

test('refuses names that leave src/art, before writing anything', () => {
  for (const name of ['../../../escaped', '/tmp/escaped', 'a/b', '']) {
    const { root, status, art } = run(['wick', name]);
    assert.notEqual(status, 0, name);
    assert.ok(!existsSync(join(art, 'wick.svg')), name);
    assert.ok(!existsSync(join(root, 'escaped.svg')), name);
    rmSync(root, { recursive: true, force: true });
  }
});

test('refuses to write through a linked output', () => {
  const { root, status } = run(['wick'], dir => {
    writeFileSync(join(dir, 'outside'), 'keep');
    symlinkSync(join(dir, 'outside'), join(dir, 'repo', 'src', 'art', 'wick.svg'));
  });
  assert.notEqual(status, 0);
  assert.equal(readFileSync(join(root, 'outside'), 'utf8'), 'keep');
  rmSync(root, { recursive: true, force: true });
});

test('running every art generator leaves the committed art as it is', () => {
  const root = mkdtempSync(join(tmpdir(), 'card-art-'));
  const committed = new URL('../../src/art/', import.meta.url);
  const generators = readdirSync(new URL('..', import.meta.url)).filter(name => /^make-.*-art\.(mjs|py)$/.test(name));
  assert.ok(generators.includes('make-card-art.py'));
  cpSync(new URL('..', import.meta.url), join(root, 'scripts'), { recursive: true });
  cpSync(committed, join(root, 'src', 'art'), { recursive: true });
  for (const name of generators) {
    const result = spawnSync(name.endsWith('.py') ? 'python3' : process.execPath, [join(root, 'scripts', name)], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${name}: ${result.stderr}`);
  }
  const names = readdirSync(committed).sort();
  assert.deepEqual(readdirSync(join(root, 'src', 'art')).sort(), names);
  const changed = names.filter(name => !readFileSync(new URL(name, committed)).equals(readFileSync(join(root, 'src', 'art', name))));
  assert.deepEqual(changed, []);
  rmSync(root, { recursive: true, force: true });
});
