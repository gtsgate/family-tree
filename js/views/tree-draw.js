// How a laid-out family tree of the home page is drawn (docs/SPEC.md §7.2): the SVG of a layout of tree-layout.js, its
// names for screen readers, the colours' key. From the back to the front: the hill, the crown's foliage, the ground behind
// each set of brothers in their generation's colour (tree-shapes.js), the wood, the leaves, the tags, the names on the trunk.
//
// Generations: 1 = the children of the man at the top of the trunk, each child one more than their father, a wife her
// husband's. Each has its own colour — 6 hues, cycled, ordered so that two neighbouring ones stay apart for colour-blind
// readers too —: a tag's border and tint, the clump behind a set of brothers, a leaf's stem pip, the dot of the key «الجيل:
// ● الأول ● الثاني …»; and, not by colour alone, the tags step down in size and border with the generation. Leaves keep the
// colour of what they are (a man, a daughter, a daughter's child). Screen readers hear both («عصام، الجيل الثاني»).
import { h } from '../dom.js';
import { t, register, lang as currentLang, bi, fmtNumber } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, lineageOf, yearsOf } from '../ui.js';
import { personName, autoKunya, genitive } from '../core/names.js';
import { numberText } from '../core/special-trees.js';
import {
  DEG, LEAF_FS, TAG_FS, TRUNK_FS2, NUM_W, NUM_R, JOINT_R, CARD_MAX, MORE, r1, textWidth, genClass, ribbon,
} from './tree-layout.js';
import { clumpsOf, canopyOf } from './tree-shapes.js';

// A special tree's Imams (config.json "specialTrees"): the number disc on each one's name, his place in the popover and
// for screen readers.
const AR_IMAMS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const EN_IMAMS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
register({
  en: {
    ...Object.fromEntries(EN_IMAMS.map((x, i) => [`hs.imam.${i + 1}`, `The ${x} Imam`])),
    'hs.imamN': 'Imam no. {n}',
    'ht.role.wifeOf': 'wife of {name}',
    'ht.role.exWifeOf': 'former wife of {name}',
    'ht.role.husbandOf': 'husband of {name}',
    'ht.role.exHusbandOf': 'former husband of {name}',
    'ht.role.sonOf': 'son of {name}',
    'ht.role.daughterOf': 'daughter of {name}',
    'ht.role.founder': 'Founding grandfather',
    'ht.gensLead': 'Generations:',
    'ht.gensLabel': 'Generation colours',
  },
  ar: {
    ...Object.fromEntries(AR_IMAMS.map((x, i) => [`hs.imam.${i + 1}`, `الإمام ${x}`])),
    'hs.imamN': 'الإمام رقم {n}',
    'ht.role.wifeOf': 'زوجة {name}',
    'ht.role.exWifeOf': 'طليقة {name}',
    'ht.role.husbandOf': 'زوج {name}',
    'ht.role.exHusbandOf': 'طليق {name}',
    'ht.role.sonOf': 'ابن {name}',
    'ht.role.daughterOf': 'ابنة {name}',
    'ht.role.founder': 'الجدّ المؤسّس',
    'ht.gensLead': 'الجيل:',
    'ht.gensLabel': 'ألوان الأجيال',
  },
});

/** «الإمام الرابع» / "The fourth Imam" (the screen-reader label and the popover's role line). */
export function imamRole(n) {
  return n >= 1 && n <= AR_IMAMS.length ? t(`hs.imam.${n}`) : t('hs.imamN', { n });
}
/** An Imam's number on his disc: Arabic-Indic digits in Arabic (١ … ١١), Western digits in English. */
export const imamNumber = (n, l = currentLang()) => numberText(n, l);

