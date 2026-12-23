// The rules every family tree of the home page keeps (docs/SPEC.md §7.2 «How the trees grow»), measured on a finished
// layout — where every name stands, how big its shape is and what is written there, the outlines of the wood, the trunks, the
// grounds and the crowns that are drawn (js/views/tree-layout.js, tree-shapes.js) — and held against the family it is for
// (js/views/home-tree.js). Whose wood it is, the layout says, and `joined` holds that against where it starts and ends; that
// tags and leaves are drawn at these sizes, the browser checks see (./e2e/smoke.mjs). ONE list for every family, option,
// language and screen, with no exceptions: treeProblems(lay) is {}.
//
//   apart   no two names touch — leaves, tags, pills, names on the trunk —, but the two of a couple; the lines of one name on a
//           trunk stand closer together than two names do.
//   couple  a partner's pill shares an edge with the tag it belongs to, and overlaps no part of it; their ring lies on that
//           edge, their corners are square there and round elsewhere — a wife's on a trunk, on its bark or on its stem —; two
//           whose marriage ended stand face to face across a clear gap, with no ring; a couple is read husband first (one whose
//           marriage ended the other way round, where the family's wood comes to its own member from there); several partners,
//           wherever they stand, in the order of the marriages from the side read first; on the top of the trunk's stem the last
//           of them, or the mother of all his children.
//   fits    every name fits inside its own shape, and inside the trunk where it is written on it.
//   trunk   nobody stands on a trunk, but its own people; the trunks of a fork meet nowhere but in the one they rise from.
//   joined  every piece of wood starts in what it grows from and ends in the one it carries, or in the partner joined to them —
//           never beyond the gap of a marriage that ended —; every child has one.
//   clear   no wood passes over (or under) a name it does not join.
//   cross   the wood of two families never meets; two branches of one stem never cross.
//   climbs  wood only rises, and every child stands higher than where his wood leaves, and than his parent.
//   bends   wood bends no sharper than its thickness lets it: no kink, no corner.
//   drawn   the outline drawn for a piece of wood is the strip round its line that the other rules measure.
//   thick   wood thins upwards — a stem out of the side of a pill, or out of one too low for it, once it stands upright —, and
//           wherever somebody's branch has left it; no branch is thicker than its stem; of two stems of a tree the one that
//           carries many more people is thicker at its foot.
//   mother  children grow from their mother where she is drawn — of a daughter with several husbands, from the one who is
//           their father —, else from the member of the family: out of their shape, or out of the trunk beside his name.
//   order   children run round their stem in birth order, from the side read first; an ancestor's others beside the trunk
//           stand on the side read first and on the other in turn, each lower than the one before them there.
//   sides   of the sons of the man at the top of the trunk whose lines go on, the first stands on the side read first, the
//           last on the other (of two: on top, in the middle), whatever is shown: a branch keeps its side; the trunks of a
//           fork stand in birth order, from the side read first.
//   once    everybody of the family is drawn once: the men of a trunk's line on it, in order, all others off it.
//   named   what is written is the person's own name, with the number and the honorific they have (without a name: the kunya,
//           else «؟»); a shape has the look of the generation it stands in.
//   tall    a trunk is no taller than its names and those who stand beside it need: no long stretch of bare bark.
//   bounds  the whole drawing lies inside its frame, and the frame is no bigger than it needs.
//   clump   the ground behind a set of brothers holds all of them, and nobody else, in the colour of their generation.
//   crown   every trunk with people on it carries ONE crown, whole and standing on it, and everybody of it is inside.
import { bi } from '../js/i18n.js';
import { personName } from '../js/core/names.js';
import { leafOutline, coverOfAll, textWidth, LEAF_FS, LOBE } from '../js/views/tree-layout.js';
import { clumpsOf, canopyOf } from '../js/views/tree-shapes.js';

// ---------------------------------------------------------------------------------------------------------
// Plane geometry

const ptSeg = (p, a, b) => {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cut = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const segSeg = (a, b, c, d) => (cut(a, b, c, d) ? 0 : Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b)));
export function inside(p, poly) {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) odd = !odd;
  }
  return odd;
}
/** How far a segment stands off an outline (0: it touches it, or lies in it). */
const segPoly = (a, b, poly) => {
  if (inside(a, poly)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, segSeg(a, b, poly[i], poly[(i + 1) % poly.length]));
  return d;
};
/** The clear space between two outlines (0: they meet). */
const between = (P, Q) => {
  if (inside(P[0], Q) || inside(Q[0], P)) return 0;
  let d = Infinity;
  for (let i = 0; i < P.length; i++) d = Math.min(d, segPoly(P[i], P[(i + 1) % P.length], Q));
  return d;
};
/** How deep a point lies in an outline (0: outside it). */
const depthIn = (p, poly) => (inside(p, poly) ? Math.min(...poly.map((a, i) => ptSeg(p, a, poly[(i + 1) % poly.length]))) : 0);
/** The outline drawn tight round some points. */
const hullOf = (pts) => {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && side(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); };
  return [...half(p), ...half(p.reverse())];
};
const boxOf = (pts, r = 0) => pts.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x - r), Math.max(b, x + r), Math.min(c, y - r), Math.max(d, y + r)], [Infinity, -Infinity, Infinity, -Infinity]);
const near = (A, B, m) => A[0] <= B[1] + m && B[0] <= A[1] + m && A[2] <= B[3] + m && B[2] <= A[3] + m;

/** The outlines of a path of absolute M, L, C, Q, A and Z commands (each curve in steps). */
export function polysOf(d) {
  const out = [];
  let cur = [0, 0];
  let poly = null;
  for (const [, cmd, args] of d.matchAll(/([MLCQAZ])([^MLCQAZ]*)/g)) {
    const n = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    if (cmd === 'Z') continue;
    if (cmd === 'A') {
      for (let i = 0; i + 6 < n.length; i += 7) {
        const [r, large, sweep, to] = [n[i], n[i + 3], n[i + 4], [n[i + 5], n[i + 6]]];
        const [hx, hy] = [(cur[0] - to[0]) / 2, (cur[1] - to[1]) / 2];
        const q = hx * hx + hy * hy || 1;
        const k = Math.sqrt(Math.max(0, r * r / q - 1)) * (large !== sweep ? 1 : -1);
        const [cx, cy] = [(cur[0] + to[0]) / 2 + k * hy, (cur[1] + to[1]) / 2 - k * hx];
        const R = Math.hypot(cur[0] - cx, cur[1] - cy);
        const a0 = Math.atan2(cur[1] - cy, cur[0] - cx);
        let turn = Math.atan2(to[1] - cy, to[0] - cx) - a0;
        if (sweep && turn < 0) turn += 2 * Math.PI; else if (!sweep && turn > 0) turn -= 2 * Math.PI;
        for (let j = 1; j <= 6; j++) poly.push([cx + R * Math.cos(a0 + turn * j / 6), cy + R * Math.sin(a0 + turn * j / 6)]);
        cur = to;
      }
      continue;
    }
    const pts = [];
    for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
    if (cmd === 'M') { poly = []; out.push(poly); }
    if (cmd === 'M' || cmd === 'L') { for (const p of pts) { poly.push(p); cur = p; } continue; }
    const deg = cmd === 'C' ? 3 : 2;
    for (let i = 0; i + deg <= pts.length; i += deg) {
      const c = [cur, ...pts.slice(i, i + deg)];
      for (let k = 1; k <= 12; k++) {
        const t = k / 12; const m = 1 - t;
        poly.push([0, 1].map((a) => (deg === 3
          ? m * m * m * c[0][a] + 3 * m * m * t * c[1][a] + 3 * m * t * t * c[2][a] + t * t * t * c[3][a]
          : m * m * c[0][a] + 2 * m * t * c[1][a] + t * t * c[2][a])));
      }
      cur = c[deg];
    }
  }
  return out;
}

