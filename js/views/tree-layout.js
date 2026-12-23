// How a family tree of the home page is laid out (docs/SPEC.md §7.2 «How the trees grow»). Pure geometry: no DOM but
// for measuring text (a fallback without one, so tests run in Node). home-tree.js builds the families, tree-draw.js and
// tree-shapes.js draw them, tests/home-tree-rules.mjs holds every rule below on the finished trees.
//
// ONE rule for every family, at every generation and with every option — a family is a BRANCH THAT CLIMBS:
//   1. Somebody with a family of their own is a name tag, with the pills of those they married stuck to it (rule 5);
//      anybody else is a leaf. A stem grows UP out of the tag — out of each wife's own pill for her children — and the
//      children stand on both sides of it: one with a family on a limb, any other a leaf on a twig.
//   2. Children run round their stem in birth order from the side read first (the right in Arabic): up that side, the
//      eldest lowest, over the top, and down the other side, the youngest lowest. One with a family may stand on the
//      stem's top. The sons of the man at the top of the trunk keep their sides whatever is shown — their mother drawn
//      there too, when she is the mother of them all —: of those whose lines go on, the first ALWAYS stands on the side read
//      first, and the last — of two: on top, in the middle; of more: on the other side. His other children may stand low,
//      beside the top of the trunk, in birth order too.
//   3. Nothing hangs: every child stands higher than the place their wood leaves, every piece of wood only rises, and none
//      bends more sharply than its thickness lets it (leanRise, topLine).
//   4. Every family has a frame of its own — columns of the tree, on its side of its father's stem — worked out once for each
//      width. What stands in it, as it is drawn — leaves, tags, wood —, is packed upwards as tightly as its outline allows
//      (contours, in columns BIN wide): two families never share a place, and no wood passes a name it does not join —
//      whatever a branch passes under, a reader takes it to hang from.
//   5. A couple is ONE unit (placeAround). One marriage: a capsule in two halves, the man's on the side read first — or
//      upright, his half on top. Several: the pills round his tag, or all on its top edge, by the order of the marriages;
//      of their families the biggest may climb between the others and spread over them (grove). A daughter with children on
//      the tree is a tag like her brothers', her husband's half read before hers, her children's stem out of her own; several
//      husbands stand over her, and each one's children grow out of him: whose they are is seen at once. A marriage that
//      ended: the two stand PARTED, a gap where they would touch and no ring — only a marriage that goes on has one —, and
//      the wood of the family reaches its own member, never the other across that gap.
//   6. The trunk is the first stem: the founder's line is written on it. Where the man at its top has wives with children on
//      the tree it grows on, and they stand up it by the order of the marriages, in turn on the side read first and on the
//      other, the last on its top — or, there, the one who is the mother of all his children; or his children of no drawn
//      mother —, each with her children's stem: the crown grows from the middle. An ancestor's
//      wives stand on the bark beside his name, each with her children's stem, and his other children beside it (shoots).
//      Where long lines part, the trunk forks: a trunk for each, with its own crown (layoutForked).
//   7. Wood is as thick as the people it carries (thick): it thins at every child that leaves it, and nobody's tag is narrower
//      than the wood that comes into it.
//   8. Round everybody on a trunk stands ONE crown (crownFor): a dome, its sides straight down, rounded in under to the trunk
//      it stands on — always that full shape, green where nobody stands too, whoever grows where, and no wider than high where
//      that costs no name its size. Each trunk of a fork has its own, clear of its neighbours' where the screen has the room:
//      its trunk stands taller for that.
//   9. A long name takes two lines on a trunk of many names, rather than make it — and so the whole tree — wider.
// Of all the trees these rules allow, it takes the one whose names read best, its crown round it, on the screen it is for
// (FITS, worth): a phone scrolls down, not sideways, so there a tree climbs; on a wide screen its main branches spread.
import { personName } from '../core/names.js';
import { bi } from '../i18n.js';

export const DEG = Math.PI / 180;
export const LEAF_FS = 11;
export const TAG_FS = 12.5;
const TRUNK_FS = 16;
export const TRUNK_FS2 = 12.5;
// The viewBox: the drawing's own bounds and PAD around them (a focus or «is-me» ring), the ground GROUND below the trunk.
const PAD = 2;
const GROUND = 22;
/** How far the edge of a crown stands beyond its people at the least, and how much further its lobes come (tree-shapes.js). */
const EDGE = 5;
export const LOBE = 11;
const CANOPY = EDGE + LOBE;
// Special trees: an Imam's number disc (the room it takes beside a name, at 12.5px), a couple box on the trunk (its
// height), the root's honorific under his name (its type size).
export const NUM_W = 17;
export const NUM_R = 7;
const COUPLE_H = 24;
const LONG_TRUNK = 8; // (a trunk of so many names stands beside others: its long names on two lines, never the trunk wider for them)
const SUB_FS = 9.5;
const READS = 11.5; // (a name of a long trunk breaks rather than be written smaller)
/** Never drawn more than this times its own size on a phone. */
export const CARD_MAX = 1.5;

// The packing (tree units).
const BIN = 4; // the columns of a contour
const GAP = 5; // clear sky between a family and a leaf under it
const LEAF_GAP = 2.5; // … between two leaves of one stem
const FAM_AIR = 3; // … and so much more over a family, whoever stands there: nobody is taken for one of its children
const TWIG = [8, 6]; // a leaf's stem stands this far off its branch, this much higher than its twig leaves it
const LIMB = 9; // a child's tag stands at least this far off the stem it grows from (and more, a thick limb)
const PHIS = [23, 31, 40].map((d) => d * DEG); // how steeply the leaves of one stem rise — the flattest that serves
const PHI_COST = [0, 6, 20];
const COMB = [8, 44]; // (a stem with all its children on one side of it — leaves only, or families too — reads as a comb)
const TAPER = 0.13;
const LEAN_RISE = 0.3; // (how far a stem that leans over to its axis rises first, for its thickness)
const INTO = 4; // (a stem that leans over to the child on its top ends so far inside their tag)
const VOID = 0.5; // (empty sky shut in between the children of a stem: its height, over the frame's width)
const COUNT = 0.7; // (how much of what a tree's shape costs counts against the size of its names)
const FAR_OFF = 0.5; // (what each unit costs that a family stands further off its father's stem than it need)
const EXACT = 3; // (the candidates of a stem worked out in full: see solve)

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const r1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------------------------------------
// Text

let measureCtx = null;
let fontFamily = '';
export function fontStack() {
  if (!fontFamily) {
    try { fontFamily = getComputedStyle(document.documentElement).getPropertyValue('--font-names').trim(); } catch { fontFamily = ''; }
    fontFamily ||= 'serif';
  }
  return fontFamily;
}
/** The fonts arrived: measure afresh. */
export function resetFonts() { fontFamily = ''; }
export function textWidth(text, size, weight = 700) {
  const font = `${weight} ${size}px ${fontStack()}`;
  try {
    measureCtx ||= document.createElement('canvas').getContext('2d');
    measureCtx.font = font;
    const w = measureCtx.measureText(text).width;
    if (w > 0) return w;
  } catch { /* no canvas */ }
  return String(text).length * size * 0.58;
}

/** First name for a leaf: given name, else a kunya, else «؟». */
function leafName(p, l) {
  const given = personName(p, l);
  if (given) return given;
  if ((p.nameStatus || 'known') === 'known' && !p.hideKunya) {
    const nick = bi(p.nickname, l);
    if (nick) return nick;
  }
  return l === 'ar' ? '؟' : '?';
}

/** `text` in as few lines as fit `room` (at most 5), each way to break it tried: the one whose widest line is narrowest. */
function wrapTo(text, size, room, weight = 700) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const width = (ws) => textWidth(ws.join(' '), size, weight);
  const most = Math.min(words.length, 5);
  for (let k = 1; k <= most; k++) {
    let best = null;
    const split = (from, left, acc) => {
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

/** What a man's name goes on with that nobody takes for another man's — «محمد / الفقيه المقدم» —, and what never ends a line. */
const EPITHET = /^(ال(?!له$).+|أبو|أبي|أبا|بن|ابن|al-.+|el-.+|abu|bin|ibn)$/i;
const BINDS = /^(عبد|عبيد|أبو|أبي|أبا|أم|بن|ابن|بنت|abd|abu|umm|bin|ibn)$/i;
/** The type of the further lines of such a name, for its first. */
export const MORE = 0.9;
/** The ways to write a name one under the other, the shortest first: whole, then broken before an epithet, on two lines or three. */
function waysToWrite(text) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const cuts = words.map((_, i) => i).filter((i) => i && EPITHET.test(words[i]) && !BINDS.test(words[i - 1]));
  const lines = (...at) => at.map((a, i) => words.slice(a, at[i + 1]).join(' '));
  return [[words.join(' ')], ...cuts.map((a) => lines(0, a)), ...cuts.flatMap((a) => cuts.filter((b) => b > a).map((b) => lines(0, a, b)))];
}
/** How wide it is written so, its first line this big. */
const widthOfLines = (lines, size) => Math.max(...lines.map((x, i) => textWidth(x, i ? size * MORE : size)));

// ---------------------------------------------------------------------------------------------------------
// Sizes and shapes

/** Name-tag size by generation (gen 1 = the children of the man at the top of the trunk): the elder one is bigger. */
const TAG_GEN = [[14, 26], [13, 24], [12.5, 22], [12, 21]];
export function tagSize(d) {
  const [fs, h] = TAG_GEN[clamp((d || 1) - 1, 0, TAG_GEN.length - 1)];
  return { fs, h };
}
/** The colour of a generation (1…): a ramp of 6 hues — gold, teal, copper, periwinkle, lime, rose — cycled. */
export const genHue = (d) => ((Math.max(1, Math.floor(d) || 1) - 1) % 6) + 1;
/** The classes of a generation's tags, leaves and bands: "ht-gen-<d> ht-hue-<1…6>" (the trunk's side shoots: "ht-gen-0"). */
export const genClass = (d) => (d >= 1 ? `ht-gen-${d} ht-hue-${genHue(d)}` : 'ht-gen-0');

/** A leaf's outline: stem at (0, 0), tip at (L, 0); ovate, widest a little before the middle (tree-draw.js leafPath). */
const LEAF = [[0, 0], [0.1, 0.68], [0.58, 0.6936], [1, 0]];
export function leafOutline(L, H, steps = 12) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; const m = 1 - t;
    const b = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
    const u = L * b.reduce((s, x, j) => s + x * LEAF[j][0], 0);
    const v = H * b.reduce((s, x, j) => s + x * LEAF[j][1], 0);
    out.push([u, -v], [u, v]);
  }
  return out;
}

/** The joint of a wife and her husband (the radius of its ring); the bark left clear between a trunk name and that ring;
 *  how far a pill bites into the trunk; the air between two rows of pills, and between the pills of two men. */
export const JOINT_R = 3.3;
const NAME_AIR = 6;
const BITE = 1.5;
const ROW_GAP = 2;
const MAN_GAP = 6;
/** A marriage that ended: how far apart the two stand (in whole columns) — near, and still two —, and how round their corners are on that side. */
const PARTED = BIN;
const PARTED_R = 5;
const partedBy = (w) => (w.divorced ? PARTED : 0);
/** The end of a stem that is seen — under a wife whose marriage ended —: so much of it upright, and rounded off. */
const TIP = 7;
/** The air between two pills that stand next to each other: one whose marriage ended is nobody's half, the next pill's neither. */
const airOf = (a, b) => (a && b ? Math.max(ROW_GAP, partedBy(a), partedBy(b)) : 0);
/** The end of a big tag left free of the pills above it, where his own children's stem (so thick) leaves it. */
const ownRoom = (thick) => Math.max(14, thick + 4);

/**
 * The places of a man's wives round his shape, by the order of the marriages:
 *   'tag' — one: the other side (his half is read first); several: the first on the side read first, the second on the
 *     other, then above him, side by side;
 *     over: all of them above him, side by side (narrower); hers: a daughter and her husband — his half still read first;
 *   'seg' (the trunk: he is the column itself) — the first on the side read first, the second on the other, then row by
 *     row down from his name.
 * → [{side: 'first' | 'other' | 'T' | 'B' | 'A', row}] ('B', 'A': one wife below him, a husband above her — a capsule standing upright: placeAround)
 */
function wifeSlots(hostKind, n, { upright = false, over = false, hers = false } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (hostKind === 'seg') out.push({ side: i % 2 ? 'other' : 'first', row: Math.floor(i / 2) });
    else if (upright && n === 1) out.push({ side: hers ? 'A' : 'B', row: 0 });
    else if (over && n > 1) out.push({ side: 'T', row: 0 });
    else out.push({ side: n === 1 ? (hers ? 'first' : 'other') : i === 0 ? 'first' : i === 1 ? 'other' : 'T', row: 0 });
  }
  return out;
}

/** The sizes of a man's tag (host: {text, fs, w, h, depth}, changed here) and his wives' pills ({text}: sized here). */
function sizeAround(hostKind, host, ws) {
  if (hostKind === 'seg') {
    const { fs, h } = tagSize(1);
    for (const w of ws) { w.fs = Math.max(10, fs - 2); w.h = Math.round(h * 0.8); w.w = textWidth(w.text, w.fs) + 16; }
    return;
  }
  if (ws.length === 1) {
    // (the halves of a capsule: a little less padding on the edge where they meet)
    host.w -= 5;
    ws[0].fs = host.fs - 1.5;
    ws[0].w = textWidth(ws[0].text, ws[0].fs) + 14;
    ws[0].h = host.h;
    return;
  }
  host.fs += 1;
  host.h += 8;
  host.w = textWidth(host.text, host.fs) + 30;
  for (const w of ws) {
    w.fs = Math.max(10, host.fs - 3);
    w.h = Math.round(tagSize(host.depth).h * 0.8);
    w.w = textWidth(w.text, w.fs) + 16;
  }
}

/**
 * ONE function puts a man's wives round his tag: each pill touches it (no stalk, no gap), its corners square where they
 * meet, round outside, the ring of the marriage on the edge they share — but one whose marriage ended (divorced) stands
 * PARTED from it, with no ring. host: {w, h}; ws: [{w, h, divorced}]; slots: wifeSlots';
 * first: the side read first (1: the right); own: how thick the stem is of the children who grow from his own tag, past the
 * pills above it (a daughter's, those of no drawn mother; 0: none): room for it at the tag's end read first — room: {own: so much
 * of it, each: how wide the place is in whose middle each pill stands above him}. → {mw: his width,
 * corners: his, wives: [{dx, dy, w, corners, ring: from her own centre | null, slot}] (from his centre, y down), uw × uh: the unit's
 * box, centred at ucx, ucy from his centre, free: that room}.
 */
function placeAround(host, ws, slots, first = 1, own = 0, room = null) {
  const n = ws.length;
  const H = host.h;
  const inner = (w) => (w.divorced ? PARTED_R : 0); // (the corners on the side where the two meet, or part)
  const box = (a) => {
    let x0 = -a.mw / 2; let x1 = a.mw / 2; let y0 = -H / 2; let y1 = H / 2;
    a.wives.forEach((p, i) => { const w = ws[i]; x0 = Math.min(x0, p.dx - p.w / 2); x1 = Math.max(x1, p.dx + p.w / 2); y0 = Math.min(y0, p.dy - w.h / 2); y1 = Math.max(y1, p.dy + w.h / 2); });
    return { ...a, uw: x1 - x0, uh: y1 - y0, ucx: (x0 + x1) / 2, ucy: (y0 + y1) / 2 };
  };
  if (n === 1 && (slots[0].side === 'B' || slots[0].side === 'A')) {
    // upright: his half on top (read first in either language), hers below, one width
    const W = Math.max(host.w + 5, ws[0].w + 6);
    const r = H / 2; const e = inner(ws[0]); const gap = partedBy(ws[0]);
    const [k, top, foot] = [slots[0].side === 'B' ? 1 : -1, [r, r, e, e], [e, e, r, r]];
    return box({ mw: W, corners: k > 0 ? top : foot, wives: [{ dx: 0, dy: k * (H + gap), w: W, corners: k > 0 ? foot : top, ring: gap ? null : [0, -k * H / 2], slot: slots[0].side }], upright: true });
  }
  const rr = n === 1 ? H / 2 : Math.min(11, H / 2);
  // (the pills above him lie side by side along his edge, a little apart: his tag at least as wide as their row)
  const wide = (i) => (room ? room.each[i] : ws[i].w + airOf(ws[i], ws[i + 1]));
  const rowW = ws.reduce((s, w, i) => s + (slots[i].side === 'T' ? wide(i) : 0), 0);
  const free = room ? room.own : own && rowW > 0 ? ownRoom(own) : 0;
  const W = Math.max(host.w, rowW + free);
  let cursor = first * (rowW - free) / 2;
  const wives = ws.map((w, i) => {
    const r = w.h / 2; const e = inner(w); const gap = partedBy(w);
    if (slots[i].side !== 'T') {
      const sd = slots[i].side === 'first' ? first : -first;
      return { dx: sd * ((W + w.w) / 2 + gap), dy: 0, w: w.w, corners: sd > 0 ? [e, r, r, e] : [r, e, e, r], ring: gap ? null : [-sd * w.w / 2, 0], slot: sd > 0 ? 'R' : 'L' };
    }
    const off = cursor - first * (room ? wide(i) : w.w) / 2; // (from the side read first: the earlier marriage first)
    cursor -= first * wide(i);
    return { dx: off, dy: -(H + w.h) / 2 - gap, w: w.w, corners: [r, r, e, e], ring: gap ? null : [0, w.h / 2], slot: 'T' };
  });
  const e = n === 1 ? inner(ws[0]) : rr;
  const corners = n === 1 && wives[0].slot === 'R' ? [rr, e, e, rr] : [e, rr, rr, e];
  return box({ mw: W, corners, wives, free });
}

/** The rows of a trunk man's pills: each as tall as its tallest, a little apart → {pitch: from each to the next, band: [top, foot] from his name's line}. */
function segRows(ws, slots) {
  const rows = [];
  ws.forEach((w, i) => { rows[slots[i].row] = Math.max(rows[slots[i].row] || 0, w.h); });
  const pitch = rows.map((h, k) => h + Math.max(ROW_GAP, ...ws.map((w, i) => (slots[i].row === k ? airOf(w, ws[i + 2]) : 0))));
  const top = -(rows[0] + ROW_GAP) / 2;
  return { pitch, band: [top, top + pitch.reduce((t, x) => t + x, 0)] };
}

const FOOT = 1.04; // (a trunk of a fork at its foot, for its width: a little wider than its column)
const FADE = 34; // (the top of the base trunk fades over the feet of the fork down to this depth)
/** The half-width of a trunk where its first name is written, for its width: 'plain' trunks taper more than the columns of a fork. */
const nameHalf = (kind, W) => W * (kind === 'plain' ? 0.41 : 0.45);
/** How far the foot of a plain trunk, and then its roots, spread beyond half its width. */
const flare = (W) => Math.min(W * 0.45, 28);
const rootsReach = (W) => Math.min(W * 1.05, 58);
/** How far below its top a trunk is as wide as that: it narrows gently into the stem it grows on as (tip wide). */
const shoulder = (kind, W, tip) => clamp((nameHalf(kind, W) - tip / 2) * 2.2, 8, 60);
const NECK = 9; // (how far it runs up inside that stem)
/** How far down a trunk of this height the stem it grows on as may be seen, fading into its bark. */
const fadeEnd = (H) => Math.min(H * 0.4, 76);
/**
 * The drawn outline of a trunk: 'plain' (a tree with no fork: narrowing at its top into its stem, flared at its foot), 'base'
 * (the base of a fork: its top a collar under the fork's feet), 'fork' (a trunk of a fork: a column, its top as a plain
 * one's) and 'carrier' (a trunk of a fork that forks again: a column with a collar at its top). tip: how wide its top is.
 * → { kind, W, H, d() — the outline at its own place: axis x = 0, top y = 0 (y down) —, column(x, y, G), rising(from, x,
 * y, G, s0, s1) — a trunk of a fork whole, its feet standing in the trunk below —, half(y) — its half-width at y }.
 */
