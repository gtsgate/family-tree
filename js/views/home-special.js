// Special trees on the home page (config.json "specialTrees"; js/core/special-trees.js; docs/SPEC.md §7.2): their
// layout and SVG. home-tree.js treats one like any other tree card (popover, «تكبير» viewer, phone switch, the
// «تخصيص الصفحة الرئيسية» panel) and hands its drawing over to this file: layoutSpecial (from layoutCached) and
// specialSvg (from treeSvg). The ordinary trees' layout is not involved.
//
// «شجرة السادة آل البيت»: the trunk carries the root (the Prophet ﷺ) with his honorific in small text; at the top of
// the trunk the first Imam and his wife (the root's daughter) share one gold plaque «١ علي بن أبي طالب • فاطمة
// الزهراء»; from there the Imams rise along a winding leader in their order, each a gold plaque with his number in a
// dark disc (Arabic-Indic digits in Arabic); an Imam off the main line (الحسن المجتبى) is a side limb of his father.
// Each line of config "lines" leaves the nearest Imam among the forefathers of the person it leads to, on a side branch
// carrying the first person on the way down («جعفر الزكي», «علي العريضي»), and ends in a dark link card «إلى زلفى الريس
// — ٢٨ جيلاً». Ornamental leaves (no names) along the stem. Every plaque, name and card is a button ([data-k], an index
// into lay.items): it opens home-tree.js's popover (item.role: «الإمام الرابع»…), on phones too, and in the viewer.
import { t, register, lang as currentLang, bi } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, yearsOf } from '../ui.js';
import { personName, familyName } from '../core/names.js';
import { htKit } from './home-tree.js';

const AR_IMAMS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const EN_IMAMS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
register({
  en: {
    ...Object.fromEntries(EN_IMAMS.map((x, i) => [`hs.imam.${i + 1}`, `The ${x} Imam`])),
    'hs.imamN': 'Imam no. {n}',
    'hs.lineTo': 'Down to {name} — {gens}',
    'hs.lineLead': 'Down to {name}',
    'hs.role.line': 'A descendant of {name}, {gens} down',
    'hs.role.son': 'Son of {name}',
    'hs.role.daughter': 'Daughter of {name}',
    'hs.summary': '{tree}: from {root}, with {imams} in their order.',
    'hs.summaryLine': 'From {at}, the line of {from} runs down to {to} over {gens}.',
  },
  ar: {
    ...Object.fromEntries(AR_IMAMS.map((x, i) => [`hs.imam.${i + 1}`, `الإمام ${x}`])),
    'hs.imamN': 'الإمام رقم {n}',
    'hs.lineTo': 'إلى {name} — {gens}',
    'hs.lineLead': 'إلى {name}',
    'hs.role.line': 'من ذرّية {name}، بعد {gens}',
    'hs.role.son': 'ابن {name}',
    'hs.role.daughter': 'بنت {name}',
    'hs.summary': '{tree}: تبدأ من {root}، وتضمّ {imams} بترتيبهم.',
    'hs.summaryLine': 'ومن {at} يمتدّ نسب {from} إلى {to} عبر {gens}.',
  },
});
// «١١ إماماً» / "11 Imams" (plural categories, as home-tree.js registerPlural)
register({
  en: Object.fromEntries(['zero', 'one', 'two', 'few', 'many', 'other'].map((c) => [`hs.imams.${c}`, c === 'one' ? '{n} Imam' : '{n} Imams'])),
  ar: { 'hs.imams.zero': 'لا أئمة', 'hs.imams.one': 'إمام واحد', 'hs.imams.two': 'إمامان', 'hs.imams.few': '{n} أئمة', 'hs.imams.many': '{n} إماماً', 'hs.imams.other': '{n} إمام' },
});

/** «الإمام الرابع» / "The fourth Imam" (the screen-reader label and the popover's role line). */
export function imamRole(n) {
  return n >= 1 && n <= AR_IMAMS.length ? t(`hs.imam.${n}`) : t('hs.imamN', { n });
}

/** An Imam's number on his plaque: Arabic-Indic digits in Arabic (١ … ١١), Western digits in English. */
export function imamNumber(n, l = currentLang()) {
  const s = String(n);
  return l === 'ar' ? s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : s;
}

/** The header's count: «11 إماماً» / "11 Imams". */
export const imamsCount = (n) => htKit.plural('hs.imams', n);

/** Lines of the screen-reader summary of a special tree card. */
export function specialSummary(sp, title) {
  const { plural } = htKit;
  return [
    t('hs.summary', { tree: title, root: nameOf(sp.root), imams: plural('hs.imams', sp.imams.length) }),
    ...sp.lines.filter((x) => x.gens > 0).map((x) => t('hs.summaryLine', { at: nameOf(x.at.p), from: nameOf(x.from), to: nameOf(x.to), gens: plural('ht.gens', x.gens) })),
  ];
}

