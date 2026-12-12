// Shared helpers of the home-tree tests (tests/home-tree.test.mjs, tests/home-tree-seeded.test.mjs): the real data,
// synthetic and seeded families, and the checks of a laid-out tree — no overlaps, the bunches' and generations' rules,
// a wife fused to her husband, the wood's rules (./home-tree-wood.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { personName } from '../js/core/names.js';
import { motherGroups, genClass } from '../js/views/home-tree.js';
import { woodReport, strictReport, attachOf, piecesOf, shapeOf, treeReport } from './home-tree-wood.mjs';

export const raw = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/family.json', import.meta.url)), 'utf8'));
export const G = buildGraph(normalizeData(raw));
export const ALL = { wives: true, daughters: true };

/** Every item of a tree (crown, depth-first, each man's wives after him) + the trunk's side shoots. */
export function itemsOf(fam) {
  const out = [];
  const walk = (items) => { for (const it of items) { out.push(it, ...(it.wives || [])); if (it.children) walk(it.children); } };
  walk(fam.items);
  for (const s of fam.side) out.push(...s.items);
  return out;
}
export const names = (list) => list.map((x) => personName(x.p || x, 'ar'));

/** A man and a wife fused to him (or two wives of one man): one unit, their shapes share an edge by design. */
export const oneUnit = (a, b) => (!!a.fused && (a.fused === b || a.fused === b.fused)) || (!!b.fused && b.fused === a);

/**
 * The parts of a laid-out tree that grows a leader (layoutLeader: each part in its own frame, moved up by dy) — or the
 * tree itself, whole. Checks of one family's bunches, units and wood run in each part's own frame.
 */
export const leadParts = (lay) => (lay.leader ? lay.parts : [{ lay, dx: 0, dy: 0 }]);
/** Every piece of wood of a laid-out tree — of every part of a composed one (each in its part's own frame). */
export const woodOf = (lay) => (lay.parts ? lay.parts.flatMap((pt) => woodOf(pt.lay)) : [...lay.wood, ...lay.twigs]);

/** Oriented boxes exactly as the layout reserves them; true when two of them intersect (but within one unit). */
export function overlaps(lay) {
  // (a tree that grows a leader: every part's items where they stand)
  if (lay.leader) {
    const moved = lay.parts.flatMap((pt) => pt.lay.items.filter((it) => it.x !== undefined).map((it) => ({ ...it, y: it.y + pt.dy, x: it.x + pt.dx, src: it })));
    for (const m of moved) if (m.fused) m.fused = moved.find((o) => o.src === m.fused) || m.fused;
    return overlaps({ items: moved });
  }
  const box = (it) => {
    const leaf = it.kind === 'leaf';
    const w = leaf ? it.L * 0.94 + 3 : it.w + 6;
    const h = leaf ? it.H * 0.86 + 3 : it.h + 6;
    const a = leaf ? Math.atan2(it.axis[1], it.axis[0]) : 0;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]);
  };
  const axes = (P) => [0, 1].map((i) => { const dx = P[i + 1][0] - P[i][0]; const dy = P[i + 1][1] - P[i][1]; const l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  const apart = (A, B) => [...axes(A), ...axes(B)].some((ax) => {
    const a = A.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    const b = B.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    return Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6;
  });
  const boxes = lay.items.map(box);
  const bad = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (!oneUnit(lay.items[i], lay.items[j]) && !apart(boxes[i], boxes[j])) bad.push([lay.items[i].text, lay.items[j].text]);
  return bad;
}


/** A synthetic family: spec = [name, [child specs…], {wives: n, daughters: n}] (men; the first is the founder). */
export function synthGraph(spec) {
  const people = {};
  const unions = {};
  let n = 0;
  const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; return id; };
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل'];
  const grow = ([name, kids = [], extra = {}]) => {
    const id = person(name, 'm');
    const children = kids.map(grow);
    for (let i = 0; i < (extra.daughters || 0); i++) children.push(person(WOMEN[(n + i) % WOMEN.length], 'f'));
    const wives = Math.max(extra.wives || 0, children.length ? 1 : 0);
    for (let w = 0; w < wives; w++) {
      const uid = `u${String(++n).padStart(7, '0')}`;
      unions[uid] = { id: uid, partners: [id, person(WOMEN[(n + w) % WOMEN.length], 'f')], children: w === 0 ? children : [], status: 'married' };
    }
    return id;
  };
  const root = grow(spec);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}