export function trunkEdge(kind, W, H, tip = W * 0.5) {
  const P = (x, y) => `${r1(x)} ${r1(y)}`;
  const nh = nameHalf(kind, W);
  const S = shoulder(kind, W, tip);
  const t = tip / 2;
  const column = (x, y, G) => {
    const c = W / 2 * 1.12;
    return kind === 'carrier' ? [
      `C${P(x - W * 0.49, y + H * 0.5)} ${P(x - c, y + H * 0.3)} ${P(x - c, y - 3)}`,
      `L${P(x + c, y - 3)}`,
      `C${P(x + c, y + H * 0.3)} ${P(x + W * 0.49, y + H * 0.5)} ${P(x + W * FOOT / 2, -G)}`,
    ] : [
      `C${P(x - W * 0.5, y + H * 0.7)} ${P(x - W * 0.47, y + H * 0.34)} ${P(x - nh, y + S)}`,
      `C${P(x - nh * 0.97, y + S * 0.55)} ${P(x - t * 1.04, y + S * 0.42)} ${P(x - t * 0.94, y)}`,
      `L${P(x - t * 0.6, y - NECK)}`,
      `L${P(x + t * 0.6, y - NECK)}`,
      `L${P(x + t * 0.94, y)}`,
      `C${P(x + t * 1.04, y + S * 0.42)} ${P(x + nh * 0.97, y + S * 0.55)} ${P(x + nh, y + S)}`,
      `C${P(x + W * 0.47, y + H * 0.34)} ${P(x + W * 0.5, y + H * 0.7)} ${P(x + W * FOOT / 2, -G)}`,
    ];
  };
  const d = () => {
    const hw = W / 2;
    const fl = flare(W);
    if (kind === 'plain') {
      return [
        `M${P(-t * 0.6, -NECK)}`,
        `L${P(-t * 0.94, 0)}`,
        `C${P(-t * 1.04, S * 0.42)} ${P(-nh * 0.97, S * 0.55)} ${P(-nh, S)}`,
        `C${P(-hw * 0.87, S + (H - S) * 0.3)} ${P(-hw * 0.92, H * 0.62)} ${P(-hw * 1.04, H * 0.84)}`,
        `C${P(-hw - fl * 0.3, H * 0.96)} ${P(-hw - fl * 0.8, H)} ${P(-hw - fl, H + 2)}`,
        `L${P(hw + fl, H + 2)}`,
        `C${P(hw + fl * 0.8, H)} ${P(hw + fl * 0.3, H * 0.96)} ${P(hw * 1.04, H * 0.84)}`,
        `C${P(hw * 0.92, H * 0.62)} ${P(hw * 0.87, S + (H - S) * 0.3)} ${P(nh, S)}`,
        `C${P(nh * 0.97, S * 0.55)} ${P(t * 1.04, S * 0.42)} ${P(t * 0.94, 0)}`,
        `L${P(t * 0.6, -NECK)}Z`,
      ].join('');
    }
    if (kind === 'base') {
      const top = hw * 1.12;
      return [
        `M${P(-top, -3)}`,
        `C${P(-top, H * 0.3)} ${P(-hw * 0.98, H * 0.5)} ${P(-hw * 1.08, H * 0.84)}`,
        `C${P(-hw * 1.14, H * 0.95)} ${P(-hw * 1.25, H)} ${P(-hw * 1.36, H + 2)}`,
        `L${P(hw * 1.36, H + 2)}`,
        `C${P(hw * 1.25, H)} ${P(hw * 1.14, H * 0.95)} ${P(hw * 1.08, H * 0.84)}`,
        `C${P(hw * 0.98, H * 0.5)} ${P(top, H * 0.3)} ${P(top, -3)}Z`,
      ].join('');
    }
    return `M${P(-W * FOOT / 2, H)}${column(0, 0, -H).join('')}Z`;
  };
  // (the half-width at every unit of height, from the outline as a polygon)
  const poly = outlinePoly(d());
  let y0 = Infinity; let y1 = -Infinity;
  for (const [, y] of poly) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const lo = Math.ceil(y0);
  const span = Array.from({ length: Math.floor(y1) - lo + 1 }, () => [Infinity, -Infinity]);
  poly.forEach((q, i) => {
    const p = poly[(i || poly.length) - 1];
    if (p[1] === q[1]) return;
    for (let y = Math.ceil(Math.min(p[1], q[1])); y <= Math.max(p[1], q[1]); y++) {
      const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]);
      const at = span[y - lo];
      if (x < at[0]) at[0] = x;
      if (x > at[1]) at[1] = x;
    }
  });
  const tab = span.map(([a, b]) => (b > a ? (b - a) / 2 : 0));
  const half = (y) => {
    const k = clamp(y - lo, 0, tab.length - 1);
    const i = Math.min(Math.floor(k), tab.length - 2);
    return tab[i] + (tab[i + 1] - tab[i]) * (k - i);
  };
  const rising = (from, x, y, G, s0, s1) => {
    // Its foot stands in the trunk below, which fades out over it: along that trunk's own edge there, to end inside it — no
    // sliver of a pale trunk beside it —, and a little over its neighbour's foot — no line of sky between the two.
    // → a side's x (s: −1 the left one, 1 the right) at the foot's end, at the lower trunk's top and just above it
    const sideOf = (v, s) => (v * s > from.half(FADE) - 0.5 ? [from.half(FADE) - 0.5, from.half(0) + 0.4, from.half(0) + 0.4].map((m) => s * m) : [v + s * 0.8, v + s * 0.8, v]);
    const [a, b] = [sideOf(s0, -1), sideOf(s1, 1)];
    return [
      `M${P(a[0], FADE)}`,
      `L${P(a[1], 0)}`,
      `L${P(a[2], -2.5)}`,
      `C${P(a[2], -G * 0.3)} ${P(x - W * FOOT / 2, -G * 0.55)} ${P(x - W * FOOT / 2, -G)}`,
      ...column(x, y, G),
      `C${P(x + W * FOOT / 2, -G * 0.55)} ${P(b[2], -G * 0.3)} ${P(b[2], -2.5)}`,
      `L${P(b[1], 0)}`,
      `L${P(b[0], FADE)}Z`,
    ].join('');
  };
  return { kind, W, H, tip, S, d, column, rising, half, y0, y1 };
}
/** An outline of absolute M / L / C / Q commands as a polygon (each curve in 24 steps). */
function outlinePoly(d) {
  const out = [];
  let cur = [0, 0];
  for (const [, cmd, args] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
    const n = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    const pts = [];
    for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
    if (cmd === 'M' || cmd === 'L') { for (const p of pts) { out.push(p); cur = p; } continue; }
    const deg = cmd === 'C' ? 3 : 2;
    for (let i = 0; i + deg <= pts.length; i += deg) {
      const c = [cur, ...pts.slice(i, i + deg)];
      for (let k = 1; k <= 24; k++) {
        const t = k / 24; const m = 1 - t;
        out.push(deg === 3
          ? [0, 1].map((a) => m * m * m * c[0][a] + 3 * m * m * t * c[1][a] + 3 * m * t * t * c[2][a] + t * t * t * c[3][a])
          : [0, 1].map((a) => m * m * c[0][a] + 2 * m * t * c[1][a] + t * t * c[2][a]));
      }
      cur = c[deg];
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Wood: a piece is its centre line — points [x, y (down), width] — and the outline round it

/** A smooth curve through nodes [x, y, w] (Catmull–Rom), sampled about every STEP units. */
const STEP = 6;
function through(nodes) {
  const at = (i) => nodes[clamp(i, 0, nodes.length - 1)];
  const out = [nodes[0].slice()];
  for (let i = 0; i < nodes.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // (centripetal enough for our spacings: tangents no longer than the segment they serve)
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
    const k = clamp(Math.ceil(len / STEP), 1, 12);
    const tan = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l * len, (b[1] - a[1]) / l * len]; };
    const m1 = tan(p0, p2); const m2 = tan(p1, p3);
    for (let j = 1; j <= k; j++) {
      const t = j / k; const t2 = t * t; const t3 = t2 * t;
      const [a, b, c, d] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2];
      out.push([a * p1[0] + b * m1[0] + c * p2[0] + d * m2[0], a * p1[1] + b * m1[1] + c * p2[1] + d * m2[1], p1[2] + (p2[2] - p1[2]) * t]);
    }
  }
  return out;
}
/** A cubic Bézier sampled, its width from w0 to w1. */
function bezier([p0, p1, p2, p3], w0, w1, k = 10) {
  const out = [];
  for (let i = 0; i <= k; i++) {
    const t = i / k; const m = 1 - t;
    const b = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
    out.push([0, 1].map((a) => b[0] * p0[a] + b[1] * p1[a] + b[2] * p2[a] + b[3] * p3[a]).concat(w0 + (w1 - w0) * t));
  }
  return out;
}
/** A limb's line: up as its stem runs, then over to the end of the tag it carries (y up; s: the side it goes to). */
const limbLine = (x0, y0, x1, y1, s) => { const dx = Math.abs(x1 - x0); const dy = Math.max(6, y1 - y0); return [[x0, y0], [x0, y0 + dy * 0.62], [x1 - s * dx * 0.45, y1 - dy * 0.12], [x1, y1]]; };
/** How a stem leans over from where it starts to its axis (y up): `out` of a pill on the trunk — outwards at once, curving up — or up out of a tag first; it always ends straight up. */
const leanLine = (x0, y0, x1, y1, out) => { const [dx, dy] = [x1 - x0, y1 - y0]; return out ? [[x0, y0], [x0 + dx * 0.4, y0 + dy * 0.42], [x1, y0 + dy * 0.5], [x1, y1]] : [[x0, y0], [x0, y0 + dy * 0.42], [x1, y0 + dy * 0.58], [x1, y1]]; };
/** … how high it must rise on the way, w thick and leaning so far: never bent sharper than its thickness lets it. */
const leanRise = (lean, w) => Math.max(lean * 0.9, 1.9 * Math.sqrt(w * lean));
/** How far a stem, w thick, may stand aside from where it stood so much lower: no jog in it, and a thick one sways slowly. */
const jogOf = (dy, w) => Math.min(dy * 0.25, dy ** 2 / (5 * w));
/** How the top of a stem leans over to the child who stands on it: up, over, and up into them. */
const topLine = (x0, y0, x1, y1) => [[x0, y0], [x0, y0 + (y1 - y0) * 0.3], [x1, y0 + (y1 - y0) * 0.7], [x1, y1]];
/** … how high it has come (0 … 1) where it has crossed so much of the way over (0 … 1). */
const TOP_RISE = (() => {
  const pts = bezier(topLine(0, 0, 1, 1), 0, 0, 40);
  return Array.from({ length: 21 }, (_, i) => { const x = i / 20; const k = Math.max(1, pts.findIndex((p) => p[0] >= x - 1e-9)); const [a, b] = [pts[k - 1], pts[k]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1); });
})();
const topRise = (x) => { const k = clamp(x, 0, 1) * 20; const i = Math.min(19, Math.floor(k)); return TOP_RISE[i] + (TOP_RISE[i + 1] - TOP_RISE[i]) * (k - i); };
/** What a piece of wood sweeps over, as boxes [x0, x1, y0, y1] — half: half as thick as it is, and the air it needs. */
const swept = (pts, half, put) => {
  for (let i = 1; i < pts.length; i++) {
    const [[xa, ya], [xb, yb]] = [pts[i - 1], pts[i]];
    const l = Math.hypot(xb - xa, yb - ya) || 1; const [ex, ey] = [half * Math.abs(yb - ya) / l, half * Math.abs(xb - xa) / l];
    put(Math.min(xa, xb) - ex, Math.max(xa, xb) + ex, Math.min(ya, yb) - ey, Math.max(ya, yb) + ey);
  }
};
/**
 * The outline of a piece of wood round its centre line — or of a strip of it: strip(u) → [a, b] of its half-width (−1 … 1,
 * 1 on the side the unit normal u points to: the left of the way it runs), running out to nothing at both its ends.
 */
export function ribbon(pts, strip = null) {
  const L = []; const R = [];
  const last = pts.length - 1;
  pts.forEach((p, i) => {
    const q = pts[Math.max(0, i - 1)]; const s = pts[Math.min(pts.length - 1, i + 1)];
    const dx = s[0] - q[0]; const dy = s[1] - q[1]; const n = Math.hypot(dx, dy) || 1;
    const h = p[2] / 2;
    let [a, b] = [-1, 1];
    if (strip) {
      const [from, to] = strip([dy / n, -dx / n]);
      const k = Math.min(1, i / last * 5, (last - i) / last * 5); const mid = (from + to) / 2;
      [a, b] = [mid + (from - mid) * k, mid + (to - mid) * k];
    }
    L.push(`${r1(p[0] + dy / n * h * a)} ${r1(p[1] - dx / n * h * a)}`);
    R.push(`${r1(p[0] + dy / n * h * b)} ${r1(p[1] - dx / n * h * b)}`);
  });
  return `M${L.join('L')}L${R.reverse().join('L')}Z`;
}

// ---------------------------------------------------------------------------------------------------------
// The families of a crown

/** A man's children by their mother, a daughter's by which of her husbands is their father (fuseUnit put them in the order of the marriages): [{mother: that pill | null, kids}]. */
export function motherGroups(it) {
  const out = [];
  for (const c of it.children || []) {
    const m = c.mother && (it.wives || []).includes(c.mother) ? c.mother : null;
    const last = out.find((g) => g.mother === m);
    if (last) last.kids.push(c); else out.push({ mother: m, kids: [c] });
  }
  return out;
}

const FAR = 1e9;
/** Frames come in these widths only (columns): a family laid out for one serves every wider one up to the next. */
const WIDTHS = (() => { const a = []; for (let w = 14; w < 1600; w = Math.max(w + 2, Math.round(w * (w < 60 ? 1.09 : 1.16)))) a.push(w); return a; })();
const widthOf = (n) => { let best = 0; for (const w of WIDTHS) { if (w > n) break; best = w; } return best; };
/** A row of n columns, each at v (a plain list of doubles: copying one costs next to nothing, a typed array much). */
const row = (() => {
  const made = new Map();
  return (n, v) => {
    if (!made.has(v)) made.set(v, []);
    const by = made.get(v);
    if (!by[n]) { by[n] = []; for (let i = 0; i < n; i++) by[n].push(0.5); by[n].fill(v); }
    return by[n].slice();
  };
})();
/** Half the columns a stem t thick takes. */
const zone = (t) => Math.max(1, Math.ceil(t / 2 / BIN));
const isLeaf = (c) => c.kind === 'leaf';

/**
 * The grower: lays out families as branches, each in a frame of columns (y up, from its own centre or foot).
 * thick(weight): how thick the wood that carries so many people is.
 */
