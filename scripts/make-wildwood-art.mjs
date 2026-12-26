// Generates the Wildwood portraits and board background into src/art/.
// Original art, drawn in the house style of src/art/*.svg (200x150, bark outline 1.4, shared palette).
// Run: node scripts/make-wildwood-art.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'art');

// ---------- helpers ----------
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const R = (a, b) => a + rnd() * (b - a);
const f = (n) => Math.round(n * 10) / 10;

const grad = (id, a, b) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

const DEFS = [
  grad('gCream', '#f1e5c6', '#dfc896'), grad('gSand', '#dfc896', '#c4a06c'),
  grad('gTan', '#c4a06c', '#94704a'), grad('gClay', '#94704a', '#4e3b2a'),
  grad('gStone', '#f1e5c6', '#b0a894'), grad('gSage', '#aab88a', '#738a55'),
  grad('gMoss', '#738a55', '#4b5f3d'), grad('bgGrad', '#aab88a', '#738a55'),
  grad('gShell', '#94704a', '#3a2a1c'), grad('gGrey', '#b0a894', '#66615a'),
  grad('gMorel', '#a08a50', '#4e3b2a'), grad('gPale', '#f4ecd2', '#d6cfb0'),
  grad('gFur', '#c89a5c', '#8a5e34'), grad('gMarten', '#a8743f', '#5e3d22'),
  grad('gThrush', '#b08a58', '#7a5a38'), grad('gSandy', '#d8b27c', '#a07a48'), grad('gChoc', '#6e4a32', '#3a2416'), grad('gBib', '#f4d08a', '#e09a50'),
].join('');

const PAL = 'cream #f1e5c6 | sand #dfc896 | tan #c4a06c | clay #94704a | bark #4e3b2a | sage #aab88a | moss #738a55 | fern #4b5f3d | stone #b0a894';

// damp wood backdrop: darker moss wash, mossy hummocks, umber ground
function bg({ hum = [[10, 110, 22], [42, 122, 16], [170, 108, 24], [196, 124, 18]], ground = true, shadow = [100, 143, 38], fung = true } = {}) {
  const humps = hum.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  return `<g id="bg"><rect width="200" height="150" fill="url(#bgGrad)"/><path d="M0 0H22C18 50 24 100 20 150H0Z" fill="#4e3b2a" opacity=".3"/><path d="M200 0H180C184 50 176 100 180 150H200Z" fill="#4e3b2a" opacity=".3"/><g fill="#4b5f3d" opacity=".5">${humps}</g>` +
    (ground ? `<path d="M0 134C40 124 90 130 130 126C160 124 185 128 200 124V150H0Z" fill="#94704a" opacity=".6"/>` : '') +
    (fung ? `<g fill="#f1e5c6" stroke="#4e3b2a" stroke-width="1"><path d="M20 140C20 132 34 132 34 140Z"/><path d="M168 141C168 135 178 135 178 141Z"/></g>` : '') +
    `<ellipse cx="${shadow[0]}" cy="${shadow[1]}" rx="${shadow[2]}" ry="4" fill="#4e3b2a" opacity=".35"/></g>`;
}

const eye = (x, y, r = 2) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#4e3b2a" stroke="none"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.4)}" r="${f(r * 0.35)}" fill="#f1e5c6" stroke="none"/>`;

function svg(title, accent, markings, bgxml, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice">
<!-- PLACEHOLDER art, pass 4 (Wildwood): ${title}. Original drawing; replace with the real painting when it arrives.
  Shared palette: ${PAL}
  Accent (this card only): ${accent}
  Species markings (this piece only): ${markings}
  Light: one soft key from the upper left. Outline: bark, 1.4 wide. No filters, no noise. -->
<defs>${DEFS}</defs>
${bgxml}
<g id="subject" stroke="#4e3b2a" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${body}</g>
</svg>
`;
}

const pieces = {};

// ---------- shieldback: stag beetle ----------
{
  const leg = (sx, sy, mx, my, ex, ey) => `<path d="M${sx} ${sy}L${mx} ${my}L${ex} ${ey}" fill="none" stroke-width="4.2"/><path d="M${sx} ${sy}L${mx} ${my}L${ex} ${ey}" fill="none" stroke="#94704a" stroke-width="2"/>`;
  const side = (s) => { // s = -1 left, +1 right
    const X = (x) => 100 + s * x;
    return leg(X(26), 74, X(48), 66, X(60), 82) + leg(X(30), 94, X(54), 98, X(62), 118) + leg(X(26), 112, X(46), 126, X(52), 140) +
      `<path d="M${X(8)} 38C${X(12)} 24 ${X(26)} 18 ${X(30)} 8C${X(33)} 4 ${X(40)} 6 ${X(36)} 14C${X(32)} 24 ${X(24)} 34 ${X(16)} 46Z" fill="url(#gShell)"/><path d="M${X(24)} 30L${X(32)} 30L${X(28)} 22Z" fill="url(#gClay)"/>`;
  };
  pieces.shieldback = svg('Shieldback the stag beetle', 'none (earth tones only)', 'chestnut-black shell #94704a to #3a2a1c, antler-like mandibles',
    bg({ shadow: [100, 144, 40] }),
    side(-1) + side(1) +
    `<path d="M100 56C74 56 64 74 66 100C68 124 84 140 100 142C116 140 132 124 134 100C136 74 126 56 100 56Z" fill="url(#gShell)"/>` +
    `<path d="M100 60V140" fill="none" stroke-width="1.2"/><path d="M80 74C74 92 76 114 86 130M120 74C126 92 124 114 114 130" fill="none" stroke="#c4a06c" stroke-width="1.4" opacity=".55"/>` +
    `<path d="M78 70C82 62 92 60 98 62C94 76 90 94 84 108C78 96 76 82 78 70Z" fill="#f1e5c6" stroke="none" opacity=".28"/>` +
    `<path d="M70 62C72 50 86 46 100 46C114 46 128 50 130 62C122 70 78 70 70 62Z" fill="url(#gClay)"/>` +
    `<ellipse cx="100" cy="40" rx="14" ry="11" fill="url(#gShell)"/><path d="M92 34C96 32 104 32 108 34" fill="none" stroke="#c4a06c" stroke-width="1.2"/>` +
    `<path d="M92 30C88 22 84 18 80 14M108 30C112 22 116 18 120 14" fill="none" stroke-width="1.2"/>` +
    eye(93, 41, 1.8) + eye(107, 41, 1.8));
}

// ---------- puffcap: puffball fungus ----------
{
  const dots = [];
  for (let i = 0; i < 26; i++) { const a = R(0, 6.28), d = Math.sqrt(rnd()) * 32; const x = 100 + Math.cos(a) * d, y = 94 + Math.sin(a) * d * 0.95; dots.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(R(0.9, 1.9))}" fill="#c4a06c" stroke="none" opacity=".55"/>`); }
  pieces.puffcap = svg('Puffcap the puffball fungus', 'spore haze #c4a06c', 'warm cream skin #f1e5c6 to #dfc896, tan warts',
    bg({ fung: false, shadow: [100, 143, 36] }),
    `<ellipse cx="148" cy="130" rx="15" ry="13" fill="url(#gCream)"/><path d="M142 140H154L152 146H144Z" fill="url(#gSand)"/>` +
    `<ellipse cx="54" cy="134" rx="10" ry="9" fill="url(#gCream)"/>` +
    `<path d="M88 124C84 136 82 142 80 146H120C118 142 116 136 112 124Z" fill="url(#gSand)"/>` +
    `<circle cx="100" cy="92" r="39" fill="url(#gCream)"/>` + dots.join('') +
    `<path d="M70 70C78 56 92 52 100 52" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>` +
    `<ellipse cx="100" cy="55" rx="6" ry="3.4" fill="#94704a"/><g fill="#dfc896" stroke="none" opacity=".7"><circle cx="96" cy="44" r="4"/><circle cx="106" cy="36" r="5"/><circle cx="98" cy="26" r="6"/><circle cx="112" cy="20" r="4"/><circle cx="90" cy="16" r="3"/></g>` +
    eye(88, 96, 2.2) + eye(112, 96, 2.2) + `<path d="M93 108C97 111 103 111 107 108" fill="none"/>`);
}

