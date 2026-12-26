import { lstatSync, opendirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, inflateRawSync } from 'node:zlib';
import { publicMarkers } from './feedback-sdk.mjs';

const MAX_ENCODED = 64 * 1024 * 1024;
const MAX_HTML = MAX_ENCODED + 8 * 1024 * 1024; // Payload plus reporter UI headroom.
const MAX_EXPANDED = 128 * 1024 * 1024;
const MAX_ATTACHMENT = 32 * 1024 * 1024;
const MAX_ATTACHMENTS = 512 * 1024 * 1024;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const invalid = () => { throw new Error('Malformed or unsupported embedded Playwright report'); };
class MarkerError extends Error {}
const scan = text => { if (publicMarkers(text).length) throw new MarkerError('Private SDK marker in embedded report'); };

// Inventory the whole tree before reading file contents. Never resolve attachment
// paths supplied by a test or limit inspection to what the reporter references.
function reportFiles(report, index) {
  let entries = 0, total = 0;
  const files = [];
  function visit(directory, depth) {
    if (depth > 8) invalid();
    const dir = opendirSync(directory);
    try {
      for (let item; (item = dir.readSync());) {
        if (++entries > 10000) invalid();
        scan(item.name);
        const path = join(directory, item.name), stat = lstatSync(path);
        if (stat.isDirectory()) {
          visit(path, depth + 1);
          continue;
        }
        if (!stat.isFile() || stat.nlink !== 1) invalid();
        if (path === index) {
          if (stat.size > MAX_HTML) invalid();
        } else {
          total += stat.size;
          if (stat.size > MAX_ATTACHMENT || total > MAX_ATTACHMENTS) invalid();
          files.push(path);
        }
      }
    } finally { dir.closeSync(); }
  }
  visit(report, 0);
  return files;
}

// Only accept the screenshot container used by Chromium. Check the framing
// and CRCs without inflating pixels or accepting arbitrary metadata chunks.
function checkScreenshot(data) {
  if (!data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) invalid();
  let at = 8, pixels = false;
  for (let count = 0; count < 10000 && at + 12 <= data.length; count++) {
    const size = data.readUInt32BE(at), end = at + 8 + size;
    if (end + 4 > data.length || crc32(data.subarray(at + 4, end)) !== data.readUInt32BE(end)) invalid();
    const type = data.toString('latin1', at + 4, at + 8);
    if (count === 0) {
      if (type !== 'IHDR' || size !== 13 || !data.readUInt32BE(at + 8) || !data.readUInt32BE(at + 12)) invalid();
    } else if (type === 'IEND') {
      if (!pixels || size || end + 4 !== data.length) invalid();
      return;
    } else if (type === 'IDAT') {
      if (size) pixels = true;
    } else if (!['sRGB', 'gAMA', 'cHRM', 'pHYs', 'sBIT', 'PLTE', 'tRNS'].includes(type)) invalid();
    at = end + 4;
  }
  invalid();
}

function scanPayload(name, data) {
  if (/\.png$/i.test(name)) {
    scan(data.toString('utf8'));
    checkScreenshot(data);
    return;
  }
  if (!/\.(json|md|txt)$/i.test(name)) invalid();
  const text = utf8.decode(data);
  scan(text);
  if (text.includes('\0') || text.startsWith('PK\x03\x04')) invalid();
  if (/\.json$/i.test(name)) {
    const parsed = JSON.parse(text);
    scan(JSON.stringify(parsed)); // Also inspect escaped Unicode and slashes.
    return parsed;
  }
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
    const parsed = scanPayload(name, result.buffer);
    if (name === 'report.json') {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) invalid();
      hasReport = true;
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
  if (lstatSync(join(cwd, 'dist-private'), { throwIfNoEntry: false })) {
    throw new Error('Private output exists; report upload is forbidden');
  }
  const report = join(cwd, 'playwright-report');
  try {
    const stat = lstatSync(report, { throwIfNoEntry: false });
    if (!stat) return; // A failed install may never create a report.
    if (!stat.isDirectory()) invalid();
    const index = join(report, 'index.html');
    const files = reportFiles(report, index);
    if (!lstatSync(index).isFile()) invalid();
    const html = utf8.decode(readFileSync(index));
    scan(html);
    scanEmbeddedReport(html);
    for (const path of files) scanPayload(path, readFileSync(path));
  } catch (error) {
    if (error instanceof MarkerError) throw error;
    invalid(); // Do not expose file names, parser excerpts or attachment contents in CI.
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkFeedbackReport();
