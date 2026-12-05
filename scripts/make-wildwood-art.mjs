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
  grad('gThrush', '#b08a58', '#7a5a38'),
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
pieces.weasel = svg('Weasel, a hunting weasel', 'none', 'russet back #c89a5c to #8a5e34, cream throat and belly, black tail tip',
  bg({ shadow: [96, 143, 52] }),
  `<path d="M52 112C26 112 14 98 12 80C20 92 34 98 54 98Z" fill="url(#gFur)"/><path d="M14 84C12 78 12 74 14 70C20 74 22 80 22 86Z" fill="#3d3a36"/>` +
  `<path d="M66 128L66 142H78L78 130Z" fill="url(#gFur)"/><path d="M134 126L138 142H150L146 128Z" fill="url(#gFur)"/>` +
  `<path d="M44 108C46 88 76 82 106 86C124 88 134 94 138 106C134 124 108 128 82 126C60 126 44 122 44 108Z" fill="url(#gFur)"/>` +
  `<path d="M82 122C106 124 126 120 136 108C132 118 118 130 90 130Z" fill="url(#gCream)" stroke="none"/>` +
  `<path d="M96 126L96 142H108L108 128Z" fill="url(#gFur)"/><path d="M52 118L50 142H62L64 122Z" fill="url(#gFur)"/>` +
  `<path d="M120 92C128 72 140 58 150 54L164 66C156 76 152 90 146 104Z" fill="url(#gFur)"/>` +
  `<path d="M136 84C144 80 152 82 158 90C152 96 144 100 140 108Z" fill="url(#gCream)" stroke="none"/>` +
  `<path d="M142 62C140 50 152 44 160 50L162 62Z" fill="url(#gFur)"/><path d="M148 58C148 54 154 52 157 55" fill="none" stroke="#d99a94" stroke-width="1.8"/>` +
  `<path d="M146 60C150 52 166 52 176 62C182 66 184 72 180 76C172 80 158 80 150 76C144 72 142 66 146 60Z" fill="url(#gFur)"/>` +
  `<path d="M152 76C160 80 172 80 180 76C178 82 168 86 158 84Z" fill="url(#gCream)" stroke="none"/>` +
  `<ellipse cx="181" cy="68" rx="2.4" ry="2" fill="#4e3b2a" stroke="none"/>` + eye(163, 64, 2) +
  `<path d="M157 59L168 63" fill="none" stroke-width="1.8"/><path d="M168 78L170 82L173 78" fill="#f1e5c6" stroke-width="1"/>`);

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
  const plates = [];
  const xs = [58, 74, 90, 106, 122, 138];
  xs.forEach((x, i) => {
    const h = 42 - Math.abs(i - 2.4) * 3.2;
    plates.push(`<path d="M${x} ${112 - h - 6 + i * 0}C${x + 6} ${112 - h - 10} ${x + 14} ${112 - h - 10} ${x + 18} ${112 - h - 4}L${x + 18} 112H${x}Z" fill="url(#gGrey)"/>`);
  });
  const legs = [64, 80, 96, 112, 128].map((x) => `<path d="M${x} 112L${x - 4} 126L${x - 8} 132" fill="none" stroke-width="3.6"/><path d="M${x} 112L${x - 4} 126L${x - 8} 132" fill="none" stroke="#b0a894" stroke-width="1.6"/>`).join('');
  pieces.moss = svg('Moss the woodlouse', 'moss green #738a55 (growing on the shell)', 'slate-grey plates #b0a894 to #66615a, moss patch',
    bg({ shadow: [100, 138, 54] }),
    legs +
    `<path d="M44 112C38 112 34 108 36 102C40 98 46 100 52 106Z" fill="url(#gGrey)"/><path d="M36 106L26 114M40 108L34 120" fill="none" stroke-width="2"/>` +
    plates.join('') +
    `<path d="M152 112C150 96 142 84 138 82C146 80 154 84 160 94C162 100 162 106 160 112Z" fill="url(#gGrey)"/>` +
    `<path d="M160 90C168 76 176 70 184 68M158 88C164 72 170 64 176 58" fill="none" stroke-width="1.4"/>` +
    `<g fill="#738a55" stroke="none"><ellipse cx="86" cy="86" rx="18" ry="6"/><ellipse cx="110" cy="84" rx="14" ry="5"/></g><g fill="#aab88a" stroke="none"><circle cx="82" cy="83" r="2.4"/><circle cx="90" cy="82" r="2"/><circle cx="108" cy="81" r="2.2"/><circle cx="116" cy="82" r="1.8"/></g>` +
    `<path d="M62 92C70 82 84 76 98 76" fill="none" stroke="#fff" stroke-width="2.4" opacity=".45"/>` +
    eye(156, 94, 2) + `<path d="M154 100C156 102 160 102 162 100" fill="none" stroke-width="1.2"/>`);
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
  pieces.rowan = svg('Rowan the pine marten', 'rowan-berry red #b5543c', 'chestnut fur #a8743f to #5e3d22, cream throat bib',
    bg({ ground: false, shadow: [100, 148, 20], hum: [[10, 116, 22], [44, 128, 16], [170, 112, 24], [196, 128, 18]] }),
    `<path d="M0 122C50 116 120 124 200 112" fill="none" stroke-width="9"/><path d="M0 122C50 116 120 124 200 112" fill="none" stroke="#94704a" stroke-width="6"/>` +
    `<path d="M150 116C156 100 164 92 176 86M176 86C178 78 176 70 174 64" fill="none" stroke="#94704a" stroke-width="2.6"/><ellipse cx="166" cy="92" rx="9" ry="4.6" fill="url(#gMoss)" transform="rotate(-30 166 92)"/><ellipse cx="184" cy="82" rx="9" ry="4.6" fill="url(#gSage)" transform="rotate(20 184 82)"/>` +
    cluster(172, 54) + cluster(186, 66) +
    `<path d="M62 100C34 100 18 88 10 66C8 56 16 56 20 62C28 80 42 84 62 84Z" fill="url(#gMarten)"/><path d="M10 66C8 58 14 54 20 62C16 66 14 68 10 66Z" fill="#3d2a1a"/>` +
    `<path d="M70 118L68 128H82L82 116Z" fill="url(#gMarten)"/><path d="M124 116L126 128H140L136 114Z" fill="url(#gMarten)"/>` +
    `<path d="M54 98C56 78 84 70 110 74C128 76 138 84 140 98C138 112 116 118 90 116C68 116 54 110 54 98Z" fill="url(#gMarten)"/>` +
    `<path d="M92 116L90 128H104L104 116Z" fill="url(#gMarten)"/><path d="M58 108L56 128H70L72 112Z" fill="url(#gMarten)"/>` +
    `<path d="M124 82C130 66 140 52 150 46L162 56C156 66 152 80 148 94Z" fill="url(#gMarten)"/>` +
    `<path d="M132 72C140 74 148 76 154 70L158 84C150 94 142 98 138 100Z" fill="url(#gCream)" stroke="none" opacity=".95"/><path d="M136 84C144 88 150 86 154 82" fill="none" stroke="#e8b872" stroke-width="2" opacity=".6"/>` +
    `<circle cx="142" cy="44" r="8.4" fill="url(#gMarten)"/><circle cx="142.4" cy="44.4" r="4.6" fill="#f1e5c6" stroke="none" opacity=".9"/><circle cx="162" cy="44" r="8.4" fill="url(#gMarten)"/><circle cx="162" cy="44.4" r="4.6" fill="#f1e5c6" stroke="none" opacity=".9"/>` +
    `<path d="M144 54C146 44 164 40 174 50C180 54 182 60 176 64C168 68 156 68 150 66C144 62 142 58 144 54Z" fill="url(#gMarten)"/>` +
    `<path d="M150 64C158 70 170 68 176 64C172 70 162 74 154 70Z" fill="url(#gCream)" stroke="none"/><ellipse cx="179" cy="57" rx="2.6" ry="2" fill="#2a1e15" stroke="none"/>` +
    eye(160, 53, 2) + `<path d="M156 48L165 51" fill="none" stroke-width="1.4"/>`);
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
  // roots
  o += `<path d="M0,622 C80,640 140,650 220,700" stroke="#2a1e15" stroke-width="7" fill="none" opacity=".7"/><path d="M1200,630 C1120,650 1050,660 980,720" stroke="#2a1e15" stroke-width="8" fill="none" opacity=".7"/>\n`;
  // trunks
  o += trunk(16, 78, true) + trunk(630, 56, true);
  // pale fungus highlights on the floor
  const fungusSpots = [[250, 560, 1.1], [272, 568, .7], [868, 520, .8], [1108, 580, 1.2], [1136, 586, .7], [430, 600, .6], [560, 470, .55], [740, 540, .65], [980, 480, .5], [150, 520, .6]];
  for (const [x, y, s] of fungusSpots) o += cap(x, y, s);
  // glow motes
  for (let i = 0; i < 14; i++) o += `<circle cx="${f(R(100, 1100))}" cy="${f(R(300, 560))}" r="${f(R(1.4, 2.8))}" fill="#e8f0b8" opacity="${f(R(.25, .55))}" filter="url(#soft)"/>\n`;
  // ferns in front
  for (const x of [1010, 1060, 1110, 1160, 700, 340]) { let d = `M${x},${f(R(540, 580))}`; for (let k = 0; k < 6; k++) d += ` q${f(R(-10, 10))} -20 ${f(R(-8, 8))} -40`; o += `<path d="${d}" stroke="#4f7a43" stroke-width="2.5" fill="none" opacity=".55"/>\n`; }
  o += `</g>
<rect width="1200" height="800" filter="url(#grain)"/>
<rect width="1200" height="800" fill="url(#vig)"/>
</svg>
`;
  writeFileSync(join(OUT, 'forest-tiers-wildwood.svg'), o);
}
console.log('wrote', Object.keys(pieces).length, 'portraits + forest-tiers-wildwood.svg');