// ---------- weasel ----------
pieces.weasel = svg('Weasel, a small hunting weasel', 'none', 'sandy-brown coat #d4ad76 to #a07a48, white belly and chin; small, sleek, low',
  bg({ shadow: [92, 143, 52] }),
  `<g transform="translate(92 142) scale(1.14 1.3) translate(-92 -142)">` +
  `<path d="M36 112C26 108 16 112 10 122C20 122 28 124 36 126Z" fill="url(#gSandy)"/>` +
  `<path d="M52 124L26 138L36 142L62 132Z" fill="url(#gSandy)"/><path d="M118 124L148 136L142 142L112 132Z" fill="url(#gSandy)"/>` +
  `<path d="M34 120C34 106 62 98 92 100C112 102 126 104 136 108L136 124C112 132 80 134 56 132C42 130 34 126 34 120Z" fill="url(#gSandy)"/>` +
  `<path d="M42 126C68 134 112 132 136 120L136 126C112 136 70 140 46 132Z" fill="#fbf6e6" stroke="none"/>` +
  `<path d="M70 126L58 140L70 142L84 130Z" fill="url(#gSandy)"/><path d="M100 126L108 140L120 140L116 126Z" fill="url(#gSandy)"/>` +
  `<path d="M126 106C134 96 144 94 152 96C162 96 170 100 174 107C170 114 160 116 150 116C140 116 130 114 126 110Z" fill="url(#gSandy)"/>` +
  `<circle cx="144" cy="95" r="4.6" fill="url(#gSandy)"/><circle cx="144.4" cy="95.6" r="2.4" fill="#d99a94" stroke="none"/>` +
  `<path d="M146 112C156 117 168 115 174 108C170 120 156 122 146 117Z" fill="#fbf6e6" stroke="none"/>` +
  `<ellipse cx="174" cy="106.6" rx="2.2" ry="1.8" fill="#3d2a1a" stroke="none"/>` + eye(160, 102, 1.8) +
  `<path d="M155 97L164 100" fill="none" stroke-width="1.2"/></g>`);


// ---------- stalk: pale fungal stalk ----------
pieces.stalk = svg('Stalk, a pale fungal stalk', 'ghost-pale #f4ecd2', 'bone-pale stem #f4ecd2 to #d6cfb0, grey-sage cap',
  bg({ fung: false, shadow: [100, 144, 30] }),
  `<g opacity=".4" fill="#f4ecd2" stroke="none"><circle cx="100" cy="56" r="40"/></g>` +
  `<path d="M48 146C48 100 52 84 56 70C60 84 60 100 62 146Z" fill="url(#gPale)"/><path d="M50 70C46 58 52 50 58 50C64 50 66 60 62 70Z" fill="url(#gStone)"/>` +
  `<path d="M146 146C146 112 150 100 152 90C156 100 156 112 158 146Z" fill="url(#gPale)"/><path d="M148 90C146 82 150 78 153 78C157 78 158 84 156 90Z" fill="url(#gStone)"/>` +
  `<path d="M82 146C78 138 76 130 80 120C84 100 90 70 94 44C95 38 105 38 106 44C110 70 116 100 120 120C124 130 122 138 118 146Z" fill="url(#gPale)"/>` +
  `<path d="M86 94C92 98 108 98 114 94L113 100C106 104 94 104 87 100Z" fill="url(#gCream)"/>` +
  `<path d="M86 140C90 134 96 132 100 140" fill="none" stroke-width="1" opacity=".5"/>` +
  `<path d="M82 44C82 22 90 12 100 12C110 12 118 22 118 44C112 48 88 48 82 44Z" fill="url(#gStone)"/><path d="M90 20C92 18 96 16 98 16" fill="none" stroke="#fff" stroke-width="2.4" opacity=".6"/>` +
  `<path d="M96 66C102 90 100 110 96 128" fill="none" stroke="#fff" stroke-width="2.6" opacity=".5"/>` +
  eye(94, 60, 1.8) + eye(106, 60, 1.8) + `<path d="M96 70C99 72 101 72 104 70" fill="none" stroke-width="1.2"/>`);