export const MEN = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'طارق', 'فيصل', 'عبدالله'];
export const man = (i, kids = [], extra) => [MEN[i % MEN.length], kids, extra];

/** Polar position of an item on the crown's ellipse (radius, angle; 0 = straight up, positive = right). */
export const crownPolar = (lay, it) => {
  const [cx, cy] = lay.crown.center;
  const u = (it.x - cx) / lay.crown.kx;
  return [Math.hypot(u, it.y - cy), Math.atan2(u, -(it.y - cy))];
};
/** The item's reserved box (as in overlaps()) as a polygon. */
export function boxOf(it) {
  const leaf = it.kind === 'leaf';
  const w = leaf ? it.L * 0.94 + 3 : it.w + 6;
  const h = leaf ? it.H * 0.86 + 3 : it.h + 6;
  const a = leaf ? Math.atan2(it.axis[1], it.axis[0]) : 0;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]);
}
export function polysMeet(A, B) {
  const axes = (P) => P.map((p, i) => { const q = P[(i + 1) % P.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
  return ![...axes(A), ...axes(B)].some((ax) => {
    const a = A.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    const b = B.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    return Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6;
  });
}
/** The distance between two convex polygons (0 when they meet). */
export function gapBetween(A, B) {
  if (polysMeet(A, B)) return 0;
  const toSeg = (p, a, b) => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  let best = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) Q.forEach((q, i) => { best = Math.min(best, toSeg(p, q, Q[(i + 1) % Q.length])); });
  return best;
}
/** Does the item's box reach into the core of the bunch's band (its centre line ± 80% of its half-width)? */
export function inBand(it, b) {
  const box = boxOf(it);
  const R = b.bandR * 0.8;
  const segs = b.pts.length === 1 ? [[b.pts[0], b.pts[0]]] : b.pts.slice(1).map((q, i) => [b.pts[i], q]);
  return segs.some(([p, q]) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const d = len ? [(q[0] - p[0]) / len, (q[1] - p[1]) / len] : [1, 0];
    const nrm = [-d[1], d[0]];
    const a = [p[0] - d[0] * R, p[1] - d[1] * R];
    const e = [q[0] + d[0] * R, q[1] + d[1] * R];
    const rect = [[a[0] + nrm[0] * R, a[1] + nrm[1] * R], [e[0] + nrm[0] * R, e[1] + nrm[1] * R], [e[0] - nrm[0] * R, e[1] - nrm[1] * R], [a[0] - nrm[0] * R, a[1] - nrm[1] * R]];
    return polysMeet(box, rect);
  });
}

/** The distance between two polylines (their segments do not cross: the bands never overlap). */
export function lineDist(P, Q) {
  const toSeg = (p, a, b) => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const segs = (L) => (L.length === 1 ? [[L[0], L[0]]] : L.slice(1).map((q, i) => [L[i], q]));
  let best = Infinity;
  for (const [a, b] of segs(P)) for (const [c, d] of segs(Q)) best = Math.min(best, toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));
  return best;
}
/** The rim of a drawn band: its half-width plus half the rim's stroke (see treeSvg). */
export const RIM = 1.6;

