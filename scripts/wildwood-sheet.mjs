// Style sheet for the Wildwood art: new portraits beside 3 existing ones, plus the board background.
// Run: node scripts/wildwood-sheet.mjs  (needs Playwright's chromium)
import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path'; import { writeFileSync } from 'node:fs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = (n) => pathToFileURL(join(root, 'src/art', n + '.svg')).href;
const neu = ['shieldback', 'puffcap', 'weasel', 'stalk', 'motherMorel', 'moss', 'fern', 'quill', 'rowan', 'windfall'];
const old = ['sorrel', 'hob', 'glint'];
const row = (n, isNew) => `<div class="row"><div class="nm">${n}${isNew ? ' <b>NEW</b>' : ''}</div>
<img class="a" src="${art(n)}"><img class="m" style="width:200px;height:150px" src="${art(n)}"><img class="m" style="width:96px;height:72px" src="${art(n)}"><img class="m" style="width:60px;height:45px" src="${art(n)}"></div>`;
const html = `<style>body{margin:0;padding:20px;background:#e8dcc0;font:14px Georgia,serif;width:1200px}
.row{display:flex;align-items:center;gap:24px;margin:8px 0}.nm{width:140px}b{color:#a04458}
.a{width:138px;height:138px;object-fit:cover;border-radius:70px 70px 8px 8px;border:2px solid #4e3b2a}
.m{object-fit:cover;border:2px solid #4e3b2a;border-radius:8px}
h3{margin:14px 0 4px}.bg{width:1200px;height:800px;border:2px solid #4e3b2a}</style>
<h3>Wildwood art: new portraits (NEW) beside 3 existing; columns: arch card, 200, mini-card 96, 60</h3>
${neu.map((n) => row(n, true)).join('')}${old.map((n) => row(n, false)).join('')}
<h3>Board background: forest-tiers-wildwood.svg (left) vs forest-tiers.svg (right), 580px wide</h3>
<div style="display:flex;gap:16px"><img style="width:580px;height:387px" src="${art('forest-tiers-wildwood')}"><img style="width:580px;height:387px" src="${art('forest-tiers')}"></div>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1240, height: 900 } });
writeFileSync('/tmp/ww-sheet.html', html); await p.goto('file:///tmp/ww-sheet.html');
await p.waitForTimeout(500);
const out = join(root, 'test-results/screenshots/wildwood-art');
await p.screenshot({ path: join(out, 'style-sheet.png'), fullPage: true });
await p.setViewportSize({ width: 1280, height: 720 });
writeFileSync('/tmp/ww-bg.html', `<body style="margin:0"><img style="width:1280px;height:720px;display:block" src="${art('forest-tiers-wildwood')}">`); await p.goto('file:///tmp/ww-bg.html');
await p.waitForTimeout(500);
await p.screenshot({ path: join(out, 'background-1280x720.png') });
await b.close();