// ---------- motherMorel ----------
{
  const pits = []; let k = 0;
  for (let y = 18; y < 82; y += 9) for (let x = 56; x < 146; x += 10) {
    const ox = (k++ % 2) * 5 + R(-1.2, 1.2), oy = R(-1.2, 1.2);
    pits.push(`<ellipse cx="${f(x + ox)}" cy="${f(y + oy)}" rx="${f(R(3.2, 4.2))}" ry="${f(R(3.6, 4.8))}" fill="#3a2c1c" opacity=".7" stroke="none"/>`);
  }
  const small = (x, y, s) => `<path d="M${x - 4 * s} ${y}C${x - 6 * s} ${y - 12 * s} ${x - 2 * s} ${y - 18 * s} ${x} ${y - 18 * s}C${x + 2 * s} ${y - 18 * s} ${x + 6 * s} ${y - 12 * s} ${x + 4 * s} ${y}Z" fill="url(#gMorel)"/><path d="M${x - 2 * s} ${y}L${x - 3 * s} ${y + 6 * s}H${x + 3 * s}L${x + 2 * s} ${y}Z" fill="url(#gCream)"/>`;
  pieces.motherMorel = svg('Mother Morel, a great morel', 'spore-gold motes #dfc896', 'honeycomb cap olive-umber #a08a50 to #4e3b2a, pale stem',
    bg({ fung: false, shadow: [100, 145, 46] }),
    small(44, 134, 1.3) + small(158, 138, 1.5) + small(24, 142, 0.9) + small(176, 144, 0.8) +
    `<path d="M80 80C76 108 72 128 64 144H136C128 128 124 108 120 80Z" fill="url(#gCream)"/><path d="M92 90C90 110 88 128 84 142" fill="none" stroke="#dfc896" stroke-width="2.6" opacity=".8"/>` +
    `<clipPath id="capClip"><path d="M58 70C56 30 86 8 100 8C114 8 144 30 142 70C142 82 130 86 100 86C70 86 58 82 58 70Z"/></clipPath>` +
    `<path d="M58 70C56 30 86 8 100 8C114 8 144 30 142 70C142 82 130 86 100 86C70 86 58 82 58 70Z" fill="url(#gMorel)"/><g clip-path="url(#capClip)">${pits.join('')}</g>` +
    `<path d="M58 70C56 30 86 8 100 8C114 8 144 30 142 70C142 82 130 86 100 86C70 86 58 82 58 70Z" fill="none"/>` +
    `<path d="M70 44C76 28 88 18 98 14" fill="none" stroke="#f1e5c6" stroke-width="2.6" opacity=".4"/>` +
    `<ellipse cx="86" cy="62" rx="5.2" ry="6.4" fill="#2a1e15"/><ellipse cx="114" cy="62" rx="5.2" ry="6.4" fill="#2a1e15"/><circle cx="84.6" cy="60.2" r="1.4" fill="#dfc896" stroke="none"/><circle cx="112.6" cy="60.2" r="1.4" fill="#dfc896" stroke="none"/>` +
    `<g fill="#dfc896" stroke="none" opacity=".75"><circle cx="48" cy="40" r="2.2"/><circle cx="156" cy="30" r="2.6"/><circle cx="40" cy="64" r="1.6"/><circle cx="164" cy="58" r="1.8"/><circle cx="70" cy="12" r="1.6"/></g>`);
}

// ---------- moss: woodlouse ----------
{
  const ty = (x) => 118 - 64 * Math.sqrt(Math.max(0, 1 - ((x - 97) / 63) ** 2));
  const cuts = [40, 56, 72, 88, 104, 120, 136, 150];
  const line = (x) => `M${x} ${f(ty(x))}Q${f(x + (x - 97) * 0.14)} 92 ${f(x + (x - 97) * 0.22)} 118`;
  const bands = cuts.slice(0, -1).map((x, i) => {
    const x2 = cuts[i + 1];
    return `<path d="${line(x)}L${f(x2 + (x2 - 97) * 0.22)} 118Q${f(x2 + (x2 - 97) * 0.14)} 92 ${x2} ${f(ty(x2))}Z" fill="${i % 2 ? '#8d8676' : '#c8c0ae'}" stroke="none" opacity=".55"/>`;
  }).join('');
  const lines = cuts.map((x) => `<path d="${line(x)}" fill="none" stroke-width="1.5"/>`).join('');
  const legs = [48, 66, 84, 102, 120, 138].map((x) => `<path d="M${x} 116L${x - 3} 126L${x - 7} 130" fill="none" stroke-width="3.4"/><path d="M${x} 116L${x - 3} 126L${x - 7} 130" fill="none" stroke="#b0a894" stroke-width="1.4"/>`).join('');
  pieces.moss = svg('Moss the woodlouse', 'moss green #738a55 (growing on the shell)', 'slate-grey domed plates #c8c0ae to #66615a, moss patch',
    bg({ shadow: [100, 140, 56] }),
    legs +
    `<path d="M36 112C28 112 22 116 18 124C26 126 32 124 38 120Z M34 118C26 120 22 128 16 134" fill="url(#gGrey)"/>` +
    `<clipPath id="lousedome"><path d="M34 118C34 80 60 54 98 54C136 54 160 80 160 118Z"/></clipPath>` +
    `<path d="M34 118C34 80 60 54 98 54C136 54 160 80 160 118Z" fill="url(#gGrey)"/><g clip-path="url(#lousedome)">${bands}</g>` + lines +
    `<path d="M34 118C34 80 60 54 98 54C136 54 160 80 160 118Z" fill="none"/>` +
    `<path d="M44 96C50 76 66 64 86 60" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>` +
    `<path d="M32 118H162" fill="none" stroke-width="2.2"/>` +
    `<g fill="#738a55"><ellipse cx="88" cy="66" rx="22" ry="9"/><ellipse cx="112" cy="68" rx="14" ry="7"/><ellipse cx="72" cy="74" rx="9" ry="5"/></g><g fill="#aab88a" stroke="none"><circle cx="82" cy="62" r="3"/><circle cx="92" cy="60" r="2.6"/><circle cx="104" cy="63" r="2.8"/><circle cx="76" cy="71" r="2"/><circle cx="116" cy="65" r="2"/></g><path d="M96 56V48M100 56L104 49" fill="none" stroke="#4b5f3d" stroke-width="1.6"/>` +
    `<path d="M150 96C160 90 174 94 180 104C182 112 176 120 166 120C158 120 152 112 150 96Z" fill="url(#gClay)"/>` +
    `<path d="M178 96C182 90 188 88 192 90M174 92C176 84 180 80 186 80" fill="none" stroke-width="1.4"/>` +
    eye(171, 104, 2.2) + `<path d="M174 112C176 114 179 114 180 112" fill="none" stroke-width="1.1"/>`);
}