const GOLD_FS = 12.5;
const GOLD_H = 24;
const PLAIN_FS = 12.5;
const SUB_FS = 9.5;
const LINK_FS = 10.5;
const SPINE_STEP = 37; // spacing of the Imams on the leader
const SPINE_AMP = 24; // the leader winds this far left and right of the centre
const FORK_Y = -18; // the joined plaque, on the top of the trunk

/** «زلفى الريس» / «عبدالله العقيل»: the given name and the family name (the link card's name). */
function shortFull(p, l) {
  const given = htKit.leafName(p, l);
  let fam = '';
  try { fam = familyName(store.working, p.id, l); } catch { fam = ''; }
  return fam && !given.includes(fam) ? `${given} ${fam}` : given;
}

/**
 * `text` in as few lines as fit `room` (a single word may exceed it), balanced: of the ways to break it into that
 * many lines, the one whose widest line is narrowest («صلى الله عليه / وآله وسلم»).
 */
function wrapTo(text, size, room, weight = 700) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const width = (ws) => htKit.textWidth(ws.join(' '), size, weight);
  const most = Math.min(words.length, 5);
  for (let k = 1; k <= most; k++) {
    let best = null;
    const split = (from, left, acc) => { // every way to cut words[from…] into `left` lines
      if (left === 1) {
        const lines = [...acc, words.slice(from)];
        const w = Math.max(...lines.map(width));
        if (!best || w < best.w) best = { w, lines };
        return;
      }
      for (let i = from + 1; i <= words.length - left + 1; i++) split(i, left - 1, [...acc, words.slice(from, i)]);
    };
    split(0, k, []);
    if (best.w <= room || k === most) return best.lines.map((ws) => ws.join(' '));
  }
  return [words.join(' ')];
}

const bezAt = (c, tt) => {
  const m = 1 - tt;
  return [0, 1].map((i) => m * m * m * c[0][i] + 3 * m * m * tt * c[1][i] + 3 * m * tt * tt * c[2][i] + tt * tt * tt * c[3][i]);
};

/**
 * Lay out a special tree (`fam.special` from specialTrees()), in the coordinates of home-tree.js's layouts (the top of
 * the trunk at (0, 0), y down). Item kinds: 'root' (the trunk's name, drawn with the trunk), 'gold' (an Imam's plaque,
 * `n` = his number), 'couple' (one plaque for two) and its two 'half' items, 'plain' (the first person of a line),
 * 'link' (the card at the end of a line) and 'deco' (an ornamental leaf, no person). The interactive ones carry `p` and
 * `role` for the popover.
 */