function grower({ first, thick: thickAt, spread = false }) {
  // (what is worked out once is kept: by whom it is for, then by a number or a word)
  const memo = new Map();
  const keep = (o, key, make) => {
    let m = memo.get(o);
    if (!m) memo.set(o, (m = new Map()));
    let v = m.get(key);
    if (v === undefined) m.set(key, (v = make()));
    return v;
  };
  const [UNIT, PRINT, SEATS] = [0, 6000, 7000];
  const ENTRY = { L: 0, R: 1, B: 2 };
  const weight = (c) => c.weight || 1;
  const widths = [];
  const thick = (w) => (widths[w] ??= thickAt(w));
  /** How thick a stem is with so many people still above. */
  const thickOf = (def, rest) => (def.thick ? def.thick(rest) : thick(rest));

  /** The footprint of a leaf on a stem's side: column b is b × BIN off the stem's edge; y from where its twig leaves. */
  const leafPrint = (it, f) => keep(it, PRINT + f, () => {
    const phi = PHIS[f];
    const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
    const o = leafOutline(it.L, it.H, 16).map(([u, v]) => [TWIG[0] + u * cos - v * sin, TWIG[1] + u * sin + v * cos]);
    const far = Math.max(...o.map((p) => p[0]));
    const n = Math.ceil((far + 1) / BIN);
    const lo = row(n, FAR); const hi = row(n, -FAR);
    const dot = (x, y) => { const b = Math.floor(x / BIN); if (b >= 0 && b < n) { if (y < lo[b]) lo[b] = y; if (y > hi[b]) hi[b] = y; } };
    const line = (p, q) => { const k = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]))); for (let i = 0; i <= k; i++) dot(p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k); };
    for (let i = 2; i < o.length; i++) line(o[i - 2], o[i]);
    line([0, -1], [TWIG[0], TWIG[1] - 2]); line([0, 3], [TWIG[0], TWIG[1] + 2]);
    // (its tip, and a little air beyond it)
    const tip = [TWIG[0] + it.L * cos, TWIG[1] + it.L * sin];
    line(tip, [tip[0] + 1, tip[1]]);
    // (its pip: the dot of its generation on its stem)
    line([TWIG[0] - 2.5, TWIG[1] - 2.8], [TWIG[0] + 2.5, TWIG[1] - 2.8]); line([TWIG[0] - 2.5, TWIG[1] + 2.8], [TWIG[0] + 2.5, TWIG[1] + 2.8]);
    return { n, lo, hi, top: Math.max(...hi) };
  });

  /**
   * Put child c on side s (1: right) of a stem whose axis is at column ab of a frame n wide, z columns from it to each
   * edge: as low as what stands there (sky) lets it, from `last` up. → the act, not yet laid down (see lay), or null.
   */
  const place = (c, s, ab, n, z, sky, last, f, below = null) => {
    const room = s > 0 ? n - ab - z : ab - z;
    if (isLeaf(c)) {
      const q = leafPrint(c, f);
      if (q.n > room) return null;
      let a = last;
      const { lo } = q;
      for (let b = 0, i = s > 0 ? ab + z : ab - z - 1; b < q.n; b++, i += s) if (lo[b] < FAR) { const v = sky[i] + LEAF_GAP - lo[b]; if (v > a) a = v; }
      // (beside the trunk's own top, wider than the stem it grows on as: off its bark)
      if (below && a < 0) { const zb = below(a); if (zb > z) return place(c, s, ab, n, zb, sky, a, f); }
      return { c, s, a, z, q, B: null, off: 0, f };
    }
    const B = unit(c, room, s > 0 ? 'L' : 'R');
    if (!B) return null;
    const off = s > 0 ? ab + z : ab - z - B.n;
    let a = last;
    const { lo, rise } = B;
    for (let b = 0; b < B.n; b++) if (lo[b] < FAR) { const v = sky[off + b] + GAP - lo[b] - rise; if (v > a) a = v; }
    if (below) {
      // (his tag beside the trunk: off its bark, too)
      const x = z * BIN + (s > 0 ? B.cx : B.n * BIN - B.cx) - B.uw / 2 - 2;
      for (let y = a + rise - B.uh / 2; y < 0 && below(y) * BIN > x; y += 2) a += 2;
    }
    return { c, s, a, z, q: null, B, off, f };
  };
  /**
   * Lay an act down: sky (what stands highest in each column) and low (what stands lowest); end: the last of its stem, which
   * bends into them; air: how much clearer whoever comes over a family stays of it. → its highest point.
   */
  const lay = (act, ab, sky, low = null, end = false, air = FAM_AIR) => {
    const { s, a, z, q, B, off } = act;
    if (q) {
      const { lo, hi } = q;
      for (let b = 0, i = s > 0 ? ab + z : ab - z - 1; b < q.n; b++, i += s) if (lo[b] < FAR) { if (a + hi[b] > sky[i]) sky[i] = a + hi[b]; if (low && a + lo[b] < low[i]) low[i] = a + lo[b]; }
      return a + q.top;
    }
    const y = a + B.rise;
    const { lo, hi } = B;
    for (let b = 0, i = off; b < B.n; b++, i++) {
      if (lo[b] >= FAR) continue;
      const v = y + hi[b] + air;
      if (v > sky[i]) sky[i] = v;
      if (low && y + lo[b] < low[i]) low[i] = y + lo[b];
    }
    // (his limb, from the stem to his frame)
    if (s) for (let k = 0, i = s > 0 ? ab : ab - 1; k < z; k++, i += s) { if (y + B.limb > sky[i]) sky[i] = y + B.limb; if (low && y + B.dip < low[i]) low[i] = y + B.dip; }
    // (… and its half beyond the axis, where it is the stem itself that bends)
    if (s && end) for (let k = 0, i = s > 0 ? ab - 1 : ab; k < B.back.length; k++, i -= s) { if (y + B.back[k] > sky[i]) sky[i] = y + B.back[k]; if (low && y + B.dip < low[i]) low[i] = y + B.dip; }
    return y + B.h;
  };
  /** The places a child may have on the top of a stem: a unit in the whole frame, or in a part of it on either side. → [{B, off}] */
  const seats = (c, n) => keep(c, SEATS + n, () => {
    const out = [];
    for (const k of [1, 0.82, 0.66, 0.5]) {
      const w = widthOf(Math.round(n * k));
      if (!w || (k < 1 && out.some((v) => v.B.n === w))) continue;
      const B = unit(c, w, 'B');
      if (!B) break;
      out.push({ B, off: 0 });
      if (n - w > 1) out.push({ B, off: n - w });
    }
    return out;
  });
  /**
   * How high a child in such a place stands over what grows round the stem — left: of the columns before its axis, right:
   * from it on —, his tag clear of it, and the stem, w thick, leaning over to him from `from` up (topLine), too.
   * → {y: his centre, cost, lean, from, tx: where the stem meets him}.
   */
  const onTop = ({ B, off }, ab, left, right, from, y0, w) => {
    const ax = ab * BIN; const ux = off * BIN + B.cx;
    const r = B.uw ? Math.max(0, B.arr.mw / 2 - 5 - w / 2) : 0;
    const mid = B.uw ? ux - B.arr.ucx : ux;
    const tx = clamp(ax, mid - r, mid + r); // (where the stem meets the man himself: not a wife's pill beside him)
    const lean = Math.abs(tx - ax);
    const into = B.it.trunkPill && B.it.divorced ? -PARTED - TIP : B.uh ? INTO : 0; // (how far inside their shape it leans: short of a wife's whose marriage ended)
    let y = Math.max(from + 5, y0 + 8) + B.uh / 2 + Math.max(0, -into);
    const { lo } = B;
    for (let b = 0, i = off; b < B.n; b++, i++) if (lo[b] < FAR) { const v = (i < ab ? left[i] : right[i - ab]) + GAP - lo[b]; if (v > y) y = v; }
    if (lean < 3) return { y, cost: 0, lean, from, tx };
    // (each column it sweeps over: d, how far its near edge is from the axis; the stem comes there once its middle is w / 2 nearer)
    const s = Math.sign(tx - ax);
    for (let i = ab - (s < 0 ? 1 : 0); ; i += s) {
      const d = s > 0 ? (i - ab) * BIN : (ab - 1 - i) * BIN;
      const sky = i < ab ? left[i] : right[i - ab];
      if (sky === undefined || d > lean + w / 2 + 2) break;
      const t = (d - w / 2 - 2) / lean; const need = sky + 3.5;
      if (t < 0.25) from = Math.max(from, need); else y = Math.max(y, from + (need - from) / topRise(t) - into + B.uh / 2);
    }
    let rise = Math.max(lean * 1.7, leanRise(lean, w));
    for (const [i, p] of B.uw ? B.arr.wives.entries() : []) {
      const d = Math.abs(p.dx) - p.w / 2 - Math.abs(tx - mid) - w / 2 - 1; // (how far from there the stem's edge is from the pill's end when it stands under the tag)
      if (p.slot !== (s > 0 ? 'L' : 'R') || lean <= d) continue;
      rise = Math.max(rise, (INTO + w / 2 + 1.5 - (B.uh - B.it.wives[i].h) / 2) / Math.max(0.04, 1 - topRise(1 - d / lean)));
    }
    y = Math.max(y, from + rise - into + B.uh / 2);
    return { y, cost: lean * 0.4 + Math.max(0, lean - 30) * 0.8, lean, from, tx };
  };
  /** The empty sky an act shuts in under it, over what grows there already (not over the bare ground: floor). */
  const shut = ({ s, a, z, q, B, off }, ab, sky, floor) => {
    let v = 0;
    const [lo, n, y, air] = q ? [q.lo, q.n, a, LEAF_GAP] : [B.lo, B.n, a + B.rise, GAP];
    for (let b = 0, i = q ? (s > 0 ? ab + z : ab - z - 1) : off, d = q ? s : 1; b < n; b++, i += d) if (lo[b] < FAR && sky[i] > floor) { const g = y + lo[b] - sky[i] - air; if (g > 0) v += g; }
    return v;
  };
  /** Where the next may leave the stem after an act (a pill of the trunk: above it). */
  const next = (act) => act.a + (act.c.trunkPill ? act.B.uh / 2 + 2 : 3);
  /** Where a child may leave a stem at the lowest. */
  const lowest = (def, c) => (!isLeaf(c) ? def.y0 + (def.root ? 0 : thick(weight(c)) * 0.5) : def.low ?? def.y0);

  // One side of a stem, w columns from its axis to the frame's edge, taking children from the lowest up — each as if the
  // whole rest of the family still climbed above it: {sky, h, cost, last, rest, gap}, and `on`: the same with one child more.
  const side = (def, s, w, f) => ({ def, s, w, f, sky: def.ground ? (s > 0 ? def.ground.slice(def.ground.length - w) : def.ground.slice(0, w)) : row(w, def.floor), h: def.floor, cost: 0, last: -FAR, rest: def.weight, gap: 0, on: null });
  const more = (q, c) => {
    if (q.on?.has(c)) return q.on.get(c);
    const { def, s, w, f } = q;
    const ab = s > 0 ? 0 : w;
    const act = place(c, s, ab, w, zone(thickOf(def, q.rest)), q.sky, Math.max(q.last, lowest(def, c)), f, def.below);
    let out = null;
    if (act) {
      const gap = q.gap + shut(act, ab, q.sky, def.floor);
      const sky = q.sky.slice();
      const top = lay(act, ab, sky);
      out = { def, s, w, f, sky, h: Math.max(q.h, top), cost: q.cost + (act.B ? act.B.cost : 0), last: next(act), rest: q.rest - weight(c), gap, on: null };
    }
    (q.on ||= new Map()).set(c, out);
    return out;
  };
  /** Its beginning, kept. */
  const bare = (def, s, w, f) => { const k = (w * 3 + f) * 2 + (s > 0 ? 1 : 0); return ((def.starts ||= [])[k] ??= side(def, s, w, f)); };
  /** A side's children stacked, from the lowest up: [with none, with the first, with the first two … as far as they fit]. */
  const stack = (def, s, w, f) => {
    const k = (w * 3 + f) * 2 + (s > 0 ? 1 : 0);
    let out = (def.stacks ||= [])[k];
    if (!out) {
      out = def.stacks[k] = [bare(def, s, w, f)];
      for (const c of s === first ? def.kids : def.back) { const q = more(out[out.length - 1], c); if (!q) break; out.push(q); }
    }
    return out;
  };
  /** … any list of them. */
  const stackOf = (def, s, w, f, seq) => { let q = bare(def, s, w, f); for (const c of seq) { q = more(q, c); if (!q) return null; } return q; };

  /** How many columns the longest leaf of a stem takes at slant f. */
  const longest = (def, f) => ((def.longest ||= [])[f] ??= Math.max(0, ...[...def.kids, ...def.back].filter(isLeaf).map((c) => leafPrint(c, f).n)));

  /** What it costs that a stem has its children on one side only — na, nb: how many each side has; fa, fb: how many of them families —, or its families: a comb, not a branch. */
  const comb = (def, na, nb, fa, fb) => {
    if (def.sides) return 0;
    if ((!na || !nb) && na + nb > 1) return COMB[fa + fb ? 1 : 0];
    return fa + fb > 1 && !(fa && fb) ? COMB[1] * 0.6 : 0;
  };
  const families = (list) => list.reduce((t, c) => t + (isLeaf(c) ? 0 : 1), 0);

  /**
   * A stem and all it carries in a frame n columns wide. def: {kids — round it, from the side read first —, back: the same
   * from the other side, weight, y0 — where the first may leave —, floor — nothing below it —, sides? — the two sides given
   * (a trunk's wives), top? — what stands on its top then —, root? — the trunk's own stem —, ground? — what stands in its
   * frame already, by column: it climbs through and spreads over that —, axes? — the only columns for its axis}.
   * pen(ax): what its axis at ax costs besides, how much its first child is lifted by the lean of it, and where it leans
   * from ({cost, lift, from: [x, y], out: see leanLine}, or null: not there).
   * limit: of no use when its height and COUNT of its cost are not below that.
   * Every axis, split of the children between the sides (with or without one on top) and slant of the leaves is weighed by the
   * two sides' stacks; the best few are then worked out in full, the stem thinning at every child.
   */
  const solve = (def, n, pen, limit = Infinity) => {
    // (the best few candidates so far, the best first; nothing worse than the last of them is worked out any further)
    const cands = [];
    let worst = Infinity;
    const keepBest = (c) => {
      let i = cands.length;
      while (i && cands[i - 1].score > c.score) i--;
      cands.splice(i, 0, c);
      if (cands.length > EXACT) cands.length = EXACT;
      if (cands.length === EXACT) worst = cands[EXACT - 1].score;
    };
    const splits = def.splits ||= splitsOf(def);
    // (the trunk's own stem: how high the crown's dome must be over what stands in each column — a side's, someone's on top)
    const dome = def.dome?.(n);
    const high = (q, from) => {
      if (!dome) return q.h;
      if (q.n !== n) { q.n = n; q.high = def.floor; for (let i = 0; i < q.w; i++) if (q.sky[i] > def.floor) q.high = Math.max(q.high, q.sky[i] + dome[from + i]); }
      return q.high;
    };
    const topOf = (v) => (dome ? v.high ??= v.B.hi.reduce((m, y, b) => (v.B.lo[b] < FAR ? Math.max(m, y + dome[v.off + b]) : m), v.B.h) : v.B.h);
    // (its axis: from the middle of the frame outwards)
    const step = Math.max(1, Math.round(n / (def.root ? 44 : 22)));
    const edge = Math.max(2, Math.ceil((thickOf(def, def.weight) / 2 + 1) / BIN)); // (its foot stands inside the frame)
    for (let i = 0; def.axes ? i < def.axes.length : i * step <= n; i++) {
      const ab = def.axes ? def.axes[i] : (n >> 1) + (i % 2 ? 1 : -1) * ((i + 1) >> 1) * step;
      const p = ab >= edge && ab <= n - edge && pen(ab * BIN);
      if (!p) continue;
      const wA = first > 0 ? n - ab : ab;
      const wB = n - wA;
      // (its leaves as flat as they fit: steeper ones only where a leaf finds no room)
      for (let f = 0, steeper = true; f < PHIS.length && steeper; f++) {
        const base = PHI_COST[f] + p.cost;
        if (base + def.floor >= worst) break;
        const A = def.sides ? null : stack(def, first, wA, f);
        const B = def.sides ? null : stack(def, -first, wB, f);
        steeper = longest(def, f) > Math.min(wA, wB) - zone(thickOf(def, def.weight));
        for (const x of splits) {
          const qa = x.a >= 0 ? A[x.a] : stackOf(def, first, wA, f, x.A);
          const qb = qa && (x.b >= 0 ? B[x.b] : stackOf(def, -first, wB, f, x.B));
          if (!qa || !qb) continue;
          const h = Math.max(high(qa, first > 0 ? ab : 0), high(qb, first > 0 ? 0 : ab));
          const cost = base + qa.cost + qb.cost + Math.abs(qa.h - qb.h) * 0.1 + (qa.gap + qb.gap) / n * VOID + x.comb;
          if (h + cost >= worst || h + cost * COUNT >= limit) continue;
          if (!x.top) { keepBest({ ab, f, split: x, seat: null, score: h + cost }); continue; }
          const [left, right] = first > 0 ? [qb.sky, qa.sky] : [qa.sky, qb.sky];
          const from = Math.max(def.y0, qa.last, qb.last, def.root ? 8 : -FAR);
          for (const v of seats(x.top, n)) {
            if (Math.max(h, Math.max(from + 5, def.y0 + 8) + v.B.uh / 2 + topOf(v)) + cost + v.B.cost >= worst) continue;
            const at = onTop(v, ab, left, right, from, def.y0, thickOf(def, weight(x.top)));
            const score = Math.max(h, at.y + topOf(v)) + cost + v.B.cost + at.cost;
            if (score >= worst || h + (score - h) * COUNT >= limit) continue;
            let gap = 0;
            const { lo } = v.B;
            for (let b = 0, i = v.off; b < v.B.n; b++, i++) if (lo[b] < FAR) { const k = i < ab ? left[i] : right[i - ab]; if (k > def.floor) gap += Math.max(0, at.y + lo[b] - k - GAP); }
            if (score + gap / n * VOID < worst) keepBest({ ab, f, split: x, seat: v, score: score + gap / n * VOID });
          }
        }
      }
    }
    let best = null;
    for (const c of cands) {
      const e = exact(def, n, c, pen(c.ab * BIN));
      if (e && (!best || e.h + e.cost < best.h + best.cost)) best = e;
    }
    return best;
  };
  /**
   * How the children of a stem may be shared between its sides: [{A — on the side read first —, B — on the other —, top —
   * the one on top of both, or null —, a, b: how many of def.kids and def.back they are, the first of them (−1: another list),
   * comb: what that costs}].
   */
  const splitsOf = (def) => {
    const { kids, back } = def;
    const N = kids.length;
    const out = [];
    const heavy = (list) => list.reduce((t, c) => t + weight(c), 0);
    const put = (A, B, top, a = -1, b = -1) => out.push({ A, B, top, a, b, comb: comb(def, A.length, B.length, families(A), families(B)), odd: Math.abs(heavy(A) - heavy(B)) });
    if (def.sides) { put(kids, back, def.top || null); return out; }
    // (of the sons of the man at the top of the trunk whose lines go on, the first ALWAYS stands on the side read first, the
    // last on the other — of two: on top, in the middle —: whatever is shown, a branch keeps its side; so, too, when their
    // mother is drawn and all his children grow from her)
    const heads = def.root || def.heads;
    const lines = heads && !def.easy ? kids.filter((c) => c.line) : [];
    const add = (A, B, top, a, b) => {
      if (lines.length > 1 && !(A.includes(lines[0]) && (lines.length > 2 ? B.includes(lines[lines.length - 1]) : top === lines[1]))) return;
      put(A, B, top, a, b);
    };
    for (let k = 0; k <= N; k++) add(kids.slice(0, k), back.slice(0, N - k), null, k, N - k);
    for (let i = 0; i < N; i++) if (!isLeaf(kids[i])) add(kids.slice(0, i), back.slice(0, N - 1 - i), kids[i], i, N - 1 - i);
    // (the trunk's own stem: his other children may stand low beside the trunk's top, under the limbs of those)
    const fams = lines.length ? lines : kids.filter((c) => !isLeaf(c));
    const leaves = heads && fams.length ? kids.filter((c) => !fams.includes(c)) : [];
    if (leaves.length) {
      const cuts = leaves.length <= 5 ? leaves.map((_, i) => i).concat(leaves.length) : [0, leaves.length >> 1, (leaves.length + 1) >> 1, leaves.length];
      for (let i = 1; i <= fams.length; i++) {
        for (const c of new Set(cuts)) {
          const [la, lb] = [leaves.slice(0, c), leaves.slice(c).reverse()];
          const A = [...la, ...fams.slice(0, i)];
          if (i < fams.length || fams.length === 1) add(A, [...lb, ...fams.slice(i).reverse()], null);
          if (i < fams.length) add(A, [...lb, ...fams.slice(i + 1).reverse()], fams[i]);
        }
      }
    }
    return out.sort((p, q) => p.odd - q.odd); // (the evenest first: the sooner a good one, the fewer worked out)
  };

  /** A candidate in full: both sides together from the bottom up, the stem as thick as what is still above. */
  const exact = (def, n, { ab, f, split, seat }, p) => {
    const { top } = split;
    let sky = def.ground ? def.ground.slice() : row(n, def.floor);
    let over = null; // (its stem's way over to who stands on its top)
    const lo = row(n, FAR);
    const seqs = { [first]: split.A, [-first]: split.B };
    const at = { 1: 0, [-1]: 0 };
    const last = { 1: -FAR, [-1]: -FAR };
    const acts = [];
    let rest = def.weight;
    let h = def.floor;
    let cost = PHI_COST[f] + p.cost;
    let gap = 0;
    // (it leans over from where it starts to its axis: nobody stands in its way)
    let run = p.lift > 1 ? bezier(leanLine(p.from[0], p.from[1], ab * BIN, def.y0 + p.lift - 2, p.out), 0, 0, 12) : null;
    /** Does a line so thick run over what stands in the frame already? */
    const runsOver = (line, t) => {
      let bad = false;
      if (def.ground) swept(line, t / 2 + 2, (x0, x1, y0) => { for (let b = Math.max(0, Math.floor(x0 / BIN)); b < Math.min(n, Math.ceil(x1 / BIN)); b++) if (def.ground[b] > def.floor && y0 < def.ground[b] + 1) bad = true; });
      return bad;
    };
    if (run && runsOver(run, thickOf(def, rest))) return null;
    if (run) swept(run, thickOf(def, rest) / 2 + 2, (x0, x1, y0, y1) => { for (let b = Math.max(0, Math.floor(x0 / BIN)); b < Math.min(n, Math.ceil(x1 / BIN)); b++) if (y1 - GAP > sky[b]) sky[b] = y1 - GAP; });
    while (at[1] < seqs[1].length || at[-1] < seqs[-1].length) {
      const t = thickOf(def, rest);
      const z = zone(t);
      let act = null;
      for (const s of [first, -first]) {
        if (at[s] >= seqs[s].length) continue;
        const c = seqs[s][at[s]];
        // (never lower than the one before, on whichever side: a stem grown thinner would fit where it is still thick)
        const a = place(c, s, ab, n, z, sky, Math.max(last[s], lowest(def, c) + p.lift, acts.length ? acts[acts.length - 1].a : -FAR), f, def.below);
        if (!a) return null;
        if (!act || a.a < act.a - 0.01) act = a;
      }
      act.t = t;
      gap += shut(act, ab, sky, def.floor);
      at[act.s]++;
      act.end = !top && at[1] === seqs[1].length && at[-1] === seqs[-1].length;
      h = Math.max(h, lay(act, ab, sky, lo, act.end));
      last[act.s] = next(act);
      if (act.B) cost += act.B.cost;
      rest -= weight(act.c);
      acts.push(act);
    }
    if (top) {
      const { B, off } = seat;
      const from = Math.max(last[1], last[-1], def.y0 + p.lift, def.root ? 8 : -FAR);
      const t = thickOf(def, rest);
      const on = onTop(seat, ab, sky, sky.slice(ab), from, def.y0, t);
      const act = { c: top, s: 0, a: on.y - B.uh / 2, z: 0, q: null, B: { ...B, rise: B.uh / 2 }, off, t, from: on.from, tx: on.tx };
      gap += shut(act, ab, sky, def.floor);
      h = Math.max(h, lay(act, ab, sky, lo));
      if (on.lean >= 3) over = bezier(topLine(ab * BIN, on.from, on.tx, act.a), 0, 0, 10);
      acts.push(act);
      cost += B.cost + on.cost;
    }
    cost += gap / n * VOID + split.comb;
    // (what really stands highest in each column: without that air — and the stem leaning over to who stands on its top)
    sky = def.ground ? def.ground.slice() : row(n, def.floor);
    for (const act of acts) lay(act, ab, sky, null, act.end, 0);
    if (over) swept(over, acts[acts.length - 1].t / 2 + 2, (x0, x1, y0, y1) => { for (let b = Math.max(0, Math.floor(x0 / BIN)); b < Math.min(n, Math.ceil(x1 / BIN)); b++) { if (y1 > sky[b]) sky[b] = y1; if (y0 < lo[b]) lo[b] = y0; } });
    if (def.dome) { const dome = def.dome(n); h = def.floor; for (let b = 0; b < n; b++) if (lo[b] < FAR) h = Math.max(h, sky[b] + dome[b]); }
    // (a lone child: from where the stem starts to them in one curve — `part` of it the stem, the rest their limb)
    let part = 0; let whole = false; // (whole: that curve is all of the stem)
    const [one] = acts;
    if (run && acts.length === 1 && one.B) {
      const { B, s, a, off } = one;
      const far = [off * BIN + B.cx - s * (B.uw / 2 - 5), a + B.rise + B.enter];
      const line = !s ? bezier(leanLine(p.from[0], p.from[1], one.tx, a, p.out), 0, 0, 16) : (far[0] - p.from[0]) * s > 12 ? bezier(limbLine(p.from[0], p.from[1], far[0], far[1], s), 0, 0, 18) : null;
      if (line && !runsOver(line, thickOf(def, def.weight))) { run = line; whole = true; if (s) part = 5; }
    }
    return { n, ab, ax: ab * BIN, f, acts, sky, lo, h, cost, w0: thickOf(def, def.weight), def, run, part, whole };
  };

  const stemOf = (owner, kids, extra = {}) => keep(owner, `d${kids[0]?.p?.id}:${extra.floor}`, () => ({
    kids, back: kids.slice().reverse(), weight: kids.reduce((t, c) => t + weight(c), 0) || 1, ...extra,
  }));

  /** Where the families out of one tag start: the first child, and the floor below them all, over a unit so high above its centre. */
  const several = (it, g, top) => stemOf(g.mother || it, g.kids, { y0: top + 8, floor: top + 3 });
  /** A stem where it would stand best in n columns, wherever it starts. */
  const freely = (def, n) => { def.free ||= new Map(); if (!def.free.has(n)) def.free.set(n, solve(def, n, () => ({ cost: 0, lift: 0 }))); return def.free.get(n); };
  /**
   * A unit as wide as the families out of it need, each with columns of its own: whatever they are, there is room for them all —
   * the two halves of a capsule so wide, or the pills of several so far apart on the tag. spots: by the mother (null: his own
   * children), [how many columns from the left, how many]; row: how wide they are all together. turned: the partner on the
   * side that is read last (unit).
   */
  const apart = (it, groups, turned = false) => keep(it, turned ? 'turned' : 'apart', () => {
    const ws = it.wives; const two = ws.length === 1; const hers = (it.cat === 'daughter') !== turned;
    const top = (it.h + (two ? 0 : Math.max(...ws.map((w) => w.h)))) / 2;
    const cols = (m, w) => { const g = groups.find((q) => q.mother === m); return Math.max(g ? WIDTHS.find((n) => freely(several(it, g, top), n)) + 1 : 0, Math.ceil(w / BIN)); };
    const own = cols(null, two ? it.w : 0);
    const each = ws.map((w) => cols(w, w.w + Math.max(ROW_GAP, two ? 0 : 2 * partedBy(w))));
    const arr = two ? placeAround({ ...it, w: own * BIN }, [{ ...ws[0], w: each[0] * BIN }], wifeSlots('tag', 1, { hers }), first)
      : placeAround(it, ws, wifeSlots('tag', ws.length, { over: true }), first, 0, { own: own * BIN, each: each.map((n) => n * BIN) });
    const spots = new Map(); let at = 0;
    const gap = two ? partedBy(ws[0]) / BIN : 0;
    const list = ws.map((w, i) => [w, each[i]]);
    if (two && hers) list.push([null, own]); else list.unshift([null, own]); // (from the side read first)
    for (const [m, n] of first > 0 ? list.reverse() : list) { spots.set(m, [at, n]); at += n + gap; }
    return { ...arr, spots, row: (at - gap) * BIN };
  });

  /**
   * A person with all that grows from them, in a frame of n columns: the tag with its pills, a stem from it (or from each
   * wife's pill: side by side in the order of the pills). entry: where their own wood comes in — 'L' | 'R', the side of the
   * frame their father's stem is on; 'B', from straight below. A pill of the trunk (it.trunkPill) touches that stem.
   * → {n, lo, hi — the contour, from the unit's centre —, h, rise — the centre above where the limb leaves the stem —, uw, uh,
   *    cx, arr, parts: [{st, off, x: where the stem starts, g}], cost}, or null: it does not fit.
   */
  const unit = (it, n0, entry) => {
    const n = widthOf(n0);
    if (!n) return null;
    return keep(it, UNIT + n * 3 + ENTRY[entry], () => {
      const W = n * BIN;
      const onStem = !!it.trunkPill;
      const groups = onStem || it.kind === 'stem' ? (it.kidsOf?.length ? [{ mother: onStem ? it : null, kids: it.kidsOf }] : []) : motherGroups(it);
      const lw = thick(weight(it));
      const near = onStem ? partedBy(it) : LIMB + lw * 0.55;
      // (no wider than it is better for: at least as good as in the next narrower frame, nearer to their father's stem)
      const loose = spread && it.depth === 1 && it.children?.length > 0;
      let best = entry !== 'B' && n > WIDTHS[0] && !loose ? unit(it, n - 1, entry) : null;
      // (one whose marriage ended never stands between the family's own member and the wood that reaches them: the couple turned, there)
      const between = ({ wives }) => wives.some((p, i) => it.wives[i].divorced && p.slot === entry);
      for (const way of groups.length > 1 ? [...it.arrs, null] : it.arrs) {
        // (several families that find no room side by side, or one over the others: the pills further apart)
        if (!way && best) break;
        const arr = way || [apart(it, groups), it.wives.length < 2 && apart(it, groups, true)].find((a) => a && !between(a));
        if (!arr || between(arr) || (way?.turned && entry === 'B')) continue;
        if (arr.upright && (entry === 'B' || groups.some((g) => !g.mother && it.cat !== 'daughter'))) continue;
        const { uw, uh } = arr;
        // (upright: her half is the lower one — her children's stem leaves its outer end and climbs beside him)
        const beside = arr.upright && groups.length ? thick(groups.reduce((t, g) => t + g.kids.reduce((q, c) => q + weight(c), 0), 0)) : 0;
        if (beside > it.h) continue; // (a stem thicker than the half that it leaves)
        const lane = beside ? Math.ceil(beside + 5 + Math.max(0, beside - 8) * 0.6) : 0;
        const out = entry === 'R' ? -1 : 1;
        let c0 = (entry === 'L' ? near : 1) + uw / 2 + (lane && out < 0 ? lane : 0);
        let c1 = W - (entry === 'R' ? near : 1) - uw / 2 - (lane && out > 0 ? lane : 0);
        if (c1 < c0 - 0.5) continue;
        if (onStem && entry !== 'B') { if (entry === 'L') c1 = c0; else c0 = c1; } // (its inner end on the bark)
        const top = uh / 2;
        // (their own wood comes into the family's own half: an upright couple's upper one, his — a daughter's, the lower)
        const enter = arr.upright ? (it.cat === 'daughter' ? -1 : 1) * (uh - it.h) / 2 : arr.ucy;
        const inner = entry === 'L' ? 1 : 0; // (a column kept clear beside the father's stem)
        const free = n - (entry === 'B' ? 0 : 1);
        const cxOf = (x) => clamp(x, c0, c1);
        /** Where her stem leaves, from the unit's centre; how far along her edge it may slide each way: never over the pill beside hers. */
        const portOf = (g) => {
          if (it.kind === 'stem') return [0, 0];
          const half = thick(g.kids.reduce((t, c) => t + weight(c), 0)) / 2 + 3;
          if (onStem) return [0, Math.max(0, uw / 2 - uh / 2)];
          const i = g.mother ? it.wives.indexOf(g.mother) : -1;
          if (arr.upright) return [out * (uw / 2 + lane - beside / 2 - 1.5), 0];
          if (i < 0) {
            return arr.free ? [-arr.ucx + first * (arr.mw - arr.free) / 2, 0] : [-arr.ucx, Math.max(0, arr.mw / 2 - Math.max(it.h / 2, half))];
          }
          const p = arr.wives[i];
          return [p.dx - arr.ucx, Math.max(0, p.w / 2 - Math.max(it.wives[i].h / 2, half))];
        };
        /** A stem that leans so far from x over to its axis: past the tag it starts from first (the less it leans, the deeper in that it starts). → {lift, from, out} */
        const leaning = (def, lean, x) => {
          if (lean < 2) return { lift: 0 };
          const w = thick(def.weight);
          if (onStem) return { lift: Math.max(lean * 0.6, 1.25 * Math.sqrt(w * lean)), from: [x, 0], out: true };
          const y = top - 6 + (7 + w * LEAN_RISE) * clamp((lean - 3) / 14, 0, 1);
          return { lift: Math.max(1.1, y + leanRise(lean, w) + 2 - def.y0), from: [x, y] };
        };
        const seal = (cx, parts, cost) => {
          const lo = row(n, FAR); const hi = row(n, -FAR);
          const mark = (x0, x1, y0, y1) => { for (let b = Math.max(0, Math.floor(x0 / BIN)); b < Math.min(n, Math.ceil(x1 / BIN)); b++) { if (y0 < lo[b]) lo[b] = y0; if (y1 > hi[b]) hi[b] = y1; } };
          if (uw) mark(cx - uw / 2 - 1, cx + uw / 2 + 1, -top, top);
          if (lane) mark(Math.min(cx + out * uw / 2, cx + out * (uw / 2 + lane)), Math.max(cx + out * uw / 2, cx + out * (uw / 2 + lane)), -top + 3, top + 4);
          let h = top;
          for (const { st, off, x } of parts) {
            for (let b = 0; b < st.n; b++) if (st.lo[b] < FAR) { if (st.lo[b] < lo[off + b]) lo[off + b] = st.lo[b]; if (st.sky[b] > hi[off + b]) hi[off + b] = st.sky[b]; }
            const ax = off * BIN + st.ax; const w = st.w0 / 2 + 1;
            const end = st.acts.length ? st.acts[st.acts.length - 1].a : top;
            if (st.run) swept(st.run, w + 1, (x0, x1, a, b) => mark(x0 + off * BIN, x1 + off * BIN, a, b)); else mark(Math.min(ax, x) - w, Math.max(ax, x) + w, top, top + 3);
            if (!st.whole) mark(ax - w, ax + w, st.run ? st.run[st.run.length - 1][1] - 3 : top, Math.max(top, end));
            h = Math.max(h, st.h);
          }
          const dist = entry === 'L' ? cx - uw / 2 : entry === 'R' ? W - cx - uw / 2 : 0;
          const rise = entry === 'B' || onStem ? 0 : 5 + dist * 0.4 + lw * 0.3 - enter;
          // (how high the limb comes before it is in the frame, and how low it starts; how high its other half comes, column by column beyond the stem's axis)
          let limb = -FAR; let dip = FAR; const back = [];
          if (dist > 0 && !onStem) {
            // (the limb, as it is drawn: from the stem — a little off the frame — to the tag's end)
            swept(bezier(limbLine(-3 - lw / 2, -rise - 3 - lw * 0.55, dist + 5, enter, 1), 0, 0, 14), lw / 2 + 2.5, (a, b, y0, y1) => {
              if (a <= 0) { limb = Math.max(limb, y1); dip = Math.min(dip, y0); }
              for (let k = 0; a < -3 - lw / 2 - k * BIN; k++) back[k] = Math.max(back[k] ?? -FAR, y1);
              if (b > 0) { const [p, q] = [Math.max(0.1, a), Math.min(b, W - 0.1)]; if (entry === 'L') mark(p, q, y0, y1); else mark(W - q, W - p, y0, y1); }
            });
          }
          const c = cost + dist * 0.12 + (arr.upright ? 9 : 0);
          const v = h + Math.max(0, rise) + c;
          if (!best || v < best.v) best = { v, n, lo, hi, h, rise, enter, limb, dip, back, uw, uh, cx, arr, parts, cost: c, entry, it, lane: lane * out };
        };
        if (!groups.length) { seal(entry === 'L' ? c0 : entry === 'R' ? c1 : cxOf(W / 2), [], 0); continue; }
        const y0 = top + 5; const floor = top + 3;
        if (groups.length === 1) {
          const g = groups[0];
          const [port, slide] = portOf(g);
          // (the unit under its stem, as near as the frame lets it; the stem slides along her edge, then leans)
          const seat = (ax) => { const cx = cxOf(ax + inner * BIN - port); const x = clamp(ax + inner * BIN, cx + port - slide, cx + port + slide); return { cx, x }; };
          const def = stemOf(g.mother || it, g.kids, { y0, floor, heads: it.heads });
          const spare = best ? best.v - (arr.upright ? 9 : 0) : Infinity;
          const away = (cx) => (loose ? 0 : entry === 'L' ? cx - c0 : entry === 'R' ? c1 - cx : 0) * FAR_OFF;
          const st = solve(def, free, (ax) => {
            const { cx, x } = seat(ax); const lean = Math.abs(ax + inner * BIN - x);
            return lean > (onStem ? 84 : 40) ? null : { cost: lean * (onStem ? 0.12 : 0.5) + Math.abs(x - cx - port) * 0.06 + away(cx), ...leaning(def, lean, x - inner * BIN) };
          }, spare);
          if (!st) continue;
          const { cx, x } = seat(st.ax);
          seal(cx, [{ st, off: inner, x, g }], st.cost - away(cx));
          continue;
        }
        // (several mothers: a stem from each, side by side in the order of their pills)
        const gs = groups.map((g) => ({ g, port: portOf(g)[0] })).sort((p, q) => p.port - q.port);
        const need = gs.map(({ g }) => g.kids.reduce((s, c) => s + weight(c), 0));
        /**
         * Side by side, a stem may lean out of its own columns over another's: → for each of them the ground it stands on then
         * (null: nobody leans over another), or false: two stems get in each other's way. again: nobody may be in the way now.
         */
        const crossed = (parts, again = false) => {
          const wires = parts.map(({ st, off, x }) => {
            const ox = off * BIN; const ax = ox + st.ax;
            const line = st.run ? st.run.map(([a, b]) => [ox + a, b]) : [[x, top], [ax, top + 3]];
            const end = !st.whole ? Math.max(line[line.length - 1][1], ...st.acts.map((a) => a.a)) : -FAR;
            for (let y = line[line.length - 1][1] + 9; y < end + 9; y += 9) line.push([ax, Math.min(y, end)]);
            return line;
          });
          const near = (P, Q, m) => P.some(([x, y]) => Q.some(([x1, y1], k) => {
            if (!k) return false;
            const [x0, y00] = Q[k - 1]; const [dx, dy] = [x1 - x0, y1 - y00];
            const t = clamp(((x - x0) * dx + (y - y00) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            return (x - x0 - t * dx) ** 2 + (y - y00 - t * dy) ** 2 < m * m;
          }));
          let ground = null;
          for (const [i, p] of parts.entries()) {
            for (const [j, q] of parts.entries()) {
              if (i === j) continue;
              if (near(wires[i], wires[j], (p.st.w0 + q.st.w0) / 2 + 2.5)) return false;
              if (!p.st.run) continue;
              swept(p.st.run, p.st.w0 / 2 + 2, (x0, x1, a, b) => {
                const [c0, c1] = [Math.floor((x0 + p.off * BIN) / BIN) - q.off, Math.ceil((x1 + p.off * BIN) / BIN) - q.off];
                for (let c = Math.max(0, c0); c < Math.min(q.st.n, c1); c++) if (q.st.lo[c] < FAR && b > q.st.lo[c] - 1 && a < q.st.sky[c] + 1) { ground ||= []; ground[j] ||= row(q.st.n, floor); if (b > ground[j][c]) ground[j][c] = b; }
              });
            }
          }
          return again && ground ? false : ground;
        };
        const defs = gs.map(({ g }) => several(it, g, top));
        if (arr.spots) {
          const o = Math.ceil((c0 - arr.row / 2) / BIN); const cx = o * BIN + arr.row / 2;
          if (cx > c1) continue;
          const parts = gs.map(({ g, port }, j) => {
            const [at, wn] = arr.spots.get(g.mother); const from = cx + port - (o + at) * BIN;
            return { st: solve(defs[j], wn, (ax) => { const lean = Math.abs(ax - from); return { cost: lean * 0.4, ...leaning(defs[j], lean, from) }; }), off: o + at, port, g, x: cx + port };
          });
          seal(cx, parts, parts.reduce((s, q) => s + q.st.cost, 0) * 0.6);
          continue;
        }
        const bareCost = arr.upright ? 9 : 0;
        const shared = new Set();
        for (const pw of [0.3, 0.55, 0.8, 1]) {
          const share = need.map((x) => Math.pow(x, pw)); const sum = share.reduce((s, x) => s + x, 0);
          const cols = share.map((x) => Math.round(free * x / sum));
          cols[cols.length - 1] = free - cols.slice(0, -1).reduce((s, x) => s + x, 0);
          if (cols.some((x) => x < 7) || shared.has(cols.join())) continue;
          shared.add(cols.join());
          const stems = (stemAt) => {
            let off = inner; const parts = [];
            for (const [j, { g, port }] of gs.entries()) {
              const st = stemAt(defs[j], cols[j] - (j < gs.length - 1 ? 1 : 0), off, port, j); // (a column of air between two of them)
              if (!st) return null;
              parts.push({ st, off, port, g }); off += cols[j];
            }
            return parts;
          };
          // (where each would stand best; the unit under the middle of them; then each as near above its own pill as its children let it)
          const free1 = stems(freely);
          if (!free1 || (best && Math.max(...free1.map((q) => q.st.h)) + bareCost >= best.v)) continue;
          const cx = cxOf(free1.reduce((s, q) => s + q.off * BIN + q.st.ax - q.port, 0) / free1.length);
          const over = (ground) => (def, wn, off, port, j) => {
            const from = cx + port - off * BIN;
            return solve(ground?.[j] ? { ...def, starts: null, stacks: null, ground: ground[j] } : def, wn, (ax) => { const lean = Math.abs(ax - from); return { cost: lean * 0.4, ...leaning(def, lean, from) }; });
          };
          let parts = stems(over(null));
          let ground = parts && crossed(parts);
          if (ground) { parts = stems(over(ground)); ground = parts && crossed(parts, true); }
          if (!parts || ground === false) continue;
          for (const q of parts) q.x = cx + q.port;
          seal(cx, parts, parts.reduce((s, q) => s + q.st.cost, 0) * 0.6);
        }
        // (… or the biggest family over the others: her stem climbs between theirs, and spreads above them)
        /** The stems of these mothers in the columns from … to, the unit's centre at cx: the biggest on top, the others below it on either side, each side again so. → [{st, off, port, g}], or null: no room. */
        const grove = (list, from, to, cx) => {
          if (!list.length) return [];
          let m = 0;
          list.forEach((q, i) => { if (need[gs.indexOf(q)] > need[gs.indexOf(list[m])]) m = i; });
          const { g, port } = list[m];
          const base = several(it, g, top);
          const x = cx + port - from * BIN; const at = Math.round(x / BIN); // (her axis: straight over her pill, or — nobody on that side — a little beside it)
          const z = zone(thick(base.weight)) + 1;
          const left = grove(list.slice(0, m), from, from + at - z, cx);
          const right = left && grove(list.slice(m + 1), from + at + z, to, cx);
          if (!right || at < 2 || at > to - from - 2) return null;
          const def = { ...base, splits: null, starts: null, stacks: null, longest: null, ground: row(to - from, floor), axes: [at] };
          const lie = (b, y) => { if (y > def.ground[b]) def.ground[b] = y; };
          for (const { st, off } of [...left, ...right]) {
            for (let b = 0; b < st.n; b++) lie(off + b - from, st.sky[b] + (st.sky[b] > floor ? FAM_AIR : 0));
            // (their stems, too)
            const r = st.w0 / 2 + 1; const end = Math.max(...st.acts.map((a) => a.a)) + 2;
            for (let b = Math.floor((st.ax - r) / BIN); b < (st.ax + r) / BIN; b++) if (b >= 0 && b < st.n) lie(off + b - from, end);
          }
          if (!left.length) def.axes.push(at - 2, at - 4, at - 7, at - 10);
          if (!right.length) def.axes.push(at + 2, at + 4, at + 7, at + 10);
          const st = solve(def, to - from, (ax) => { const lean = Math.abs(ax - x); return { cost: lean * 0.4, ...leaning(def, lean, x) }; });
          return st && [...left, { st, off: from, port, g }, ...right];
        };
        const big = gs[need.indexOf(Math.max(...need))].port;
        for (const cx of new Set([cxOf(W / 2 - big), cxOf(W / 2), c0, c1].map(Math.round))) {
          const parts = grove(gs, inner, inner + free, clamp(cx, c0, c1));
          if (!parts) continue;
          for (const q of parts) q.x = clamp(cx, c0, c1) + q.port;
          seal(clamp(cx, c0, c1), parts, parts.reduce((s, q) => s + q.st.cost, 0) * 0.6);
        }
      }
      return best;
    });
  };

  return { unit, solve, leafPrint, thick };
}

// ---------------------------------------------------------------------------------------------------------
// A tree

/**
 * The screen a tree is laid out for: {w: the card's width, h: the height that shows it at once (px), max: how many times its
 * own size it may be drawn, good: the scale its names read well at — a bigger one is worth little —, tall: what each further
 * screen of height costs, against its names' size}.
 */
export const FITS = {
  phone: { w: 380, h: 690, max: CARD_MAX, good: 1.1, tall: 0.36 },
  half: { w: 520, h: 760, max: 1.25, good: 1.1, tall: 0.8 },
  wide: { w: 1000, h: 760, max: 1.25, good: 1.1, tall: 0.8 },
};
/** The scale a screen shows a tree of this width at. */
export const scaleOf = (w, fit = FITS.phone) => Math.min(fit.w / w, fit.max);
/** How well a tree w × h reads on it: the size of its names (below 0.88 of their own, badly), less its height, above all beyond the screen. */
function worth(w, h, fit) {
  const s = scaleOf(w, fit);
  const big = Math.log(s / fit.good);
  return (big > 0 ? big * 0.25 : big) - 3 * Math.max(0, Math.log(0.88 / s)) - fit.tall * Math.max(0, h * s / fit.h - 1) - 0.08 * h * s / fit.h;
}

/** How tall a tree this wide may be and still be worth v on it (−Infinity: at no height). */
function tallest(w, v, fit) {
  const s = scaleOf(w, fit);
  const spare = worth(w, 0, fit) - v;
  const u = spare / 0.08 <= 1 ? spare / 0.08 : (spare + fit.tall) / (fit.tall + 0.08);
  return u > 0 ? u * fit.h / s : -Infinity;
}

/**
 * Lay out one family tree. Coordinates: the trunk's top at (0, 0), y down, the ground at y = trunkH.
 * fam: a family of home-tree.js (familyTrees, homeSpecials) — chain, trunk, items, forks …; opts: {rtl, lang, fit: a key of FITS}.
 * → { items: [placed: a leaf {base, axis, L, H, text}, a tag or a pill {x, y, w, h, corners, ring, fs, text}; each with
 *     depth, bunch, x, y], bunches: [{depth, father, members, line, arms}], wood: [{kind: 'stem' | 'limb' | 'twig' | 'side',
 *     pts, d, depth, bunch, from, to}], trunk, edge, roots, bark, names, trunkW, trunkH, crown (crownFor), bbox, fam } — a
 *     forked tree: parts, each a layout with a crown of its own, and where it stands.
 */
export function layoutFamily(fam, opts = {}) {
  const o = { rtl: true, lang: 'ar', ...opts, fit: FITS[opts.fit] || FITS.phone };
  o.slim = o.fit === FITS.phone; // (width is what makes its names small: whatever can stand upright does)
  return fam.forks?.length ? layoutForked(fam, o) : layoutTree(fam, o);
}

/** The items of a crown sized: their generation, text, box, weight (how many people their wood carries), arrangements. */
function sizer(fam, { rtl, lang: l, slim }) {
  const first = rtl ? 1 : -1;
  const all = [];
  const STATE = ['x', 'y', 'base', 'axis', 'ang', 'bunch', 'arr', 'arrs', 'corners', 'ring', 'side', 'onTrunk', 'trunkPill', 'kidsOf', 'heads', 'lines', 'pitch', 'fs', 'w', 'h', 'L', 'H', 'num'];
  const fresh = (it) => { for (const k of STATE) delete it[k]; };
  const one = (it) => {
    it.text = leafName(it.p, l);
    const num = fam.numbers?.get(it.p.id) || 0;
    if (num) it.num = num;
    if (isLeaf(it)) {
      // (a numbered leaf — an Imam of a special tree — longer: its number's disc at one end, and his whole name; a very long
      // name in smaller type, and then on a longer leaf)
      const [w, disc, most] = [textWidth(it.text, LEAF_FS), num ? NUM_W : 0, num ? 170 : 120];
      if (w + 26 + disc > most) it.fs = Math.max(8, LEAF_FS * (most - 26 - disc) / w);
      it.L = Math.max(40, (it.fs ? w * it.fs / LEAF_FS : w) + 26 + disc);
      it.H = clamp(9 + it.L * 0.17, 17, 25);
      return;
    }
    const { fs, h } = it.depth ? tagSize(it.depth) : { fs: 12, h: 21 };
    // (a married man with no children on the tree: his couple's tag is leaf-sized — nothing grows out of it)
    const bare = !it.children?.length;
    it.fs = bare ? Math.min(fs, LEAF_FS + 0.5) : fs;
    it.w = textWidth(it.text, it.fs) + (bare ? 16 : 22) + (num ? NUM_W : 0);
    it.h = bare ? Math.min(h, 19) : h;
    // (an Imam beside a trunk that has others beside it: his name on two lines, as on the trunk)
    const ways = slim && num ? waysToWrite(it.text) : [];
    if (ways.length > 1) {
      it.lines = ways[1];
      it.pitch = it.fs + 1;
      it.w = widthOfLines(it.lines, it.fs) + 20 + NUM_W;
      it.h += it.pitch - 2;
    }
    it.corners = null;
  };
  const prep = (it, d) => {
    fresh(it);
    it.depth = d;
    one(it);
    all.push(it);
    const ws = it.wives || [];
    for (const w of ws) { fresh(w); w.depth = d; one(w); all.push(w); }
    if (ws.length && !isLeaf(it)) sizeAround('tag', it, ws);
    it.weight = 1 + ws.length + (it.children || []).reduce((s, c) => s + prep(c, d ? d + 1 : 0), 0);
    if (!isLeaf(it)) todo.push(it);
    return it.weight;
  };
  const todo = [];
  /**
   * The ways a partner's pills may stand round each tag sized since the last time — once it is known how thick the wood is that
   * carries so many people: a tag is wider than the wood that comes into it, and it — or her pill — than the stem that leaves.
   */
  const arrange = (thick) => {
    for (const it of todo.splice(0)) {
      const ws = it.wives || [];
      it.w = Math.max(it.w, thick(it.weight) + 8);
      for (const g of motherGroups(it)) { const q = g.mother || it; q.w = Math.max(q.w, thick(g.kids.reduce((s, c) => s + c.weight, 0)) + (g.mother ? 8 : 12)); }
      if (!ws.length) { it.arrs = [{ mw: it.w, corners: null, wives: [], uw: it.w, uh: it.h, ucx: 0, ucy: 0 }]; continue; }
      const hers = it.cat === 'daughter';
      const own = (it.children || []).filter((c) => !ws.includes(c.mother)).reduce((s, c) => s + c.weight, 0);
      // (a daughter's husbands stand over her, side by side: her father's wood reaches herself, never one of them; one couple
      // whose marriage ended may be turned: the other half read first — see unit)
      const ways = ws.length === 1 ? [{ hers }, { hers, upright: true }, ...(ws[0].divorced ? [{ hers: !hers, turned: true }] : [])] : hers ? [{ over: true }] : [{}, { over: true }];
      it.arrs = ways.map((way) => ({ ...placeAround(it, ws, wifeSlots('tag', ws.length, way), first, own ? thick(own) : 0), turned: way.turned }));
    }
  };
  return { all, prep, arrange, fresh, one, first };
}

/** stretch: how much taller its trunk stands than its names need (a trunk of a fork whose crown clears its neighbour's: layoutForked); above: what else stands over it (shoots). */
function layoutTree(fam, o, { stretch = 0, above = null } = {}) {
  const { lang: l, fit } = o;
  const S = sizer(fam, o);
  const { first } = S;
  const total = fam.items.reduce((s, it) => s + S.prep(it, 1), 0);
  const topMan = fam.trunk[fam.trunk.length - 1];
  // (the wives of the man at the top of the trunk: on the trunk's own stem, when any of them has children on the tree)
  const wives = topMan?.wives || [];
  const of = (w) => fam.items.filter((c) => c.mother === w);
  const mothers = wives.filter((w) => of(w).length);
  const loose = fam.items.filter((c) => !mothers.includes(c.mother));
  const onStem = mothers.length > 0;
  const heavy = total + (onStem ? wives.length : 0);
  const T = trunkPart(fam, o, S, { total: heavy, pills: !onStem, stretch });
  const { tip } = T.edge;
  const thick = (w) => 2.3 + (tip - 2.3) * Math.pow(clamp(w / Math.max(heavy, 6), 0, 1), 0.9);
  S.arrange(thick);

  // The trunk's own stem: the children of the man at its top round it — or his wives up it, and his other children.
  const defsOf = (easy) => {
    if (!onStem) return fam.items.length ? [{ kids: fam.items, back: fam.items.slice().reverse(), weight: heavy }] : [];
    const crown = loose.length ? { kind: 'stem', p: topMan.p, kidsOf: loose, heads: !easy, weight: loose.reduce((s, c) => s + c.weight, 0), arrs: [{ mw: 0, corners: null, wives: [], uw: 0, uh: 0, ucx: 0, ucy: 0 }] } : null;
    /** Who stands on its top, in the middle; the other wives round it by the order of the marriages, over his own children (`his`: they grow from the stem itself). */
    const way = (top, his) => {
      const [A, B] = [[], []];
      for (const list of [his, wives.filter((w) => w !== top)]) list.forEach((c, i) => (i % 2 ? B : A).push(c));
      return { kids: A, back: B, sides: true, top, weight: heavy, alone: !A.length && !B.length, thick: (w) => tip * (0.4 + 0.6 * clamp(w / heavy, 0, 1)) };
    };
    // (the last of them, or the one who is the mother of all — or his children of no drawn mother: whichever is the better tree)
    const last = only || wives[wives.length - 1];
    return [...(last.kidsOf.length || !crown ? [way(last, loose)] : []), ...(crown || !last.kidsOf.length ? [way(crown, [])] : [])];
  };
  const only = mothers.length === 1 && !loose.length ? mothers[0] : null;
  if (onStem) {
    for (const w of wives) {
      S.fresh(w);
      w.depth = 0; w.text = leafName(w.p, l); w.trunkPill = true; w.onTrunk = true; w.kidsOf = of(w);
      w.weight = 1 + w.kidsOf.reduce((s, c) => s + c.weight, 0);
    }
    sizeAround('seg', topMan, wives);
    if (only) only.heads = true; // (the mother of all his children: splitsOf)
    for (const w of wives) w.w = Math.max(w.w, thick(w.weight - 1) + 8);
    for (const w of wives) w.arrs = [{ mw: w.w, corners: null, wives: [], uw: w.w, uh: w.h, ucx: 0, ucy: 0 }];
    S.all.push(...wives);
  }
  let best = null;
  const search = (grow, easy) => defsOf(easy).forEach((def) => {
    def.easy = easy;
    // (his lowest limbs may leave the trunk beside his name — not over it: a sprout rises off the top of a trunk — and his
    // children without a family a little lower still, off its bark)
    const beside = !onStem && fam.items.length > 1 && !T.beside && T.kind === 'plain';
    def.root = true;
    def.y0 = beside ? -Math.max(0, T.names[0].y - 8) : 0;
    def.low = beside ? -(T.names[0].y + 6) : 0;
    def.floor = def.low - 6;
    def.below = beside ? (a) => Math.ceil(T.edge.half(-a) / BIN) : null;
    const pen = (n) => (ax) => { const e = Math.abs(ax / (n * BIN) - 0.5); return e > 0.22 && !easy ? null : { cost: e * 110, lift: 0 }; };
    const alone = (n) => (ax) => ({ cost: Math.abs(ax - n * BIN / 2) * 0.1, lift: 0 });
    const rest = T.trunkH + GROUND + CANOPY + PAD;
    const base = T.trunkW + 2 * rootsReach(T.trunkW) + PAD * 2;
    const drawn = (cols) => Math.max((cols * BIN + CANOPY * 2) + PAD * 2, base);
    // (under a dome: who stands at its edge needs a higher one than who stands in its middle)
    const domes = [];
    def.dome = (n) => (domes[n] ??= Array.from({ length: n }, (_, b) => { const a = n * BIN / 2 + EDGE + 1; return a * DOME[1] * drop((Math.abs(b + 0.5 - n / 2) * BIN + BIN / 2 + EDGE) / a, DOME[0]); }));
    /** The tree in a frame of n columns, if it is better than the best so far (as wide as `least` of them, at the least). */
    const look = (n, least) => {
      const st = grow.solve(def, n, (def.alone ? alone : pen)(n), best ? tallest(drawn(least), best.v, fit) - rest : Infinity);
      if (!st) return false;
      // (the crown it needs)
      const round = [];
      for (let b = 0; b < n; b++) if (st.lo[b] < FAR) round.push(...cornersOf([b * BIN - st.ax, (b + 1) * BIN - st.ax, -st.sky[b], -st.lo[b]]));
      if (!round.length) return false;
      round.push(...cornersOf(trunkTop(T.edge)));
      const { v } = crownFor(round, fit, { below: T.trunkH + GROUND, more: st.cost * COUNT + PAD, least: base });
      if (best && v <= best.v) return false;
      best = { v, st, n };
      return (mine = true);
    };
    let mine = false;
    // Every frame a little wider than the last — until none has been better for long —, then those next to the best.
    const frames = [];
    for (let n = 34; n < 1600; n = Math.max(n + 3, Math.round(n * 1.03))) frames.push(n);
    let miss = 0;
    for (const [i, n] of frames.entries()) if (look(n, i ? frames[i - 1] : 0)) miss = 0; else if (best && ++miss > 14) break;
    if (mine) for (const n of [best.n - 1, best.n + 1]) look(n, n - 1);
  });
  const growing = () => grower({ first, thick, spread: fit !== FITS.phone && !fam.trunkKind });
  let grow = growing();
  search(grow, false);
  // (no tree keeps his sons' sides, or its trunk under its middle: one that does not, rather than none)
  if (!best && fam.items.length) {
    if (only) delete only.heads;
    search(grow = growing(), true);
  }
  const out = drawing();
  if (best) growOut(best.st, out, { grow, T, topMan: onStem ? topMan : null });
  shoots(fam, o, S, T, out, above);
  return Object.assign(finish(fam, T, S, out, fit), { cost: best ? best.st.cost * COUNT : 0 });
}

/** The lists a layout fills. */
const drawing = () => ({ bunches: [], wood: [] });

/**
 * From a chosen stem to places: every family's frame moved to where its limb puts it, its people given their places, its
 * wood its curves. (y up while growing: flipped here.)
 */
function growOut(root, out, { grow, T, topMan }) {
  const w0 = Math.min(T.edge.tip, root.w0);
  const start = root.acts.length ? Math.min(0, ...root.acts.map((a) => a.a)) : 0;
  // (the trunk's own stem starts inside it, as wide as its top — below where it has faded into its bark: its cut end is never seen)
  const g = grown(out, grow);
  const foot = Math.min(-fadeEnd(T.trunkH) - 2, start - 14);
  g.stem(root, -root.ax, 0, 1, start < -4 ? [[0, foot, w0]] : [[0, foot, w0], [0, 3, w0]], topMan);
  out.root = root;
  // (the trunk's top: as wide as this stem where it leaves it)
  const { pts } = out.wood[out.wood.length - 1];
  const k = pts.findIndex((p) => p[1] <= 0);
  if (k > 0) T.set(Math.max(5, pts[k][2]));
  for (const draw of g.late) draw(T.edge.half);
}

/** What gives a grown family its places: stem — a stem and what it carries —, person — a unit in its frame. */
function grown(out, { thick }, { side = false } = {}) {
  const late = []; // (what is drawn once the trunk has its final outline: given its half-width by height)
  const flip = (p) => [p[0], -p[1], p[2]];
  const piece = (o) => { const pts = o.pts.map(flip); const w = { ...o, kind: side ? 'side' : o.kind, pts, d: ribbon(pts) }; out.wood.push(w); return w; };
  /** ox: the frame's left; oy: the height its y's are from; run: the nodes [x, y, w] it starts with; owner: the mother or father it grows from. */
  const stem = (st, ox, oy, depth, run, owner) => {
    const ax = ox + st.ax;
    const bi = out.bunches.length;
    const bunch = { depth, father: owner, members: st.acts.map((a) => a.c).filter((c) => c.kind !== 'stem'), line: [], arms: [] };
    out.bunches.push(bunch);
    // The stem's nodes: it leans a little away from every child that leaves it, as a branch does.
    const nodes = run.slice();
    const last = st.acts.length - 1;
    // (its width where each child leaves it: no more than it can thin to the next — TAPER for each unit of height)
    const ws = st.acts.map((a, i) => (i < last ? (a.t + st.acts[i + 1].t) / 2 : a.t));
    for (let i = last - 1; i >= 0; i--) ws[i] = Math.min(ws[i], ws[i + 1] + (st.acts[i + 1].a - st.acts[i].a) * TAPER);
    if (last >= 0) for (const p of nodes) p[2] = Math.min(p[2], ws[0] + Math.max(0, oy + st.acts[0].a - p[1]) * TAPER);
    const widthTo = (a) => Math.min(ws[st.acts.indexOf(a)], thick(a.c.weight || 1));
    // (how far it may sway off its axis where it is w thick: inside the room kept for it, as wide as its foot — see seal)
    const sway = (x, w) => { const m = st.def.root ? 6 : Math.max(0, (st.w0 - w) / 2 + 0.2); return clamp(x, ax - m, ax + m); };
    // (it leans over to its axis first — to a lone child, all the way)
    let limb0 = null; // (that child's limb: the rest of the curve)
    let level = false; // (out of the side of a pill on the trunk's stem, from its middle: not up out of its top)
    if (st.run && last >= 0) {
      const p0 = nodes[nodes.length - 1];
      level = oy + st.run[0][1] < p0[1] + 1;
      if (level && owner) p0[2] = Math.min(p0[2], owner.h * 0.86);
      const y1 = st.run[st.run.length - 1][1]; const w1 = Math.min(st.w0, last && !st.part ? ws[0] + Math.max(0, st.acts[0].a - y1) * TAPER : widthTo(st.acts[0]));
      // (one that starts thinner than it is — out of the side of a pill — has swollen to that before it stands upright)
      const line = st.run.map(([x, y], i) => [ox + x, oy + y, p0[2] + (w1 - p0[2]) * Math.min(1, i / (st.run.length - 1) * (w1 > p0[2] ? 1.25 : 1))]);
      if (level) nodes.pop();
      nodes.push(...(st.part ? line.slice(0, st.part + 1) : line));
      if (st.part) limb0 = line.slice(st.part);
    }
    const bare = nodes.length;
    let tail = null; // (the limb of the last child: the same branch running on)
    const at = st.acts.map((a, i) => {
      if (!a.s) return ax;
      // (where it leaves the last of them, the stem itself bends into them)
      const y = oy + a.a - (a.q ? 1 : i === last && !a.c.trunkPill ? 3 + widthTo(a) * 0.55 : 1);
      const p = nodes[nodes.length - 1];
      const w = i < last || a.c.trunkPill ? ws[i] : a.q ? Math.min(a.t, 2.6) : widthTo(a);
      // (two that leave it at about one height: both from where it stands there — and it is as thick there as the first needs)
      if (limb0) return p[0];
      if (y < p[1] + STEP) {
        if (i === last && y > p[1]) {
          if (nodes.length > bare) { nodes.pop(); nodes.push([p[0], Math.max(nodes[nodes.length - 1][1] + 1, y - STEP), p[2]]); }
          nodes.push([p[0], y, w]);
        }
        return p[0];
      }
      const off = a.c.trunkPill ? 0 : a.s * (a.q ? 0.5 : Math.min(2.6, 0.7 + Math.min(1, thick(a.c.weight || 1) / a.t) * 2.2) * (i === last ? 0.4 : 1));
      const jog = jogOf(y - p[1], w);
      const x = clamp(sway(ax - off, ws[i]), p[0] - jog, p[0] + jog);
      nodes.push([x, y, w]);
      if (i === last && a.c.trunkPill) nodes.push([x + a.s, y + a.B.uh / 2 + 3, w * 0.55], [x + a.s * 2.5, y + a.B.uh / 2 + 8, 1]);
      return x;
    });
    st.acts.forEach((a, i) => {
      const [x, y] = [at[i], oy + a.a];
      if (a.q) {
        const c = a.c; const phi = PHIS[a.f];
        const dir = [a.s * Math.cos(phi), Math.sin(phi)];
        const base = [ox + (st.ab + a.s * a.z) * BIN + a.s * TWIG[0], y + TWIG[1]];
        Object.assign(c, { base: [base[0], -base[1]], axis: [dir[0], -dir[1]], ang: Math.atan2(-dir[1], dir[0]), x: base[0] + dir[0] * c.L / 2, y: -(base[1] + dir[1] * c.L / 2), bunch: bi, side });
        const twig = (x0) => {
          const len = Math.hypot(base[0] - x0, base[1] - y) || 1;
          piece({ kind: 'twig', depth, bunch: bi, from: owner, to: c, pts: bezier([[x0, y - 3], [x0 + a.s * len * 0.12, y - 3 + Math.min(len * 0.42, TWIG[1] + 1)], [base[0] - dir[0] * len * 0.4, base[1] - dir[1] * len * 0.4], [base[0] + dir[0] * 2, base[1] + dir[1] * 2]], i === last ? 2.6 : 2, 1.4) });
        };
        // (beside the trunk's own top: from under its bark, once that has its shape)
        if (a.z > zone(a.t)) late.push((half) => twig(ax + a.s * (half(3 - y) - 4)));
        else twig(x + a.s * Math.max(0, ws[i] / 2 - 2.2) * (i === last ? 0 : 1));
        bunch.arms.push([[x, -y], [base[0] + dir[0] * c.L * 0.5, -(base[1] + dir[1] * c.L * 0.5)]]);
        return;
      }
      const B = a.B;
      const uy = y + B.rise;
      const ux = ox + a.off * BIN + B.cx;
      let arm = [a.s ? [x, y] : [ox + a.tx, uy - B.uh / 2], [ux, uy]];
      if (a.s === 0) {
        // (on top: the stem itself rises into it — of a wife whose marriage ended, up to the gap under her)
        const short = a.c.trunkPill ? partedBy(a.c) : 0;
        const ty = uy - B.uh / 2 - short;
        const w = a.c.trunkPill ? a.t * 0.9 : thick(a.c.weight || 1);
        const p = nodes[nodes.length - 1];
        const leans = Math.abs(a.tx - st.ax) >= 3; // (else it comes up as it runs)
        const jog = leans ? FAR : jogOf(ty - (short ? 4 : 0) - p[1], w);
        const tx = clamp(ox + a.tx, p[0] - jog, p[0] + jog);
        if (leans && Math.abs(tx - p[0]) > 3) {
          const y0 = Math.max(p[1], oy + a.from);
          const w0 = p[2] + (w - p[2]) * clamp((y0 - p[1]) / (ty - p[1]), 0, 1);
          if (y0 > p[1] + 4) nodes.push([clamp(ax, p[0] - jogOf(y0 - p[1], w0), p[0] + jogOf(y0 - p[1], w0)), y0, w0]);
          const q = nodes[nodes.length - 1];
          nodes.push(...bezier(topLine(q[0], q[1], tx, ty + (short ? -TIP : B.uh ? INTO : 0)), q[2], w, 12).slice(1));
        }
        if (short) nodes.push(...[[4, 1], [1.2, 0.88], [0, 0.66]].map(([d, k]) => [tx, ty - d, w * k]));
        else if (B.uh || nodes[nodes.length - 1][1] < ty - 1) nodes.push([tx, ty + (B.uh ? 7 : 0), w * (B.uh ? 0.96 : 1)]);
      } else if (!a.c.trunkPill) {
        const lw = widthTo(a);
        const x0 = i === last ? x : x + a.s * Math.max(0, (ws[i] - lw) / 2 - 0.5);
        const pts = limb0 || bezier(limbLine(x0, y - 3 - lw * 0.55, ux - a.s * (B.uw / 2 - 5), uy + B.enter, a.s), i === last ? lw : Math.min(ws[i], lw * 1.12), lw * 0.9);
        const limb = { kind: 'limb', depth, bunch: bi, from: owner, to: a.c, pts };
        if (i === last) tail = limb; else piece(limb);
        arm = [...pts.filter((_, j) => j % 2 === 0), [ux, uy]];
      }
      bunch.arms.push(arm.map((p) => [p[0], -p[1]]));
      person(B, ox + a.off * BIN, uy, depth, bi, a, x, ws[i]);
    });
    if (nodes.length > 1) {
      // (one that leans at once out of the top of a pill starts deeper in it: its cut end is never seen)
      if (run.length === 1 && owner && !level) {
        const [p, q] = nodes;
        const t = clamp((q[0] - p[0]) / Math.max(1, q[1] - p[1]), -1.3, 1.3);
        const deep = p[2] / 2 * Math.abs(Math.sin(Math.atan(t)));
        if (deep > 1) nodes.unshift([p[0] - t * deep, p[1] - deep, p[2]]);
      }
      // (a long bare stretch up its axis bends a little: no pole in a tree)
      const bent = [nodes[0]];
      for (let i = 1; i < nodes.length; i++) {
        const [p, q] = [bent[bent.length - 1], nodes[i]];
        const gap = q[1] - p[1];
        if (gap > 60 && [p, q].every((v) => Math.abs(v[0] - ax) < 6)) { const s = (i + bi) % 2 ? 1 : -1; const w = (p[2] + q[2]) / 2; bent.push([sway((p[0] + q[0]) / 2 + s * Math.min(3, gap * 0.03), w), (p[1] + q[1]) / 2, w]); }
        bent.push(q);
      }
      const pts = through(bent);
      const [p, q] = [pts[pts.length - 2], pts[pts.length - 1]];
      // (where a stem bends into its last child the two are one branch: that limb starts a step inside it, no notch between)
      const on = tail && Math.hypot(tail.pts[0][0] - q[0], tail.pts[0][1] - q[1]) < 0.5;
      if (on) tail.pts = [p, ...tail.pts];
      const limb = tail && piece(tail);
      piece({ kind: 'stem', depth, bunch: bi, from: owner, to: null, top: st.acts.find((a) => !a.s)?.c || null, pts, into: on ? limb : null });
      bunch.line = bent.map((n) => [n[0], -n[1]]);
    } else if (tail) piece(tail);
  };
  /** A unit whose frame starts at ox, its centre at height uy; act: how it stands on its father's stem (there its axis is at sx, its width sw). */
  const person = (B, ox, uy, depth, bi, act = null, sx = 0, sw = 0) => {
    const { it, arr } = B;
    const cx = ox + B.cx;
    if (it.kind === 'stem') {
      for (const q of B.parts) stem(q.st, ox + q.off * BIN, uy, depth, [[ox + q.x, uy - 4, thick(it.weight)]], null);
      return;
    }
    if (it.trunkPill && act.kept) {
      // (a wife of an ancestor: on the bark beside his name already — trunkPart)
      it.bunch = bi;
    } else if (it.trunkPill) {
      // (a wife of the man at the top of the trunk: her pill on his stem — its inner end on its bark, or PARTED from it — or on its top)
      const s = act.s;
      let w = it.w; let x = cx;
      if (s) {
        const bark = sx + s * (sw / 2 + (partedBy(it) || -BITE));
        const outer = cx + s * it.w / 2;
        w = Math.abs(outer - bark); x = (outer + bark) / 2;
      }
      const r = it.h / 2; const e = it.divorced ? PARTED_R : 0;
      Object.assign(it, { x, y: -uy, w, bunch: bi, corners: s > 0 ? [e, r, r, e] : s < 0 ? [r, e, e, r] : [r, r, e, e], ring: it.divorced ? null : s ? [-s * w / 2, 0] : [clamp(sx - x, r - w / 2, w / 2 - r), it.h / 2] });
    } else {
      const X = cx - arr.ucx; const Y = -uy - arr.ucy;
      Object.assign(it, { x: X, y: Y, w: arr.mw, corners: arr.corners, arr, bunch: bi, side });
      (it.wives || []).forEach((w, i) => { const p = arr.wives[i]; Object.assign(w, { x: X + p.dx, y: Y + p.dy, w: p.w, corners: p.corners, ring: p.ring, bunch: bi, side }); });
    }
    for (const q of B.parts) {
      const { w0 } = q.st;
      const src = q.g.mother || it;
      const x = ox + q.x;
      if (arr.upright) {
        // (out of the outer end of her half, level, then up beside him: an elbow as round as it is thick, and clear of his corner)
        const s = Math.sign(B.lane) || 1;
        const y = uy - (B.uh - it.h) / 2;
        const x0 = cx + s * (B.uw / 2 - 12); const dy = 9 + w0 * 0.6;
        const turn = bezier([[x0, y], [x0 + (x - x0) * 0.62, y], [x, y + dy * 0.35], [x, y + dy]], Math.min(w0 * 0.92, it.h - 6), w0, 8);
        stem(q.st, ox + q.off * BIN, uy, depth + 1, [...turn, [x, Math.max(uy + B.uh / 2 - 1, y + dy + 3), w0]], src);
        continue;
      }
      // (out of the top of her pill — of the several round a big tag, a lower one than the tag itself —, or of his own tag)
      const pill = src.kind === 'pill' && !it.trunkPill ? arr.wives[it.wives.indexOf(src)] : null;
      const y = uy + arr.ucy - (pill?.dy || 0) + src.h / 2;
      stem(q.st, ox + q.off * BIN, uy, depth + 1, [[x, y - 4, w0]], src);
    }
  };
  return { stem, person, piece, late };
}

/**
 * The trunk: the names of the line, the man at its top first (from the top down), each with the pills of his wives on the
 * bark beside it (pills: the man at the top's too), its outline, roots and bark. stretch: how much taller than its names need.
 */
function trunkPart(fam, { rtl, lang: l, slim }, S, { total, pills, stretch = 0 }) {
  const first = rtl ? 1 : -1;
  const kind = fam.trunkKind || 'plain';
  const chainTop = fam.chain.slice().reverse();
  // A compound name («محمد علي») stays on ONE line — two on the trunk would read as a son and his father: the trunk widens
  // for it (up to its limit) and the line shrinks before it ever wraps. A long trunk stands beside others, its width is what
  // makes every name small: there a name breaks before an epithet («محمد / الفقيه المقدم») — on a phone rather than the
  // trunk wider for it, on a wide screen only the longest.
  const long = chainTop.length >= LONG_TRUNK;
  const MAX = 150;
  const [part, air] = kind === 'plain' ? [0.82, 6] : [0.9, 9]; // (of its width, written on)
  const maxRoom = MAX * part - air;
  const numW = (p, fs) => (fam.numbers?.has(p.id) ? NUM_W * fs / TRUNK_FS2 : 0);
  const coupleOf = (p) => (fam.husbands?.has(p.id) ? fam.husbands.get(p.id) : undefined);
  const wrap = (text, size) => (text.includes(' ') ? wrapTo(text, size, 0).length > 2 ? wrapTo(text, size, textWidth(text, size) * 0.62) : wrapTo(text, size, 0) : [text]);
  const minLine = Math.max(0, ...chainTop.map((p, i) => {
    if (coupleOf(p) !== undefined) return 0;
    const text = leafName(p, l);
    if (long) {
      const need = (lines, size) => widthOfLines(lines, size) + numW(p, size);
      const [one, ...more] = waysToWrite(text);
      const whole = need(one, i === 0 ? 13.5 : 9.6);
      return Math.min(maxRoom, !more.length || (!slim && whole <= 112) ? whole : Math.min(...[one, ...more].map((w) => need(w, i === 0 ? 13.5 : READS))));
    }
    const least = i === 0 ? 13.5 : 11;
    const one = textWidth(text, least) + numW(p, least);
    return one <= maxRoom ? one : Math.max(...wrap(text, 12.5).map((x) => textWidth(x, 12.5)));
  }));
  const trunkW = Math.round(clamp(Math.max(kind === 'plain' ? 34 + Math.sqrt(total || 1) * 3.4 : 0, (minLine + air) / part, fam.minTrunkW || 0), 54, Math.max(MAX, fam.minTrunkW || 0)));
  const room = trunkW * part - air;
  // (as wide at its top as the stem it grows on as: what it carries)
  const tip = clamp(5 + Math.sqrt(total || 1) * 4.2, kind === 'plain' ? trunkW * 0.28 : 8, trunkW * 0.56);
  // A daughter the line passes through and her husband: one couple box across the trunk (his half on the side read first).
  const coupleName = (wife, husband, fs) => {
    const halves = [husband, wife].filter(Boolean).map((q) => {
      const text = leafName(q, l);
      const num = fam.numbers?.get(q.id) || 0;
      return { p: q, text, num, w: textWidth(text, fs) + (num ? NUM_W : 0) + 18, h: COUPLE_H };
    });
    const [him, ...her] = halves;
    const u = placeAround(him, her, wifeSlots('tag', her.length), first);
    him.cx = -u.ucx;
    if (her.length) her[0].cx = u.wives[0].dx - u.ucx;
    return { p: wife, husband, couple: halves, lines: [], fs, w: u.uw, h: COUPLE_H, joint: her.length ? her[0].cx + u.wives[0].ring[0] : null };
  };
  const names = chainTop.map((p, i) => {
    const husband = coupleOf(p);
    if (husband !== undefined) return coupleName(p, husband, i === 0 ? TRUNK_FS2 + 1 : TRUNK_FS2);
    const root = fam.honor && i === chainTop.length - 1;
    const base = i === 0 || root ? TRUNK_FS : TRUNK_FS2;
    const text = leafName(p, l);
    const num = numW(p, base);
    const n = { p };
    if (long) {
      // (in as few lines as let it be read well, else in those that make it biggest)
      const ways = waysToWrite(text).map((lines) => ({ lines, fs: Math.min(base, base * room / (widthOfLines(lines, base) + num)) }));
      Object.assign(n, ways.find((w) => w.fs >= Math.min(READS, base)) || ways.reduce((a, b) => (b.fs > a.fs + 0.3 ? b : a)));
      n.more = n.fs * MORE;
      n.pitch = n.fs + 1;
    } else {
      const one = textWidth(text, base) + num;
      n.lines = one * 10 / base > room ? wrap(text, base) : [text]; // (wrap only when even 10px would not fit)
      const widest = Math.max(...n.lines.map((x) => textWidth(x, base))) + num;
      n.fs = widest > room ? Math.max(10, base * room / widest) : base;
      n.more = n.fs;
      n.pitch = n.fs + 2;
    }
    if (num) n.num = fam.numbers.get(p.id);
    if (root) {
      // the root's honorific (his nickname) in small text under his name: «صلى الله عليه / وآله وسلم»
      const honor = (p.nameStatus || 'known') === 'known' && !p.hideKunya ? bi(p.nickname, l) : '';
      if (honor) {
        n.sub = wrapTo(honor, SUB_FS, room, 600);
        const wide = Math.max(...n.sub.map((x) => textWidth(x, SUB_FS, 600)));
        n.subFs = wide > room ? Math.max(7.5, SUB_FS * room / wide) : SUB_FS;
      }
    }
    return n;
  });
  // The pills of the trunk men's wives, on the bark beside their names: the first on the side read first, the second on the
  // other, then row by row down; the pills of a side one width. Level with his name when it fits between their rings with
  // NAME_AIR to spare — his name keeps its size — else just below it.
  const rows = new Map(); // names row → its trunk man, when he has pills here
  const onBark = [];
  for (const t of fam.trunk || []) {
    if (!t?.wives.length || (t.top && !pills)) continue;
    rows.set(names.length - 1 - t.index, t);
    t.slots = wifeSlots('seg', t.wives.length);
    t.wives.forEach((w, i) => { S.fresh(w); Object.assign(w, { text: leafName(w.p, l), depth: 0, side: true, onTrunk: true, sd: t.slots[i].side === 'first' ? first : -first, row: t.slots[i].row }); onBark.push(w); });
    sizeAround('seg', t, t.wives);
    t.rowsOf = segRows(t.wives, t.slots);
    t.below = false;
  }
  const nameFoot = (n) => (n.lines.length - 1) * n.pitch + n.fs * 0.6 + (n.sub ? n.sub.length * (n.subFs + 4) + 2 : 0);
  const dropOf = (n, t) => (t.below ? nameFoot(n) + ROW_GAP + t.rowsOf.pitch[0] / 2 : 0);
  /** y of every name from the top down; T.push: how much lower a row stands than it would, T.foot: how far below its name its side shoots start (see shoots). */
  const layNames = () => {
    const { push, foot } = T;
    let y = kind === 'base' || kind === 'carrier' ? 32 : Math.max(25, shoulder(kind, trunkW, T.tip) * 0.8 + 14);
    const spread = names.length > 1 ? stretch / (names.length - 1) : 0;
    let bandEnd = kind === 'base' || kind === 'carrier' ? FADE : -Infinity; // (the feet of a fork fade into its top)
    names.forEach((n, row) => {
      if (foot[row - 1]) y = Math.max(y, names[row - 1].y + foot[row - 1] + n.fs + 2);
      y += (push[row] || 0) + (row ? spread : names.length > 1 ? 0 : stretch);
      if (n.couple) { n.y = Math.max(y + 4, bandEnd + MAN_GAP + n.h / 2); y = n.y + n.h / 2 + 14; return; }
      const t = rows.get(row);
      const drop = t ? dropOf(n, t) : 0;
      const top = t ? (t.below ? -n.fs * 0.6 : t.rowsOf.band[0]) : 0;
      n.y = t ? Math.max(y, bandEnd + MAN_GAP - top) : y;
      // (a name on two lines: more air round it than between them)
      y = n.y + (n.lines.length - 1) * n.pitch + n.fs + 2 + (!long ? 7 : n.lines.length > 1 || names[row + 1]?.lines.length > 1 ? 9 : 5.5);
      if (n.sub) {
        n.subY = n.sub.map((_, j) => n.y + n.fs * 0.5 + 6 + n.subFs * 0.5 + j * (n.subFs + 4));
        y += n.sub.length * (n.subFs + 4) + 2;
      }
      if (t) { n.band = [n.y + top, n.y + drop + t.rowsOf.band[1]]; bandEnd = n.band[1]; y = Math.max(y, bandEnd + 8); }
    });
    const lastFoot = foot[names.length - 1] ? names[names.length - 1].y + foot[names.length - 1] : 0;
    return Math.max(kind === 'plain' ? 96 : 60, Math.round(Math.max(y, lastFoot + 8) + (kind === 'plain' ? 26 : 22)));
  };
  const nameFits = (n, t) => {
    if (n.couple) return true;
    const clear = Math.min(...t.wives.filter((w) => w.row === 0).map((w) => Math.abs(w.x) - w.w / 2)) - JOINT_R - NAME_AIR;
    return (Math.max(...n.lines.map((x, i) => textWidth(x, i ? n.more : n.fs))) + (n.num ? NUM_W * n.fs / TRUNK_FS2 : 0)) / 2 <= clear;
  };
  const T = { names, trunkW, rows, onBark, kind, beside: rows.has(0), tip, push: [], foot: [] };
  /** The trunk with its names where they stand (again, once its top has its width, or a side shoot has pushed some down). */
  T.set = (top = T.tip) => {
    T.tip = top;
    for (let pass = 0; pass <= rows.size; pass++) {
      T.trunkH = layNames();
      T.edge = trunkEdge(kind, trunkW, T.trunkH, T.tip);
      for (const [row, t] of rows) {
        const n = names[row];
        const wide = new Map();
        for (const w of t.wives) wide.set(w.sd, Math.max(wide.get(w.sd) || 0, textWidth(w.text, w.fs) + 16));
        for (const w of t.wives) {
          const y = n.y + dropOf(n, t) + t.rowsOf.pitch.slice(0, w.row).reduce((s, x) => s + x, 0);
          // (on the bark: touching it all along her height — at its narrowest, biting BITE into it —, or PARTED from it, at its widest)
          const at = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => T.edge.half(y + k * w.h / 8));
          const inner = w.divorced ? Math.max(...at) + PARTED : Math.min(...at) - BITE;
          const W = wide.get(w.sd); const r = w.h / 2; const e = w.divorced ? PARTED_R : 0;
          Object.assign(w, { x: w.sd * (inner + W / 2), y, w: W, corners: w.sd > 0 ? [e, r, r, e] : [r, e, e, r], ring: w.divorced ? null : [-w.sd * W / 2, 0] });
        }
      }
      const misfits = [...rows].filter(([row, t]) => !t.below && !nameFits(names[row], t));
      if (!misfits.length) break;
      for (const [, t] of misfits) t.below = true;
    }
    return T;
  };
  return T.set();
}