// ---------- fern: wood mouse ----------
{
  const frond = (() => {
    let s = `<path d="M150 142C150 110 156 80 170 52" fill="none" stroke="#4b5f3d" stroke-width="2.4"/>`;
    for (let i = 0; i < 7; i++) { const t = i / 7, x = 150 + t * 20, y = 138 - t * 86, w = 14 - t * 8; s += `<path d="M${f(x)} ${f(y)}C${f(x - w * 0.6)} ${f(y - 4)} ${f(x - w)} ${f(y - 2)} ${f(x - w - 3)} ${f(y + 4)}C${f(x - w * 0.5)} ${f(y + 2)} ${f(x - 2)} ${f(y + 1)} ${f(x)} ${f(y)}Z" fill="url(#gMoss)" stroke-width="1"/><path d="M${f(x)} ${f(y)}C${f(x + w * 0.6)} ${f(y - 4)} ${f(x + w)} ${f(y - 2)} ${f(x + w + 3)} ${f(y + 4)}C${f(x + w * 0.5)} ${f(y + 2)} ${f(x + 2)} ${f(y + 1)} ${f(x)} ${f(y)}Z" fill="url(#gSage)" stroke-width="1"/>`; }
    return s;
  })();
  pieces.fern = svg('Fern the wood mouse', 'fern green #4b5f3d (frond)', 'warm sandy-brown fur #c89a5c to #8a5e34, cream belly',
    bg({ shadow: [96, 143, 34] }),
    frond +
    `<path d="M70 130C40 132 30 118 26 104C34 112 46 116 62 114Z" fill="none" stroke-width="4.2"/><path d="M70 130C40 132 30 118 26 104C34 112 46 116 62 114Z" fill="#c4a06c" stroke="none"/>` +
    `<ellipse cx="86" cy="140" rx="10" ry="4.6" fill="url(#gSand)"/><ellipse cx="112" cy="140" rx="10" ry="4.6" fill="url(#gSand)"/>` +
    `<path d="M70 96C66 116 68 132 76 140H124C132 132 134 116 130 96C120 88 80 88 70 96Z" fill="url(#gFur)"/><path d="M84 100C82 116 84 130 88 138H112C116 130 118 116 116 100C108 96 92 96 84 100Z" fill="url(#gCream)" stroke="none"/>` +
    `<path d="M76 100C68 106 66 114 68 120L75 120C76 114 80 108 84 104Z" fill="url(#gFur)"/><circle cx="72" cy="122" r="4.2" fill="url(#gSand)"/>` +
    `<path d="M124 100C130 106 136 108 142 112L138 118C130 116 122 110 118 106Z" fill="url(#gFur)"/><circle cx="141" cy="116" r="4.2" fill="url(#gSand)"/>` +
    `<circle cx="78" cy="56" r="14" fill="url(#gFur)"/><circle cx="122" cy="56" r="14" fill="url(#gFur)"/><circle cx="78.5" cy="57" r="8.4" fill="#d99a94" stroke="none"/><circle cx="121.5" cy="57" r="8.4" fill="#d99a94" stroke="none"/>` +
    `<ellipse cx="100" cy="76" rx="26" ry="22" fill="url(#gFur)"/><path d="M82 82C88 94 112 94 118 82C112 90 88 90 82 82Z" fill="url(#gCream)" stroke="none"/><ellipse cx="100" cy="86" rx="12" ry="8" fill="url(#gCream)" stroke="none"/>` +
    `<ellipse cx="100" cy="82.4" rx="3.4" ry="2.5" fill="#d99a94"/>` +
    `<path d="M88 86L66 82M88 88L66 90M112 86L134 82M112 88L134 90" fill="none" stroke-width=".8" opacity=".7"/>` +
    eye(87, 72, 3.4) + eye(113, 72, 3.4));
}