export function layoutSpecial(fam, { rtl, lang: l }) {
  const { textWidth, obb, Grid, taper, clamp, leafName, plural, DEG, TRUNK_FS, PAD, GROUND } = htKit;
  const s = fam.special;
  const first = rtl ? 1 : -1; // the side of the first-born: the right in Arabic, the left in English
  const grid = new Grid(48);
  const items = [];
  const wood = [];
  const twigs = [];
  const curves = []; // (the centre lines of the wood, for the bounds)
  const boxOf = (it, x, y, pad = 0) => obb(x, y, it.w + 6 + pad * 2, it.h + 6 + pad * 2);
  const free = (it, x, y, pad = 0) => !grid.hits(boxOf(it, x, y, pad));
  const put = (it, x, y) => { it.x = x; it.y = y; grid.add(boxOf(it, x, y)); items.push(it); return it; };

  // Trunk: the root's name, and under it his honorific (his nickname) in small text.
  const root = s.root;
  const rootName = leafName(root, l);
  const honor = (root.nameStatus || 'known') === 'known' && !root.hideKunya ? bi(root.nickname, l) : '';
  const nameW = textWidth(rootName, TRUNK_FS);
  const trunkW = Math.round(clamp((nameW + 6) / 0.8, 96, 150));
  const room = trunkW * 0.8 - 6;
  const fs = nameW > room ? Math.max(10, TRUNK_FS * room / nameW) : TRUNK_FS;
  const sub = honor ? wrapTo(honor, SUB_FS, room, 600) : [];
  const subWide = Math.max(0, ...sub.map((x) => textWidth(x, SUB_FS, 600)));
  const subFs = subWide > room ? Math.max(7.5, SUB_FS * room / subWide) : SUB_FS;
  const subY = (j) => 40 + fs * 0.5 + 6 + subFs * 0.5 + j * (subFs + 4);
  const rootItem = { kind: 'root', p: root, role: '' };
  items.push(rootItem);
  const names = [{ p: root, item: rootItem, lines: [rootName], fs, y: 40, sub, subFs, subY: sub.map((_, j) => subY(j)) }];
  const trunkH = Math.round(clamp((sub.length ? subY(sub.length - 1) + subFs * 0.5 : 40 + fs * 0.5) + 44, 120, 210));
  grid.add(obb(0, trunkH / 2 + 4, trunkW + 8, trunkH - 4));

  // Plaques: [number disc][name] in reading order (`tx` / `bx` = the centres of the text / disc inside the plaque).
  const at = (w) => (v) => (rtl ? w / 2 - v : v - w / 2); // reading position → x inside a plaque of width w
  const goldTag = (node) => {
    const text = leafName(node.p, l);
    const tw = textWidth(text, GOLD_FS);
    const w = tw + 35;
    const u = at(w);
    return { kind: 'gold', node, p: node.p, n: node.n, text, w, h: GOLD_H, tx: u(24 + tw / 2), bx: u(11), role: imamRole(node.n) };
  };
  const plainTag = (p, father) => {
    const text = leafName(p, l);
    const role = t(p.gender === 'f' ? 'hs.role.daughter' : 'hs.role.son', { name: nameOf(father) });
    return { kind: 'plain', p, text, w: textWidth(text, PLAIN_FS) + 22, h: 22, role };
  };

  // The first Imam with his wife, the root's daughter: «علي بن أبي طالب • فاطمة الزهراء» (one plaque, two names).
  const f0 = s.first;
  const itemOfNode = new Map();
  let base = null;
  if (f0?.spouse) {
    const a = { kind: 'half', p: f0.p, n: f0.n, text: leafName(f0.p, l), role: imamRole(f0.n) };
    const b = { kind: 'half', p: f0.spouse, n: 0, text: leafName(f0.spouse, l), role: t('ht.role.wife', { name: nameOf(f0.p) }) };
    a.tw = textWidth(a.text, GOLD_FS);
    b.tw = textWidth(b.text, GOLD_FS);
    const w = 24 + a.tw + 18 + b.tw + 11;
    const u = at(w);
    const sep = 24 + a.tw + 9;
    Object.assign(a, { tx: u(24 + a.tw / 2), bx: u(11), x0: Math.min(u(0), u(sep)), x1: Math.max(u(0), u(sep)) });
    Object.assign(b, { tx: u(sep + 9 + b.tw / 2), x0: Math.min(u(sep), u(w)), x1: Math.max(u(sep), u(w)) });
    base = put({ kind: 'couple', node: f0, parts: [a, b], w, h: GOLD_H, sx: u(sep) }, 0, FORK_Y);
    for (const part of [a, b]) { part.of = base; part.x = base.x; part.y = base.y; part.w = base.w; part.h = base.h; items.push(part); }
  } else if (f0) base = put(goldTag(f0), 0, FORK_Y);
  if (base) itemOfNode.set(f0, base);

  // The main line: the Imams one above the other, alternately left and right of a winding leader.
  const spine = base ? [base] : [];
  let y = FORK_Y - 58;
  s.spine.slice(1).forEach((node, i) => {
    const j = i + 1;
    const it = goldTag(node);
    const x = (j % 2 ? -first : first) * (j === 1 ? SPINE_AMP * 1.6 : SPINE_AMP);
    let yy = y;
    for (let g = 0; g < 30 && !free(it, x, yy); g++) yy -= 4;
    itemOfNode.set(node, put(it, x, yy));
    spine.push(it);
    y = yy - SPINE_STEP;
  });

  // Imams off the main line (الحسن المجتبى): a side limb of their father, on the other side of the leader.
  const sideOf = (it) => Math.sign(it.x) || first;
  const limbs = [];
  const onSpine = new Set(s.spine);
  const placeOff = (node, parent) => {
    const idx = spine.indexOf(parent);
    const next = idx >= 0 ? spine[idx + 1] : null;
    const side = next ? -sideOf(next) || first : sideOf(parent);
    const it = goldTag(node);
    const y0 = next ? next.y + 8 : parent.y - SPINE_STEP;
    let spot = null;
    for (let dy = 0; dy <= 120 && !spot; dy += 6) {
      for (let dx = 0; dx <= 260; dx += 4) {
        const x = parent.x * (next ? 0 : 1) + side * (it.w / 2 + 12 + dx);
        if (free(it, x, y0 - dy, 6)) { spot = [x, y0 - dy]; break; }
      }
    }
    if (!spot) return;
    itemOfNode.set(node, put(it, spot[0], spot[1]));
    limbs.push([parent, it]);
    for (const k of node.kids) if (!onSpine.has(k)) placeOff(k, it);
  };
  for (const node of s.spine) for (const k of node.kids) if (!onSpine.has(k)) placeOff(k, itemOfNode.get(node));

  // The lines (config "lines"): a side branch of the Imam each leaves, carrying its first person, then the link card.
  const lineTags = new Map(); // first person's id → his plaque
  const lineLimbs = [];
  const linkTwigs = [];
  for (const line of s.lines) {
    const atItem = itemOfNode.get(line.at);
    if (!atItem) continue;
    const side = sideOf(atItem);
    let tag = lineTags.get(line.from.id);
    if (!tag) {
      const it = plainTag(line.from, line.at.p);
      let spot = null;
      for (let dy = 0; dy <= 80 && !spot; dy += 4) {
        for (let dx = 0; dx <= 200; dx += 4) {
          const x = atItem.x + side * (atItem.w / 2 + it.w / 2 + 14 + dx);
          if (free(it, x, atItem.y + 4 - dy, 5)) { spot = [x, atItem.y + 4 - dy]; break; }
        }
      }
      if (!spot) continue;
      tag = put(it, spot[0], spot[1]);
      tag.line = line;
      tag.side = side;
      lineTags.set(line.from.id, tag);
      lineLimbs.push([atItem, tag]);
    }
    if (line.gens <= 0) continue;
    const name = shortFull(line.to, l);
    const gens = plural('ht.gens', line.gens);
    const lead = t('hs.lineLead', { name });
    const w1 = textWidth(lead, LINK_FS, 700);
    const w2 = textWidth(gens, LINK_FS - 1, 600);
    const lk = {
      kind: 'link', p: line.to, line, gens: line.gens, text: t('hs.lineTo', { name, gens }), lines: [lead, gens],
      w: Math.max(w1, w2) + 40, h: 38, role: t('hs.role.line', { name: nameOf(line.from), gens }),
    };
    // Above that first person, a little outwards: the line goes on growing, out of the picture. (The cheapest free
    // spot: going outwards widens the tree — phones fit it to their width — so it costs more than going up.)
    let spot = null;
    let best = Infinity;
    for (let dy = 40; dy <= 160; dy += 4) {
      for (let dx = 0; dx <= 160; dx += 4) {
        const cost = dx * 1.6 + dy;
        if (cost >= best) break;
        const x = tag.x + tag.side * (Math.max(0, (lk.w - tag.w) / 2) * 0.5 + 10 + dx);
        if (free(lk, x, tag.y - dy, 4)) { spot = [x, tag.y - dy]; best = cost; break; }
      }
    }
    if (spot) linkTwigs.push([tag, put(lk, spot[0], spot[1])]);
  }

  // Ornamental leaves (no names): small sprigs at the outer end of the plaques and a bud at the top of the leader.
  const deco = (from, bx, by, deg, L = 22, H = 11) => {
    const a = deg * DEG;
    const axis = [Math.cos(a), -Math.sin(a)];
    const c = [bx + axis[0] * L / 2, by + axis[1] * L / 2];
    const box = obb(c[0], c[1], L * 0.94 + 3, H * 0.86 + 3, Math.atan2(axis[1], axis[0]));
    if (grid.hits(box)) return null;
    grid.add(box);
    const it = { kind: 'deco', L, H, axis, base: [bx, by], x: c[0], y: c[1] };
    items.push(it);
    if (from) {
      const dist = Math.hypot(bx - from[0], by - from[1]);
      const cc = [from, [from[0] + (bx - from[0]) * 0.4, from[1] + (by - from[1]) * 0.4], [bx - axis[0] * dist * 0.25, by - axis[1] * dist * 0.25], [bx, by]];
      twigs.push({ d: taper(...cc, 2.4, 1.1) });
      curves.push({ c: cc, w: 2.4 });
    }
    return it;
  };
  const sprig = (it, sgn) => {
    const ex = it.x + sgn * (it.w / 2 + 9); // clear of the plaque, tilted leaves included
    const from = [it.x + sgn * (it.w / 2 - 8), it.y];
    const out = sgn > 0 ? 0 : 180; // outwards; then tilted up (a little) and down (less)
    deco(from, ex, it.y - 3, out + sgn * 30, 24, 12);
    deco(from, ex + sgn * 10, it.y + 7, out - sgn * 20, 19, 10);
  };
  for (const it of [...spine.slice(1), ...limbs.map((x) => x[1])]) sprig(it, sideOf(it));
  if (base) { sprig(base, 1); sprig(base, -1); }
  for (const tag of lineTags.values()) sprig(tag, tag.side);

  // The leader: a tapered curve through the Imams of the main line (hidden under their plaques), up to a bud.
  const top = spine[spine.length - 1];
  const tip = top ? [top.x * 0.1, top.y - 30] : [0, FORK_Y - 30];
  const pts = [[0, 6], ...spine.map((it, i) => [i ? it.x * 0.38 : 0, it.y]), tip];
  const wBase = trunkW * 0.3;
  const widthAt = (i) => { const f = i / (pts.length - 1); return wBase * (1 - f) ** 1.15 + 2 * f; };
  const piece = (list, c, w0, w1) => { list.push({ d: taper(...c, w0, w1) }); curves.push({ c, w: Math.max(w0, w1) }); };
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    piece(wood, [p1, c1, c2, p2], widthAt(i), widthAt(i + 1));
  }
  if (top) {
    deco(tip, tip[0], tip[1] - 2, 90, 21, 10.5);
    for (const sgn of [1, -1]) deco(tip, tip[0] + sgn * 4, tip[1] + 12, 90 - sgn * 48, 18, 9.5);
  }
  // Side limbs (curving up and out of the leader), the lines' branches and the twigs to their cards.
  const limb = (list, S, E, w0, w1) => {
    const dist = Math.hypot(E[0] - S[0], E[1] - S[1]) || 1;
    const d = [(E[0] - S[0]) / dist, (E[1] - S[1]) / dist];
    piece(list, [S, [S[0] + d[0] * dist * 0.2, S[1] - dist * 0.35], [E[0] - d[0] * dist * 0.35, E[1] - d[1] * dist * 0.1], E], w0, w1);
  };
  for (const [parent, it] of limbs) {
    const S = parent === base ? [sideOf(it) * Math.min(base.w / 4, 40), FORK_Y + 2] : [parent.x, parent.y];
    limb(wood, S, [it.x, it.y], parent === base ? trunkW * 0.2 : 6, parent === base ? trunkW * 0.1 : 3.5);
  }
  for (const [atItem, tag] of lineLimbs) limb(wood, [atItem.x, atItem.y], [tag.x, tag.y], 6, 3.4);
  for (const [tag, lk] of linkTwigs) {
    const S = [tag.x, tag.y];
    const E = [lk.x, lk.y];
    const dist = Math.hypot(E[0] - S[0], E[1] - S[1]) || 1;
    piece(twigs, [S, [S[0] + (E[0] - S[0]) * 0.1, S[1] - dist * 0.45], [E[0] - (E[0] - S[0]) * 0.4, E[1] + dist * 0.2], E], 3, 1.6);
  }

  // Reading and keyboard order: the root, the Imams by their numbers, each line right after the Imam it leaves.
  const rank = (it) => {
    if (it.kind === 'root') return 0;
    if (it.kind === 'deco' || it.kind === 'couple') return -1;
    if (it.kind === 'half') return it.n ? 10 : 11;
    if (it.n) return it.n * 10;
    return it.line ? it.line.at.n * 10 + (it.kind === 'link' ? 6 + s.lines.indexOf(it.line) * 0.01 : 5) : 9999;
  };
  items.sort((a, b) => rank(a) - rank(b));

  // Trunk outline (as the family trees': narrower at the fork, a flared base), roots, bark lines.
  const r1 = htKit.r1;
  const tw2 = trunkW / 2;
  const H = trunkH;
  const topW = tw2 * 0.7;
  const trunk = [
    `M${r1(-topW)} 4`,
    `C${r1(-tw2 * 0.86)} ${r1(H * 0.3)} ${r1(-tw2 * 0.92)} ${r1(H * 0.62)} ${r1(-tw2 * 1.06)} ${r1(H * 0.84)}`,
    `C${r1(-tw2 * 1.3)} ${r1(H * 0.96)} ${r1(-tw2 * 1.75)} ${r1(H)} ${r1(-tw2 * 1.9)} ${r1(H + 2)}`,
    `L${r1(tw2 * 1.9)} ${r1(H + 2)}`,
    `C${r1(tw2 * 1.75)} ${r1(H)} ${r1(tw2 * 1.3)} ${r1(H * 0.96)} ${r1(tw2 * 1.06)} ${r1(H * 0.84)}`,
    `C${r1(tw2 * 0.92)} ${r1(H * 0.62)} ${r1(tw2 * 0.86)} ${r1(H * 0.3)} ${r1(topW)} 4`,
    `Q0 ${r1(-topW * 0.35)} ${r1(-topW)} 4Z`,
  ].join('');
  const roots = [
    taper([-tw2 * 1.2, H - 2], [-tw2 * 1.8, H + 2], [-tw2 * 2.4, H + 4], [-tw2 * 3.1, H + 7], 7, 1.2),
    taper([tw2 * 1.2, H - 2], [tw2 * 1.8, H + 2], [tw2 * 2.4, H + 4], [tw2 * 3.1, H + 7], 7, 1.2),
    taper([-tw2 * 0.4, H], [-tw2 * 0.6, H + 4], [-tw2 * 0.9, H + 8], [-tw2 * 1.3, H + 10], 5, 1),
    taper([tw2 * 0.5, H], [tw2 * 0.7, H + 4], [tw2 * 1.0, H + 8], [tw2 * 1.4, H + 10], 5, 1),
  ];
  const bark = [
    `M${r1(-tw2 * 0.55)} ${r1(H * 0.08)}C${r1(-tw2 * 0.45)} ${r1(H * 0.4)} ${r1(-tw2 * 0.7)} ${r1(H * 0.7)} ${r1(-tw2 * 0.95)} ${r1(H * 0.95)}`,
    `M${r1(tw2 * 0.6)} ${r1(H * 0.12)}C${r1(tw2 * 0.5)} ${r1(H * 0.45)} ${r1(tw2 * 0.72)} ${r1(H * 0.72)} ${r1(tw2)} ${r1(H * 0.96)}`,
  ];

  // Bounds: every plaque, card and leaf, the wood, the roots; PAD around them (a focus ring), the ground below.
  let minX = -tw2 * 3.2; let maxX = tw2 * 3.2; let minY = 0; let maxY = H + GROUND;
  const take = (x0, x1, y0, y1) => { minX = Math.min(minX, x0); maxX = Math.max(maxX, x1); minY = Math.min(minY, y0); maxY = Math.max(maxY, y1); };
  for (const it of items) {
    if (it.x === undefined || it.kind === 'half') continue;
    if (it.kind === 'deco') { const e = it.L / 2 + 3; take(it.x - e, it.x + e, it.y - e, it.y + e); continue; }
    take(it.x - it.w / 2 - 5, it.x + it.w / 2 + 5, it.y - it.h / 2 - 5, it.y + it.h / 2 + 5);
  }
  for (const { c, w } of curves) for (let i = 0; i <= 8; i++) { const [x, yy] = bezAt(c, i / 8); take(x - w / 2, x + w / 2, yy - w / 2, yy + w / 2); }
  const bbox = { x: minX - PAD, y: minY - PAD, w: maxX - minX + PAD * 2, h: maxY - minY + PAD };
  return { fam, special: s, rtl, lang: l, items, wood, twigs, trunk, roots, bark, names, trunkW, trunkH, bbox };
}