/** Every generation / bunch invariant of a laid-out tree; `where` names it in the messages. */
export function checkBunches(fam, lay, rtl, where) {
  // (a tree that grows a leader: each wife's part a family of its own — the top man with her alone and her children)
  if (lay.leader) {
    lay.parts.forEach((pt, i) => checkBunches(pt.lay.fam, pt.lay, rtl, `${where} [part ${i}]`));
    // every child of the top man in one part, and only one
    // (counted and looked up, not compared deep: the items are cyclic — a deep compare's message would not end)
    const inParts = lay.parts.flatMap((pt) => pt.lay.fam.items);
    assert.equal(inParts.length, fam.items.length, `${where}: the top man's children are not shared out among the parts`);
    const missing = fam.items.filter((it) => !inParts.includes(it)).map((it) => it.text);
    assert.deepEqual(missing, [], `${where}: the top man's children are not shared out among the parts`);
    return;
  }
  const crown = lay.items.filter((it) => !it.side);
  const wivesOf = new Map();
  for (const it of crown) for (const w of it.wives || []) wivesOf.set(w, it);
  // generations: the sons of the top man are generation 1, each child one more than his father, a wife her husband's
  for (const it of fam.items) assert.equal(it.depth, 1, where);
  for (const it of crown) {
    assert.ok(Number.isInteger(it.depth) && it.depth >= 1, `${where}: ${it.text} has no generation`);
    for (const c of it.children || []) assert.equal(c.depth, it.depth + 1, `${where}: ${c.text}`);
    if (wivesOf.has(it)) assert.equal(it.depth, wivesOf.get(it).depth, `${where}: the wife ${it.text}`);
    assert.ok(genClass(it.depth).split(' ').includes(`ht-gen-${it.depth}`));
  }
  for (const it of lay.items.filter((x) => x.side)) assert.equal(it.depth, 0, `${where}: a side shoot of the trunk`);
  // every child is further from the crown centre than his father
  for (const it of crown) {
    for (const c of it.children || []) {
      assert.ok(crownPolar(lay, c)[0] > crownPolar(lay, it)[0], `${where}: ${c.text} is not further out than his father ${it.text}`);
    }
  }
  // one bunch per union — a father and one mother — (the top man's too: one per wife of his on the trunk, at the fork,
  // and one for his children of no drawn mother): those children in birth order (the wives are fused to their
  // husbands: not members of a bunch)
  const fathers = crown.filter((it) => it.children && it.children.length);
  const top = fam.trunk?.[fam.chain.length - 1];
  const topGroups = top ? motherGroups(top) : [{ mother: null, kids: fam.items }];
  assert.deepEqual(topGroups.flatMap((g) => g.kids), fam.items, `${where}: the top man's sons, union by union, are not the crown's first generation`);
  assert.equal(lay.bunches.length, topGroups.length + fathers.reduce((n, f) => n + motherGroups(f).length, 0), where);
  for (const b of lay.bunches) {
    if (b.father) {
      const g = motherGroups(b.father).find((x) => x.kids[0] === b.kids[0]);
      assert.ok(g, `${where}: a bunch of ${b.father.text} that is none of his unions`);
      assert.deepEqual(b.kids, g.kids, `${where}: a bunch is not exactly the children of one union`);
      assert.equal(b.mother, g.mother, where);
      const birth = b.father.children.filter((c) => g.kids.includes(c));
      assert.deepEqual(b.kids, birth, `${where}: ${b.father.text}'s children out of birth order`);
    } else {
      const g = topGroups.find((x) => x.kids[0] === b.kids[0]);
      assert.ok(g, `${where}: a bunch at the fork that is none of the top man's unions`);
      assert.deepEqual(b.kids, g.kids, `${where}: a bunch at the fork is not exactly the children of one union`);
      // (her pill on the trunk is where their wood starts; the children of no drawn mother grow from the cap)
      assert.equal(b.mother, g.mother?.onTrunk ? g.mother : null, where);
    }
    assert.deepEqual(b.members, b.kids, where);
    assert.equal(b.depth, (b.father ? b.father.depth : 0) + 1, where);
    for (const m of b.members) assert.equal(m.bunch, lay.bunches.indexOf(b), where);
    if (b.father) assert.notEqual(b.father.bunch, lay.bunches.indexOf(b), `${where}: a father sits in his sons' bunch`);
    // the sons of the man at the top of the trunk have no band (the fork groups them); every other bunch has one
    assert.equal(!!b.bare, !b.father, `${where}: the bunch of ${b.father?.text || 'the top man'}`);
    // contiguous, side by side in birth order along the arc (the first-born on the right in Arabic, on the left in English)
    const ang = b.members.map((m) => crownPolar(lay, m)[1]);
    for (let i = 1; i < ang.length; i++) {
      assert.ok(rtl ? ang[i] < ang[i - 1] : ang[i] > ang[i - 1], `${where}: ${b.members[i].text} is out of birth order in the bunch of ${b.father?.text || 'the top man'}`);
    }
    // nobody else sits inside (or between) the brothers: no other item reaches into their band
    for (const it of b.bare ? [] : lay.items) {
      if (b.members.includes(it) || b.members.includes(it.fused)) continue;
      assert.ok(!inBand(it, b), `${where}: ${it.text} sits inside the band of the bunch of ${b.father?.text || 'the top man'}`);
    }
  }
  // two bunches of different fathers never touch: their bands' rims keep at least 8 units apart (cousins never read
  // as one bunch of brothers)
  const banded = lay.bunches.filter((b) => !b.bare);
  for (let i = 0; i < banded.length; i++) {
    for (let j = i + 1; j < banded.length; j++) {
      const [A, B] = [banded[i], banded[j]];
      const rim = lineDist(A.pts, B.pts) - (A.bandR + RIM) - (B.bandR + RIM);
      assert.ok(rim >= 7.9, `${where}: the bands of ${A.father.text}'s and ${B.father.text}'s children are ${rim.toFixed(1)} apart`);
    }
  }
  // a wife and her husband are ONE unit: fused to him (her pill touches his tag — their drawn shapes share an edge —
  // or her leaf shares his stem), in his bunch, nothing between them; her nearest man is her husband
  const men = crown.filter((it) => it.cat === 'man');
  for (const [w, hb] of wivesOf) checkFused(w, hb, lay, where);
  const d = (a, c) => gapBetween(boxOf(a), boxOf(c));
  for (const [w, hb] of wivesOf) {
    for (const m of men) if (m !== hb) assert.ok(d(w, hb) < d(w, m), `${where}: ${w.text} is nearer ${m.text} than her husband ${hb.text}`);
  }
}

