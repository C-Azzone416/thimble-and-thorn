import { describe, expect, it } from 'vitest';
import manifest from '../../vendor/framebriar/MANIFEST.json';

// The vendored Framebriar browser SDK must stay byte-identical to the pinned release commit.
// Every file under the vendor tree, read as raw text by Vite (keys are paths relative to this file).
const PREFIX = '../../vendor/framebriar/';
const raw = import.meta.glob('../../vendor/framebriar/**/*', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const files = Object.fromEntries(Object.entries(raw).map(([key, text]) => [key.slice(PREFIX.length), text]));
// The manifest itself is loaded as JSON above; the glob also sees it.
const pins = manifest.files as Record<string, { bytes: number; sha256: string }>;

async function sha256(bytes: Uint8Array) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function resolve(from: string, spec: string) {
  const parts = from.split('/').slice(0, -1);
  for (const part of spec.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

describe('vendored Framebriar SDK pin', () => {
  it('pins the v0.10.0 release commit', () => {
    expect(manifest.release).toBe('v0.10.0');
    expect(manifest.commit).toBe('72af7f8aa7a8e3b9333b9b673828acccaed47c90');
  });

  it('every pinned file is present and matches its recorded SHA-256 and size', async () => {
    expect(Object.keys(pins).length).toBe(10);
    for (const [file, pin] of Object.entries(pins)) {
      expect(files[file], file).toBeTypeOf('string');
      const bytes = new TextEncoder().encode(files[file]);
      expect(bytes.length, file).toBe(pin.bytes);
      expect(await sha256(bytes), file).toBe(pin.sha256);
    }
  });

  it('holds nothing but pinned files, our declared type files and the manifest', () => {
    const allowed = new Set([...Object.keys(pins), ...manifest.localTypes, 'MANIFEST.json']);
    expect(Object.keys(files).filter((file) => !allowed.has(file))).toEqual([]);
    for (const file of manifest.localTypes) expect(file).toMatch(/\.d\.mts$/);
  });

  it('every relative import of a pinned file resolves to another pinned file', () => {
    for (const file of Object.keys(pins)) {
      for (const [, spec] of files[file].matchAll(/(?:from|import)\s*['"](\.[^'"]+)['"]/g)) {
        expect(pins[resolve(file, spec)], `${file} imports ${spec}`).toBeDefined();
      }
    }
  });

  it('vendors no telemetry, replay or console-capture module', () => {
    expect(Object.keys(files).filter((f) => /telemetry|replay|otel|session\.mjs|capture-trigger/.test(f))).toEqual([]);
  });
});
