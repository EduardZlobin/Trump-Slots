import { esc, img } from './api.js';
import { S } from './skins.js';

// Обложка кейса: открытый кейс, нарисованный кодом, и скин внутри. У каждого кейса своя форма, цвет, узор и надпись.
// Настоящие кейсы CS (crate-…) остаются со своими официальными картинками.
const INSIDE = { 'f-knives': [S.marble, S.sapphire, S.bfade], 'f-gloves': [S.kimono, S.pandora], 'f-doppler': [S.ruby, S.sapphire], 'f-fade': [S.awpfade, S.kfade],
  'f-hardened': [S.akch, S.skch], 'f-slaughter': [S.bsl, S.m9web], 'f-dragon': [S.howl, S.lore], 'f-asiimov': [S.rider, S.asiimov] };
// форма, корпус, металл, узор, цвет узора, надпись
const LOOK = {
  'r-1': ['wood', '#8a5a34', '#c98d4e', 'plank', '#6d4325', '1¢'], 'r-2': ['wood', '#4f7043', '#c9b36a', 'plank', '#3b5732', '6'],
  'r-3': ['crate', '#2f5f9e', '#d5dde8', 'chev', '#3f76bd', 'J'], 'r-4': ['crate', '#a3295c', '#f0c3d2', 'dots', '#c23f75', 'Q'],
  'r-5': ['chest', '#5b2c91', '#f0b94f', 'dia', '#7440b0', 'K'], 'r-6': ['chest', '#17161d', '#f0b94f', 'dia', '#33303f', 'A♠'],
  'f-knives': ['brief', '#23262e', '#f0b94f', 'carbon', '#30343f', 'KNIVES'], 'f-gloves': ['bag', '#7d2230', '#f0b94f', 'stitch', '#a9394a', 'GLOVES'],
  'f-doppler': ['brief', '#1f1c6b', '#b9c4ff', 'swirl', '#d02a7c', 'DOPPLER'], 'f-fade': ['brief', 'fade', '#fff1d6', 'none', '#fff', 'FADE'],
  'f-hardened': ['crate', '#3a6fc4', '#e0b04c', 'patch', '#d9a640', 'HARDENED'], 'f-slaughter': ['chest', '#8d0f1c', '#c9cdd6', 'web', '#240206', 'SLAUGHTER'],
  'f-dragon': ['chest', '#a8782a', '#ffdf8e', 'scale', '#7c5215', 'DRAGON'], 'f-asiimov': ['crate', '#eceef2', '#ffffff', 'asii', '#f2701d', 'ASIIMOV'],
  'f-souvenir': ['crate', '#d6a93b', '#fff0c0', 'stars', '#f3d27a', 'SOUVENIR'],
};
const WEAPON = { 'zeus-x27': 'pistol', 'cz75-auto': 'pistol', 'desert-eagle': 'pistol', 'dual-berettas': 'pistol', 'five-seven': 'pistol', 'glock-18': 'pistol', p2000: 'pistol', p250: 'pistol', 'r8-revolver': 'pistol', 'tec-9': 'pistol', 'usp-s': 'pistol' };
const PATS = ['chev', 'digi', 'hex', 'hazard', 'dots', 'carbon', 'splash', 'dia'];
const METAL = ['#d5dde8', '#f0b94f', '#c98d4e', '#aab2bd'];
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;

function look(c) {
  if (LOOK[c.id]) return LOOK[c.id];
  const h = hash(c.id), hue = h % 360, w = c.id.replace(/^w-/, ''), knife = c.grp === 'Ножи', glove = c.grp === 'Перчатки';
  const form = knife ? 'brief' : glove ? 'bag' : WEAPON[w] ? 'brief' : h >>> 9 & 1 ? 'crate' : 'wood';
  const sat = 38 + (h >>> 5) % 30, lum = 30 + (h >>> 11) % 14;
  return [form, hsl(hue, sat, lum), METAL[(h >>> 14) % 4], glove ? 'stitch' : PATS[(h >>> 17) % 8], hsl((hue + 20 + (h >>> 20) % 40) % 360, sat + 8, lum + 11), c.name.replace(/ (Knife|Gloves)$/, '').toUpperCase()];
}