/** The drawn outline of a rounded box, each corner with its own radius [tl, tr, br, bl] (null: a capsule). */
function boxOutline(x, y, w, h, corners) {
  const [x0, x1, y0, y1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  const r = corners || [h / 2, h / 2, h / 2, h / 2];
  const at = [[x0 + r[0], y0 + r[0], r[0], 180], [x1 - r[1], y0 + r[1], r[1], 270], [x1 - r[2], y1 - r[2], r[2], 0], [x0 + r[3], y1 - r[3], r[3], 90]];
  return at.flatMap(([cx, cy, rr, from]) => (rr ? [0, 18, 36, 54, 72, 90].map((a) => { const t = (from + a) * Math.PI / 180; return [cx + rr * Math.cos(t), cy + rr * Math.sin(t)]; }) : [[cx, cy]]));
}
/** The drawn outline of a person: a leaf, a tag or a pill. */
function outlineOf(it) {
  if (it.kind !== 'leaf') return boxOutline(it.x, it.y, it.w, it.h, it.corners);
  const o = leafOutline(it.L, it.H, 16);
  const round = [...o.filter((_, i) => i % 2 === 0), ...o.filter((_, i) => i % 2).reverse().slice(1, -1)];
  return round.map(([u, v]) => [it.base[0] + u * it.axis[0] - v * it.axis[1], it.base[1] + u * it.axis[1] + v * it.axis[0]]);
}

// ---------------------------------------------------------------------------------------------------------
// The family that is to be drawn

/** The trunks it stands on: the family itself, then those it forks into. */
const trunksOf = (fam) => [fam, ...(fam.forks || []).flatMap(trunksOf)];
/**
 * Everybody but the men on its trunks: {of: whose child they are (the tag, or the man of the trunk; a partner: nobody's),
 * depth: their generation (1: the children of the man at the top of a trunk; 0: beside a trunk), load: how many people their
 * wood carries, they included}.
 */
function kinOf(fam) {
  const kin = new Map();
  const loads = (list) => list.reduce((n, c) => n + kin.get(c).load, 0);
  const enter = (it, of, depth) => {
    for (const c of it.children || []) enter(c, it, depth && depth + 1);
    for (const w of it.wives || []) kin.set(w, { of: null, depth, load: 0 });
    kin.set(it, { of, depth, load: 1 + (it.wives || []).length + loads(it.children || []) });
  };
  for (const f of trunksOf(fam)) {
    for (const t of (f.trunk || []).filter(Boolean)) {
      for (const c of t.children) enter(c, t, t.children === f.items ? 1 : 0);
      for (const w of t.wives) kin.set(w, { of: null, depth: 0, load: 1 + loads(t.children.filter((c) => c.mother === w)) });
    }
  }
  return kin;
}
/** What is written for a person: the name, else the kunya, else «؟». */
const writtenFor = (p, lang) => personName(p, lang) || ((p.nameStatus || 'known') === 'known' && !p.hideKunya && bi(p.nickname, lang)) || (lang === 'ar' ? '؟' : '?');

// ---------------------------------------------------------------------------------------------------------
// What is drawn, in the tree's own place (a forked tree: each part moved to where it stands)

const partsOf = (lay) => lay.parts || [{ lay, dx: 0, dy: 0 }];
/** Everybody drawn: [{it, name, poly, box, part}]. */
export function people(lay) {
  return partsOf(lay).flatMap((pt, part) => pt.lay.items.map((it) => {
    const poly = outlineOf(it).map(([x, y]) => [x + pt.dx, y + pt.dy]);
    return { it, name: it.text, poly, box: boxOf(poly), part };
  }));
}
/**
 * Every piece of wood: {…as laid out, pts, box, part, role: 'stem' — of a family —, 'branch' — to one child: a limb, a twig —
 * or 'shoot' — from the trunk to an ancestor's other child —, stem: the one a branch leaves}.
 */
function woodOf(lay) {
  return partsOf(lay).flatMap((pt, part) => {
    const list = pt.lay.wood.map((w) => { const pts = w.pts.map(([x, y, t]) => [x + pt.dx, y + pt.dy, t]); return { ...w, pts, part, box: boxOf(pts, Math.max(...pts.map((p) => p[2])) / 2) }; });
    for (const w of list) w.role = !w.to ? 'stem' : w.bunch >= 0 ? 'branch' : 'shoot';
    for (const w of list) if (w.role === 'branch') w.stem = list.find((s) => s.role === 'stem' && s.bunch === w.bunch);
    return list;
  });
}
/** How wide somebody's name is written, on one line or several (the further ones smaller, where they are). */
const widthOf = ({ lines, text, fs = LEAF_FS, more = fs }) => Math.max(...(lines || [text]).map((x, i) => textWidth(x, i ? more : fs)));
/** What is written on a trunk for one name — but a couple box —: its lines, and the honorific's under it: [{y, w, fs, honor}]. */
const linesOf = (n) => [
  ...n.lines.map((x, i) => ({ y: n.y + i * (n.pitch || n.fs + 2), w: textWidth(x, i ? n.more || n.fs : n.fs) + (n.num ? 17 * n.fs / 12.5 : 0), fs: i ? n.more || n.fs : n.fs })),
  ...(n.sub || []).map((x, i) => ({ y: n.subY[i], w: textWidth(x, n.subFs, 600), fs: n.subFs, honor: true })),
];
/**
 * The outlines of its trunks, and the names written on them (each half of a couple box, an honorific of its own): {trunks:
 * [poly], names: [{name, poly, box, part, n: the trunk name it is of}]}.
 */
function trunkOf(lay) {
  const trunks = (lay.trunks || [lay.trunk]).map((d) => polysOf(d)[0]);
  const names = partsOf(lay).flatMap((pt, part) => pt.lay.names.flatMap((n) => {
    const block = (name, list) => { const [p, q] = [list[0], list[list.length - 1]]; return [name, boxOutline(0, (p.y + q.y) / 2, Math.max(...list.map((l) => l.w)), q.y - p.y + p.fs - 2, [0, 0, 0, 0])]; };
    const shapes = n.couple ? n.couple.map((c) => [c.text, boxOutline(c.cx, n.y, c.w, n.h, null)])
      : [block(n.lines.join(' '), linesOf(n).filter((l) => !l.honor)), ...(n.sub ? [block(n.sub.join(' '), linesOf(n).filter((l) => l.honor))] : [])];
    return shapes.map(([name, o]) => { const poly = o.map(([x, y]) => [x + pt.dx, y + pt.dy]); return { name, poly, box: boxOf(poly), part, n }; });
  }));
  return { trunks, names };
}
/** The family of a drawn person: with whom they are one unit. */
const unitOf = (it) => { const m = it.fused && it.fused.kind !== 'trunk' ? it.fused : it; return [m, ...(m.wives || [])]; };
const oneUnit = (a, b) => unitOf(a).includes(b) || (!!a.fused && a.fused === b.fused);
/** Those of them whom the wood that carries the family's own member may meet: not a partner whose marriage ended. */
const joinedTo = (it) => unitOf(it).filter((x) => !x.divorced);

const label = (w) => (w.role === 'stem' ? `the stem of ${w.from?.text || 'the trunk'}` : `the ${w.role} of ${w.to.text}`);
/** The two edges of a piece of wood, half its thickness to each side of its line: [[one, the other] at each of its points]. */
const edgesOf = (w) => w.pts.map((p, i) => {
  const q = w.pts[Math.max(0, i - 1)]; const s = w.pts[Math.min(w.pts.length - 1, i + 1)];
  const [dx, dy] = [s[0] - q[0], s[1] - q[1]]; const n = Math.hypot(dx, dy) || 1; const h = p[2] / 2;
  return [[p[0] + dy / n * h, p[1] - dx / n * h], [p[0] - dy / n * h, p[1] + dx / n * h]];
});
/** … and the strip between each two of its points, [{poly, box, i}]. */
const strips = new WeakMap();
const stripsOf = (w) => {
  if (!strips.has(w)) {
    const edges = edgesOf(w);
    strips.set(w, edges.slice(1).map((e, i) => { const poly = [edges[i][0], e[0], e[1], edges[i][1]]; return { poly, box: boxOf(poly), i: i + 1 }; }));
  }
  return strips.get(w);
};
const apart = (A, B) => Math.max(A[0] - B[1], B[0] - A[1], A[2] - B[3], B[2] - A[3]);
/** The clear space between a piece of wood and an outline (0: over it), as far as `far`; skip: of these points nothing is asked. */
const woodGap = (w, poly, skip = null, far = 6) => {
  let d = Infinity;
  const box = boxOf(poly);
  for (const s of stripsOf(w)) if (apart(s.box, box) < Math.min(d, far) && !(skip && (skip(w.pts[s.i - 1]) || skip(w.pts[s.i])))) d = Math.min(d, between(s.poly, poly));
  return d;
};
/** How deep an outline stands in a piece of wood. */
const deepIn = (w, poly) => Math.max(0, ...poly.map((p) => Math.max(...w.pts.map((b, i) => (i ? Math.max(b[2], w.pts[i - 1][2]) / 2 - ptSeg(p, w.pts[i - 1], b) : -1)))));
/** The clear space between two pieces of wood. */
const woodWood = (v, w, skip) => {
  let d = Infinity;
  const ask = (x) => stripsOf(x).filter((s) => !(skip(x.pts[s.i - 1]) || skip(x.pts[s.i])));
  const Q = ask(w);
  for (const s of ask(v)) for (const q of Q) if (apart(s.box, q.box) < Math.min(d, 6)) d = Math.min(d, between(s.poly, q.poly));
  return d;
};
/** The place on a piece of wood that is nearest to a point: {at: how far up it, y, thick}. */
const placeOn = (w, p) => {
  let best = null;
  for (let i = 1; i < w.pts.length; i++) {
    const [a, b] = [w.pts[i - 1], w.pts[i]];
    const d = ptSeg(p, a, b);
    if (best && d >= best.d) continue;
    const t = Math.min(1, Math.sqrt(Math.max(0, Math.hypot(p[0] - a[0], p[1] - a[1]) ** 2 - d * d)) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1));
    best = { d, at: i - 1 + t, y: a[1] + (b[1] - a[1]) * t, thick: a[2] + (b[2] - a[2]) * t };
  }
  return best;
};
/** Does a point lie in a piece of wood (m units round it)? */
const onWood = (p, w, m = 1) => w.pts.some((b, i) => i && ptSeg(p, w.pts[i - 1], b) <= Math.max(b[2], w.pts[i - 1][2]) / 2 + m);

