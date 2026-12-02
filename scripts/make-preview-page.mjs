// Turns the single-file build (dist-single/index.html) into a page fragment for a hosted preview:
// no doctype/html/head/body wrapper, just the title, styles, fonts, script and root element.
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2] ?? 'dist-single/index.html';
const out = process.argv[3] ?? 'dist-single/preview.html';
const html = readFileSync(src, 'utf8');

const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
const body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
const keep = head
  .replace(/<meta charset[^>]*>/i, '')
  .replace(/<meta name="viewport"[^>]*>/i, '')
  .replace(/<title>[\s\S]*?<\/title>/i, '');

const page = [
  '<title>Thimble &amp; Thorn</title>',
  '<meta name="claude:viewport-fit-sides" content="cover">',
  keep.trim(),
  body.trim(),
].join('\n');

writeFileSync(out, page);
console.log(`wrote ${out} (${(page.length / 1024).toFixed(1)} KB)`);
