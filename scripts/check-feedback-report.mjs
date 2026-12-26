import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { publicMarkers, scanPublicOutput } from './feedback-sdk.mjs';

const MAX_ENCODED = 64 * 1024 * 1024;
const MAX_HTML = MAX_ENCODED + 8 * 1024 * 1024; // Payload plus reporter UI headroom.
const MAX_EXPANDED = 128 * 1024 * 1024;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const invalid = () => { throw new Error('Malformed or unsupported embedded Playwright report'); };
const scan = text => { if (publicMarkers(text).length) throw new Error('Private SDK marker in embedded report'); };
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

// Playwright embeds a flat ZIP of JSON files in its HTML template. Inspect in
// memory, never extract paths. Unknown ZIP features fail closed, not unscanned.
function scanArchive(zip) {
  const bytes = (at, size) => {
    if (at < 0 || size < 0 || at + size > zip.length) invalid();
    return zip.subarray(at, at + size);
  };
  const u16 = at => bytes(at, 2).readUInt16LE();
  const u32 = at => bytes(at, 4).readUInt32LE();
  let end = zip.length - 22;
  while (end >= Math.max(0, zip.length - 65557)) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === zip.length) break;
    end--;
  }
  if (end < Math.max(0, zip.length - 65557)) invalid();
  const count = u16(end + 10), central = u32(end + 16);
  if (u16(end + 4) || u16(end + 6) || u16(end + 8) !== count || !count || count > 10000 ||
      central + u32(end + 12) !== end) invalid();
  scan(zip.toString('utf8')); // Names, extra fields and comments are payload too.
  let cursor = central, local = 0, expanded = 0, hasReport = false;
  const names = new Set();
  for (let index = 0; index < count; index++) {
    if (u32(cursor) !== 0x02014b50 || u16(cursor + 6) > 20 || u16(cursor + 34)) invalid();
    const flags = u16(cursor + 8), method = u16(cursor + 10), crc = u32(cursor + 16);
    const packed = u32(cursor + 20), size = u32(cursor + 24), nameLength = u16(cursor + 28);
    const nameBytes = bytes(cursor + 46, nameLength), name = utf8.decode(nameBytes);
    // No encryption, descriptors, ZIP64 or alternate compression methods.
    if ((flags & ~0x806) || ![0, 8].includes(method) || u32(cursor + 42) !== local ||
        !name || name.includes('\\') || name.includes('\0') || name.startsWith('/') || /^[A-Za-z]:/.test(name) ||
        name.split('/').some(part => !part || part === '.' || part === '..') || names.has(name)) invalid();
    names.add(name);
    cursor += 46 + nameLength + u16(cursor + 30) + u16(cursor + 32);
    if (cursor > end || expanded + size > MAX_EXPANDED || u32(local) !== 0x04034b50 ||
        u16(local + 4) > 20 || u16(local + 6) !== flags || u16(local + 8) !== method ||
        u32(local + 14) !== crc || u32(local + 18) !== packed || u32(local + 22) !== size ||
        !bytes(local + 30, u16(local + 26)).equals(nameBytes)) invalid();
    const dataAt = local + 30 + u16(local + 26) + u16(local + 28);
    if (dataAt + packed > central) invalid();
    const data = bytes(dataAt, packed);
    const result = method === 0 ? { buffer: data, engine: { bytesWritten: packed } }
      : inflateRawSync(data, { maxOutputLength: Math.max(1, size), info: true });
    if (result.buffer.length !== size || result.engine.bytesWritten !== packed || crc32(result.buffer) !== crc) invalid();
    expanded += size;
    local = dataAt + packed;
    const text = /\.json$/i.test(name) ? utf8.decode(result.buffer) : result.buffer.toString('utf8');
    scan(text);
    if (/\.json$/i.test(name)) {
      const parsed = JSON.parse(text);
      scan(JSON.stringify(parsed)); // Also inspect escaped Unicode and slashes.
      if (name === 'report.json') {
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) invalid();
        hasReport = true;
      }
    }
  }
  if (cursor !== end || local !== central || !hasReport) invalid();
}

function scanEmbeddedReport(html) {
  const opening = '<template id="playwrightReportBase64">';
  const start = html.indexOf(opening);
  if (start === -1 || html.indexOf(opening, start + opening.length) !== -1) invalid();
  const dataAt = start + opening.length, end = html.indexOf('</template>', dataAt);
  if (end === -1) invalid();
  const match = /^data:application\/zip;base64,([A-Za-z0-9+/]+={0,2})$/.exec(html.slice(dataAt, end).trim());
  if (!match || match[1].length > MAX_ENCODED || match[1].length % 4) invalid();
  const zip = Buffer.from(match[1], 'base64');
  if (zip.toString('base64') !== match[1]) invalid();
  scanArchive(zip);
}

export function checkFeedbackReport(cwd = process.cwd()) {
  if (existsSync(join(cwd, 'dist-private'))) throw new Error('Private output exists; report upload is forbidden');
  const report = join(cwd, 'playwright-report');
  if (!existsSync(report)) return; // A failed install may never create a report.
  if (!lstatSync(report).isDirectory()) invalid();
  const index = join(report, 'index.html'), stat = lstatSync(index);
  if (!stat.isFile() || stat.size > MAX_HTML) invalid();
  scanPublicOutput(report);
  scanEmbeddedReport(utf8.decode(readFileSync(index)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkFeedbackReport();