/**
 * The side shoots: what grows beside an ancestor's name on the trunk. His wives' pills are on the bark there (trunkPart):
 * each one's children on a stem of her own, up out of her pill, as every mother's. His children of no drawn mother grow
 * from the trunk itself, under the pills — a leaf each, or a branch (a short family, a daughter with children) —, the first
 * on the side read first, the second on the other … Row by row from the top down: a name comes down until everything
 * beside it finds its place under what stands above it — and that makes the trunk taller, its bark leaner beside the names
 * above, where a pill may have to leave its name's side: from the top again, until nothing moves.
 * above: what stands over the trunk (its outline) besides its own crown — the trunks of a fork, and all that grows on them
 * (layoutForked) —, as boxes [x0, x1, y0, y1].
 */
function shoots(fam, o, S, T, out, above = null) {
  const first = o.rtl ? 1 : -1;
  const N = 260;
  const men = (fam.trunk || []).slice().reverse().filter((t) => t && (!t.top || t.shootsHere)).map((t) => {
    const row = T.names.length - 1 - t.index;
    return { t, row, kids: t.children || [], pills: T.rows.has(row) ? t.wives : [] };
  });
  if (!men.some((m) => m.kids.length)) return;
  for (const { kids, pills } of men) {
    for (const c of kids) S.prep(c, 0);
    for (const w of pills) {
      const own = kids.filter((c) => c.mother === w);
      if (own.length) Object.assign(w, { trunkPill: true, kidsOf: own, weight: 1 + own.reduce((s, c) => s + c.weight, 0), arrs: [{ mw: w.w, corners: null, wives: [], uw: w.w, uh: w.h, ucx: 0, ucy: 0 }] });
    }
  }
  const thick = (w) => 2.2 + Math.min(4 + w * 0.03, w * 0.45);
  S.arrange(thick);
  const grow = grower({ first, thick });
  const { root } = out;
  // (crown[side][column out from the axis]: how low the crown comes there, and in settle, under: the rows above too; reach: how far out the crown goes)
  const crown = { 1: row(N, FAR), [-1]: row(N, FAR) };
  const reach = { 1: 22, [-1]: 22 };
  if (root) {
    for (let b = 0; b < root.n; b++) {
      if (root.lo[b] >= FAR) continue;
      const s = b >= root.ab ? 1 : -1; const i = s > 0 ? b - root.ab : root.ab - 1 - b;
      if (i < N) crown[s][i] = root.lo[b];
      reach[s] = Math.max(reach[s], i);
    }
  }
  for (const [x0, x1, , y] of above?.(T.edge) || []) {
    for (const [s, a, b] of [[1, x0, x1], [-1, -x1, -x0]]) {
      for (let i = Math.max(0, Math.floor(a / BIN)); i <= Math.min(N - 1, b / BIN); i++) { crown[s][i] = Math.min(crown[s][i], -y); reach[s] = Math.max(reach[s], i); }
    }
  }
  /** What grows beside the trunk, column by column out from x0 on side s: {n, hi, lo} from its own height. */
  const shape = (B, s) => ({ n: B.n, hi: (b) => B.hi[s > 0 ? b : B.n - 1 - b] + B.rise, lo: (b) => B.lo[s > 0 ? b : B.n - 1 - b] + B.rise });
  const leaf = (q) => ({ n: q.n, hi: (b) => q.hi[b], lo: (b) => q.lo[b] });
  /** How much too high it stands at height y under what is there (low). */
  const over = (low, s, x0, { n, hi, lo }, y) => {
    let v = -FAR;
    for (let b = 0, e = Math.floor(x0 / BIN); b < n; b++, e++) if (lo(b) < FAR && e < N - 1) v = Math.max(v, y + hi(b) + GAP - Math.min(low[s][e], low[s][e + 1]));
    return v;
  };
  const hang = (low, s, x0, { n, lo }, y) => {
    for (let b = 0, e = Math.floor(x0 / BIN); b < n; b++, e++) if (lo(b) < FAR && e < N - 1) for (const i of [e, e + 1]) if (y + lo(b) < low[s][i]) low[s][i] = y + lo(b);
  };
  /** A branch in the frame that suits its place best: not wider than the crown where it can, and lifting its row as little as it can. */
  const branch = (it, s, low, x0, y) => {
    let best = null;
    for (const w of WIDTHS) {
      if (w > 90 && best) break;
      const B = grow.unit(it, w, s > 0 ? 'L' : 'R');
      if (!B || (best && best.B === B)) continue;
      const f = shape(B, s);
      const v = Math.max(0, over(low, s, x0, f, y)) * 1.1 + Math.max(0, x0 / BIN + w - reach[s]) * 6 + w * 0.8;
      if (!best || v < best.v) best = { v, B, f };
    }
    return best;
  };
  const inner = (w) => Math.abs(w.x) - w.w / 2;
  /** Half the width of the trunk at height y, or of the couple box across it there. */
  const halfAt = (y) => Math.max(T.edge.half(-y), ...T.names.map((n) => (n.couple && Math.abs(n.y + y) < n.h / 2 + GAP ? n.w / 2 + GAP : 0)));
  /** Where what leaves the trunk itself at height y starts, out from its axis: at its edge there — a branch clear of it all the way up (the base of a fork widens at its top). */
  const edgeAt = (y, f = null) => {
    let e = halfAt(y);
    if (f) for (let v = 4, up = Math.max(...Array.from({ length: f.n }, (_, b) => f.hi(b))); v < up; v += 4) e = Math.max(e, halfAt(y + v));
    return e - 1;
  };
  let spots = [];
  /** Every row in its place, from the top down: true when none of them had to move. */
  const settle = () => {
    let still = true;
    let under = crown;
    spots = [];
    for (const { t, row, kids, pills } of men) {
      const n = T.names[row];
      const own = kids.filter((c) => !pills.includes(c.mother));
      for (let pass = 0; pass < 16; pass++) {
        const low = { 1: under[1].slice(), [-1]: under[-1].slice() };
        const here = [];
        let short = 0;
        let moved = false;
        for (const w of pills) {
          const [s, x0, y] = [w.sd, inner(w), -w.y];
          const { B, f } = (w.kidsOf && branch(w, s, low, x0, y)) || { f: { n: Math.ceil(w.w / BIN), hi: () => w.h / 2, lo: () => -w.h / 2 } };
          const v = over(low, s, x0, f, y) - (B || !w.row ? 0 : GAP); // (his pills one above the other: ROW_GAP apart)
          // (a lower row of his pills moves down by itself, the first with his name)
          if (w.row && v > 0.5) { t.rowsOf.pitch[w.row - 1] += v + 0.5; t.rowsOf.band[1] += v + 0.5; moved = true; break; }
          short = Math.max(short, v);
          hang(low, s, x0, f, y);
          if (B) here.push({ w, s, y, B });
        }
        if (moved && pass < 15) { still = false; T.set(); continue; }
        const y0 = -(pills.length ? n.band[1] + 5 : n.couple ? n.y + n.h / 2 + 5 + (n.w / 2 > T.edge.half(n.y + n.h / 2) ? 14 : 0) : n.y + 4); // (under a couple box that stands out over the trunk's edge the wood rises only past it)
        const last = { 1: FAR, [-1]: FAR };
        own.forEach((c, j) => {
          const s = (j % 2 ? -1 : 1) * first;
          const top = Math.min(y0, last[s] - 3);
          const { B, f } = isLeaf(c) ? { f: leaf(grow.leafPrint(c, 0)) } : branch(c, s, low, edgeAt(top), top);
          const x0 = edgeAt(top, (B || n.couple) && f);
          const y = Math.min(top, top - over(low, s, x0, f, top));
          // (the first on each side: beside his name, or the name comes down to it — his own pills come down with it)
          if (j < 2) short = Math.max(short, over(under, s, x0, f, top) - 6);
          hang(low, s, x0, f, y);
          last[s] = y;
          here.push({ c, t, s, y, B, f });
        });
        const foot = Math.max(0, ...here.filter((q) => q.c).map((q) => -q.y - n.y));
        if (Math.abs(foot - (T.foot[row] || 0)) > 0.5) still = false;
        T.foot[row] = foot;
        if (short > 0.5 && pass < 15) { still = false; T.push[row] = (T.push[row] || 0) + short + 0.5; T.set(); continue; }
        T.set();
        spots.push(...here);
        under = low;
        break;
      }
    }
    return still;
  };
  for (let round = 0; round < 8 && !settle(); round++);
  const g = grown(out, grow, { side: true });
  for (const { c, w, s, y, B, f, t } of spots) {
    if (w) { const x0 = inner(w); g.person(B, s > 0 ? x0 : -(x0 + B.n * BIN), -w.y, 0, -1, { s, kept: true }); continue; }
    const e = edgeAt(y, (B || T.names[T.names.length - 1 - t.index]?.couple) && f);
    const x0 = s * (edgeAt(y) - 3); // (from its edge out)
    const [ex, ey] = B ? [(s > 0 ? e : -(e + B.n * BIN)) + B.cx - s * (B.uw / 2 - 5), y + B.rise + B.enter] : [s * (e + TWIG[0]), y + TWIG[1]];
    const dir = B ? [s, 0.12] : [s * Math.cos(PHIS[0]), Math.sin(PHIS[0])];
    const len = Math.hypot(ex - x0, ey - y) || 1;
    if (!B) Object.assign(c, { base: [ex, -ey], axis: [dir[0], -dir[1]], ang: Math.atan2(-dir[1], dir[0]), x: ex + dir[0] * c.L / 2, y: -(ey + dir[1] * c.L / 2), side: true });
    g.piece({ kind: 'side', depth: 1, bunch: -1, from: t, to: c, pts: bezier([[x0, y], [x0 + s * len * 0.42, y + 0.5], [ex - dir[0] * len * 0.35, ey - dir[1] * len * 0.35], [ex + (B ? 0 : dir[0] * 2), ey + (B ? 0 : dir[1] * 2)]], B ? 3.6 : 2.8, B ? 3 : 1.4) });
    if (B) g.person(B, s > 0 ? e : -(e + B.n * BIN), y + B.rise, 0, -1);
  }
}