// ---------- quill: song thrush ----------
{
  const spots = []; for (let i = 0; i < 22; i++) { const a = R(0, 6.28), d = Math.sqrt(rnd()); const x = 94 + Math.cos(a) * d * 22, y = 92 + Math.sin(a) * d * 26; if (x > 84 || y > 96) spots.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(R(1.2, 2))}" ry="${f(R(1.6, 2.6))}" fill="#4e3b2a" stroke="none" opacity=".75"/>`); }
  pieces.quill = svg('Quill the song thrush', 'none', 'olive-brown back #b08a58 to #7a5a38, cream breast with dark speckles',
    bg({ ground: false, shadow: [100, 148, 20], hum: [[10, 116, 22], [44, 128, 16], [170, 112, 24], [196, 128, 18]] }),
    `<path d="M0 130C40 124 100 126 200 120" fill="none" stroke-width="9"/><path d="M0 130C40 124 100 126 200 120" fill="none" stroke="#94704a" stroke-width="6"/><path d="M0 128C40 122 100 124 200 118" fill="none" stroke="#c4a06c" stroke-width="1.4" opacity=".6"/>` +
    `<path d="M168 122C174 112 184 108 190 100" fill="none" stroke-width="3"/><ellipse cx="184" cy="108" rx="7" ry="4.2" fill="url(#gMoss)" transform="rotate(-40 184 108)"/>` +
    `<path d="M64 98C46 106 34 120 20 134L30 138C46 132 62 124 78 112Z" fill="url(#gThrush)"/>` +
    `<path d="M92 122L92 132M104 122L104 132" fill="none" stroke="#c4a06c" stroke-width="2.4"/><path d="M92 130H86M92 130H98M104 130H98M104 130H110" fill="none" stroke="#c4a06c" stroke-width="1.6"/>` +
    `<path d="M62 86C62 64 86 54 108 58C130 62 136 80 128 100C120 120 96 126 78 118C68 112 62 100 62 86Z" fill="url(#gThrush)"/>` +
    `<path d="M104 62C124 64 136 82 126 102C116 118 98 120 90 114C100 112 108 100 108 84Z" fill="url(#gCream)" stroke="none"/>` + spots.join('') +
    `<path d="M66 84C74 72 90 68 104 70C94 84 80 100 70 108C64 100 62 92 66 84Z" fill="#7a5a38" stroke="none" opacity=".6"/>` +
    `<path d="M78 78C84 86 90 96 98 104" fill="none" stroke="#dfc896" stroke-width="1.6" opacity=".7"/>` +
    `<circle cx="120" cy="52" r="15" fill="url(#gThrush)"/><path d="M110 60C118 70 132 66 134 56C128 62 118 62 110 60Z" fill="url(#gCream)" stroke="none"/>` +
    `<path d="M132 46L152 52L132 60C134 56 134 50 132 46Z" fill="#dfc896"/><path d="M133 53L148 52" fill="none" stroke-width="1"/>` +
    eye(124, 48, 2.4) + `<path d="M118 41C122 38 128 39 130 42" fill="none" stroke="#f1e5c6" stroke-width="1" opacity=".8"/>` +
    `<g fill="none" stroke-width="1.3" opacity=".9"><path d="M162 30C162 24 168 22 170 24V38"/><circle cx="160" cy="38" r="2.6" fill="#4e3b2a"/><path d="M178 20C178 14 184 12 186 14V28"/><circle cx="176" cy="28" r="2.6" fill="#4e3b2a"/></g>`);
}

// ---------- rowan: pine marten ----------
{
  const berry = (x, y) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#b5543c"/><circle cx="${x - 1}" cy="${y - 1}" r=".9" fill="#f1e5c6" stroke="none"/>`;
  const cluster = (x, y) => berry(x, y) + berry(x + 7, y + 3) + berry(x - 6, y + 4) + berry(x + 2, y + 8) + berry(x - 3, y - 6);
  pieces.rowan = svg('Rowan the pine marten', 'rowan-berry red #b5543c; creamy-orange throat bib #f0c27a to #e09a50', 'dark chocolate fur #6e4a32 to #3a2416, big creamy-orange bib, bushy tail, round pale-rimmed ears',
    bg({ ground: false, shadow: [100, 148, 20], hum: [[10, 116, 22], [44, 128, 16], [170, 112, 24], [196, 128, 18]] }),
    `<path d="M0 126C50 120 120 128 200 116" fill="none" stroke-width="9"/><path d="M0 126C50 120 120 128 200 116" fill="none" stroke="#94704a" stroke-width="6"/>` +
    `<path d="M158 120C164 106 170 98 178 90M178 90C182 82 182 74 180 68" fill="none" stroke="#94704a" stroke-width="2.6"/><ellipse cx="170" cy="100" rx="9" ry="4.6" fill="url(#gMoss)" transform="rotate(-30 170 100)"/><ellipse cx="186" cy="88" rx="9" ry="4.6" fill="url(#gSage)" transform="rotate(20 186 88)"/>` +
    cluster(176, 58) +
    `<path d="M62 100C36 106 14 92 12 64C10 38 26 24 36 32C46 40 36 52 40 64C44 76 54 80 66 82Z" fill="url(#gChoc)"/><path d="M14 54L20 56M20 44L26 48M16 70L22 70M26 34L30 40" fill="none" stroke="#2a1810" stroke-width="1" opacity=".7"/>` +
    `<path d="M72 118L70 130H86L86 116Z" fill="url(#gChoc)"/><path d="M126 118L128 130H144L140 116Z" fill="url(#gChoc)"/>` +
    `<path d="M54 94C56 72 84 64 110 68C130 70 142 80 142 96C140 112 118 120 90 118C68 118 54 108 54 94Z" fill="url(#gChoc)"/>` +
    `<path d="M92 118L90 130H106L106 118Z" fill="url(#gChoc)"/><path d="M58 108L56 130H72L74 112Z" fill="url(#gChoc)"/>` +
    `<path d="M120 80C126 62 134 50 142 44L162 54C156 66 156 84 154 100Z" fill="url(#gChoc)"/>` +
    `<path d="M126 74C134 72 148 70 160 62C168 78 166 98 154 108C140 112 126 106 120 94C118 86 120 78 126 74Z" fill="url(#gBib)"/><path d="M130 88C138 96 150 96 158 88" fill="none" stroke="#e8b872" stroke-width="1.6" opacity=".7"/>` +
    `<circle cx="140" cy="38" r="10" fill="url(#gChoc)"/><circle cx="140.4" cy="38.6" r="6" fill="#f0d8a0" stroke="none"/><circle cx="162" cy="38" r="10" fill="url(#gChoc)"/><circle cx="162" cy="38.6" r="6" fill="#f0d8a0" stroke="none"/>` +
    `<path d="M140 50C142 38 164 36 172 46C178 50 178 58 172 62C166 66 154 66 148 64C142 60 140 56 140 50Z" fill="url(#gChoc)"/>` +
    `<path d="M148 62C156 68 168 66 174 62C170 70 160 72 152 68Z" fill="url(#gBib)" stroke="none"/><ellipse cx="176" cy="53" rx="2.6" ry="2" fill="#1a0f08" stroke="none"/>` +
    eye(158, 48, 2.2) + `<path d="M154 43L163 46" fill="none" stroke-width="1.3"/>`);
}