let seq = 0;

/** The SVG of a laid-out special tree (home-tree.js treeSvg hands it over; the same classes, so the same CSS). */
export function specialSvg(lay, { animate = false, label = '' } = {}) {
  const { sv, r1, leafPath, TRUNK_FS } = htKit;
  const id = `hs${++seq}`;
  const { bbox } = lay;
  const svg = sv('svg', {
    class: ['ht-svg', 'hs-svg', animate ? 'ht-grow' : ''].join(' ').trim(),
    viewBox: `${r1(bbox.x)} ${r1(bbox.y)} ${r1(bbox.w)} ${r1(bbox.h)}`,
    width: r1(bbox.w), height: r1(bbox.h),
    preserveAspectRatio: 'xMidYMax meet',
    role: 'group', 'aria-label': label || null, focusable: 'false',
    'data-special': lay.special.id,
  });
  const stops = (gid, list) => sv('linearGradient', { id: `${id}-${gid}`, x1: 0, y1: 0, x2: 0, y2: 1 }, list.map(([o, cls]) => sv('stop', { offset: o, class: cls })));
  svg.appendChild(sv('defs', null,
    sv('linearGradient', { id: `${id}-trunk`, x1: 0, y1: 0, x2: 1, y2: 0 },
      sv('stop', { offset: '0%', class: 'ht-bark-a' }), sv('stop', { offset: '45%', class: 'ht-bark-b' }), sv('stop', { offset: '100%', class: 'ht-bark-a' })),
    stops('hill', [['0%', 'ht-hill-a'], ['100%', 'ht-hill-b']]),
    stops('gold', [['0%', 'hs-gold-a'], ['55%', 'hs-gold-b'], ['100%', 'hs-gold-c']]),
    stops('deco', [['0%', 'hs-deco-a'], ['100%', 'hs-deco-b']]),
    sv('filter', { id: `${id}-soft`, x: '-20%', y: '-20%', width: '140%', height: '140%' }, sv('feGaussianBlur', { stdDeviation: 9 }))));

  // Ground: a wide gentle hill (the SVG overflows its viewBox sideways, the frame clips).
  const H = lay.trunkH;
  const span = Math.max(bbox.w, 400) * 1.6;
  svg.appendChild(sv('g', { class: 'ht-ground', 'aria-hidden': 'true' },
    sv('path', { d: `M${r1(-span)} ${H + 600}L${r1(-span)} ${H + 52}Q0 ${H - 48} ${r1(span)} ${H + 52}L${r1(span)} ${H + 600}Z`, fill: `url(#${id}-hill)` }),
    sv('ellipse', { cx: 0, cy: H + 4, rx: lay.trunkW * 2.6, ry: 6, class: 'ht-shadow' })));

  // A soft canopy behind the plaques.
  const canopy = sv('g', { class: 'ht-canopy', 'aria-hidden': 'true', filter: `url(#${id}-soft)` });
  for (const it of lay.items) {
    if (it.x === undefined || it.kind === 'half') continue;
    if (it.kind === 'deco') { canopy.appendChild(sv('circle', { cx: r1(it.x), cy: r1(it.y), r: r1(16 + it.L * 0.3) })); continue; }
    for (const f of it.w > 120 ? [-0.3, 0.3] : [0]) canopy.appendChild(sv('circle', { cx: r1(it.x + it.w * f), cy: r1(it.y), r: r1(Math.max(28, it.w * 0.24)) }));
  }
  svg.appendChild(canopy);

  const wood = sv('g', { class: 'ht-wood', 'aria-hidden': 'true', style: `transform-origin: 0px ${H}px` });
  for (const d of lay.roots) wood.appendChild(sv('path', { d, class: 'ht-branch ht-root' }));
  wood.appendChild(sv('path', { d: lay.trunk, fill: `url(#${id}-trunk)`, class: 'ht-trunk' }));
  for (const d of lay.bark) wood.appendChild(sv('path', { d, class: 'ht-barkline' }));
  for (const b of lay.wood) wood.appendChild(sv('path', { d: b.d, class: 'ht-branch' }));
  for (const b of lay.twigs) wood.appendChild(sv('path', { d: b.d, class: 'ht-twig' }));
  svg.appendChild(wood);

  const statusOf = (p) => [store.isCreated(p.id) ? `is-${store.pendingKind(p.id) || 'draft'}` : '', store.me === p.id ? 'is-me' : ''];
  const button = (it, k, cls, aria) => ({
    class: ['ht-item', ...cls, ...statusOf(it.p)].filter(Boolean).join(' '),
    'data-k': k, tabindex: 0, role: 'button', 'aria-haspopup': 'dialog', 'aria-label': aria,
  });
  const sep = lay.lang === 'ar' ? '، ' : ', ';
  // «الإمام الرابع، علي السجاد» (an Imam: his place first); «جعفر الزكي، ابن علي الهادي»
  const aria = (it) => (it.n ? [it.role, nameOf(it.p)] : [nameOf(it.p), it.role]).concat(yearsOf(it.p)).filter(Boolean).join(sep);
  const pill = (w, hh, fill, rx = hh / 2) => [
    sv('rect', { class: 'ht-focus-ring', x: r1(-w / 2 - 4), y: r1(-hh / 2 - 4), width: r1(w + 8), height: r1(hh + 8), rx: r1(rx + 4) }),
    sv('rect', { class: 'ht-tag-shadow', x: r1(-w / 2), y: r1(-hh / 2 + 1.6), width: r1(w), height: r1(hh), rx: r1(rx) }),
    sv('rect', { class: 'hs-plaque-bg', x: r1(-w / 2), y: r1(-hh / 2), width: r1(w), height: r1(hh), rx: r1(rx), style: fill ? `fill:url(#${id}-${fill})` : null }),
  ];
  const disc = (it) => (it.n ? sv('g', { class: 'hs-disc', 'aria-hidden': 'true' },
    sv('circle', { cx: r1(it.bx), cy: 0, r: 8 }),
    sv('text', { x: r1(it.bx), y: 0, dy: '0.36em', 'text-anchor': 'middle', 'font-size': it.n >= 10 ? 9.5 : 10.5 }, imamNumber(it.n, lay.lang))) : null);
  const textAt = (x, txt, fs = GOLD_FS) => sv('text', { class: 'ht-tag-text', x: r1(x), y: 0, dy: '0.34em', 'text-anchor': 'middle', 'font-size': fs }, txt);

  const leaves = sv('g', { class: 'ht-leaves', 'aria-hidden': 'true' });
  const tags = sv('g', { class: 'ht-tags' });
  const names = sv('g', { class: 'ht-trunk-names' });
  lay.items.forEach((it, k) => {
    if (it.kind === 'deco') {
      const deg = Math.atan2(it.axis[1], it.axis[0]) * 180 / Math.PI;
      leaves.appendChild(sv('g', { class: 'hs-deco', transform: `translate(${r1(it.base[0])} ${r1(it.base[1])}) rotate(${r1(deg)})` },
        sv('g', { class: 'ht-leaf-in', style: '--d:1' },
          sv('path', { class: 'hs-deco-shape', d: leafPath(it.L, it.H), fill: `url(#${id}-deco)` }),
          sv('path', { class: 'hs-deco-rib', d: `M2 0H${r1(it.L - 4)}` }))));
      return;
    }
    if (it.kind === 'root') {
      // The trunk: the root's name and, under it, his honorific.
      const n = lay.names[0];
      const rows = n.lines.length * (n.fs + 2) + n.sub.length * (n.subFs + 4);
      names.appendChild(sv('g', { ...button(it, k, ['ht-trunk-name', 'is-top'], nameOf(it.p)) },
        sv('title', null, nameOf(it.p)),
        sv('rect', { class: 'ht-hit', x: r1(-lay.trunkW * 0.4), y: r1(n.y - n.fs * 0.85), width: r1(lay.trunkW * 0.8), height: r1(rows + 6) }),
        n.lines.map((line, j) => sv('text', { x: 0, y: r1(n.y + j * (n.fs + 2)), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(n.fs || TRUNK_FS) }, line)),
        n.sub.map((line, j) => sv('text', { class: 'hs-honor', x: 0, y: r1(n.subY[j]), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(n.subFs) }, line))));
      return;
    }
    if (it.kind === 'couple') {
      // One gold plaque, two names; each name (a 'half' item, drawn into it below) is a button of its own.
      tags.appendChild(sv('g', { class: 'hs-plaque hs-gold hs-couple', transform: `translate(${r1(it.x)} ${r1(it.y)})`, 'data-couple': '' },
        ...pill(it.w, it.h, 'gold').slice(1),
        sv('circle', { class: 'hs-couple-sep', cx: r1(it.sx), cy: 0, r: 1.6, 'aria-hidden': 'true' })));
      return;
    }
    if (it.kind === 'half') {
      const g = tags.querySelector('[data-couple]');
      (g || tags).appendChild(sv('g', button(it, k, ['hs-half'], aria(it)),
        sv('title', null, nameOf(it.p)),
        sv('rect', { class: 'ht-focus-ring', x: r1(it.x0 - 3), y: r1(-it.h / 2 - 3), width: r1(it.x1 - it.x0 + 6), height: r1(it.h + 6), rx: r1(it.h / 2 + 3) }),
        sv('rect', { class: 'ht-hit hs-half-hit', x: r1(it.x0 + 1), y: r1(-it.h / 2 + 1.5), width: r1(it.x1 - it.x0 - 2), height: r1(it.h - 3), rx: r1(it.h / 2 - 1.5) }),
        disc(it),
        textAt(it.tx, it.text)));
      return;
    }
    if (it.kind === 'link') {
      // The line goes on: a card for the person it leads to (a button: the popover opens her profile or the detailed
      // tree there); the chevron points the way of reading.
      const chev = lay.rtl ? -1 : 1;
      const cx = chev * (it.w / 2 - 12);
      const dir = lay.rtl ? 'rtl' : 'ltr';
      tags.appendChild(sv('g', { ...button(it, k, ['hs-link'], it.text), transform: `translate(${r1(it.x)} ${r1(it.y)})` },
        sv('title', null, it.text),
        ...pill(it.w, it.h, null, 12),
        sv('text', { class: 'hs-link-text', x: r1(-chev * 6), y: -7, dy: '0.34em', 'text-anchor': 'middle', 'font-size': LINK_FS, direction: dir }, it.lines[0]),
        sv('text', { class: 'hs-link-sub', x: r1(-chev * 6), y: 8, dy: '0.34em', 'text-anchor': 'middle', 'font-size': LINK_FS - 1, direction: dir }, it.lines[1]),
        sv('path', { class: 'hs-link-chev', d: `M${r1(cx - chev * 3)} -5L${r1(cx + chev * 2)} 0L${r1(cx - chev * 3)} 5`, 'aria-hidden': 'true' })));
      return;
    }
    const gold = it.kind === 'gold';
    tags.appendChild(sv('g', { ...button(it, k, ['hs-plaque', gold ? 'hs-gold' : 'hs-plain'], aria(it)), transform: `translate(${r1(it.x)} ${r1(it.y)})` },
      sv('title', null, nameOf(it.p)),
      ...pill(it.w, it.h, gold ? 'gold' : null),
      gold ? disc(it) : null,
      textAt(gold ? it.tx : 0, it.text, gold ? GOLD_FS : PLAIN_FS)));
  });
  svg.appendChild(leaves);
  // (the trunk's name before the plaques: screen readers and the keyboard meet the root first, then the Imams in order)
  svg.appendChild(names);
  svg.appendChild(tags);
  return svg;
}