const AR_ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
/** «الأول» … «العاشر», then «الجيل ١١»; "1st", "2nd", "3rd", "4th" … */
export function genOrdinal(n, l) {
  if (l === 'ar') return AR_ORDINALS[n - 1] || `الجيل ${fmtNumber(n)}`;
  const k = n % 100;
  const suf = k >= 11 && k <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suf}`;
}

/** «الجيل الثاني» / "2nd generation". */
export function genName(n, l) {
  if (l === 'ar') return n <= AR_ORDINALS.length ? `الجيل ${AR_ORDINALS[n - 1]}` : genOrdinal(n, l);
  return `${genOrdinal(n, l)} generation`;
}

/** The generations a laid-out tree has (1, 2, …; the trunk and its side shoots are not counted). */
export const treeGenerations = (lay) => [...new Set(lay.items.map((it) => it.depth).filter((d) => d >= 1))].sort((a, b) => a - b);

/** The key of the generation colours: «الجيل: ● الأول ● الثاني …» / "Generations: ● 1st ● 2nd …" (null: none). */
export function genKey(lay, l) {
  const gens = treeGenerations(lay);
  if (!gens.length) return null;
  const sep = l === 'ar' ? '، ' : ', '; // read between the ordinals (hidden: the gap and the dots separate them)
  return h('p', { class: 'ht-gens', attrs: { role: 'group', 'aria-label': t('ht.gensLabel') } },
    h('span', { class: 'ht-gens-lead' }, t('ht.gensLead'), h('span', { class: 'sr-only' }, ' ')),
    gens.map((d, i) => h('span', { class: `ht-gens-item ${genClass(d)}`, dataset: { gen: String(d) } },
      h('span', { class: 'ht-gen-dot', attrs: { 'aria-hidden': 'true' } }),
      h('span', null, genOrdinal(d, l)),
      i < gens.length - 1 ? h('span', { class: 'sr-only' }, sep) : null)));
}

// ---------------------------------------------------------------------------------------------------------
// SVG

const SVG_NS = 'http://www.w3.org/2000/svg';
export function sv(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, String(v));
  for (const c of kids.flat()) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

/** A rounded rectangle centred at (0, dy), each corner with its own radius (tl, tr, br, bl; 0: square). */
function roundRect(w, h0, [tl, tr, br, bl], dy = 0) {
  const x0 = -w / 2; const x1 = w / 2; const y0 = -h0 / 2 + dy; const y1 = h0 / 2 + dy;
  return [`M${r1(x0 + tl)} ${r1(y0)}H${r1(x1 - tr)}`, tr ? `A${r1(tr)} ${r1(tr)} 0 0 1 ${r1(x1)} ${r1(y0 + tr)}` : '',
    `V${r1(y1 - br)}`, br ? `A${r1(br)} ${r1(br)} 0 0 1 ${r1(x1 - br)} ${r1(y1)}` : '',
    `H${r1(x0 + bl)}`, bl ? `A${r1(bl)} ${r1(bl)} 0 0 1 ${r1(x0)} ${r1(y1 - bl)}` : '',
    `V${r1(y0 + tl)}`, tl ? `A${r1(tl)} ${r1(tl)} 0 0 1 ${r1(x0 + tl)} ${r1(y0)}` : '', 'Z'].join('');
}
/** Leaf outline from its stem (0,0) to its tip (L,0); ovate, widest a little before the middle (tree-layout.js leafOutline). half: only the half on that side. */
function leafPath(L, H, half = 0) {
  const w = H * 0.68;
  const up = `C${r1(L * 0.1)} ${r1(-w)} ${r1(L * 0.58)} ${r1(-w * 1.02)} ${r1(L)} 0`;
  if (half) return `M0 0${up}Q${r1(L * 0.5)} ${r1(H * 0.1)} 0 0Z`;
  return `M0 0${up}C${r1(L * 0.58)} ${r1(w * 1.02)} ${r1(L * 0.1)} ${r1(w)} 0 0Z`;
}

const CAT_CLASS = { man: 'ht-c-man', wife: 'ht-c-mother', daughter: 'ht-c-daughter', grandson: 'ht-c-kin', granddaughter: 'ht-c-kin', husband: 'ht-c-husband' };
const GRAD = { man: 'man', wife: 'wife', daughter: 'daughter', grandson: 'kin', granddaughter: 'kin' };
const FEMALE = new Set(['daughter', 'granddaughter']);

/** Small leaf swatch for the legend chips. */
export function swatch(cat) {
  const d = leafPath(22, 12);
  return sv('svg', { class: `ht-swatch ${CAT_CLASS[cat]}`, viewBox: '-1 -7 24 14', width: 24, height: 14, 'aria-hidden': 'true', focusable: 'false' },
    sv('path', { class: 'ht-sw-shape', d }),
    FEMALE.has(cat) ? sv('path', { class: 'ht-sw-inline', d, transform: 'translate(2 0) scale(0.84 0.7)' }) : null);
}

/** An Imam's number in a dark disc (a special tree), centred at (x, y) — `rot` keeps it upright in a turned leaf. */
function numDisc(n, x, y, rot = 0, k = 1) {
  return sv('g', { class: 'ht-num', 'aria-hidden': 'true', transform: rot ? `rotate(${rot} ${r1(x)} ${r1(y)})` : null },
    sv('circle', { cx: r1(x), cy: r1(y), r: r1(NUM_R * k) }),
    sv('text', { x: r1(x), y: r1(y), dy: '0.36em', 'text-anchor': 'middle', 'font-size': r1((n >= 10 ? 8.5 : 9.5) * k) }, numberText(n, currentLang())));
}

/** The ring where a couple is joined, at (x, y): drawn the same for a pill on a tag, on the trunk and in a couple box. */
const jointRing = (x, y) => sv('circle', { class: 'ht-joint', cx: r1(x), cy: r1(y), r: JOINT_R, 'aria-hidden': 'true' });

/**
 * The body of a name tag — its focus ring (and «is-me» ring), shadow, fill and name — ONE drawer for a man's tag, a wife's
 * pill and each half of a couple box: corners null for a full capsule, else [tl, tr, br, bl]; at: the shapes' offset.
 */
function tagBody({ w, h: hh, corners, at = {}, me = false, text, lines = [text], pitch = 0, fs, tx, disc = null }) {
  const shape = (g, cls, dy = 0) => (corners
    ? sv('path', { class: cls, ...at, d: roundRect(w + 2 * g, hh + 2 * g, corners.map((r) => (r ? r + g : 0)), dy) })
    : sv('rect', { class: cls, ...at, x: r1(-w / 2 - g), y: r1(-hh / 2 - g + dy), width: r1(w + 2 * g), height: r1(hh + 2 * g), rx: r1(hh / 2 + g) }));
  return [
    // «is-me»: a bright double ring around the tag (never one of the generation colours)
    me ? shape(3, 'ht-me-ring') : null,
    // keyboard focus: a dashed ring outside it (its border keeps the generation's colour)
    shape(me ? 6.5 : 4, 'ht-focus-ring'),
    shape(0, 'ht-tag-shadow', 1.8),
    shape(0, 'ht-tag-bg'),
    ...lines.map((line, i) => sv('text', { class: 'ht-tag-text', x: r1(tx), y: r1((i - (lines.length - 1) / 2) * pitch), dy: '0.34em', 'text-anchor': 'middle', 'font-size': r1(i ? fs * MORE : fs) }, line)),
    disc,
  ];
}

/**
 * A couple box on the trunk (a daughter the line passes through and her husband): the crown couples' capsule — his
 * half on the side read first, a ring where they meet — both halves in the men's colours; each half a button.
 */
function coupleSvg(n, i, top) {
  const [a, b] = n.couple;
  const r = n.h / 2;
  const ar = currentLang() === 'ar';
  const half = (x, k) => {
    const sd = Math.sign(x.cx) || 1;
    // (its outer end rounded, its edge on the other half straight)
    const corners = n.couple.length < 2 ? [r, r, r, r] : sd > 0 ? [0, r, r, 0] : [r, 0, 0, r];
    const tx = x.num ? x.cx - (ar ? 1 : -1) * NUM_W / 2 : x.cx;
    const dx = x.num ? tx + (ar ? 1 : -1) * (textWidth(x.text, n.fs) / 2 + NUM_W / 2 + 2.5) : 0;
    return sv('g', {
      class: 'ht-item ht-couple-half', 'data-k': k, tabindex: 0, role: 'button', 'aria-haspopup': 'dialog', 'data-num': x.num || null,
      'aria-label': [x.num ? imamRole(x.num) : '', nameOf(x.p), x === b ? t('ht.role.wifeOf', { name: nameOf(a.p) }) : '', yearsOf(x.p)].filter(Boolean).join(ar ? '، ' : ', '),
    },
    sv('title', null, nameOf(x.p)),
    ...tagBody({ w: x.w, h: n.h, corners, at: { transform: `translate(${r1(x.cx)} 0)` }, text: x.text, fs: n.fs, tx, disc: x.num ? numDisc(x.num, dx, 0) : null }));
  };
  return sv('g', { class: ['ht-couple', top ? 'is-top' : ''].join(' ').trim(), transform: `translate(0 ${r1(n.y)})` },
    half(a, b ? `t${i}h` : `t${i}`), // (her husband: «t<i>h»; she is the trunk's name «t<i>»)
    b ? half(b, `t${i}`) : null,
    n.joint !== null && n.joint !== undefined ? jointRing(n.joint, 0) : null);
}

/** A trunk name's label: «الإمام السابع، موسى الكاظم» (a numbered name: its place first); the founder's role. */
function nameAria(n, founder) {
  if (n.num) return [imamRole(n.num), nameOf(n.p)].join(currentLang() === 'ar' ? '، ' : ', ');
  return founder ? `${nameOf(n.p)} — ${t('ht.role.founder')}` : nameOf(n.p);
}

/**
 * What a wife, a husband or a daughter's child is to the one they stand beside (`rel`): 'wife', 'exWife', 'husband',
 * 'exHusband', 'son', 'daughter' (the strings ht.role.*) — '' for everybody else, and when the name shown says it already:
 * somebody with neither a name nor a kunya is called by a relation («زوجة عصام محمد»), not said twice when it is this one
 * (a divorce that is shown is: «طليقة …»).
 */
export function relationOf({ p, cat, rel, divorced }) {
  const relation = { wife: divorced ? 'exWife' : 'wife', husband: divorced ? 'exHusband' : 'husband', grandson: 'son', granddaughter: 'daughter' }[cat];
  if (!relation) return '';
  const l = currentLang();
  const named = personName(p, l) || (!p.hideKunya && (bi(p.nickname) || autoKunya(p, l, store.working)));
  const whose = lineageOf(rel, { depth: 2, style: 'plain' });
  return divorced || named || ![whose, genitive(whose, l)].some((x) => nameOf(p).includes(x)) ? relation : '';
}

/** «عصام، الجيل الثاني، ١٩٧٠–» / "Essam, 2nd generation, 1970–": the generation is heard, not only seen. */
function ariaOf(it, num = 0) {
  // («زوجة …» / "wife of …"; a daughter's child: whose)
  const relation = relationOf(it);
  const role = relation ? t(`ht.role.${relation}Of`, { name: nameOf(it.rel) }) : '';
  // (an Imam of a special tree: his place first — «الإمام الحادي عشر، الحسن العسكري»)
  return [num ? imamRole(num) : '', nameOf(it.p), it.depth >= 1 ? genName(it.depth, currentLang()) : '', role, yearsOf(it.p)].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
}

/** How far to the left of a branch the light falls (−1 … 1), u: the unit normal on its left. */
const litSide = ([x, y]) => -0.55 * x - 0.835 * y;
/** The stretches of a branch whose shade lies on one side of it. */
function shadeRuns(pts) {
  const at = (i) => { const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]; return Math.sign(litSide([b[1] - a[1], a[0] - b[0]])); };
  const out = [];
  let from = 0;
  for (let i = 1; i <= pts.length; i++) if (i === pts.length || at(i) !== at(from)) { if (i - from > 3) out.push(pts.slice(from, i)); from = i; }
  return out;
}

let svgSeq = 0;

/**
 * The SVG of a laid-out family. focusAll: every leaf is a tab stop (viewer); else tags + trunk names only.
 * A forked tree (tree-layout.js layoutForked) is drawn part by part, each moved to its place, in the same layers
 * (data-k and the names' t<i> count through all the parts).
 */
export function treeSvg(lay, { focusAll = false, animate = false, label = '' } = {}) {
  const id = `ht${++svgSeq}`;
  const { bbox } = lay;
  const ar = currentLang() === 'ar';
  const svg = sv('svg', {
    class: ['ht-svg', animate ? 'ht-grow' : ''].join(' ').trim(),
    viewBox: `${r1(bbox.x)} ${r1(bbox.y)} ${r1(bbox.w)} ${r1(bbox.h)}`,
    width: r1(bbox.w), height: r1(bbox.h),
    preserveAspectRatio: 'xMidYMax meet',
    role: 'group', 'aria-label': label || null, focusable: 'false',
    // (how many trunks of the tree's forks grow a crown — a trunk that forks again carries trunks instead)
    'data-forks': lay.forked ? lay.parts.filter((pt, i) => i && !pt.carrier).length : null,
  });
  // (every tree is scaled by its width, in a card as tall as it needs: --ht-vbw bounds how big)
  svg.style.setProperty('--ht-vbw', r1(bbox.w));
  svg.style.setProperty('--ht-maxw', `${r1(bbox.w * CARD_MAX)}px`);
  const defs = sv('defs', null,
    // (across the trunk: lit from the left)
    sv('linearGradient', { id: `${id}-trunk`, x1: 0, y1: 0, x2: 1, y2: 0 },
      sv('stop', { offset: '0%', class: 'ht-bark-a' }), sv('stop', { offset: '36%', class: 'ht-bark-b' }), sv('stop', { offset: '62%', class: 'ht-bark-c' }), sv('stop', { offset: '100%', class: 'ht-bark-a' })),
    sv('linearGradient', { id: `${id}-hill`, x1: 0, y1: 0, x2: 0, y2: 1 },
      sv('stop', { offset: '0%', class: 'ht-hill-a' }), sv('stop', { offset: '16%', class: 'ht-hill-b' })),
    ['man', 'daughter', 'kin'].map((c) => sv('linearGradient', { id: `${id}-g-${c}`, x1: 0, y1: 0, x2: 0, y2: 1 },
      sv('stop', { offset: '0%', class: `ht-s1 ht-c-${c}` }), sv('stop', { offset: '100%', class: `ht-s2 ht-c-${c}` }))));
  svg.appendChild(defs);

  // The parts drawn (an ordinary tree: itself, in place) and, in each layer, the group a part draws into.
  const flat = !lay.parts;
  const parts = lay.parts || [{ lay, dx: 0, dy: 0, k0: 0, n0: 0, b0: 0 }];
  const into = (layer, pt) => (flat ? layer : layer.appendChild(sv('g', { transform: `translate(${r1(pt.dx)} ${r1(pt.dy)})` })));
  const kOf = new Map(lay.items.map((it, k) => [it, k]));
  // (a man of the trunk is a unit too: his key is his trunk name's — his wives' pills carry it as their data-unit)
  for (const pt of parts) for (const T of pt.lay.fam?.trunk || []) if (T) kOf.set(T, `t${pt.n0 + pt.lay.names.length - 1 - T.index}`);

  // Ground: a wide gentle hill (the SVG overflows its viewBox sideways, the frame clips), the tree's shadow, some grass.
  const H = lay.trunkH;
  const span = Math.max(bbox.w, 400) * 1.6;
  const hill = (x) => H + 6 + 46 * (x / span) * (x / span); // (its line)
  const tuft = (x, s) => `M${r1(x - 3 * s)} ${r1(hill(x) + 2)}q${r1(-1.6 * s)} ${r1(-5 * s)} ${r1(-3.4 * s)} ${r1(-7 * s)}q${r1(4 * s)} ${r1(2 * s)} ${r1(5 * s)} ${r1(6.4 * s)}q${r1(0.2 * s)} ${r1(-6 * s)} ${r1(1.6 * s)} ${r1(-9.4 * s)}q${r1(1.8 * s)} ${r1(4 * s)} ${r1(1.7 * s)} ${r1(9.2 * s)}q${r1(1.8 * s)} ${r1(-4 * s)} ${r1(4.6 * s)} ${r1(-5.6 * s)}q${r1(-1.4 * s)} ${r1(3 * s)} ${r1(-2.4 * s)} ${r1(6.4 * s)}Z`;
  const reach = Math.max(bbox.w / 2, lay.trunkW * 2.2);
  svg.appendChild(sv('g', { class: 'ht-ground', 'aria-hidden': 'true' },
    sv('path', { d: `M${r1(-span)} ${H + 600}L${r1(-span)} ${H + 52}Q0 ${H - 40} ${r1(span)} ${H + 52}L${r1(span)} ${H + 600}Z`, fill: `url(#${id}-hill)` }),
    sv('ellipse', { cx: 0, cy: H + 7, rx: r1(lay.trunkW * 2.1), ry: 5.5, class: 'ht-shadow' }),
    sv('path', { class: 'ht-grass', d: [-0.93, -0.66, -0.52, 0.47, 0.6, 0.86].map((k, i) => tuft(bbox.x + bbox.w / 2 + k * reach, 0.8 + 0.25 * ((i * 7) % 3))).join('') })));

  // The canopy of each crown, then a clump round each set of brothers in their generation's colour: these are brothers.
  const canopy = sv('g', { class: 'ht-canopy', 'aria-hidden': 'true' });
  const clumps = sv('g', { class: 'ht-clumps', 'aria-hidden': 'true' });
  // (where two crowns of a fork meet, the smaller one stands in front)
  const wide = (pt) => (pt.lay.crown ? pt.lay.crown.a * (pt.lay.crown.y1 - pt.lay.crown.y0) : 0);
  for (const pt of parts.slice().sort((a, b) => wide(b) - wide(a))) {
    const gc = into(canopy, pt);
    for (const c of canopyOf(pt.lay)) gc.appendChild(sv('path', { class: `ht-canopy-${c.layer}`, d: c.d }));
  }
  for (const pt of parts) {
    const gb = into(clumps, pt);
    for (const c of clumpsOf(pt.lay)) gb.appendChild(sv('path', { class: `ht-clump ${genClass(c.depth)}`, style: `--d:${c.depth}`, 'data-b': pt.b0 + c.b, d: c.d }));
  }
  svg.append(canopy, clumps);

  // The wood: the branches of every generation, the elder ones over the younger — a light down the left of each and a shade
  // down its right —, then the trunk, then the stem the trunk grows on as, over it: it fades into the trunk's bark, no seam.
  const wood = sv('g', { class: 'ht-wood', 'aria-hidden': 'true', style: `transform-origin: 0px ${H}px` });
  for (const d of lay.roots) wood.appendChild(sv('path', { d, class: 'ht-branch ht-root' }));
  const branch = (pt, b) => sv('path', { d: b.d, class: b.kind === 'twig' || b.kind === 'side' ? 'ht-twig' : 'ht-branch', 'data-kind': b.kind, 'data-b': b.bunch >= 0 ? pt.b0 + b.bunch : -1, 'data-from': kOf.get(b.from) ?? null, 'data-to': kOf.get(b.to || b.top) ?? null });
  // (the light comes from the upper left: on the left of a branch that climbs, on top of one that goes out to a side — and one
  // light all along a stem and the limb it bends into)
  const goesOn = new Set(parts.flatMap((pt) => pt.lay.wood.map((b) => b.into).filter(Boolean)));
  const light = (list) => {
    const lines = list.filter((b) => (b.kind === 'stem' || b.kind === 'limb') && b.pts[0][2] > 3.6 && !goesOn.has(b)).map((b) => (b.into ? [...b.pts, ...b.into.pts.slice(2)] : b.pts));
    if (!lines.length) return [];
    const lit = lines.map((pts) => ribbon(pts, (u) => { const m = litSide(u) * 0.66; return [m - 0.3, m + 0.3]; }));
    const dim = lines.flatMap((pts) => shadeRuns(pts).map((run) => ribbon(run, (u) => { const m = litSide(u); const s = m < 0 ? 1 : -1; return [s * 0.98, s * (0.98 - 0.53 * Math.min(1, Math.abs(m) / 0.5))]; })));
    return [sv('path', { class: 'ht-lit', d: lit.join('') }), sv('path', { class: 'ht-dim', d: dim.join('') })];
  };
  const isRoot = (b) => b.kind === 'stem' && b.bunch === 0; // (the stem a trunk grows on as)
  for (const pt of parts) {
    const g = into(wood, pt);
    // (each piece names its family and the people it starts / ends at: the e2e test checks the drawn wood with them)
    const list = pt.lay.wood.filter((b) => !isRoot(b)).sort((a, b) => b.depth - a.depth || (a.kind === 'stem') - (b.kind === 'stem'));
    g.append(...list.map((b) => branch(pt, b)), ...light(list));
  }
  /** A mask over all of the tree, from nothing at y0 to all at y1. */
  const fadeMask = (key, [y0, y1]) => {
    defs.append(
      sv('linearGradient', { id: `${id}-fade${key}`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: r1(y0), x2: 0, y2: r1(y1) },
        sv('stop', { offset: '0%', 'stop-color': '#000' }), sv('stop', { offset: '100%', 'stop-color': '#fff' })),
      sv('mask', { id: `${id}-top${key}`, maskUnits: 'userSpaceOnUse', x: r1(bbox.x - 40), y: r1(bbox.y - 40), width: r1(bbox.w + 80), height: r1(bbox.h + 100) },
        sv('rect', { x: r1(bbox.x - 40), y: r1(bbox.y - 40), width: r1(bbox.w + 80), height: r1(bbox.h + 100), fill: `url(#${id}-fade${key})` })));
    return `url(#${id}-top${key})`;
  };
  const trunkSvg = (d, mask = null) => sv('path', { d, fill: `url(#${id}-trunk)`, class: 'ht-trunk', mask });
  if (lay.trunks) {
    // A forked tree: each trunk its own piece, shaded across itself — the trunks of the fork first, then the one that
    // carries them over their feet, fading out at its top (the bark flows from one into the other, no seam).
    const fades = lay.fades || [];
    lay.trunks.forEach((d, i) => { if (i && !fades[i]) wood.appendChild(trunkSvg(d)); });
    for (let i = lay.trunks.length - 1; i > 0; i--) if (fades[i]) wood.appendChild(trunkSvg(lay.trunks[i], fadeMask(i, fades[i])));
    wood.appendChild(trunkSvg(lay.trunks[0], fadeMask(0, lay.fadeY)));
  } else wood.appendChild(trunkSvg(lay.trunk));
  parts.forEach((pt, i) => {
    const root = pt.lay.wood.filter(isRoot);
    if (!root.length) return;
    // (in its own group, moved first: the mask is in the tree's own units)
    const g = wood.appendChild(sv('g', { mask: fadeMask(`r${i}`, [pt.dy + pt.lay.fadeY[1], pt.dy + pt.lay.fadeY[0]]) }));
    into(g, pt).append(...root.map((b) => branch(pt, b)), ...light(root));
  });
  for (const d of lay.bark) wood.appendChild(sv('path', { d, class: 'ht-barkline' }));
  svg.appendChild(wood);

  const leaves = sv('g', { class: 'ht-leaves' });
  const tags = sv('g', { class: 'ht-tags' });
  const nums = lay.fam?.numbers;
  /** The one husband of a daughter, whose half stands before hers: read before her. (Several come after her, as wives do after a man.) */
  const hisFirst = (it) => it.cat === 'husband' && it.fused.wives.length === 1;
  /**
   * ONE renderer for every item: a name tag or a pill (its corners, the ring where the couple is joined — none where a
   * divorce is shown), or a leaf. k: its data-k.
   */
  const itemSvg = (it, k, pt) => {
    const kind = store.isCreated(it.p.id) ? (store.pendingKind(it.p.id) || 'draft') : null;
    const me = store.me === it.p.id;
    const pill = it.kind === 'pill';
    const cls = ['ht-item', it.kind === 'tag' ? 'ht-tag' : pill ? 'ht-pill' : 'ht-leaf', CAT_CLASS[it.cat], genClass(it.depth), it.fused ? 'is-fused' : '', it.onTrunk ? 'is-trunk' : '', kind ? `is-${kind}` : '', me ? 'is-me' : ''].filter(Boolean).join(' ');
    const focusable = it.kind !== 'leaf' || focusAll;
    const num = nums?.get(it.p.id);
    const common = {
      class: cls,
      'data-k': k,
      'data-b': it.side || it.bunch === undefined ? -1 : pt.b0 + it.bunch,
      // (the unit a couple makes: the family member's data-k, on them and on each partner fused to them)
      'data-unit': it.fused ? kOf.get(it.fused) : it.wives?.length ? k : null,
      'data-num': num || null,
      tabindex: focusable ? 0 : null,
      role: focusable ? 'button' : null,
      'aria-label': focusable ? ariaOf(it, num) : null,
      'aria-haspopup': focusable ? 'dialog' : null,
      'aria-hidden': focusable ? null : 'true',
    };
    if (it.kind !== 'leaf') {
      const sd = ar ? 1 : -1;
      // (the ring lies over both halves, so it is drawn with the one painted last)
      const joined = pill ? (hisFirst(it) ? null : it) : it.wives?.length && hisFirst(it.wives[0]) ? it.wives[0] : null;
      return sv('g', { ...common, transform: `translate(${r1(it.x)} ${r1(it.y)})` },
        sv('title', null, nameOf(it.p)),
        ...tagBody({
          w: it.w, h: it.h, corners: it.corners, me, text: it.text, lines: it.lines, pitch: it.pitch, fs: it.fs || TAG_FS,
          tx: num && !pill ? -sd * NUM_W / 2 : 0,
          // (a numbered tag — an Imam on a side branch: his disc at the end read first)
          disc: num && !pill ? numDisc(num, sd * (it.w / 2 - NUM_W / 2 - 3), 0) : null,
        }),
        joined?.ring && !joined.divorced ? jointRing(joined.x - it.x + joined.ring[0], joined.y - it.y + joined.ring[1]) : null);
    }
    const deg = Math.atan2(it.axis[1], it.axis[0]) / DEG;
    const flip = Math.abs(deg) > 90;
    const { L } = it;
    // (a numbered leaf: its disc at the end read first — the right in Arabic — and its name beside it)
    const dEnd = num ? ((it.axis[0] > 0) === ar ? L - NUM_W / 2 - 1 : NUM_W / 2 + 3) : 0;
    const tx = num ? (dEnd > L / 2 ? (L - NUM_W) * 0.5 : (L + NUM_W) * 0.5) : L * 0.5;
    const fs = it.fs || LEAF_FS;
    const tw = textWidth(it.text, fs);
    const shape = leafPath(L, it.H);
    const [a, b] = num ? [Math.min(tx - tw / 2, dEnd - NUM_R), Math.max(tx + tw / 2, dEnd + NUM_R)] : [tx - tw / 2, tx + tw / 2];
    const inner = sv('g', { class: 'ht-leaf-in', style: `--d:${it.depth || 1}` },
      sv('title', null, nameOf(it.p)),
      me ? sv('path', { class: 'ht-me-ring', d: shape, transform: `translate(${r1(-L * 0.06)} 0) scale(1.12 1.45)` }) : null,
      sv('path', { class: 'ht-leaf-shape', d: shape, fill: `url(#${id}-g-${GRAD[it.cat]})` }),
      // (its upper half in the light, whichever way it points)
      sv('path', { class: 'ht-leaf-light', d: leafPath(L, it.H, 1), transform: flip ? 'scale(1 -1)' : null }),
      FEMALE.has(it.cat) ? sv('path', { class: 'ht-leaf-inline', d: shape, transform: `translate(${r1(L * 0.09)} 0) scale(0.84 0.74)` }) : null,
      sv('path', { class: 'ht-leaf-rib', d: `M2 0H${r1(Math.max(3, a - 2))}M${r1(Math.min(L - 5, b + 2))} 0H${r1(L - 4)}` }),
      sv('text', {
        class: 'ht-leaf-text', x: r1(tx), y: 0, dy: '0.35em', 'text-anchor': 'middle', 'font-size': r1(fs),
        transform: flip ? `rotate(180 ${r1(tx)} 0)` : null,
      }, it.text),
      num ? numDisc(num, dEnd, 0, flip ? 180 : 0) : null,
      // the leaf's generation: a pip in its colour where it meets its twig (the trunk's own leaves have none)
      it.depth >= 1 ? sv('circle', { class: 'ht-pip', cx: 1.2, cy: 0, r: 2.7 }) : null);
    return sv('g', { ...common, transform: `translate(${r1(it.base[0])} ${r1(it.base[1])}) rotate(${r1(deg)})` }, inner);
  };
  for (const pt of parts) {
    const gl = into(leaves, pt);
    const gt = into(tags, pt);
    pt.lay.items.forEach((it, j) => {
      if (it.onTrunk) return; // (a wife on the trunk: drawn with her husband's name — see the names below)
      const el = itemSvg(it, pt.k0 + j, pt);
      // (the order of Tab and of a screen reader: a man, then his wives — a daughter after her one husband)
      if (it.kind === 'leaf') gl.appendChild(el);
      else gt.insertBefore(el, hisFirst(it) ? gt.lastChild : null);
    });
  }
  svg.append(leaves, tags);

  // Names on the trunk: the top of the trunk (where it branches) first, then the earlier ancestors below (a forked
  // tree: the base trunk's, then each trunk of the fork's).
  const names = sv('g', { class: 'ht-trunk-names' });
  for (const pt of parts) {
    const g = into(names, pt);
    const tw = pt.lay.trunkW;
    pt.lay.names.forEach((n, j) => {
      const i = pt.n0 + j;
      if (n.couple) { g.appendChild(coupleSvg(n, i, j === 0)); return; }
      const founder = pt === parts[0] && j === pt.lay.names.length - 1;
      // (a numbered name: its disc on the side read first, the name beside it)
      const sd = ar ? 1 : -1;
      const nw = n.num ? NUM_W * n.fs / TRUNK_FS2 : 0;
      const size = (jj) => (jj ? n.more : n.fs);
      const textW = n.num ? Math.max(...n.lines.map((line, jj) => textWidth(line, size(jj)))) : 0;
      g.appendChild(sv('g', {
        class: ['ht-item', 'ht-trunk-name', j === 0 ? 'is-top' : '', n.sub ? 'is-root' : ''].filter(Boolean).join(' '),
        'data-k': `t${i}`, tabindex: 0, role: 'button', 'aria-haspopup': 'dialog',
        'data-num': n.num || null,
        'aria-label': nameAria(n, founder),
      },
      sv('title', null, nameOf(n.p)),
      sv('rect', { class: 'ht-hit', x: r1(-tw * 0.4), y: r1(n.y - n.fs * 0.85), width: r1(tw * 0.8), height: r1((n.lines.length - 1) * n.pitch + n.fs + 8 + (n.sub ? n.sub.length * (n.subFs + 4) : 0)) }),
      n.lines.map((line, jj) => sv('text', { x: r1(-sd * nw / 2), y: r1(n.y + jj * n.pitch), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(size(jj)) }, line)),
      n.num ? numDisc(n.num, sd * (textW / 2 + 2 - nw / 2 + NUM_W * n.fs / TRUNK_FS2 / 2), n.y + (n.lines.length - 1) * n.pitch / 2, 0, n.fs / TRUNK_FS2) : null,
      (n.sub || []).map((line, jj) => sv('text', { class: 'ht-honor', x: 0, y: r1(n.subY[jj]), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(n.subFs) }, line))));
      // (his wives' pills on the bark beside his name — or up the trunk's stem: after him, in the order of the marriages)
      for (const w of pt.lay.fam?.trunk?.[pt.lay.names.length - 1 - j]?.wives || []) if (w.onTrunk && w.x !== undefined) g.appendChild(itemSvg(w, kOf.get(w), pt));
    });
  }
  svg.appendChild(names);
  return svg;
}