// ---------- windfall: falling twigs and nuts ----------
{
  const twig = (x1, y1, x2, y2, w = 5) => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke-width="${w + 2.8}"/><path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="#94704a" stroke-width="${w}"/><path d="M${x1 + 1} ${y1 - 1}L${x2 + 1} ${y2 - 1}" fill="none" stroke="#dfc896" stroke-width="1.2" opacity=".7"/>`;
  const hazel = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${f(r * 1.1)}" fill="url(#gTan)"/><path d="M${x - r} ${y - r * 0.4}C${x - r * 0.6} ${y - r * 1.2} ${x + r * 0.6} ${y - r * 1.2} ${x + r} ${y - r * 0.4}C${x + r * 0.5} ${y - r * 0.9} ${x - r * 0.5} ${y - r * 0.9} ${x - r} ${y - r * 0.4}Z" fill="url(#gSage)" stroke-width="1"/>`;
  const acorn = (x, y, s) => `<path d="M${x - 8 * s} ${y}C${x - 8 * s} ${y + 12 * s} ${x - 2 * s} ${y + 18 * s} ${x} ${y + 20 * s}C${x + 2 * s} ${y + 18 * s} ${x + 8 * s} ${y + 12 * s} ${x + 8 * s} ${y}Z" fill="url(#gSand)"/><path d="M${x - 9.5 * s} ${y + 1}C${x - 10 * s} ${y - 12 * s} ${x + 10 * s} ${y - 12 * s} ${x + 9.5 * s} ${y + 1}Z" fill="url(#gClay)"/><path d="M${x} ${y - 10 * s}V${y - 15 * s}" fill="none" stroke-width="2"/>`;
  const streak = (x, y, l) => `<path d="M${x} ${y}L${x - 3} ${y - l}" fill="none" stroke="#f1e5c6" stroke-width="1.4" opacity=".55"/>`;
  pieces.windfall = svg('Windfall, twigs and nuts falling', 'wind streaks #f1e5c6', 'bark-brown twigs, hazelnuts, acorn',
    bg({ shadow: [100, 144, 50] }),
    streak(40, 70, 26) + streak(62, 100, 20) + streak(150, 56, 30) + streak(172, 92, 22) + streak(118, 36, 20) + streak(90, 120, 18) +
    `<ellipse cx="78" cy="140" rx="10" ry="4" fill="#4e3b2a" opacity=".3" stroke="none"/><ellipse cx="136" cy="142" rx="12" ry="4" fill="#4e3b2a" opacity=".3" stroke="none"/>` +
    `<g transform="rotate(-24 70 62)">` + twig(34, 62, 108, 62, 5) + `<path d="M62 62L72 50M84 62L92 52" fill="none" stroke-width="2.4"/></g>` +
    `<g transform="rotate(28 138 84)">` + twig(98, 84, 176, 84, 6) + `<path d="M124 84L132 72M150 84L158 74" fill="none" stroke-width="2.4"/></g>` +
    `<g transform="rotate(-62 108 118)">` + twig(78, 118, 130, 118, 4) + `</g>` +
    hazel(52, 112, 8) + hazel(90, 96, 7) + hazel(160, 118, 8.5) + acorn(120, 44, 1.1) + acorn(38, 36, .8) + acorn(150, 136, .7) +
    `<path d="M176 40C168 34 160 36 156 42C164 48 170 48 176 40Z" fill="url(#gMoss)" stroke-width="1"/>`);
}

for (const [name, text] of Object.entries(pieces)) writeFileSync(join(OUT, `${name}.svg`), text);

// ---------- Wildwood board background ----------
seed = 31;
{
  const blobs = (n, x0, x1, y0, y1, cols, r0, r1) => {
    let s = '';
    for (let i = 0; i < n; i++) {
      const cx = R(x0, x1), cy = R(y0, y1), c = cols[Math.floor(rnd() * cols.length)];
      s += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(R(r0, r1))}" ry="${f(R(r0, r1) * 0.7)}" fill="${c}" opacity="${f(R(0.78, 0.95))}" transform="rotate(${Math.round(R(-25, 25))} ${f(cx)} ${f(cy)})"/>\n`;
    }
    return s;
  };
  const cap = (x, y, s, c = '#e8dcb8') => {
    const w = 10 * s, h = 24 * s;
    return `<rect x="${f(x - w / 2.4)}" y="${f(y - h)}" width="${f(w / 1.2)}" height="${f(h)}" rx="${f(w / 3)}" fill="#e3d4b0"/>\n<path d="M${f(x - w)} ${f(y - h + 2)}C${f(x - w)} ${f(y - h - w * 1.1)} ${f(x + w)} ${f(y - h - w * 1.1)} ${f(x + w)} ${f(y - h + 2)}Z" fill="${c}"/>\n<circle cx="${f(x - w * 0.3)}" cy="${f(y - h - w * 0.45)}" r="${f(1.2 * s)}" fill="#fbf4da"/>\n`;
  };
  const trunk = (x, w, mossy) => {
    const l = x, r = x + w;
    const d = `M${l + 16},0 C${l + 12},250 ${l + 20},430 ${l + 10},530 C${l},575 ${l - 4},600 ${l - 23},622 Q${x + w / 2},640 ${r + 23},622 C${r + 4},600 ${r - 2},575 ${r - 10},530 C${r - 20},430 ${r - 12},250 ${r - 16},0 Z`;
    let s = `<path d="${d}" fill="url(#bark)"/>\n<path d="${d}" fill="url(#barkfade)"/>\n`;
    if (mossy) {
      s += `<path d="M${l + 12},120 C${l + 30},150 ${l + 6},210 ${l + 18},300 L${l + 40},300 C${l + 30},210 ${l + 50},150 ${l + 34},120Z" fill="#4b6a3c" opacity=".6"/>\n`;
      for (let i = 0; i < 9; i++) s += `<ellipse cx="${f(R(l + 6, r - 6))}" cy="${f(R(180, 560))}" rx="${f(R(8, 20))}" ry="${f(R(4, 9))}" fill="#4f7a43" opacity="${f(R(.4, .7))}"/>\n`;
    }
    // pale bracket fungus
    for (let i = 0; i < 3; i++) { const bx = R(l + 4, r - 4), by = R(260, 470), bw = R(10, 18); s += `<path d="M${f(bx - bw)} ${f(by)}C${f(bx - bw)} ${f(by - bw * .7)} ${f(bx + bw)} ${f(by - bw * .7)} ${f(bx + bw)} ${f(by)}Z" fill="#d9cfa8" opacity=".85"/>\n<path d="M${f(bx - bw)} ${f(by)}H${f(bx + bw)}" stroke="#a89c78" stroke-width="1.5"/>\n`; }
    return s;
  };

  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" preserveAspectRatio="none">