/**
 * How much room each rule asks for, or lets be (tree units: a name is about 12 high). At least: apart, clear, cross; parted: the
 * gap between two whose marriage ended (and at most 3 more); lines: how much more there is between two names of a trunk than
 * between the lines of one; fits: a shape is this much longer than its name; bends: the sharpest turn, its radius over the wood's
 * thickness. At most: bite, how deep the pill of a wife on the trunk stands in its bark; drawn, how far the outline of the wood
 * is off its strip; bare, the bark between two names of a trunk; ends, over the first of them and under the last; frame, what it
 * stands off the drawing.
 */
const ROOM = { apart: 1.5, parted: 3, lines: 3, clear: 0.8, cross: 0, fits: 4, bends: 0.5, bite: 10, drawn: 0.15, bare: 30, ends: 70, frame: 15 };

/**
 * Every rule a laid-out tree breaks: {rule: [what]} — {} when it keeps them all. opts: rtl (the side read first), lang (the
 * language its names are written in), only (these rules).
 */
export function treeProblems(lay, { rtl = true, lang = rtl ? 'ar' : 'en', only = null } = {}) {
  const out = {};
  const say = (rule, what) => { if (!only || only.includes(rule)) (out[rule] ||= []).push(what); };
  const asked = (rule) => !only || only.includes(rule);
  const first = rtl ? 1 : -1;
  const all = people(lay);
  const wood = woodOf(lay);
  const shapeOf = new Map(all.map((s) => [s.it, s]));
  const { trunks, names } = trunkOf(lay);
  const parts = partsOf(lay);
  const kin = kinOf(lay.fam);
  const woodTo = new Map(); // a child → the branches or the shoot that reach them
  for (const w of wood) if (w.to) woodTo.set(w.to, [...(woodTo.get(w.to) || []), w]);
  const branch = (c) => woodTo.get(c)?.[0];
  const last = (w) => w.pts[w.pts.length - 1];
  const bunches = parts.flatMap((pt, part) => pt.lay.bunches.map((b, i) => ({ ...b, i, part, members: b.members.filter((c) => shapeOf.has(c)), stem: wood.find((w) => w.role === 'stem' && w.part === part && w.bunch === i) })));
  const topOf = new Map(); // a stem → who stands on its top
  const under = new Map(); // … and the stem somebody stands on the top of
  for (const { stem, members } of bunches) {
    const c = stem && members.find((m) => !branch(m) && inside(last(stem), shapeOf.get(m).poly));
    if (c) { topOf.set(stem, c); under.set(c, stem); }
  }

  // apart, couple
  const shapes = [...all, ...names];
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      const [a, b] = [shapes[i], shapes[j]];
      if (!near(a.box, b.box, ROOM.apart)) continue;
      if (a.n && a.n === b.n) continue;
      if (a.it && b.it && oneUnit(a.it, b.it)) continue;
      const gap = between(a.poly, b.poly);
      if (gap < ROOM.apart) say('apart', `${a.name} | ${b.name}: ${gap.toFixed(1)}`);
    }
  }
  for (const { n, name, part, box } of names) {
    if (!(n.lines?.length > 1)) continue;
    const lines = linesOf(n).filter((l) => !l.honor);
    const within = Math.max(...lines.slice(1).map((l, i) => l.y - lines[i].y - (l.fs + lines[i].fs) / 2));
    const next = names.find((o) => o.part === part && o.n !== n && apart(o.box, box) < within + ROOM.lines);
    if (next) say('apart', `${name}, on ${lines.length} lines, reads as one with ${next.name}`);
  }
  /** Where the ring of a couple is, and on which side of the pill (0: its top, 1: its right, 2: its bottom, 3: its left; −1: on none). */
  const ringOf = ({ it, part }) => {
    const [x, y] = it.ring;
    const at = [y + it.h / 2, x - it.w / 2, y - it.h / 2, x + it.w / 2].findIndex((d) => Math.abs(d) < 0.6);
    return [[it.x + x + parts[part].dx, it.y + y + parts[part].dy], at];
  };
  /** Are the corners of a shape square at that side of it (−1: at none), and round elsewhere? */
  const squareAt = (it, at) => [0, 1, 2, 3].every((k) => (it.corners?.[k] === 0) === (k === at || (at >= 0 && k === (at + 1) % 4)));
  /** Two whose marriage ended, so far from each other: a clear gap, no ring, no straight edges as of one shape. */
  const parted = (it, who, gap, corners) => {
    const say2 = (what) => say('couple', `${it.text} and ${who}, whose marriage ended, ${what}`);
    if (!(gap >= ROOM.parted && gap <= ROOM.parted + 3)) say2(`stand ${gap.toFixed(1)} apart`);
    if (it.ring) say2('are joined by a ring');
    if (corners.some((c) => c?.some((r) => !r))) say2('have the corners of one capsule');
  };
  for (const s of all) {
    const { it, poly } = s;
    if (!it.fused || it.onTrunk) continue;
    const host = shapeOf.get(it.fused);
    const inner = (P) => { const [cx, cy] = [(P[0] + P[1]) / 2, (P[2] + P[3]) / 2]; return [cx, cy]; };
    const [A, B] = [boxOf(poly), host.box];
    const ox = Math.min(A[1], B[1]) - Math.max(A[0], B[0]); const oy = Math.min(A[3], B[3]) - Math.max(A[2], B[2]);
    // (they share an edge: in one direction they just touch, along the other they stand face to face)
    const facing = Math.max(ox, oy) >= Math.min(it.h, it.w) * 0.6;
    if (it.divorced) parted(it, it.fused.text, facing ? between(poly, host.poly) : 0, [it.corners, it.fused.corners]);
    else if (Math.abs(Math.min(ox, oy)) > 0.6 || !facing) say('couple', `${it.text} does not touch ${it.fused.text} (${ox.toFixed(1)}, ${oy.toFixed(1)})`);
    // (… the ring on that edge, which is straight: the pill's corners there are square, those of a tag with one pill, too, all others round)
    if (!it.divorced) {
      const [[rx, ry], at] = ringOf(s);
      if (rx < Math.max(A[0], B[0]) - 0.6 || rx > Math.min(A[1], B[1]) + 0.6 || ry < Math.max(A[2], B[2]) - 0.6 || ry > Math.min(A[3], B[3]) + 0.6) say('couple', `the ring of ${it.text} and ${it.fused.text} is not where they meet`);
      else if (!squareAt(it, at) || !squareAt(it.fused, it.fused.wives.length > 1 ? -1 : (at + 2) % 4)) say('couple', `the corners of ${it.text} and ${it.fused.text} do not make one capsule`);
    }
    for (const w of it.fused.wives) {
      if (w === it) continue;
      const C = shapeOf.get(w).box;
      if (Math.min(A[1], C[1]) - Math.max(A[0], C[0]) > 0.2 && Math.min(A[3], C[3]) - Math.max(A[2], C[2]) > 0.2) say('couple', `${it.text} lies over ${w.text}`);
      if (it.divorced && between(poly, shapeOf.get(w).poly) < ROOM.parted) say('couple', `${it.text}, whose marriage ended, stands as one with ${w.text}`);
    }
    // (read in order: his half first — on the side read first, or on top —; of several, the first marriage before the second)
    if (it.fused.wives.length === 1) {
      const [[hx, hy], [px, py]] = [inner(B), inner(A)];
      const husband = it.cat === 'husband';
      const his = husband ? [px, py] : [hx, hy]; const hers = husband ? [hx, hy] : [px, py];
      // (turned, a marriage that ended: the wood comes from the side where its own member stands)
      const w = it.divorced && ox < oy && branch(it.fused);
      const turned = w && (w.pts[0][0] - (hx + px) / 2) * (hx - px) > 0;
      if ((ox < oy ? (his[0] - hers[0]) * first < 0 : his[1] > hers[1]) && !turned) say('couple', `${it.text} is read out of order with ${it.fused.text}`);
    }
  }

  /** Partners round (or up) whom they belong to: the i-th of those at the sides on the side read first when i is even, each pair higher (up: 1) or lower (−1) than the last; those above him in a row from the side read first. */
  const inTurn = (who, at, up) => {
    at.forEach(({ w, x, y }, i) => {
      if (Math.sign(x) !== (i % 2 ? -first : first)) say('couple', `${w.text} stands on the wrong side of ${who}`);
      if (i > 1 && (at[i - 2].y - y) * up <= 0) say('couple', `${w.text} is read before ${at[i - 2].w.text} of ${who}`);
    });
  };
  for (const { it, box: B } of all) {
    if (it.fused || !(it.wives?.length > 1)) continue;
    const at = it.wives.map((w) => { const A = shapeOf.get(w).box; return { w, x: (A[0] + A[1] - B[0] - B[1]) / 2, y: (A[2] + A[3] - B[2] - B[3]) / 2, over: A[3] <= B[2] + 0.6 }; });
    const row = at.filter((p) => p.over);
    inTurn(it.text, at.filter((p) => !p.over), -1);
    if (row.some((p, i) => i && (row[i - 1].x - p.x) * first <= 0) || (row.length && at.findIndex((p) => p.over) < at.length - row.length)) say('couple', `the partners of ${it.text} are read out of order`);
  }
  // (… and on a trunk: a wife's pill with its ring on the bark or on the trunk's stem; a couple box, his half first)
  const inTrunk = (p) => trunks.some((t) => inside(p, t));
  for (const s of all) {
    if (!s.it.onTrunk) continue;
    if (s.it.divorced) {
      const stems = wood.filter((w) => w.role === 'stem' && w.part === s.part && !shapeOf.has(w.from));
      parted(s.it, 'the man on the trunk', Math.min(...trunks.map((t) => between(s.poly, t)), ...stems.map((w) => woodGap(w, s.poly, null, 20))), [s.it.corners]);
      for (const w of s.it.fused.wives) if (w !== s.it && between(s.poly, shapeOf.get(w).poly) < ROOM.parted) say('couple', `${s.name}, whose marriage ended, stands as one with ${w.text}`);
      continue;
    }
    const [p, at] = ringOf(s);
    if (at < 0 || !(inTrunk(p) || wood.some((w) => w.role === 'stem' && w.part === s.part && !shapeOf.has(w.from) && onWood(p, w)))) say('couple', `the ring of ${s.name} is off the trunk`);
    else if (!squareAt(s.it, at)) say('couple', `the corners of ${s.name} are not square on the trunk`);
  }
  for (const { couple, joint } of parts.flatMap((pt) => pt.lay.names)) {
    if (couple?.length !== 2) continue;
    const [his, hers] = couple;
    if (Math.abs(his.cx - first * his.w / 2 - joint) > 0.6 || Math.abs(hers.cx + first * hers.w / 2 - joint) > 0.6) say('couple', `${his.text} and ${hers.text} do not meet at their ring on the trunk, he first`);
  }
  for (const pt of parts) {
    for (const [i, T] of (pt.lay.fam.trunk || []).entries()) {
      const ws = (T?.wives || []).map((w) => { const A = shapeOf.get(w)?.box; return A && { w, x: (A[0] + A[1]) / 2 - pt.dx, y: (A[2] + A[3]) / 2 }; }).filter(Boolean);
      const name = T?.text || `the ${i + 1}. man of the trunk`;
      // (an ancestor's, on the bark beside his name: from it downwards; the top man's, up the trunk's stem, the last on top)
      const onStem = ws.filter(({ w }) => w.trunkPill && !w.side);
      if (!onStem.length) { inTurn(name, ws, -1); continue; }
      // (on its top: the trunk's stem ends under her — the last of them, or the mother of all his children)
      const tip = wood.find((v) => v.part === parts.indexOf(pt) && v.role === 'stem' && (!v.from || v.from.top))?.pts.at(-1);
      const top = tip && onStem.find(({ w, x, y }) => Math.abs(x + pt.dx - tip[0]) < w.w / 2 - 3 && y <= tip[1] + 2);
      const round = onStem.filter((o) => o !== top);
      const all = pt.lay.fam.items.length && pt.lay.fam.items.every((c) => c.mother === top?.w);
      if (top && !all && top.w !== onStem[onStem.length - 1].w) say('couple', `${top.w.text} stands over later marriages of ${name}`);
      if (!pt.lay.fam.items.some((c) => !ws.some(({ w }) => c.mother === w))) inTurn(name, round, 1);
    }
  }

  // fits
  for (const { it } of all) {
    const w = widthOf(it) + (it.num ? 17 : 0);
    const room = it.kind === 'leaf' ? it.L : it.w;
    if (w + ROOM.fits > room) say('fits', `${it.text}: ${w.toFixed(0)} in ${room.toFixed(0)}`);
  }
  for (const pt of parts) {
    for (const n of pt.lay.names) {
      if (n.couple) continue;
      const over = linesOf(n).find((l) => l.w / 2 > pt.lay.edge.half(l.y));
      if (over) say('fits', `${(over.honor ? n.sub : n.lines).join(' ')} on the trunk: ${over.w.toFixed(0)} in ${(pt.lay.edge.half(over.y) * 2).toFixed(0)}`);
    }
  }

  // trunk
  const boxes = new Map(trunks.map((t) => [t, boxOf(t)]));
  for (const s of all) {
    for (const t of trunks) {
      if (!near(s.box, boxes.get(t), 0)) continue;
      const bite = s.it.onTrunk ? ROOM.bite : 0; // (a pill's inner end is upright, the bark beside it slants)
      const deep = Math.max(0, ...s.poly.map((p) => depthIn(p, t)));
      if (deep > bite || (!s.it.onTrunk && !s.it.trunkPill && between(s.poly, t) === 0)) say('trunk', `${s.name} stands on a trunk`);
    }
  }

  /** The points of an outline, a few units apart. */
  const along = (poly) => poly.flatMap((a, k) => { const b = poly[(k + 1) % poly.length]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); return Array.from({ length: n }, (_, t) => [a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n]); });
  // (the trunks of a fork meet nowhere but in the one they rise from, the eldest son's on the side read first)
  const turn = new Map();
  const forksOf = (f) => (f.forks || []).forEach((k, i) => { turn.set(k.head, i); forksOf(k); });
  forksOf(lay.fam);
  for (let i = 1; i < parts.length; i++) {
    for (let j = 1; j < parts.length; j++) {
      if (i === j || parts[i].from === j || parts[j].from === i) continue;
      const [A, B] = [parts[i], parts[j]];
      if (along(trunks[i]).some((q) => inside(q, trunks[j]) && !(A.from === B.from && inside(q, trunks[A.from])))) say('trunk', `the trunk of ${A.lay.fam.head.name?.ar} touches ${B.lay.fam.head.name?.ar}'s`);
      if (A.from === B.from && turn.get(A.lay.fam.head) < turn.get(B.lay.fam.head) && (A.dx - B.dx) * first <= 0) say('sides', `the trunk of ${A.lay.fam.head.name?.ar} is read after his younger brother ${B.lay.fam.head.name?.ar}'s`);
    }
  }

  // joined
  const inUnit = (p, it, m = 0.5) => joinedTo(it).some((x) => { const s = shapeOf.get(x); return s && segPoly(p, p, s.poly) <= m; });
  for (const b of bunches) {
    const who = b.father?.text || 'the trunk';
    if (!b.stem) { say('joined', `${who} has children and no stem`); continue; }
    const p0 = b.stem.pts[0];
    // (a stem starts in the pill or the tag it grows from; the trunk's own, in the trunk; the one over the wives', on theirs)
    const own = shapeOf.get(b.father);
    if (own ? !inside(p0, own.poly) : !inTrunk(p0) && !wood.some((w) => w !== b.stem && w.role === 'stem' && w.part === b.part && onWood(p0, w))) say('joined', `${label(b.stem)} starts outside ${who}`);
    for (const c of b.members) {
      const to = woodTo.get(c) || [];
      if (c.trunkPill) {
        // (a wife on the trunk's own stem: her inner end on its bark, or the stem comes up into her — or a gap: couple)
        if (!c.divorced && woodGap(b.stem, shapeOf.get(c).poly) !== 0) say('joined', `${c.text} does not touch the trunk`);
      } else if (to.length > 1 || (!to.length && !inside(last(b.stem), shapeOf.get(c).poly))) say('joined', `${c.text} has ${to.length} branches`);
    }
  }
  for (const w of wood) {
    const p0 = w.pts[0]; const p1 = last(w); const c = w.to;
    if (w.role === 'branch' && !(w.stem && (onWood(p0, w.stem) || (!shapeOf.has(w.from) && inTrunk(p0))))) say('joined', `${label(w)} does not leave its stem`);
    if (w.role === 'shoot' && !inTrunk(p0) && !(shapeOf.has(w.from) && inUnit(p0, w.from))) say('joined', `${label(w)} starts nowhere`);
    if (c && (c.kind === 'leaf' ? Math.hypot(p1[0] - c.base[0] - parts[w.part].dx, p1[1] - c.base[1] - parts[w.part].dy) > 3 : !inUnit(p1, c, 0))) say('joined', `${label(w)} does not reach them`);
  }

  // mother
  for (const s of all) {
    const { of } = kin.get(s.it) || {};
    const w = branch(s.it);
    const from = (w ? w.stem || w : under.get(s.it))?.pts[0];
    if (!of || !from) continue; // (a partner; or no wood reaches them: joined)
    const [want, is] = [shapeOf.get(s.it.mother) || shapeOf.get(of), all.find((q) => inside(from, q.poly))];
    if (is !== want) { say('mother', `${s.name} grows from ${is?.name || 'the trunk'}, not from ${want?.name || 'the trunk'}`); continue; }
    // (out of the trunk itself an ancestor's other children grow beside his name, above the one under it)
    if (w?.role !== 'shoot') continue;
    const line = names.filter((n) => n.part === s.part).sort((p, q) => p.box[2] - q.box[2]);
    const his = line.find(({ n }) => n.p === of.p || n.husband === of.p);
    const next = line.find((n) => his && n.box[2] > his.box[3]);
    if (!his || from[1] < his.box[2] || (next && from[1] > next.box[2])) say('mother', `${s.name} does not grow beside ${his?.name}`);
  }

  // clear, cross, climbs
  const ends = (w) => (w.role === 'stem' ? [w.from, topOf.get(w)] : w.role === 'shoot' ? [w.from, ...joinedTo(w.to)] : joinedTo(w.to)).filter((x) => shapeOf.has(x));
  for (const w of wood) {
    const mine = new Set(ends(w));
    for (const s of all) {
      if (mine.has(s.it) || !near(w.box, s.box, ROOM.clear)) continue;
      const onIt = s.it.trunkPill && w.role === 'stem' && w.bunch === s.it.bunch && w.part === s.part;
      // (a branch is seen from where it comes out of its stem: over the tag that stem grows from, only that counts)
      const hidden = w.stem && ends(w.stem).flatMap(unitOf).includes(s.it) ? (p) => onWood(p, w.stem, -1) : null;
      if (onIt) { const d = deepIn(w, s.poly); if (d > 4) say('clear', `${s.name} stands ${d.toFixed(1)} deep in ${label(w)}`); continue; }
      const g = woodGap(w, s.poly, hidden);
      if (g < ROOM.clear) say('clear', `${label(w)} passes over ${s.name}: ${g.toFixed(1)}`);
    }
    // (inside a trunk, wood lies behind its bark)
    for (const n of names) if (near(w.box, n.box, 0) && woodGap(w, n.poly, inTrunk) === 0) say('clear', `${label(w)} passes over ${n.name} on the trunk`);
    for (let i = 1; i < w.pts.length; i++) if (w.pts[i][1] > w.pts[i - 1][1] + 0.35 && !inTrunk(w.pts[i])) { say('climbs', `${label(w)} comes down`); break; }
    // (where a stem bends into its last child the two are one branch: it bends on, and no notch is left between their ends)
    const end = w.kind === 'limb' && w.stem ? last(w.stem) : null;
    let k = end ? w.pts.findIndex((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) < 0.6) : -1;
    if (k === 0 && w.pts[0][1] > end[1] + 0.05) k = -1; // (it leaves the stem just under its end)
    const line = k < 0 ? w.pts : [...w.stem.pts, ...w.pts.slice(k + 1)];
    if (k === 0) {
      const [p, q] = [w.stem.pts[w.stem.pts.length - 2], w.pts[1]];
      const turn = Math.abs(Math.atan2(end[0] - p[0], end[1] - p[1]) - Math.atan2(q[0] - end[0], q[1] - end[1]));
      if (Math.min(turn, 2 * Math.PI - turn) * end[2] / 2 > 0.4) say('bends', `a notch where ${label(w.stem)} bends into ${w.to.text}`);
    }
    for (let i = 1; i + 1 < line.length; i++) {
      const [a, b, c] = [line[i - 1], line[i], line[i + 1]];
      const [u, v] = [[b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]];
      const turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
      const step = (Math.hypot(...u) + Math.hypot(...v)) / 2;
      if (turn > 0.12 && step / turn < b[2] * ROOM.bends && !inTrunk(b)) { say('bends', `${label(w)} has a kink at ${b.map(Math.round)}: ${(turn * 57.3).toFixed(0)}° in ${step.toFixed(1)}, ${b[2].toFixed(1)} thick`); break; }
    }
    if (w.to) {
      const c = w.to; const s = shapeOf.get(c);
      const y = c.kind === 'leaf' ? Math.max(c.base[1], c.base[1] + c.axis[1] * c.L) + parts[w.part].dy : (s.box[2] + s.box[3]) / 2;
      if (y >= w.pts[0][1]) say('climbs', `${c.text} hangs from where his wood leaves`);
    }
  }
  for (const b of bunches) if (shapeOf.has(b.father)) for (const c of b.members) if (shapeOf.get(c).box[2] >= shapeOf.get(b.father).box[2]) say('climbs', `${c.text} stands no higher than ${b.father.text}`);
  if (asked('cross')) {
    for (let i = 0; i < wood.length; i++) {
      for (let j = i + 1; j < wood.length; j++) {
        const [v, w] = [wood[i], wood[j]];
        if (!near(v.box, w.box, ROOM.cross) || v.stem === w || w.stem === v) continue; // (a branch meets the stem it leaves)
        if (v.stem && v.stem === w.stem) {
          // (two branches of one stem: apart once they are off it)
          const off = (p) => onWood(p, v.stem, 1.5);
          if (v.pts.some((a, k) => k && !off(v.pts[k - 1]) && w.pts.some((c, m) => m && cut(v.pts[k - 1], a, w.pts[m - 1], c)))) say('cross', `${label(v)} × ${label(w)}`);
          continue;
        }
        // (they may meet inside a tag both of them join, behind the bark of the trunk, and where a stem grows on out of another)
        if (v.role === 'stem' && w.role === 'stem' && (!v.from || !w.from) && (onWood(v.pts[0], w) || onWood(w.pts[0], v))) continue;
        const shared = ends(v).flatMap(unitOf).filter((x) => ends(w).flatMap(unitOf).includes(x)).map((x) => shapeOf.get(x)?.poly).filter(Boolean);
        const g = woodWood(v, w, (p) => inTrunk(p) || shared.some((poly) => segPoly(p, p, poly) <= p[2] / 2 + 0.5));
        if (g <= ROOM.cross) say('cross', `${label(v)} × ${label(w)}`);
      }
    }
  }

  // drawn
  if (asked('drawn')) {
    for (const w of wood) {
      const { dx, dy } = parts[w.part];
      const [edges, drawn] = [edgesOf(w), polysOf(w.d).map((o) => o.map(([a, b]) => [a + dx, b + dy]))];
      const strip = [...edges.map((e) => e[0]), ...edges.map((e) => e[1]).reverse()];
      // (each point of the one on the edge of the other: as a rule the two go round point by point)
      const off = (P, Q) => P.some((p, i) => !(Math.hypot(p[0] - Q[i]?.[0], p[1] - Q[i]?.[1]) <= ROOM.drawn) && !Q.some((q, k) => ptSeg(p, q, Q[(k + 1) % Q.length]) <= ROOM.drawn));
      if (drawn.length !== 1 || off(strip, drawn[0]) || off(drawn[0], strip)) say('drawn', `${label(w)} is drawn otherwise than it runs`);
    }
  }

  // thick
  if (asked('thick')) {
    for (const w of wood) {
      // (but a stem out of the side of a pill, level, or out of one too low for it, swells until it stands upright)
      const [a, b] = w.pts;
      const swells = w.role === 'stem' && shapeOf.has(w.from) && (Math.abs(b[0] - a[0]) > a[1] - b[1] || a[2] > w.from.h * 0.8);
      const upright = swells ? w.pts.findIndex((p, i) => i && Math.abs(p[0] - w.pts[i - 1][0]) < (w.pts[i - 1][1] - p[1]) * 0.01) : 0;
      const k = w.pts.findIndex((p, i) => i && upright >= 0 && i >= upright && p[2] > w.pts[i - 1][2] + 0.05);
      if (k > 0) say('thick', `${label(w)} grows thicker upwards: ${w.pts[k - 1][2].toFixed(1)} to ${w.pts[k][2].toFixed(1)}`);
      const there = w.stem && placeOn(w.stem, a).thick;
      if (w.stem && a[2] > there + 1) say('thick', `${label(w)} is thicker than the stem it leaves: ${a[2].toFixed(1)} on ${there.toFixed(1)}`);
    }
    const loadOf = (b) => b.members.reduce((n, c) => n + (kin.get(c)?.load || 0), 0);
    const stems = bunches.filter((b) => b.stem);
    for (const b of stems) {
      // (… and is thinner where the next child leaves it, higher by more than it is thick, than where this one did)
      const at = b.members.map((c) => { const [p, q, r, t] = shapeOf.get(c).box; return { c, ...placeOn(b.stem, branch(c)?.pts[0] || (topOf.get(b.stem) === c ? last(b.stem) : [(p + q) / 2, (r + t) / 2])) }; }).sort((p, q) => q.y - p.y);
      const k = at.findIndex((p, i) => i && at[i - 1].y - p.y > Math.max(4, p.thick) && p.thick > at[i - 1].thick - 0.005);
      if (k > 0) say('thick', `${label(b.stem)} is no thinner above ${at[k - 1].c.text}: ${at[k - 1].thick.toFixed(2)}, ${at[k].thick.toFixed(2)}`);
      // (what carries four times the people is thicker at its foot; the trunk's own stem carries what grows on over it, too)
      b.load = loadOf(b) + (shapeOf.has(b.father) ? 0 : stems.filter((o) => o !== b && o.part === b.part && !shapeOf.has(o.father) && onWood(o.stem.pts[0], b.stem) && o.stem.pts[0][1] < b.stem.pts[0][1]).reduce((n, o) => n + loadOf(o), 0));
      b.beside = b.members.some((c) => !c.trunkPill && !kin.get(c)?.depth);
    }
    for (const p of stems) for (const q of stems) if (p.part === q.part && p.beside === q.beside && p.load >= 4 * q.load && p.stem.pts[0][2] <= q.stem.pts[0][2]) say('thick', `${label(p.stem)}, ${p.load} people, is no thicker than ${label(q.stem)}, ${q.load}`);
  }

  // order
  for (const b of bunches) {
    if (!b.stem || b.members.some((c) => c.trunkPill)) continue;
    // (each where their branch comes out of the stem: the last one's may run up inside it, past where it starts)
    const at = b.members.map((c) => { const w = branch(c); const s = shapeOf.get(c); return { c, y: w ? (w.pts.find((p) => !onWood(p, b.stem, 0)) || last(w))[1] : -Infinity, s: w ? Math.sign((s.box[0] + s.box[1]) / 2 - w.pts[0][0]) * first : 0 }; });
    const round = [...at.filter((x) => x.s > 0).sort((p, q) => q.y - p.y), ...at.filter((x) => !x.s), ...at.filter((x) => x.s < 0).sort((p, q) => p.y - q.y)].map((x) => x.c);
    const father = shapeOf.has(b.father) ? (b.father.fused || b.father) : null;
    const items = parts[b.part].lay.fam.items;
    const born = (father ? father.children || [] : items).filter((c) => b.members.includes(c));
    // (all the children of the man at the top of the trunk: out of its own top, or of their mother's pill there)
    const heads = !b.father || (b.father.onTrunk && !b.father.side && items.every((c) => c.mother === b.father));
    // (the trunk's own children: those whose lines go on — where none does, those with families — in order, and the others,
    // low beside its top, in order)
    const goes = born.some((c) => c.line) ? (c) => c.line : (c) => c.kind !== 'leaf';
    const runs = heads ? [goes, (c) => !goes(c)] : [() => true];
    for (const of of runs) {
      const [p, q] = [round.filter(of), born.filter(of)];
      if (p.some((c, i) => c !== q[i])) say('order', `${b.father?.text || 'the trunk'}: ${p.map((c) => c.text).join('، ')} (born ${q.map((c) => c.text).join('، ')})`);
    }
  }

  // (an ancestor's other children beside the trunk: in turn on the side read first and on the other, each lower than the one before them there)
  for (const t of trunksOf(lay.fam).flatMap((f) => f.trunk || [])) {
    const at = (t?.children || []).map(branch).filter((w) => w?.role === 'shoot').map((w) => { const { name, box } = shapeOf.get(w.to); return { name, x: (box[0] + box[1]) / 2 - parts[w.part].dx, y: w.pts[0][1] }; });
    if (at.some((p, i) => Math.sign(p.x) !== (i % 2 ? -first : first) || (i > 1 && p.y <= at[i - 2].y))) say('order', `beside the trunk: ${at.map((p) => p.name).join('، ')} are not read in turn`);
  }

  // sides
  for (const b of bunches) {
    const items = parts[b.part].lay.fam.items;
    if (!b.stem || (b.father && !(b.father.onTrunk && !b.father.side && items.every((c) => c.mother === b.father)))) continue;
    const lines = items.filter((c) => c.line && b.members.includes(c));
    if (lines.length < 2) continue;
    const sideOf = (c) => { const w = branch(c); const B = shapeOf.get(c).box; return w ? Math.sign((B[0] + B[1]) / 2 - w.pts[0][0]) * first : 0; };
    if (sideOf(lines[0]) !== 1) say('sides', `${lines[0].text} does not stand on the side read first`);
    if (sideOf(lines[lines.length - 1]) !== (lines.length > 2 ? -1 : 0)) say('sides', `${lines[lines.length - 1].text} does not stand ${lines.length > 2 ? 'on the other side' : 'on top'}`);
  }

  // once
  if (asked('once')) {
    const drawn = new Map();
    for (const { it } of all) drawn.set(it, (drawn.get(it) || 0) + 1);
    const want = [];
    const walk = (items) => { for (const it of items || []) { want.push(it, ...(it.wives || [])); walk(it.children); } };
    const fams = (f) => { for (const s of f.side || []) walk(s.items); walk(f.items); for (const k of f.forks || []) fams(k); };
    fams(lay.fam);
    for (const t of lay.fam.trunk || []) if (t) want.push(...(t.wives || []));
    const wanted = new Set(want);
    for (const it of wanted) if (drawn.get(it) !== 1) say('once', `${it.text || it.p?.name?.ar} is drawn ${drawn.get(it) || 0} times`);
    for (const it of drawn.keys()) if (!wanted.has(it)) say('once', `${it.text} is drawn and not in the family`);
  }
  // (the men of a trunk's line, from its top down; a daughter it passes through beside her husband)
  const read = (n) => (n.couple ? n.couple.map((c) => c.text) : [n.lines.join(' ')]).join(' + ');
  for (const f of trunksOf(lay.fam)) {
    const line = f.chain.map((p) => [f.husbands?.get(p.id), p].filter(Boolean).map((q) => writtenFor(q, lang)).join(' + ')).reverse();
    const on = (parts.find((pt) => pt.lay.fam.head === f.head)?.lay.names || []).slice().sort((p, q) => p.y - q.y).map(read);
    const k = Array.from({ length: Math.max(line.length, on.length) }).findIndex((_, i) => line[i] !== on[i]);
    if (k >= 0) say('once', `the trunk reads ${on[k] || 'nothing'} where ${line[k] || 'nobody'} stands, the ${k + 1}. from its top`);
  }

  // named
  const number = (p) => lay.fam.numbers?.get(p.id) || 0;
  for (const { it } of all) {
    const own = writtenFor(it.p, lang);
    if (it.text !== own || (it.lines || [own]).join(' ') !== own || (it.num || 0) !== number(it.p)) say('named', `${it.num || ''} ${it.text} is written for ${number(it.p) || ''} ${own}`);
    if (it.depth !== kin.get(it)?.depth) say('named', `${it.text} has the look of generation ${it.depth}, not ${kin.get(it)?.depth}`);
  }
  for (const n of parts.flatMap((pt) => pt.lay.names)) {
    for (const { p, num = 0 } of n.couple || [n]) if (num !== number(p)) say('named', `${num} is written for ${writtenFor(p, lang)}, not ${number(p)}`);
    const honor = (lay.fam.honor && n.p === lay.fam.chain[0] && bi(n.p.nickname, lang)) || '';
    if ((n.sub || []).join(' ') !== honor) say('named', `${(n.sub || []).join(' ') || 'nothing'} is written under ${writtenFor(n.p, lang)}, not ${honor || 'nothing'}`);
  }

  // tall
  for (const [part, { from }] of parts.entries()) {
    // (from the top of a trunk to its foot: its names, and whoever stands beside it with the wood that carries them)
    const beside = (c) => kin.get(c)?.depth === 0;
    const carries = (w) => (w.to ? beside(w.to) : shapeOf.has(w.from) && bunches.some((b) => b.stem === w && b.members.some(beside)));
    const [, , top, foot] = boxes.get(trunks[part]);
    // (one that rises from another ends at that one's top; the further apart the trunks of a fork stand, the higher they part,
    // and the names of one stand up to three times as far apart, for its crown to clear the next one's)
    const [end, reach] = part ? [boxes.get(trunks[from])[2], Math.max(...parts.map((p) => (p.from === from ? Math.abs(p.dx - parts[from].dx) : 0)))] : [foot, 0];
    const taken = [...names, ...all.filter((s) => beside(s.it)), ...wood.filter(carries)].filter((s) => s.part === part)
      .map((s) => ({ name: s.name || label(s), top: s.box[2], foot: s.box[3], room: s.box[2] < top ? ROOM.ends : ROOM.bare * (part ? 3 : 1) })).sort((p, q) => p.top - q.top);
    let over = { name: 'its top', foot: top, room: ROOM.ends };
    for (const s of [...taken, { name: 'its foot', top: end, foot: end, room: ROOM.ends + 2 * reach }]) {
      const bare = s.top - over.foot;
      if (bare > Math.max(over.room, s.room)) say('tall', `the trunk is bare for ${bare.toFixed(0)} units between ${over.name} and ${s.name}`);
      if (s.foot > over.foot) over = s;
    }
  }

  // bounds (all that is drawn lies in the frame, and it is no bigger than that needs)
  const { x, y, w, h } = lay.bbox;
  const leaves = !asked('bounds') && !asked('crown') ? [] : parts.map((pt) => polysOf(canopyOf(pt.lay)[0]?.d || '').map((poly) => poly.map(([px, py]) => [px + pt.dx, py + pt.dy])));
  if (asked('bounds')) {
    const drawn = [...all, ...names, ...wood.flatMap(stripsOf)].map((s) => s.box).concat([...trunks, ...leaves.flat(), ...lay.roots.flatMap(polysOf)].map((poly) => boxOf(poly)));
    const [a, b, c, d] = drawn.reduce((p, q) => p.map((v, i) => (i % 2 ? Math.max(v, q[i]) : Math.min(v, q[i]))));
    const air = [a - x, x + w - b, c - y, y + h - d]; // (to its left, its right, over it, under it)
    if (!air.every((v) => v >= 0)) say('bounds', `the drawing, ${[a, b, c, d].map(Math.round)}, is cut off by its frame, ${[x, x + w, y, y + h].map(Math.round)}`);
    if (air.some((v) => v > ROOM.frame)) say('bounds', `the frame stands off the drawing by ${air.map(Math.round)}`);
    if (coverOfAll(lay).some((q) => q.some((v) => !Number.isFinite(v)))) say('bounds', 'a place that is no number');
  }

  // clump
  if (asked('clump')) {
    for (const [part, pt] of parts.entries()) {
      const mine = all.filter((s) => s.part === part);
      const polys = clumpsOf(pt.lay).map((c) => ({ ...c, polys: polysOf(c.d).map((poly) => poly.map(([px, py]) => [px + pt.dx, py + pt.dy])) }));
      for (const { b, depth, polys: ps } of polys) {
        const members = new Set(pt.lay.bunches[b].members.flatMap((m) => [m, ...(m.wives || [])]));
        const [other] = [...members].map((m) => kin.get(m)?.depth).filter((d) => d !== depth);
        if (other !== undefined) say('clump', `the ground of ${pt.lay.bunches[b].father?.text || 'the trunk'}'s children has the colour of generation ${depth}, they are of ${other}`);
        for (const s of mine) {
          if (s.it === pt.lay.bunches[b].father) continue; // (whom they grow from: their wood leaves from there)
          const [cx, cy] = s.it.kind === 'leaf' ? [s.it.x + pt.dx, s.it.y + pt.dy] : [s.it.x + pt.dx, s.it.y + pt.dy];
          const holds = ps.filter((q) => inside([cx, cy], q)).length % 2 === 1; // (its outline, and any hole in it)
          if (members.has(s.it) !== holds) say('clump', holds ? `${s.name} stands in the clump of ${pt.lay.bunches[b].father?.text}'s children` : `${s.name} is outside his own clump`);
        }
      }
    }
  }

  // crown
  if (asked('crown')) {
    for (const [part, pt] of parts.entries()) {
      const mine = all.filter((s) => s.part === part && !s.it.side);
      const green = leaves[part];
      if (!mine.length) { if (green.length) say('crown', 'a crown of nobody'); continue; }
      if (green.length !== 1) { say('crown', `${green.length} pieces of foliage`); continue; }
      for (const s of mine) if (!s.poly.every((p) => inside(p, green[0]))) say('crown', `${s.name} stands out of the crown`);
      // (over the trunk's top, its middle not far from it, and inside the frame)
      const [a, b, c, d] = boxOf(green[0]);
      if (!inside([pt.dx, pt.dy - 1], green[0])) say('crown', 'the crown does not stand on its trunk');
      if (Math.abs((a + b) / 2 - pt.dx) > (b - a) * 0.22) say('crown', `the crown hangs over to one side: ${((a + b) / 2 - pt.dx).toFixed(0)} of ${(b - a).toFixed(0)}`);
      // (a whole shape, whatever stands where: no dent deeper than those between two of its lobes)
      const hull = hullOf(green[0]);
      const deep = Math.max(...green[0].filter((_, i) => i % 3 === 0).map((p) => Math.min(...hull.map((q, i) => ptSeg(p, q, hull[(i + 1) % hull.length])))));
      if (deep > LOBE + 0.5) say('crown', `a dent ${deep.toFixed(0)} deep in the crown`);
    }
  }
  return out;
}