/** The convex outline of some points, in order. */
function hullOf(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length > 1) { const [a, b] = [h[h.length - 2], h[h.length - 1]]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; h.pop(); }
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}
/** The curves of a crown: how full its dome is and its underside (2: an ellipse; more: squarer), and how high and how deep for half its width. */
export const DOME = [2.25, 0.62];
export const UNDER = [2.5, 0.34];
/** How far a curve has left its flat middle, u of the way out to its edge (0 … 1). */
const drop = (u, p) => 1 - Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, u), p)), 1 / p);
/**
 * The crown of a tree: ONE proper shape round everybody of it — a dome, its sides straight down, rounded in under to the
 * trunk —, whatever grows where: of all those that hold these points ([x, y], y down; the trunk's top at 0) the one the tree
 * reads best in on its screen, close round its people, no wider than it is high where that costs no name its size, and its
 * middle near the trunk. below: how much of the tree stands under y = 0;
 * more: what counts as height besides; least: how wide it is drawn anyway. → {x, a: its middle, half its width; top, up: where
 * its dome starts and how high it is; foot, down: where it rounds in, and how deep; y0, y1: its highest and lowest point; v:
 * how good}
 */
export function crownFor(points, fit, { below = 0, more = 0, least = 0 } = {}) {
  const hull = hullOf(points);
  let [x0, x1] = [Infinity, -Infinity];
  for (const [x] of hull) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  let best = null;
  for (const near of [0, 0.25, 0.5, 0.75, 1]) {
    const x = (x0 + x1) / 2 * (1 - near);
    for (const wider of [0, 0.03, 0.07, 0.12, 0.18, 0.25, 0.34, 0.45]) {
      const a = Math.max(Math.max(x1 - x, x - x0) * (1 + wider) + 1, 34);
      if (Math.abs(x) > a * 0.4) continue; // (it stands on its trunk)
      const [up, down] = [a * DOME[1], a * UNDER[1]];
      let [y0, y1] = [Infinity, -Infinity];
      for (const [px, py] of hull) {
        const u = Math.abs(px - x) / a;
        y0 = Math.min(y0, py - up * drop(u, DOME[0]));
        y1 = Math.max(y1, py + down * drop(u, UNDER[0]));
      }
      const slack = Math.max(0, up + down - (y1 - y0)); // (a low wide crown: no straight sides)
      y0 -= slack / 2; y1 += slack / 2;
      const h = LOBE - y0 + Math.max(below, y1 + LOBE) + more;
      const v = worth(Math.max(least, (a + LOBE + PAD) * 2), h, fit) - Math.abs(x / a) ** 3 - 0.2 * Math.max(0, 2 * a / (y1 - y0) - 1) - 0.1 * (y1 - y0 - up - down) / (y1 - y0);
      if (!best || v > best.v) best = { x, a, top: y0 + up, up, foot: y1 - down, down, y0, y1, v };
    }
  }
  return best;
}
/** The corners of a box, EDGE beyond it. */
const cornersOf = ([a, b, c, d]) => [[a - EDGE, c - EDGE], [b + EDGE, c - EDGE], [a - EDGE, d + EDGE], [b + EDGE, d + EDGE]];
/** The top of its trunk, in the crown however few its people are, however high they stand — of a fork's, a tall column, down to where it is as wide as that: its crown sits on it. */
const trunkTop = ({ kind, W, S }) => (kind === 'fork' ? [-nameHalf(kind, W) * 0.9, nameHalf(kind, W) * 0.9, -30, S * 0.75] : [-10, 10, -14, 2]);
/** The points a layout's crown holds: everybody of it, its wood, the top of its trunk. */
const crownPoints = (lay) => { const boxes = coverOf(lay, 0, true); return (boxes.length ? [...boxes, trunkTop(lay.edge)] : boxes).flatMap(cornersOf); };
/** A crown in slices, as boxes [x0, x1, y0, y1], its lobes too. */
const slicesOf = ({ x, a, top, up, foot, down, y0, y1 }) => {
  const out = []; const N = 10;
  const half = (y) => (y < top ? a * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, (top - y) / up), DOME[0])), 1 / DOME[0]) : y > foot ? a * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, (y - foot) / down), UNDER[0])), 1 / UNDER[0]) : a);
  for (let i = 0; i < N; i++) { const [p, q] = [y0 + (y1 - y0) * i / N, y0 + (y1 - y0) * (i + 1) / N]; const w = Math.max(half(p), half(q), half((p + q) / 2)) + LOBE; out.push([x - w, x + w, p - (i ? 0 : LOBE), q + (i < N - 1 ? 0 : LOBE)]); }
  return out;
};
/** The box of every crown of a layout, its lobes too: [x0, x1, y0, y1]. */
const crownsOf = (lay) => (lay.parts || [{ lay, dx: 0, dy: 0 }]).filter((pt) => pt.lay.crown).map(({ lay: { crown: c }, dx, dy }) => [c.x - c.a - LOBE + dx, c.x + c.a + LOBE + dx, c.y0 - LOBE + dy, c.y1 + LOBE + dy]);