const pattern = (id, k, c) => {
  const p = (w, h, d, t = '') => `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" ${t}>${d}</pattern>`, f = `fill="${c}"`, s = `fill="none" stroke="${c}"`;
  switch (k) {
    case 'chev': return p(26, 20, `<path d="M0 14L13 4l13 10v5L13 9 0 19z" ${f}/>`);
    case 'digi': return p(28, 28, `<path d="M0 0h12v4h4v8H8v4H0zM18 16h10v8h-4v4H14v-8h4zM20 2h4v6h-4zM4 20h6v4H4z" ${f}/>`);
    case 'hex': return p(24, 42, `<path d="M12 0l12 7v14l-12 7L0 21V7zM12 28v14M0 35V21M24 35V21" ${s} stroke-width="2.500"/>`);
    case 'hazard': return p(28, 28, `<path d="M0 0h13v28H0z" ${f}/>`, 'patternTransform="rotate(35)"');
    case 'dots': return p(16, 16, `<circle cx="4" cy="4" r="3" ${f}/><circle cx="12" cy="12" r="3" ${f}/>`);
    case 'carbon': return p(12, 12, `<path d="M0 0h6v6H0zM6 6h6v6H6z" ${f}/>`);
    case 'splash': return p(70, 56, `<path d="M6 22c8-14 20-2 28-12s18 2 12 10 8 14-4 18-14 12-22 4-20-8-14-20z" ${f}/><circle cx="58" cy="12" r="5" ${f}/><circle cx="60" cy="44" r="7" ${f}/><circle cx="6" cy="50" r="3" ${f}/>`);
    case 'dia': return p(20, 28, `<path d="M10 3l7 11-7 11L3 14z" ${f}/>`);
    case 'plank': return p(240, 17, `<path d="M0 0h240v3H0zM40 9h50v1.500H40zM130 12h70v1.500h-70z" ${f}/>`);
    case 'stitch': return p(18, 18, `<path d="M0 0l18 18M18 0L0 18" ${s} stroke-width="1.500" stroke-dasharray="4 3"/>`);
    case 'swirl': return p(110, 70, `<path d="M-10 50C20 0 50 70 80 30s40 0 50 10v14c-20-20-30 0-50 16S20 40-10 70z" ${f}/><path d="M0 12c20-14 34 12 60 0s30-6 50 4" ${s} stroke-width="5"/>`);
    case 'patch': return p(80, 60, `<path d="M0 8c14-12 26 6 38-2s14 16 2 22-12 18-26 12S-6 20 0 8zM52 34c10-8 26-4 24 8s-18 14-26 8-6-10 2-16z" ${f}/><path d="M54 6c8-4 16 0 14 6s-20 4-14-6z" fill="#7d3fa8"/>`);
    case 'web': return p(56, 56, `<path d="M28 0v56M0 28h56M0 0l56 56M56 0L0 56M28 14l10 4 4 10-4 10-10 4-10-4-4-10 4-10zM28 3l18 7 7 18-7 18-18 7-18-7-7-18 7-18z" ${s} stroke-width="1.800"/>`);
    case 'scale': return p(22, 22, `<path d="M0 0a11 11 0 0 0 22 0M-11 11a11 11 0 0 0 22 0M11 11a11 11 0 0 0 22 0" ${s} stroke-width="2.200"/>`);
    case 'asii': return p(240, 80, `<path d="M0 0h70L40 34l26 46H30L8 40 0 48zM240 10l-46 6 18 30-24 34h52z" ${f}/><path d="M78 0h40l-16 22H72zM150 80l14-26 20 4-10 22z" fill="#23252b"/>`);
    case 'stars': return p(34, 34, `<path d="M17 5l3.500 8 8.500 1-6.500 5.500 2 8.500-7.500-4.500L9.500 28l2-8.500L5 14l8.500-1z" ${f}/>`);
    default: return p(8, 8, '');
  }
};