/** A wife fused to her husband: a pill touching his tag (a shared edge), in his bunch, nobody between them. */
export function checkFused(w, hb, lay, where) {
  assert.equal(w.fused, hb, `${where}: ${w.text} is not fused to her husband`);
  assert.equal(w.bunch, hb.bunch, `${where}: ${w.text} is not in her husband's bunch`);
  assert.equal(hb.kind, 'tag', where);
  assert.equal(w.kind, 'pill', where);
  // (two rounded rectangles sharing an edge: the gap between their outlines is nil, and they do not overlap)
  const A = shapeOf(hb);
  const B = shapeOf(w);
  const ex = (P) => [Math.min(...P.map((q) => q[0])), Math.max(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[1]))];
  const [a0, a1, b0, b1] = ex(A);
  const [c0, c1, d0, d1] = ex(B);
  const gx = Math.max(c0 - a1, a0 - c1);
  const gy = Math.max(d0 - b1, b0 - d1);
  assert.ok(Math.max(gx, gy) <= 0.6 && Math.max(gx, gy) >= -0.6, `${where}: ${w.text}'s pill does not touch ${hb.text}'s tag (${gx.toFixed(1)}, ${gy.toFixed(1)})`);
  // nobody else between them: no other item's box reaches the segment from his centre to hers
  for (const X of lay.items) {
    if (X === w || X === hb || X.fused === hb) continue;
    const P = boxOf(X);
    for (let t = 0; t <= 1; t += 0.1) {
      const p = [hb.x + (w.x - hb.x) * t, hb.y + (w.y - hb.y) * t];
      assert.ok(gapBetween(P, [p, p, p, p]) > 0, `${where}: ${X.text} sits between ${hb.text} and his wife ${w.text}`);
    }
  }
}