/** The layout: its bounds, the trunk's outline, roots and bark lines. */
function finish(fam, T, S, out, fit) {
  const { trunkW, trunkH: H, edge } = T;
  const hw = trunkW / 2;
  const rr = rootsReach(trunkW);
  const root = (...p) => ribbon(bezier(p.slice(0, 4), p[4], p[5], 8));
  const roots = [
    root([-hw * 1.1, H - 2], [-hw - rr * 0.4, H + 2], [-hw - rr * 0.7, H + 4], [-hw - rr, H + 7], 7, 1.2),
    root([hw * 1.1, H - 2], [hw + rr * 0.4, H + 2], [hw + rr * 0.7, H + 4], [hw + rr, H + 7], 7, 1.2),
    root([-hw * 0.4, H], [-hw * 0.6, H + 4], [-hw * 0.9, H + 8], [-hw - rr * 0.16, H + 10], 5, 1),
    root([hw * 0.5, H], [hw * 0.7, H + 4], [hw * 0.95, H + 8], [hw + rr * 0.22, H + 10], 5, 1),
  ];
  const line = (k, y0, y1) => { const at = (y) => `${r1(k * edge.half(y))} ${r1(y)}`; return `M${at(y0)}C${at(y0 + (y1 - y0) * 0.33)} ${at(y0 + (y1 - y0) * 0.66)} ${at(y1)}`; };
  const bark = [line(-0.78, Math.min(edge.S * 0.9, H * 0.4), H * 0.92), line(0.8, Math.min(edge.S * 1.1, H * 0.45), H * 0.95)];
  const items = [...S.all, ...T.onBark].filter((it) => it.x !== undefined);
  const lay = { fam, items, bunches: out.bunches, wood: out.wood, trunk: edge.d(), edge, roots, bark, names: T.names, trunkW, trunkH: H, root: out.root || null, fadeY: [-2, Math.min(edge.S + 16, fadeEnd(H))] };
  const foot = edge.kind === 'plain' ? hw + rr + 2 : hw * 1.2;
  let [x0, x1, y0, y1] = [-foot, foot, -4, H + GROUND];
  for (const [a, b, c, d] of coverOf(lay)) { x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, c); y1 = Math.max(y1, d); }
  const round = crownPoints(lay);
  if (round.length) lay.crown = crownFor(round, fit, { below: H + GROUND });
  for (const [a, b, c, d] of crownsOf(lay)) { x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, c); y1 = Math.max(y1, d); }
  lay.bbox = { x: x0 - PAD, y: y0 - PAD, w: x1 - x0 + PAD * 2, h: y1 - y0 + PAD };
  return lay;
}