<!-- Wildwood board background. Same structure and bands as forest-tiers.svg:
     canopy 0-230 | understory 200-430 | forest floor 418-640 | soil 612-800. Generated by scripts/make-wildwood-art.mjs. -->
<defs>
<filter id="paint" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.5"/></filter>
<filter id="haze"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="soft"><feGaussianBlur stdDeviation="2.5"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="13"/><feColorMatrix values="0 0 0 0 .16  0 0 0 0 .16  0 0 0 0 .1  0 0 0 .22 0"/></filter>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fa27c"/><stop offset=".45" stop-color="#4b6a52"/><stop offset="1" stop-color="#27402f"/></linearGradient>
<linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#233a28"/><stop offset="1" stop-color="#1b2d1f"/></linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#47381f"/><stop offset="1" stop-color="#2f2415"/></linearGradient>
<linearGradient id="soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2018"/><stop offset="1" stop-color="#150f0b"/></linearGradient>
<linearGradient id="bark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1e150e"/><stop offset=".45" stop-color="#46362a"/><stop offset=".7" stop-color="#352920"/><stop offset="1" stop-color="#150f0a"/></linearGradient>
<linearGradient id="barkfade" gradientUnits="userSpaceOnUse" x1="0" y1="470" x2="0" y2="600"><stop offset="0" stop-color="#3a2d1f" stop-opacity="0"/><stop offset="1" stop-color="#3a2d1f"/></linearGradient>
<radialGradient id="sun" cx="30%" cy="10%" r="45%"><stop offset="0" stop-color="#e4f0c8" stop-opacity=".38"/><stop offset="1" stop-color="#e4f0c8" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx="50%" cy="45%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".55"/></radialGradient>
</defs>
<g filter="url(#paint)">
<rect width="1200" height="230" fill="url(#sky)"/>
<rect y="200" width="1200" height="230" fill="url(#under)"/>
<g filter="url(#haze)" opacity=".5">
`;
  for (const x of [150, 300, 440, 520, 800, 910, 1060, 1150]) o += `<rect x="${x}" y="60" width="${f(R(15, 24))}" height="380" fill="#3d5240"/>\n`;
  o += `</g>\n`;
  const greens = ['#1f3a2c', '#2c4634', '#355440', '#3c5e3f'];
  o += blobs(40, -40, 1240, -40, 150, greens, 40, 85);
  o += blobs(26, -30, 1230, 90, 200, ['#1f3a2c', '#2c4634', '#355440'], 38, 70);
  o += blobs(60, -40, 1240, 10, 140, ['#2c4634', '#355440', '#41634a', '#4a6b45'], 8, 16);
  o += `<rect width="1200" height="200" fill="url(#sun)"/>\n`;
  // pale light shafts (cool, misty)
  for (const [a, b, c, d, op] of [[250, 320, 490, 400, .08], [420, 460, 630, 570, .06], [760, 850, 1020, 910, .07], [980, 1030, 1200, 1130, .05]]) o += `<polygon points="${a},120 ${b},120 ${c},470 ${d},470" fill="#dff0c8" opacity="${op}"/>\n`;
  // understory: hanging moss, ferns, dark shrub masses
  o += blobs(34, -20, 1220, 250, 430, ['#1b2d1f', '#233a28', '#2c4634', '#2c4a30'], 30, 60);
  for (let i = 0; i < 16; i++) { const x = R(0, 1200), y = R(330, 430); let d = `M${f(x)} ${f(y)}`; for (let k = 0; k < 5; k++) d += ` q${f(R(-10, 10))} -14 ${f(R(-8, 8))} -26`; o += `<path d="${d}" stroke="#3f6a3e" stroke-width="3" fill="none" opacity=".6"/>\n`; }
  o += `<path d="M0,640 L0,418 ${Array.from({ length: 40 }, (_, i) => `Q${i * 30 + 15},${f(R(408, 428))} ${i * 30 + 30},${f(R(412, 424))}`).join(' ')} L1200,640 Z" fill="url(#floor)"/>\n`;
  // moss carpet on the floor
  o += blobs(46, -20, 1220, 425, 610, ['#3d5a34', '#476b3b', '#2f4a2c', '#557c45'], 22, 52);
  // umber leaf litter
  const lit = ['#4a3520', '#5c4326', '#6b4a28', '#3a2a18'];
  for (let i = 0; i < 70; i++) { const x = R(0, 1200), y = R(432, 604); o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(R(5, 11))}" ry="${f(R(2.2, 4.8))}" fill="${lit[Math.floor(rnd() * 4)]}" opacity="${f(R(.5, .9))}" transform="rotate(${Math.round(R(0, 180))} ${f(x)} ${f(y)})"/>\n`; }
  // soil band
  o += `<path d="M0,800 L0,612 ${Array.from({ length: 30 }, (_, i) => `Q${i * 40 + 20},${f(R(606, 620))} ${i * 40 + 40},${f(R(610, 618))}`).join(' ')} L1200,800 Z" fill="url(#soil)"/>\n`;
  for (let i = 0; i < 30; i++) o += `<ellipse cx="${f(R(0, 1200))}" cy="${f(R(630, 790))}" rx="${f(R(4, 10))}" ry="${f(R(2, 4))}" fill="#3a2c20" opacity="${f(R(.4, .8))}"/>\n`;
  // roots band (soil, ~y 620-800): subtle roots, pebbles and mycelium, kept dark so cards stay readable
  const root = (x0, y0, segs) => {
    let d = `M${x0},${y0}`; let x = x0, y = y0;
    for (const [dx, dy] of segs) { d += ` q${f(dx * .5)},${f(dy * .2)} ${dx},${dy}`; x += dx; y += dy; }
    return d;
  };
  const roots = [
    [0, 624, [[60, 22], [50, 30], [60, 36], [50, 40]], 9], [60, 650, [[40, 12], [50, 4], [40, 16]], 4],
    [250, 618, [[40, 20], [50, 14], [60, 24], [60, 30]], 5], [520, 622, [[30, 16], [40, 26], [40, 40], [30, 50]], 7],
    [760, 620, [[40, 14], [60, 8], [50, 22]], 4], [1200, 632, [[-60, 22], [-50, 28], [-60, 34], [-50, 40]], 10],
    [1130, 660, [[-40, 10], [-50, 4], [-30, 14]], 4], [940, 622, [[-30, 16], [-40, 24], [-40, 30]], 5],
  ];
  for (const [x0, y0, segs, w] of roots) {
    const d = root(x0, y0, segs);
    o += `<path d="${d}" stroke="#2a1e15" stroke-width="${w + 3}" fill="none" opacity=".9" stroke-linecap="round"/>\n<path d="${d}" stroke="#4a3727" stroke-width="${w + 1}" fill="none" opacity=".8" stroke-linecap="round"/>\n<path d="${d}" stroke="#6b5136" stroke-width="${f(w * .25)}" fill="none" opacity=".5" transform="translate(-1 -1.5)" stroke-linecap="round"/>\n`;
  }
  for (let i = 0; i < 20; i++) {
    const x = R(30, 1170), y = R(660, 785), rx = R(8, 20), ry = rx * R(.5, .7);
    o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="#1a1410" opacity=".6" transform="translate(2 3)"/>\n<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${['#4a443a', '#3f3a32', '#524a3c', '#3a3630'][i % 4]}" opacity=".8"/>\n<ellipse cx="${f(x - rx * .3)}" cy="${f(y - ry * .4)}" rx="${f(rx * .4)}" ry="${f(ry * .3)}" fill="#7a7260" opacity=".4"/>\n`;
  }
  for (let i = 0; i < 16; i++) {
    let x = R(0, 1200), y = R(650, 790), d = `M${f(x)},${f(y)}`;
    for (let k = 0; k < 5; k++) { const dx = R(-26, 26), dy = R(-14, 14); d += ` q${f(dx * .5 + R(-8, 8))},${f(dy * .5 + R(-8, 8))} ${f(dx)},${f(dy)}`; }
    o += `<path d="${d}" stroke="#d6cfae" stroke-width="${f(R(.8, 1.6))}" fill="none" opacity="${f(R(.16, .3))}" stroke-linecap="round"/>\n`;
  }
  for (let i = 0; i < 10; i++) o += `<circle cx="${f(R(20, 1180))}" cy="${f(R(660, 790))}" r="${f(R(1.2, 2.4))}" fill="#e3d4b0" opacity=".35"/>\n`;
  // trunks
  o += trunk(16, 78, true) + trunk(630, 56, true);
  // pale fungus highlights on the floor
  const fungusSpots = [[250, 560, 1.1], [272, 568, .7], [868, 520, .8], [1108, 580, 1.2], [1136, 586, .7], [430, 600, .6], [560, 470, .55], [740, 540, .65], [980, 480, .5], [150, 520, .6]];
  for (const [x, y, s] of fungusSpots) o += cap(x, y, s);
  // glow motes
  for (let i = 0; i < 14; i++) o += `<circle cx="${f(R(100, 1100))}" cy="${f(R(300, 560))}" r="${f(R(1.4, 2.8))}" fill="#e8f0b8" opacity="${f(R(.25, .55))}" filter="url(#soft)"/>\n`;
  // ferns in front
  for (const x of [1010, 1060, 1110, 1160, 700, 340]) { let d = `M${x},${f(R(540, 580))}`; for (let k = 0; k < 6; k++) d += ` q${f(R(-10, 10))} -20 ${f(R(-8, 8))} -40`; o += `<path d="${d}" stroke="#4f7a43" stroke-width="2.5" fill="none" opacity=".55"/>\n`; }
  // wetland pass (#112): dark standing water in the floor and roots bands, reeds along the understory edges.
  // Everything here darkens or is a hair-thin low-opacity glint, so the card areas do not get brighter.
  seed = 112;
  for (let i = 0; i < 9; i++) {
    const x = R(40, 1160), y = R(450, 600), rx = R(50, 120), ry = rx * R(.1, .16);
    o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="#0b1a1c" opacity="${f(R(.42, .6))}"/>\n`;
    if (i % 2 === 0) o += `<path d="M${f(x - rx * .5)} ${f(y - ry * .3)}h${f(rx * .5)}" stroke="#9fb7a8" stroke-width="1" stroke-linecap="round" opacity=".12"/>\n`;
  }
  for (let i = 0; i < 7; i++) {
    const x = R(40, 1160), y = R(650, 780), rx = R(40, 90), ry = rx * R(.12, .18);
    o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="#08141a" opacity="${f(R(.5, .65))}"/>\n`;
    if (i % 2 === 1) o += `<path d="M${f(x - rx * .4)} ${f(y - ry * .2)}h${f(rx * .4)}" stroke="#9fb7a8" stroke-width="1" stroke-linecap="round" opacity=".1"/>\n`;
  }
  for (const x of [8, 52, 118, 205, 330, 470, 575, 690, 800, 905, 1000, 1090, 1150, 1190]) {
    const base = R(412, 432);
    for (let k = 0; k < 6; k++) {
      const bx = x + R(-14, 14), h = R(60, 120), lean = R(-16, 16);
      o += `<path d="M${f(bx)} ${f(base)}Q${f(bx + lean * .3)} ${f(base - h * .6)} ${f(bx + lean)} ${f(base - h)}" stroke="${['#1a3022', '#244030', '#2f4d34'][k % 3]}" stroke-width="${f(R(1.6, 2.6))}" fill="none" stroke-linecap="round" opacity=".85"/>\n`;
    }
    o += `<rect x="${f(x + R(-4, 4))}" y="${f(base - R(70, 100))}" width="4.2" height="13" rx="2" fill="#2e2118" opacity=".9"/>\n`;
  }
  o += `</g>
<rect width="1200" height="800" filter="url(#grain)"/>
<rect width="1200" height="800" fill="url(#vig)"/>
</svg>
`;
  writeFileSync(join(OUT, 'forest-tiers-wildwood.svg'), o);
}
console.log('wrote', Object.keys(pieces).length, 'portraits + forest-tiers-wildwood.svg');