/** A seeded synthetic family: random sizes, 1–8 children, 1–5 generations, some daughters, some second wives. */
export function seededFamily(seed) {
  let s = seed * 7919 + 17;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const MEN_ = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'طارق', 'فيصل', 'عبدالله', 'عماد الدين', 'سامي'];
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل', 'هيفاء', 'سلوى'];
  const people = {};
  const unions = {};
  let n = 0;
  let men = 0;
  const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; if (gender === 'm') men++; return id; };
  const gens = 1 + Math.floor(rnd() * 5);
  const cap = 20 + Math.floor(rnd() * 90);
  const grow = (d) => {
    const id = person(MEN_[Math.floor(rnd() * MEN_.length)], 'm');
    const kids = [];
    if (d <= gens && (d === 1 || rnd() < 0.62) && men < cap) {
      const k = 1 + Math.floor(rnd() * 8);
      for (let i = 0; i < k && men < cap; i++) kids.push(rnd() < 0.3 ? person(WOMEN[Math.floor(rnd() * WOMEN.length)], 'f') : grow(d + 1));
      if (!kids.some((c) => people[c].gender === 'm')) kids.push(grow(d + 1));
    }
    const wives = kids.length ? 1 + (rnd() < 0.2 ? 1 : 0) : (rnd() < 0.25 ? 1 : 0);
    for (let w = 0; w < wives; w++) {
      const uid = `u${String(++n).padStart(7, '0')}`;
      unions[uid] = { id: uid, partners: [id, person(WOMEN[Math.floor(rnd() * WOMEN.length)], 'f')], children: w === 0 ? kids : [], status: 'married' };
    }
    return id;
  };
  const root = grow(0);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}
export const OPTION_SETS = [['men', {}], ['daughters', { daughters: true }], ['wives', { wives: true }], ['both', ALL]];

/** The wood rules of a laid-out tree (and the shape of its wood); `where` names it in the messages. */
export function checkWood(lay, where) {
  // (a tree that grows a leader: the shape of each part's wood; then every rule on the whole tree)
  if (lay.leader) {
    for (const [i, pt] of lay.parts.entries()) checkWood({ ...pt.lay, own: true }, `${where} [part ${i}]`);
    assert.deepEqual(woodBroken(lay), [], where);
    return;
  }
  const pieces = piecesOf(lay);
  // every piece of wood carries its centre line, width, kind, bunch and ends; one branch per father, one piece to each child
  for (const p of pieces) {
    assert.ok(p.c.length === 4 && p.c.every((q) => q.every(Number.isFinite)) && p.w0 > 0 && p.w1 > 0, `${where}: a piece without its centre line`);
    assert.ok(['branch', 'limb', 'twig', 'stalk', 'side'].includes(p.kind), where);
  }
  lay.bunches.forEach((b, i) => {
    if (b.father) assert.equal(pieces.filter((p) => p.kind === 'branch' && p.bunch === i).length, 1, `${where}: ${b.father.text} has not one branch`);
    for (const k of b.kids) {
      const to = pieces.filter((p) => p.to === k && (p.kind === 'twig' || p.kind === 'limb'));
      assert.equal(to.length, 1, `${where}: ${k.text} has not one twig`);
      // a child's twig starts at his father's knot (the sons of the top man: at the fork)
      if (b.father) assert.deepEqual(to[0].c[0].map(Math.round), b.knot.map(Math.round), `${where}: ${k.text}'s twig does not start at his father's knot`);
    }
  });
  if (lay.own) return; // (a part: its rules are checked on the whole tree)
  const r = { ...woodReport(lay), ...strictReport(lay), r13: attachOf(lay) };
  for (const k of WOOD_RULES) assert.deepEqual(r[k], [], `${where}: ${k}`);
}
/**
 * Every rule of the wood (see ./home-tree-wood.mjs): r1–r4 between families, r5–r9 as a reader reads a twig, r13 where
 * each piece meets the shapes it joins (it starts inside its source's drawn outline — a tag, a pill, a trunk's bark —
 * and ends in its child's; it passes under no other pill on the bark).
 */
export const WOOD_RULES = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r13'];
/**
 * The names of the rules a layout breaks — a composed one (a forked tree, a tree that grows a leader): each part's, and
 * between its parts r10 (nothing of one part on another's) and r11 (nothing on another part's trunk).
 */
export const woodBroken = (lay) => {
  if (lay.parts) { const r = treeReport(lay); return [...WOOD_RULES, 'r10', 'r11'].filter((k) => r[k]?.length); }
  const r = { ...woodReport(lay), ...strictReport(lay), r13: attachOf(lay) };
  return WOOD_RULES.filter((k) => r[k].length);
};