// крышка (позади скина), передняя стенка (поверх него) и детали для каждой формы; холст 240×200
const FORM = {
  crate: { lid: 'M34 14h172l12 76H22z', in: 'M44 23h152l9 59H35z', well: 'M22 90h196l10 20H12z', front: 'M12 108h216l-11 76H23z',
    bits: m => `<path d="M12 108h26l5 22-26 14zM228 108h-26l-5 22 26 14zM23 184l-3-22 24 8 2 14zM217 184l3-22-24 8-2 14z" fill="${m}"/><path d="M58 102h20v18H58zM162 102h20v18h-20z" fill="${m}"/><path d="M63 107h10v5H63zM167 107h10v5h-10z" fill="#0006"/>` },
  wood: { lid: 'M26 18h188v68H26z', in: 'M35 26h170v52H35z', well: 'M26 86h188l10 22H16z', front: 'M16 106h208v78H16z',
    bits: m => `<path d="M16 106h18v78H16zM206 106h18v78h-18z" fill="${m}" opacity=".9"/><path d="M34 106h172v8H34zM34 176h172v8H34z" fill="${m}" opacity=".55"/>${[114, 145, 176].map(y => `<circle cx="25" cy="${y}" r="3" fill="#0007"/><circle cx="215" cy="${y}" r="3" fill="#0007"/>`).join('')}` },
  brief: { lid: 'M32 20q1-10 12-10h152q11 0 12 10l10 70H22z', in: 'M42 26q1-7 8-7h140q7 0 8 7l8 56H34z', well: 'M22 90h196l6 18H16z', front: 'M14 106h212l-4 62q-1 12-14 12H32q-13 0-14-12z',
    bits: m => `<path d="M92 180v6q0 8 8 8h40q8 0 8-8v-6h-8v5h-40v-5z" fill="${m}"/><path d="M44 101h28v16H44zM168 101h28v16h-28z" fill="${m}"/><path d="M54 105h8v8h-8zM178 105h8v8h-8z" fill="#0007"/><path d="M14 106h212v4H14z" fill="${m}"/>` },
  chest: { lid: 'M24 88V60C26 18 64 8 120 8s94 10 96 52v28z', in: 'M36 82V62c2-32 32-43 84-43s82 11 84 43v20z', well: 'M24 88h192l8 20H16z', front: 'M14 106h212l-6 78H20z',
    bits: m => `<path d="M44 106h16l1 78H46zM180 106h16l-2 78h-15zM14 106h212l-1 9H15zM21 175h198l-1 9H20z" fill="${m}"/><path d="M104 100h32v20q-3 10-16 12-13-2-16-12z" fill="${m}"/><path d="M120 107a5 5 0 0 1 2.500 9.300V123h-5v-6.700A5 5 0 0 1 120 107z" fill="#000a"/>` },
  bag: { lid: 'M30 90C24 44 60 18 120 18s96 26 90 72z', in: 'M40 86C38 50 68 30 120 30s82 20 80 56z', well: 'M30 88h180l10 22H20z', front: 'M18 116q2-10 14-10h176q12 0 14 10l6 48q1 20-20 20H32q-21 0-20-20z',
    bits: m => `<path d="M62 106h16v78H62zM162 106h16v78h-16z" fill="#0006"/><path d="M60 128h20v13H60zM160 128h20v13h-20z" fill="${m}"/><path d="M24 109h192" stroke="${m}" stroke-width="4" stroke-dasharray="5 3"/>` },
};

let uid = 0;
export function art(c, size = 256) {
  if (c.id.startsWith('crate-')) return `<span class="box real"><img src="${img(c.image, size)}" alt="" loading="lazy"></span>`;
  const [form, base, metal, pat, patc, text] = look(c), f = FORM[form], n = 'a' + ++uid;
  const fill = base === 'fade' ? `url(#${n}f)` : base, big = text.length < 3;
  const fs = big ? 30 : Math.min(21, 150 / text.length), wide = big ? 58 : Math.max(60, text.length * fs * .82 + 22), cy = form === 'chest' ? 152 : 146;
  const label = `<rect x="${120 - wide / 2}" y="${cy - (big ? 21 : 15)}" width="${wide}" height="${big ? 42 : 30}" rx="${form === 'wood' ? 2 : 7}" fill="#120a0c" fill-opacity=".86" stroke="${metal}" stroke-width="2.500"/>
    <text x="120" y="${cy + fs * .36}" text-anchor="middle" font-family="Unbounded,sans-serif" font-weight="700" font-size="${fs}" fill="${metal}">${esc(text)}</text>`;
  const defs = `${pattern(n + 'p', pat, patc)}<linearGradient id="${n}s" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".28"/><stop offset=".22" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-opacity=".45"/></linearGradient>
    ${base === 'fade' ? `<linearGradient id="${n}f"><stop stop-color="#f5a623"/><stop offset=".45" stop-color="#e0457b"/><stop offset=".8" stop-color="#8b3fd1"/><stop offset="1" stop-color="#3f6ae0"/></linearGradient>` : ''}`;
  const pics = INSIDE[c.id] || [c.image];
  return `<span class="box n${pics.length}"><svg viewBox="0 0 240 200" aria-hidden="true"><defs>${defs}<radialGradient id="${n}g" cy=".85" r=".8"><stop stop-color="${metal}" stop-opacity=".75"/><stop offset="1" stop-color="${metal}" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="120" cy="187" rx="112" ry="9" fill="#0005"/><path d="${f.lid}" fill="${fill}"/><path d="${f.lid}" fill="url(#${n}p)"/><path d="${f.lid}" fill="url(#${n}s)" stroke="#0006" stroke-width="2"/>
    <path d="${f.in}" fill="#140b10"/><path d="${f.in}" fill="url(#${n}g)" stroke="${metal}" stroke-opacity=".6" stroke-width="2"/><path d="${f.well}" fill="#0a0508"/></svg>
    ${pics.map(u => `<img src="${img(u, size)}" alt="" loading="lazy">`).join('')}
    <svg viewBox="0 0 240 200" aria-hidden="true"><path d="${f.front}" fill="${fill}"/><path d="${f.front}" fill="url(#${n}p)"/><path d="${f.front}" fill="url(#${n}s)" stroke="#0006" stroke-width="2"/>${f.bits(metal)}${label}</svg></span>`;
}