/** What a layout covers, as boxes [x0, x1, y0, y1]: every name, leaf and pill — of the crown: with so much `air` round it —, the wood, the trunk's column. crown: only what its crown holds. */
function coverOf(lay, air = 0, crown = false) {
  const out = [];
  const add = (it, x0, x1, y0, y1) => { const m = it.side ? 1 : 1 + air; out.push([x0 - m, x1 + m, y0 - m, y1 + m]); };
  for (const it of lay.items) {
    if (crown && it.side) continue;
    if (!isLeaf(it)) { add(it, it.x - it.w / 2, it.x + it.w / 2, it.y - it.h / 2, it.y + it.h / 2); continue; }
    const [ax, ay] = it.axis;
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [u, v] of leafOutline(it.L, it.H)) { const x = it.base[0] + u * ax - v * ay; const y = it.base[1] + u * ay + v * ax; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    add(it, x0, x1, y0, y1);
  }
  for (const w of lay.wood) if (!crown || (w.kind !== 'side' && w.bunch)) for (let i = 1; i < w.pts.length; i++) { const [p, q] = [w.pts[i - 1], w.pts[i]]; const e = Math.max(p[2], q[2]) / 2; out.push([Math.min(p[0], q[0]) - e, Math.max(p[0], q[0]) + e, Math.min(p[1], q[1]) - e, Math.max(p[1], q[1]) + e]); }
  if (crown) return out;
  for (const n of lay.names) if (n.couple) out.push([-n.w / 2 - 1, n.w / 2 + 1, n.y - n.h / 2 - 1, n.y + n.h / 2 + 2]);
  // (its trunk: a column, and the shoulders above it, slice by slice)
  const hw = lay.trunkW / 2; const S = lay.edge.S || 0;
  out.push([-hw, hw, S - 2, lay.trunkH]);
  for (let k = 1; k <= 4 && S; k++) { const half = lay.edge.half(S * k / 4); out.push([-half, half, S * (k - 1) / 4, S * k / 4]); }
  return out;
}