/**
 * A seeded family of men with SEVERAL wives (as the reviewers' stress families): 2–4 generations, 1–4 wives per father,
 * his children spread over their mothers (some with no recorded mother), a divorced mother now and then, daughters.
 */
export function multiWifeFamily(seed) {
  let s = seed * 104729 + 7;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const MEN_ = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'محمد علي', 'عبداللطيف', 'سامي'];
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل', 'هيفاء', 'سلوى', 'سَكِينة', 'بلقيس', 'لمياء'];
  const people = {};
  const unions = {};
  let n = 0;
  let men = 0;
  const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; if (gender === 'm') men++; return id; };
  const union = (partners, children, status = 'married') => { const id = `u${String(++n).padStart(7, '0')}`; unions[id] = { id, partners, children, status }; };
  const gens = 2 + Math.floor(rnd() * 3);
  const cap = 10 + Math.floor(rnd() * 22);
  const grow = (d) => {
    const id = person(pick(MEN_), 'm');
    const kids = [];
    if (d <= gens && (d <= 1 || rnd() < 0.55) && men < cap) {
      for (let i = 1 + Math.floor(rnd() * 5); i > 0 && men < cap; i--) kids.push(rnd() < 0.3 ? person(pick(WOMEN), 'f') : grow(d + 1));
      if (!kids.some((c) => people[c].gender === 'm')) kids.push(grow(d + 1));
    }
    const nw = kids.length ? 1 + Math.floor(rnd() * 4) : (rnd() < 0.4 ? 1 : 0);
    const wives = Array.from({ length: nw }, () => person(pick(WOMEN), 'f'));
    const byW = wives.map(() => []);
    const none = [];
    for (const c of kids) (nw && rnd() > 0.1 ? byW[Math.floor(rnd() * nw)] : none).push(c);
    wives.forEach((w, i) => union([id, w], byW[i], rnd() < 0.12 && byW[i].length ? 'divorced' : 'married'));
    if (none.length) union([id], none);
    return id;
  };
  const root = grow(0);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}

/**
 * The units of a laid-out tree: each man fused to his wives. Their parts touch and never overlap, and the marriages
 * read in order: one wife — never read before him (her half after his, or below it); several — the first on the side
 * read first (or above him, upright), the second on the other side (or, upright, on his outer side: away from the
 * trunk, where his own wood does not come in), the next beside or above / below.
 */
export function checkUnits(lay, rtl, where) {
  const first = rtl ? 1 : -1;
  for (const m of lay.items) {
    const ws = (m.wives || []).filter((w) => w.fused === m);
    if (!ws.length || m.kind !== 'tag') continue;
    const parts = [m, ...ws].map((x) => ({ x, P: shapeOf(x) }));
    const ext = (P) => [Math.min(...P.map((q) => q[0])), Math.max(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[1]))];
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const [a0, a1, b0, b1] = ext(parts[i].P);
        const [c0, c1, d0, d1] = ext(parts[j].P);
        const ox = Math.min(a1, c1) - Math.max(a0, c0);
        const oy = Math.min(b1, d1) - Math.max(b0, d0);
        assert.ok(ox <= 0.6 || oy <= 0.6, `${where}: ${parts[i].x.text} and ${parts[j].x.text} overlap (${ox.toFixed(1)} × ${oy.toFixed(1)})`);
      }
    }
    const side = (w) => { const dx = w.x - m.x; const dy = w.y - m.y; return Math.abs(dx) * m.h > Math.abs(dy) * m.w ? (Math.sign(dx) === first ? 'first' : 'other') : dy < 0 ? 'top' : 'bottom'; };
    const s = ws.map(side);
    if (ws.length === 1) assert.ok(s[0] === 'other' || s[0] === 'bottom', `${where}: ${ws[0].text} is read before her husband ${m.text} (${s[0]})`);
    else {
      const upright = s[0] === 'top';
      const outer = (w) => (s[1] === 'first' || s[1] === 'other') && Math.sign(w.x - m.x) === Math.sign(m.x);
      assert.ok(upright ? outer(ws[1]) : s[0] === 'first' && s[1] === 'other', `${where}: ${m.text}'s wives out of the order of the marriages: ${s.join(' ')}`);
    }
  }
}