const FORK_GAP = 16;
/**
 * A trunk that forks (two or more sons whose lines each go on long before they branch: forkOf): each of its trunks is laid
 * out as a tree of its own, then stood on the base side by side — the first-born on the side read first —, as near its
 * neighbour as what they cover allows, and joined to the base by its foot. A trunk that forks again carries its own fork.
 */
function layoutForked(fam, o, { stretch = 0 } = {}) {
  const sub = (f, extra = {}) => ({ index: fam.index, head: f.head, chain: f.chain, top: f.top, trunk: f.trunk, items: f.items, forks: f.forks, husbands: f.husbands, numbers: fam.numbers, ...extra });
  const baseKind = fam.trunkKind ? 'carrier' : 'base';
  // (its trunks stand side by side: each crown as narrow as its share of the screen)
  const share = (m) => ({ ...o, fit: { ...o.fit, w: o.fit.w * 0.45 * m, h: o.fit.h * 0.6, tall: 0.25 } });
  const half = { ...o, fit: { ...o.fit, w: o.fit.w * 0.6 } };
  const grown1 = (f, k, m = 1) => (f.forks?.length ? layoutForked(sub(f, { trunkKind: 'fork' }), half, { stretch: k }) : layoutTree(sub(f, { trunkKind: 'fork' }), share(m), { stretch: k }));
  const flip = (list) => (o.rtl ? list.slice().reverse() : list.slice());
  const lines = flip(fam.forks); // (from the left)
  /** What there is to know of a trunk laid out, taken at once: a layout writes its places on the people themselves, the next one over them. (low, deep: how far below its top its people reach, and its crown.) */
  const shapeOf = (f, k = 0, m = 1) => {
    const lay = grown1(f, k, m);
    const low = Math.max(0, ...lay.items.filter((it) => !it.side).map((it) => it.y + (it.h || 24) / 2 + CANOPY));
    const crowns = crownsOf(lay);
    return { m, lay, trunkW: lay.trunkW, trunkH: lay.trunkH, cost: lay.cost || 0, cover: coverOfAll(lay, CANOPY * 0.5), crowns, deep: Math.max(0, ...crowns.map((c) => c[3])), leafy: (lay.parts || [{ lay, dx: 0, dy: 0 }]).flatMap((pt) => (pt.lay.crown ? slicesOf(pt.lay.crown).map(([a, b, c, d]) => [a + pt.dx, b + pt.dx, c + pt.dy, d + pt.dy]) : [])), low };
  };
  /** Where they stand, as near each other as what they cover allows — roomy: their crowns too —: the feet of all on one line, part i's top at −H_i − k[i]. */
  const stand = (order, k, roomy = false) => {
    const top = (i) => -order[i].trunkH - k[i];
    const X = [];
    let [x0, x1, y0] = [Infinity, -Infinity, Infinity];
    order.forEach((s, i) => {
      let x = 0;
      for (let j = 0; j < i; j++) {
        let need = (order[j].trunkW + s.trunkW) / 2 + FORK_GAP;
        const meet = (A, B, air) => {
          for (const a of A) for (const b of B) {
            if (a[2] + top(j) - 4 > b[3] + top(i) || b[2] + top(i) - 4 > a[3] + top(j)) continue;
            need = Math.max(need, a[1] - b[0] + air);
          }
        };
        meet(order[j].cover, s.cover, 8);
        if (roomy) { meet(order[j].leafy, s.leafy, 6); meet(order[j].leafy, s.cover, 2); meet(order[j].cover, s.leafy, 2); }
        x = Math.max(x, X[j] + need);
      }
      X.push(x);
      for (const [a, b, c] of [...s.cover, ...s.crowns]) { x0 = Math.min(x0, a + x); x1 = Math.max(x1, b + x); y0 = Math.min(y0, c + top(i)); }
      if (k[i]) y0 = Math.min(y0, top(i));
    });
    return { X, w: x1 - x0, h: -y0 };
  };
  // A trunk whose crown spreads over its neighbour's place stands taller, its names a little further apart, so that its
  // people clear the neighbour's, or its whole crown the other: on a phone the trunks then stand close together, and every
  // name is bigger. (A crown of many people is tried narrow and wide.)
  const none = lines.map(() => 0);
  const shapes = lines.map((f) => { const s = shapeOf(f); return s.lay.parts || s.lay.items.length < 8 ? [s] : [s, shapeOf(f, 0, 1.6), shapeOf(f, 0, 2.4)]; });
  const tight = { ...o.fit, tall: o.fit.tall * 0.4 }; // (names side by side in columns: width is what makes them small)
  // (each crown clear of its neighbours — worth a taller trunk, and names a little smaller —, else one behind the other)
  const judge = (pick, k) => [false, true].map((roomy) => {
    const at = stand(pick, k, roomy);
    return { pick, k, roomy, v: worth(at.w + PAD * 2, at.h + 200 + pick.reduce((t, { cost }) => t + cost, 0), tight) + (roomy ? 0.1 : 0) };
  }).reduce((a, b) => (b.v > a.v ? b : a));
  let best = judge(shapes.map(([s]) => s), none);
  for (let round = 0; round < 3; round++) {
    const from = best;
    shapes.forEach((list, i) => {
      for (const s of list) {
        const pick = from.pick.slice(); pick[i] = s;
        const lifts = [i - 1, i + 1].filter((j) => pick[j]).flatMap((j) => [[pick[j].cover, s.low + 8], [pick[j].crowns, s.deep + 6]].map(([over, y]) => Math.ceil(Math.max(0, ...over.map((c) => -c[2])) + pick[j].trunkH + from.k[j] + y - s.trunkH)));
        for (const k of new Set([from.k[i], ...lifts])) {
          if (k < from.k[i] || k > 220 || (k === from.k[i] && s === from.pick[i])) continue;
          const ks = from.k.slice(); ks[i] = k;
          const at = judge(pick, ks);
          if (at.v > best.v + 0.02) best = at;
        }
      }
    });
    if (best === from) break;
  }
  // (laid out afresh as chosen — the last shape tried has left its places on the people)
  const chosen = best.pick.map((s, i) => (best.k[i] || shapes[i].length > 1 ? shapeOf(lines[i], best.k[i], s.m) : s));
  const order = chosen.map((s) => s.lay);
  const { X } = stand(chosen, none, best.roomy);
  const mid = (X[0] + X[X.length - 1]) / 2;
  for (let i = 0; i < X.length; i++) X[i] = Math.round((X[i] - mid) * 10) / 10;
  const foot = order.map((x) => x.trunkW * FOOT);
  const sumW = foot.reduce((t, w) => t + w, 0);
  /**
   * How they stand on the base (its outline): it widens a little at its top (a collar), which carries their feet side by side
   * (s: from where to where); each leans out from its foot to its place, then rises straight (the crotch: G high) — its top at `tops`.
   */
  const crotch = (edge) => {
    const s = [-edge.W * 0.56];
    for (const w of foot) s.push(s[s.length - 1] + edge.W * 1.12 * w / sumW);
    const G = Math.round(clamp(Math.max(...X.map((x, i) => Math.abs(x - (s[i] + s[i + 1]) / 2))) * 2.6, 54, 200));
    return { G, tops: order.map((x) => -G - x.trunkH), rising: order.map((x, i) => (x.parts ? trunkEdge('carrier', x.trunkW, x.trunkH) : x.edge).rising(edge, X[i], -G - x.trunkH, G, s[i], s[i + 1])) };
  };
  /** … and all they and their trees cover above it (what grows beside the base itself stays under them: shoots). */
  const above = (edge) => {
    const { tops, rising } = crotch(edge);
    return [
      ...chosen.flatMap((c, i) => c.cover.map(([a, b, y0, y1]) => [a + X[i], b + X[i], y0 + tops[i], y1 + tops[i]])),
      ...rising.flatMap((d) => outlinePoly(d).filter((q) => q[1] <= 0).map((q, i, list) => { const p = list[i && i - 1]; return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; })),
    ];
  };
  // (the base trunk: no crown of its own; as wide as the feet of the trunks it carries)
  const own = sub(fam, { items: [], forks: null, honor: fam.honor, minTrunkW: Math.round(Math.min(340, sumW * 0.86)), trunkKind: baseKind });
  const topMan = own.trunk[own.trunk.length - 1];
  if (topMan) topMan.shootsHere = true;
  const base = layoutTree(own, o, { stretch, above });
  const hb = base.trunkW / 2;
  const H = base.trunkH;
  const { G, tops, rising } = crotch(base.edge);
  const P = (x, y) => `${r1(x)} ${r1(y)}`;
  // (the outlines of a trunk that forks again, laid out at its own origin: moved to its place — absolute M / L / C)
  const moved = (d, dx, dy) => { let k = 0; return d.replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (v) => String(r1(Number(v) + (k++ % 2 ? dy : dx)))); };
  const trunks = [trunkEdge('base', base.trunkW, H).d()];
  const root = (...p) => ribbon(bezier(p.slice(0, 4), p[4], p[5], 8));
  const roots = [
    root([-hb * 1.05, H - 2], [-hb * 1.3, H + 2], [-hb * 1.5, H + 4], [-hb * 1.75, H + 7], 7, 1.2),
    root([hb * 1.05, H - 2], [hb * 1.3, H + 2], [hb * 1.5, H + 4], [hb * 1.75, H + 7], 7, 1.2),
    root([-hb * 0.4, H], [-hb * 0.55, H + 4], [-hb * 0.75, H + 8], [-hb * 1.0, H + 10], 5, 1),
    root([hb * 0.5, H], [hb * 0.62, H + 4], [hb * 0.82, H + 8], [hb * 1.06, H + 10], 5, 1),
  ];
  const bark = base.bark.slice();
  const parts = [{ lay: base, dx: 0, dy: 0 }];
  const fades = [null];
  order.forEach((lay, i) => {
    const W = lay.trunkW; const h = lay.trunkH;
    const x = X[i]; const y = tops[i];
    trunks.push(rising[i]);
    bark.push(
      `M${P(x - W * 0.24, y + h * 0.06)}C${P(x - W * 0.2, y + h * 0.4)} ${P(x - W * 0.3, y + h * 0.75)} ${P(x - W * 0.36, -G + 6)}`,
      `M${P(x + W * 0.27, y + h * 0.1)}C${P(x + W * 0.23, y + h * 0.45)} ${P(x + W * 0.31, y + h * 0.78)} ${P(x + W * 0.38, -G + 4)}`);
    if (!lay.parts) { parts.push({ lay, dx: x, dy: y, from: 0 }); fades.push(null); return; }
    // A trunk that forks again: its own base is this trunk's part; the trunks of its fork follow, moved with it.
    const k0 = parts.length;
    parts.push({ lay: lay.parts[0].lay, dx: x, dy: y, from: 0, carrier: true });
    fades.push([y - 3, y + FADE - 4]);
    lay.parts.slice(1).forEach((pt, j) => {
      parts.push({ lay: pt.lay, dx: x + pt.dx, dy: y + pt.dy, from: k0 + pt.from, ...(pt.carrier ? { carrier: true } : {}) });
      trunks.push(moved(lay.trunks[j + 1], x, y));
      fades.push(lay.fades[j + 1] ? [y + lay.fades[j + 1][0], y + lay.fades[j + 1][1]] : null);
    });
    bark.push(...lay.bark.slice(lay.parts[0].lay.bark.length).map((d) => moved(d, x, y)));
  });
  // The lists of the whole tree (each part's in order) and where each part's start.
  const items = []; const names = []; const bunches = [];
  for (const pt of parts) {
    pt.k0 = items.length; pt.n0 = names.length; pt.b0 = bunches.length;
    items.push(...pt.lay.items); names.push(...pt.lay.names); bunches.push(...pt.lay.bunches);
  }
  const lay = { fam, parts, forked: true, items, names, bunches, wood: [], trunk: trunks[0], trunks, fadeY: [-3, FADE - 4], fades, roots, bark, edge: base.edge, trunkW: base.trunkW, trunkH: H };
  let [x0, x1, y0] = [-hb * 1.8, hb * 1.8, Infinity];
  for (const [a, b, c] of [...coverOfAll(lay), ...crownsOf(lay)]) { x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, c); }
  lay.bbox = { x: x0 - PAD, y: y0 - PAD, w: x1 - x0 + PAD * 2, h: H + GROUND - y0 + PAD };
  return lay;
}
/** What a layout covers, all its parts where they stand. */
export const coverOfAll = (lay, air = 0) => (lay.parts ? [...lay.parts.flatMap((pt) => coverOf(pt.lay, air).map(([a, b, c, d]) => [a + pt.dx, b + pt.dx, c + pt.dy, d + pt.dy])), ...lay.trunks.slice(1).flatMap((d) => slicesOfTrunk(d))] : coverOf(lay, air));
/** A trunk that leans out of the one it rises from, slice by slice. */
function slicesOfTrunk(d, step = 8) {
  const poly = outlinePoly(d); const ys = poly.map((q) => q[1]); const out = [];
  for (let y = Math.min(...ys); y < Math.max(...ys); y += step) {
    let [x0, x1] = [Infinity, -Infinity];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length]; const [lo, hi] = p[1] < q[1] ? [p, q] : [q, p];
      if (hi[1] < y || lo[1] > y + step) return;
      for (const t of [Math.max(lo[1], y), Math.min(hi[1], y + step)]) { const x = lo[0] + (hi[0] - lo[0]) * (t - lo[1]) / (hi[1] - lo[1] || 1); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    });
    if (x1 > x0) out.push([x0, x1, y, y + step]);
  }
  return out;
}
