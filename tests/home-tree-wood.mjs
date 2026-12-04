// The wood check of the home trees (tests/home-tree.test.mjs): on a layoutFamily() result, does any branch or twig of
// one father pass over another family? Every piece of wood is sampled along its centre line (the Bézier the renderer
// draws, c: its control points, w0 → w1: its width) and tested against the drawn shapes of the items (a leaf's ovate
// outline, a tag's pill), the bands (their centre line ± half-width) and the other pieces:
//   r1 — a piece passes over (or under) a leaf, tag or band of another father's bunch, or over another man's name tag
//        (a branch may leave its father's tag across his own brothers' band right beside him, and ends at its own
//        knot and children);
//   r2 — two pieces of different fathers cross (except where they meet at an item they share, or under the pill of a
//        man either one starts or ends at);
//   r3 — the bunches of brothers out of their fathers' order round the crown, or nested (their angles overlap);
//   r4 — a knot not between the father and his children, or under another bunch's item;
//   own (for information only) — a twig passing over a brother's or sister's leaf in its own bunch.
// strictReport adds the rules of how a reader reads a twig — whatever it passes under, it seems to hang from:
//   r5 — a piece passes over (or within 1.5 units of) any item but its own two ends, or over the pip of such a leaf: a
//        brother, a sister, a co-wife, a wife beside the man it leaves (a wife counts as her husband's household);
//   r6 — a knot on (or within 4 units of) a leaf's pip, or on any item;
//   r7 — a twig leaving its knot more than 78° off the way its father's branch arrives (back to back, two twigs read as
//        one line through the knot);
//   r8 — the shoots of two different trunk men crossing, or one over another's leaf;
//   r9 — a mother's branch passing under her husband or a co-wife, or a man's own branch under one of his wives' pills
//        (each grows from its own part of the unit).
// A piece touching by less than `tol` units does not count. Pure geometry: no browser.
const hyp = Math.hypot;

/** The centre line of a taper() outline: "M l0 L l1 … L l12 L r12 … L r0 Z" → [{x, y, hw}]. */
export function parseTaper(d) {
  const nums = d.replace(/[MLZ]/g, ' ').trim().split(/\s+/).map(Number);
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  const n = pts.length / 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    const L = pts[i];
    const R = pts[pts.length - 1 - i];
    out.push({ x: (L[0] + R[0]) / 2, y: (L[1] + R[1]) / 2, hw: hyp(L[0] - R[0], L[1] - R[1]) / 2 });
  }
  return out;
}
function bez(c, t) {
  const m = 1 - t;
  return [0, 1].map((k) => m * m * m * c[0][k] + 3 * m * m * t * c[1][k] + 3 * m * t * t * c[2][k] + t * t * t * c[3][k]);
}
/** Sample a piece's centre line densely (≤ step units apart) with its half-width. */
function sampleOf(piece, step = 1.5) {
  let base;
  if (piece.c) {
    base = [];
    for (let i = 0; i <= 32; i++) { const t = i / 32; const [x, y] = bez(piece.c, t); base.push({ x, y, hw: (piece.w0 + (piece.w1 - piece.w0) * t) / 2 }); }
  } else base = parseTaper(piece.d);
  const out = [base[0]];
  for (let i = 1; i < base.length; i++) {
    const a = base[i - 1];
    const b = base[i];
    const k = Math.max(1, Math.ceil(hyp(b.x - a.x, b.y - a.y) / step));
    for (let j = 1; j <= k; j++) { const t = j / k; out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, hw: a.hw + (b.hw - a.hw) * t }); }
  }
  return out;
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return hyp(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
function segSeg(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return 0;
  return Math.min(segDist(a, c, d), segDist(b, c, d), segDist(c, a, b), segDist(d, a, b));
}
function inPoly(p, P) {
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
  }
  return inside;
}
/**
 * The drawn outline of an item as a polygon: a leaf's ovate shape, a tag's rounded pill — or, for a man and his wives
 * fused into one unit, each part's own shape (it.corners: the radii of its corners tl, tr, br, bl; a half-capsule has
 * square corners on the edge it shares).
 */
export function shapeOf(it) {
  const P = [];
  if (it.kind === 'tag' || it.kind === 'pill') {
    const [tl, tr, br, bl] = it.corners || [it.h / 2, it.h / 2, it.h / 2, it.h / 2];
    const x0 = it.x - it.w / 2; const x1 = it.x + it.w / 2; const y0 = it.y - it.h / 2; const y1 = it.y + it.h / 2;
    const arc = (cx, cy, r, a0) => { if (!r) { P.push([cx, cy]); return; } for (let i = 0; i <= 4; i++) { const a = a0 + Math.PI / 2 * i / 4; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    // (clockwise in screen coordinates, from the top right corner)
    if (tr) arc(x1 - tr, y0 + tr, tr, -Math.PI / 2); else P.push([x1, y0]);
    if (br) arc(x1 - br, y1 - br, br, 0); else P.push([x1, y1]);
    if (bl) arc(x0 + bl, y1 - bl, bl, Math.PI / 2); else P.push([x0, y1]);
    if (tl) arc(x0 + tl, y0 + tl, tl, Math.PI); else P.push([x0, y0]);
    // (a name tag on a side branch leans with its twig: drawn rotated about its centre, see treeSvg)
    let rot = it.side && it.kind === 'tag' && it.ang !== undefined ? it.ang : 0;
    if (rot > Math.PI / 2) rot -= Math.PI; else if (rot < -Math.PI / 2) rot += Math.PI;
    if (rot) {
      const c = Math.cos(rot); const s = Math.sin(rot);
      return P.map(([x, y]) => [it.x + (x - it.x) * c - (y - it.y) * s, it.y + (x - it.x) * s + (y - it.y) * c]);
    }
    return P;
  }
  const L = it.L; const w = it.H * 0.68;
  const up = [[0, 0], [L * 0.1, -w], [L * 0.58, -w * 1.02], [L, 0]];
  const loc = [];
  for (let i = 0; i <= 12; i++) loc.push(bez(up, i / 12));
  for (let i = 11; i >= 1; i--) { const [u, v] = bez(up, i / 12); loc.push([u, -v]); }
  const [ax, ay] = it.axis;
  for (const [u, v] of loc) P.push([it.base[0] + u * ax - v * ay, it.base[1] + u * ay + v * ax]);
  return P;
}
function polyDist(p, P) {
  if (inPoly(p, P)) return -1;
  let best = Infinity;
  for (let i = 0; i < P.length; i++) best = Math.min(best, segDist(p, P[i], P[(i + 1) % P.length]));
  return best;
}
function lineDistTo(p, pts) {
  if (pts.length === 1) return hyp(p[0] - pts[0][0], p[1] - pts[0][1]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(p, pts[i - 1], pts[i]));
  return best;
}
const bboxOf = (P) => { let a = Infinity; let b = -Infinity; let c = Infinity; let d = -Infinity; for (const [x, y] of P) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return { minX: a, maxX: b, minY: c, maxY: d }; };
const near = (A, B, m) => !(A.maxX + m < B.minX || B.maxX + m < A.minX || A.maxY + m < B.minY || B.maxY + m < A.minY);

/** The layout's wood pieces (each carries its kind, its bunch and its ends). */
export function piecesOf(lay) {
  const pieces = [...lay.wood, ...lay.twigs].map((w) => ({ ...w }));
  for (const p of pieces) if (!p.kind || !p.c) throw new Error('a piece of wood without its kind or centre line');
  return pieces;
}

const polar = (lay, x, y) => {
  const [cx, cy] = lay.crown.center;
  const u = (x - cx) / lay.crown.kx;
  return [hyp(u, y - cy), Math.atan2(u, -(y - cy))];
};
const nm = (it) => (it ? it.text : 'fork');

/**
 * → { r1: [...], r2: [...], r3: [...], r4: [...], own: [...] } — each a list of human-readable violations.
 *   r1: a piece passes over an item / band of another father's bunch, or over another man's tag
 *   r2: two pieces of different fathers cross
 *   r3: bunches of brothers out of their fathers' angular order, or nested
 *   r4: a knot not between its father and its children, or hidden under another bunch's item
 *   own: (info) a twig passes over a sibling's leaf in its own bunch
 */
export function woodReport(lay, { tol = 0.5 } = {}) {
  const out = { r1: [], r2: [], r3: [], r4: [], own: [] };
  const pieces = piecesOf(lay);
  const items = lay.items;
  const shapes = new Map(items.map((it) => [it, shapeOf(it)]));
  const ibox = new Map(items.map((it) => [it, bboxOf(shapes.get(it))]));
  const trunkSkip = (s) => s.y > 2 && Math.abs(s.x) < lay.trunkW * 0.55;
  const bands = lay.bunches.map((b, i) => (b.bare ? null : { i, pts: b.pts, R: b.bandR, box: bboxOf(b.pts) }));
  for (const P of pieces) {
    P.s = sampleOf(P).filter((s) => !trunkSkip(s));
    P.box = P.s.length ? bboxOf(P.s.map((s) => [s.x, s.y])) : { minX: 0, maxX: -1, minY: 0, maxY: -1 };
    P.hwMax = Math.max(0, ...P.s.map((s) => s.hw));
    P.ends = new Set([P.from, P.to].filter(Boolean));
    // (a piece into a man ends under the unit he and the wives fused to him make: their pills are where it ends)
    if (P.to) for (const w of P.to.wives || []) if (w.fused === P.to) P.ends.add(w);
    if (P.kind === 'stalk' && P.from) for (const w of P.from.wives || []) P.ends.add(w);
  }
  // Rule 1
  for (const P of pieces) {
    if (!P.s.length) continue;
    const b = lay.bunches[P.bunch];
    const F = P.kind === 'branch' ? P.from : null;
    const seen = new Set();
    for (const X of items) {
      if (P.ends.has(X)) continue;
      let own = false;
      if (P.kind === 'branch' && b && b.members.includes(X)) continue; // a branch ends at its own children
      if ((P.kind === 'twig' || P.kind === 'limb' || P.kind === 'stalk') && X.bunch === P.bunch && X.kind === 'leaf' && !X.side) own = true;
      if (P.kind === 'side' && X.side && P.to && X.sideOf === P.to.sideOf) own = true; // (one trunk man's shoots)
      if (!near(P.box, ibox.get(X), P.hwMax + 1)) continue;
      const sh = shapes.get(X);
      for (const s of P.s) {
        if (polyDist([s.x, s.y], sh) < s.hw - tol) {
          const key = X;
          if (!seen.has(key)) {
            seen.add(key);
            const msg = `${P.kind} ${nm(P.from)}→${P.to ? nm(P.to) : 'knot'} (bunch of ${nm(b?.father)}) over ${X.kind} ${X.text} (bunch of ${nm(lay.bunches[X.bunch]?.father)})`;
            (own ? out.own : out.r1).push(msg);
          }
          break;
        }
      }
    }
    for (const B of bands) {
      if (!B || B.i === P.bunch) continue;
      if (P.kind === 'side') { /* trunk shoots: every band is another family's */ }
      if (!near(P.box, B.box, B.R + P.hwMax + 1)) continue;
      // (beside him: beside his whole unit for a mother's branch — her pill is one end of it — as far as the band is wide)
      const unitOf = (X) => (X.fused ? [X.fused, ...X.fused.wives.filter((w) => w.fused === X.fused)] : [X]);
      const fB = F && F.bunch === B.i ? bboxOf(unitOf(F).flatMap((X) => shapes.get(X))) : null;
      const allowR = fB ? (F.fused ? 2 * B.R : B.R) + 6 : 0;
      for (const s of P.s) {
        if (fB && s.x > fB.minX - allowR - s.hw && s.x < fB.maxX + allowR + s.hw && s.y > fB.minY - allowR - s.hw && s.y < fB.maxY + allowR + s.hw) continue;
        if (lineDistTo([s.x, s.y], B.pts) < B.R + s.hw - tol) {
          out.r1.push(`${P.kind} ${nm(P.from)}→${P.to ? nm(P.to) : 'knot'} (bunch of ${nm(b?.father)}) over the band of ${nm(lay.bunches[B.i].father)}'s children`);
          break;
        }
      }
    }
  }
  // Rule 2
  for (let i = 0; i < pieces.length; i++) {
    const P = pieces[i];
    for (let j = i + 1; j < pieces.length; j++) {
      const Q = pieces[j];
      if (P.bunch === Q.bunch) continue;
      if (P.kind === 'side' && Q.kind === 'side' && P.to.sideOf === Q.to.sideOf) continue; // (one trunk man's shoots)
      if (!P.s.length || !Q.s.length || !near(P.box, Q.box, P.hwMax + Q.hwMax)) continue;
      const shared = [...P.ends].filter((x) => Q.ends.has(x));
      // (where both meet, at an item they share; or under the pill of a man either starts or ends at: hidden)
      const pills = [...P.ends, ...Q.ends].filter((X) => X.kind === 'tag' || X.kind === 'pill');
      const excl = (s) => shared.some((X) => polyDist([s.x, s.y], shapes.get(X)) < s.hw + 6) || pills.some((X) => polyDist([s.x, s.y], shapes.get(X)) < 0);
      let hit = false;
      for (let a = 1; a < P.s.length && !hit; a++) {
        const p0 = P.s[a - 1]; const p1 = P.s[a];
        for (let c = 1; c < Q.s.length; c++) {
          const q0 = Q.s[c - 1]; const q1 = Q.s[c];
          const lim = Math.max(p0.hw, p1.hw) + Math.max(q0.hw, q1.hw) - tol;
          if (Math.abs(p0.x - q0.x) > lim + 6 || Math.abs(p0.y - q0.y) > lim + 6) continue;
          if (segSeg([p0.x, p0.y], [p1.x, p1.y], [q0.x, q0.y], [q1.x, q1.y]) < lim && !excl(p0) && !excl(q0) && !excl(p1) && !excl(q1)) { hit = true; break; }
        }
      }
      if (hit) out.r2.push(`${P.kind} ${nm(P.from)}→${P.to ? nm(P.to) : 'knot'} × ${Q.kind} ${nm(Q.from)}→${Q.to ? nm(Q.to) : 'knot'}`);
    }
  }
  // Rule 3: the bunches of brothers (and of one man's children by different mothers) in the order of where their
  // branches start (the father's tag, the mother's pill) round the crown, never nested
  const kidsOf = new Map(); // a man (null: the man at the top of the trunk) → all his children on the tree
  for (const b of lay.bunches) { const k = b.father || null; if (!kidsOf.has(k)) kidsOf.set(k, []); kidsOf.get(k).push(...b.kids); }
  for (const kids of kidsOf.values()) {
    const iv = lay.bunches.filter((b) => b.father && kids.includes(b.father)).map((b) => {
      const o = b.origin || b.father;
      const angs = [...b.pts.map(([x, y]) => polar(lay, x, y)[1]), ...b.members.map((m) => polar(lay, m.x, m.y)[1])];
      return { F: b.father, name: b.mother ? `${b.father.text}/${b.mother.text}` : b.father.text, lo: Math.min(...angs), hi: Math.max(...angs), thF: polar(lay, o.x, o.y)[1], c: (Math.min(...angs) + Math.max(...angs)) / 2 };
    });
    for (let i = 0; i < iv.length; i++) {
      for (let j = i + 1; j < iv.length; j++) {
        const A = iv[i]; const B = iv[j];
        const ordered = Math.abs(A.thF - B.thF) < 0.01 || (A.thF > B.thF) === (A.c > B.c);
        const ov = Math.min(A.hi, B.hi) - Math.max(A.lo, B.lo);
        if (!ordered) out.r3.push(`the bunches of ${A.name} and ${B.name} are out of their fathers' order`);
        else if (ov > 0.005) out.r3.push(`the bunches of ${A.name} and ${B.name} overlap by ${(ov * 180 / Math.PI).toFixed(1)}° (nested)`);
      }
    }
  }
  // Rule 4: the knot between the father and his children, not under another bunch's item
  lay.bunches.forEach((b, bi) => {
    if (!b.father) return;
    const [rK] = polar(lay, ...b.knot);
    const o = b.origin || b.father;
    const [rF] = polar(lay, o.x, o.y);
    const rMin = Math.min(...b.members.map((m) => polar(lay, m.x, m.y)[0]));
    if (!(rK > rF && rK < rMin)) out.r4.push(`the knot of ${b.father.text}'s children is not between him and them`);
    for (const X of items) if (X.bunch !== bi && polyDist(b.knot, shapes.get(X)) < 1.5) out.r4.push(`the knot of ${b.father.text}'s children is under ${X.text}`);
  });
  return out;
}
export const countOf = (r) => ({ r1: r.r1.length, r2: r.r2.length, r3: r.r3.length, r4: r.r4.length, own: r.own.length });

/** The pip of a leaf (the dot in its generation's colour where it meets its twig; see treeSvg): centre and radius. */
export const pipOf = (it) => (it.kind === 'leaf' && it.depth >= 1 && it.base ? { x: it.base[0] + it.axis[0] * 1.2, y: it.base[1] + it.axis[1] * 1.2, r: 2.7 } : null);

/**
 * The stricter reading rules, on top of woodReport's — whatever a twig passes under, a reader takes it to hang from:
 *   r5 — a piece passes over (or within `clear` units of) ANY item that is not one of its two ends — a brother or a
 *        sister in its own bunch, a co-wife, a wife beside the man it leaves — or over the pip of such a leaf;
 *   r6 — a knot sits on (or within `knot` units of) a leaf's pip, or on (or within 2 units of) any item's shape;
 *   r7 — a twig or limb leaves its knot more than `fan` degrees away from the way its father's branch arrives there
 *        (two twigs leaving a knot in opposite directions read as ONE line passing through it);
 *   r8 — the shoots of two different trunk men cross, or one passes over another's leaf.
 */
export function strictReport(lay, { clear = 1.5, knot = 4, fan = 78, tol = 0 } = {}) {
  const out = { r5: [], r6: [], r7: [], r8: [], r9: [] };
  const pieces = piecesOf(lay);
  const items = lay.items;
  const shapes = new Map(items.map((it) => [it, shapeOf(it)]));
  const pips = new Map(items.map((it) => [it, pipOf(it)]));
  const ibox = new Map(items.map((it) => [it, bboxOf(shapes.get(it))]));
  const trunkSkip = (s) => s.y > 2 && Math.abs(s.x) < lay.trunkW * 0.55;
  for (const P of pieces) {
    P.s = sampleOf(P, 1).filter((s) => !trunkSkip(s));
    P.box = P.s.length ? bboxOf(P.s.map((s) => [s.x, s.y])) : { minX: 0, maxX: -1, minY: 0, maxY: -1 };
    P.hwMax = Math.max(0, ...P.s.map((s) => s.hw));
  }
  const who = (P) => `${P.kind} ${nm(P.from)}→${P.to ? nm(P.to) : 'knot'}`;
  for (const P of pieces) {
    for (const X of items) {
      if (X === P.from || X === P.to || (P.to && X.fused === P.to)) continue;
      if (!near(P.box, ibox.get(X), P.hwMax + clear + 4)) continue;
      const sh = shapes.get(X);
      const pip = pips.get(X);
      let worst = Infinity;
      for (const s of P.s) {
        let d = polyDist([s.x, s.y], sh);
        d = d < 0 ? -1 : d;
        if (pip) d = Math.min(d, hyp(s.x - pip.x, s.y - pip.y) - pip.r);
        worst = Math.min(worst, d - s.hw);
      }
      if (worst < clear - tol) {
        const msg = `${who(P)} ${worst < 0 ? 'over' : `${worst.toFixed(1)} from`} ${X.kind} ${X.text}`;
        (P.kind === 'side' && X.side && X.sideOf !== P.to?.sideOf ? out.r8 : out.r5).push(msg);
      }
    }
  }
  lay.bunches.forEach((b) => {
    if (!b.father) return;
    const K = b.knot;
    for (const X of items) {
      if (X === b.father) continue;
      const pip = pips.get(X);
      if (pip && hyp(K[0] - pip.x, K[1] - pip.y) - pip.r < knot - tol) out.r6.push(`the knot of ${b.father.text}'s children is ${(hyp(K[0] - pip.x, K[1] - pip.y) - pip.r).toFixed(1)} from ${X.text}'s pip`);
      else if (polyDist(K, shapes.get(X)) < 2 - tol) out.r6.push(`the knot of ${b.father.text}'s children is on ${X.text}`);
    }
    const bi = lay.bunches.indexOf(b);
    const br = pieces.find((p) => p.kind === 'branch' && p.bunch === bi);
    if (!br) return;
    const dirOf = (a, c) => { const l = hyp(c[0] - a[0], c[1] - a[1]) || 1; return [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; };
    const arrive = dirOf(bez(br.c, 0.97), br.c[3]);
    for (const P of pieces) {
      if (P.bunch !== bi || (P.kind !== 'twig' && P.kind !== 'limb')) continue;
      const d0 = dirOf(P.c[0], bez(P.c, 0.06));
      const ang = Math.acos(Math.max(-1, Math.min(1, d0[0] * arrive[0] + d0[1] * arrive[1]))) * 180 / Math.PI;
      if (ang > fan + tol) out.r7.push(`${who(P)} leaves the knot ${ang.toFixed(0)}° off its father's branch`);
    }
  });
  // two trunk men's shoots crossing
  const sides = pieces.filter((p) => p.kind === 'side');
  for (let i = 0; i < sides.length; i++) {
    for (let j = i + 1; j < sides.length; j++) {
      const P = sides[i]; const Q = sides[j];
      if (P.to.sideOf === Q.to.sideOf || !near(P.box, Q.box, P.hwMax + Q.hwMax)) continue;
      let hit = false;
      for (let a = 1; a < P.s.length && !hit; a++) {
        for (let c = 1; c < Q.s.length; c++) {
          if (segSeg([P.s[a - 1].x, P.s[a - 1].y], [P.s[a].x, P.s[a].y], [Q.s[c - 1].x, Q.s[c - 1].y], [Q.s[c].x, Q.s[c].y]) < P.s[a].hw + Q.s[c].hw - 0.5) { hit = true; break; }
        }
      }
      if (hit) out.r8.push(`${who(P)} × ${who(Q)}`);
    }
  }
  // Rule 9: a mother's branch leaves HER pill — it passes under neither her husband nor a co-wife; a man's own branch (to
  // his children by no drawn mother) passes under none of his wives' pills
  for (const P of pieces) {
    if (P.kind !== 'branch' || !P.from) continue;
    const F = P.from;
    const H = F.fused || F;
    const unit = [H, ...(H.wives || []).filter((w) => w.fused === H && w.kind === 'pill')];
    if (unit.length < 2) continue;
    for (const X of unit) {
      if (X === F) continue;
      const sh = shapes.get(X);
      if (P.s.some((q) => polyDist([q.x, q.y], sh) < 0 && polyDist([q.x, q.y], shapes.get(F)) >= 0)) out.r9.push(`${who(P)} under ${X.kind} ${X.text}`);
    }
  }
  return out;
}

/**
 * Folds: where a tapered piece's outline doubles back on itself (its curve turns more sharply than its half-width), the
 * drawn wood shows a dark notch or a spike — at a knot, where a reader looks for where the twigs start. → each piece's
 * longest outline step that runs backwards (against its centre line), when ≥ `min` units and not hidden under an item.
 */
export function foldReport(lay, { min = 3 } = {}) {
  const out = [];
  const shapes = lay.items.map((it) => { const P = shapeOf(it); return { P, box: bboxOf(P) }; });
  for (const pc of piecesOf(lay)) {
    const nums = pc.d.replace(/[MLZ]/g, ' ').trim().split(/\s+/).map(Number);
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
    const n = pts.length / 2;
    const centre = parseTaper(pc.d);
    let worst = 0;
    for (const E of [pts.slice(0, n), pts.slice(n).reverse()]) {
      for (let i = 0; i + 1 < n; i++) {
        const c = [centre[i + 1].x - centre[i].x, centre[i + 1].y - centre[i].y];
        const e = [E[i + 1][0] - E[i][0], E[i + 1][1] - E[i][1]];
        const le = hyp(e[0], e[1]);
        if (le < 0.6 || hyp(c[0], c[1]) < 1e-6 || c[0] * e[0] + c[1] * e[1] >= 0) continue;
        const m = [(E[i][0] + E[i + 1][0]) / 2, (E[i][1] + E[i + 1][1]) / 2];
        if (shapes.some((S) => m[0] >= S.box.minX && m[0] <= S.box.maxX && m[1] >= S.box.minY && m[1] <= S.box.maxY && inPoly(m, S.P))) continue;
        worst = Math.max(worst, le);
      }
    }
    if (worst >= min) out.push(`${pc.kind} ${nm(pc.from)}→${pc.to ? nm(pc.to) : 'knot'} folds back ${worst.toFixed(1)} units`);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Forked trees (layoutForked: a base trunk, and a trunk of its own for each long line of a fork, each with its crown).
// Each part is an ordinary layout in its own coordinates (its trunk's axis at x = 0), checked by the reports above;
// forkReport checks how they are put together:
//   r10 — an item or a piece of wood of one part on (or within `clear` units of) an item or a piece of wood of another;
//   r11 — an item or a piece of wood of a part on another part's trunk (the outline drawn: the base's, or another
//         trunk of the fork from its foot to its top), or a trunk's name outside its own trunk;
//   r12 — the trunks of a fork out of birth order (the first-born on the side read first: the right in Arabic) — at
//         every fork: a trunk that forks again (nested forks, flattened into the parts: each part's `from` is the
//         part it rises from) with its own trunks too.

/** The parts of a laid-out tree: [{lay, dx, dy}] — itself (0, 0) unless it is forked. */
export const partsOf = (lay) => (lay.parts ? lay.parts.map((p) => ({ lay: p.lay, dx: p.dx, dy: p.dy })) : [{ lay, dx: 0, dy: 0 }]);

/** An SVG outline of absolute M / L / C / Q commands (the trunks') as a polygon. */
export function outlineOf(d) {
  const toks = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const P = [];
  let cmd = '';
  let cur = [0, 0];
  for (let i = 0; i < toks.length;) {
    if (/[MLCQZ]/.test(toks[i])) { cmd = toks[i++]; if (cmd === 'Z') continue; }
    const num = () => Number(toks[i++]);
    if (cmd === 'M' || cmd === 'L') { cur = [num(), num()]; P.push(cur); } else if (cmd === 'C') {
      const c = [cur, [num(), num()], [num(), num()], [num(), num()]];
      for (let k = 1; k <= 12; k++) P.push(bez(c, k / 12));
      cur = c[3];
    } else if (cmd === 'Q') {
      const q = [num(), num()]; const e = [num(), num()];
      for (let k = 1; k <= 12; k++) { const t = k / 12; const m = 1 - t; P.push([m * m * cur[0] + 2 * m * t * q[0] + t * t * e[0], m * m * cur[1] + 2 * m * t * q[1] + t * t * e[1]]); }
      cur = e;
    } else i++;
  }
  return P;
}

export function forkReport(lay, { clear = 1.5, rtl = null } = {}) {
  const out = { r10: [], r11: [], r12: [] };
  if (!lay.parts) return out;
  const parts = lay.parts;
  const move = (P, pt) => P.map(([x, y]) => [x + pt.dx, y + pt.dy]);
  // every part's shapes (items) and wood (sampled centre lines with their half-width), where they are drawn
  const shapesOf = (pt) => pt.lay.items.filter((it) => it.x !== undefined || it.base).map((it) => { const P = move(shapeOf(it), pt); return { it, P, box: bboxOf(P) }; });
  const woodOf = (pt) => [...pt.lay.wood, ...pt.lay.twigs].map((pc) => { const S = []; for (let i = 0; i <= 24; i++) { const [x, y] = bez(pc.c, i / 24); S.push({ x: x + pt.dx, y: y + pt.dy, hw: (pc.w0 + (pc.w1 - pc.w0) * i / 24) / 2 }); } return { pc, S, box: bboxOf(S.map((s) => [s.x, s.y])) }; });
  const all = parts.map((pt) => ({ pt, shapes: shapesOf(pt), wood: woodOf(pt) }));
  const name = (it) => it?.text || it?.p?.name?.ar || '?';
  const hitsShape = (S, X) => S.some((s) => polyDist([s.x, s.y], X.P) <= s.hw + clear);
  for (let a = 0; a < all.length; a++) {
    for (let b = a + 1; b < all.length; b++) {
      const A = all[a]; const B = all[b];
      for (const x of A.shapes) for (const y of B.shapes) if (near(x.box, y.box, clear) && (x.P.some((p) => polyDist(p, y.P) <= clear) || y.P.some((p) => polyDist(p, x.P) <= clear))) out.r10.push(`${name(x.it)} (part ${a}) on ${name(y.it)} (part ${b})`);
      for (const [P, Q, ia, ib] of [[A, B, a, b], [B, A, b, a]]) {
        for (const w of P.wood) for (const y of Q.shapes) if (near(w.box, y.box, 8) && hitsShape(w.S, y)) out.r10.push(`${w.pc.kind} →${name(w.pc.to)} (part ${ia}) over ${name(y.it)} (part ${ib})`);
      }
      for (const w of A.wood) for (const v of B.wood) {
        if (!near(w.box, v.box, 8)) continue;
        if (w.S.some((s) => v.S.some((u) => hyp(s.x - u.x, s.y - u.y) <= s.hw + u.hw + clear))) out.r10.push(`${w.pc.kind} →${name(w.pc.to)} (part ${a}) crosses ${v.pc.kind} →${name(v.pc.to)} (part ${b})`);
      }
    }
  }
  // the trunks: trunks[0] is the base's (part 0), trunks[i] the fork's part i
  const trunks = (lay.trunks || []).map((d, i) => { const P = outlineOf(d); return { i, P, box: bboxOf(P) }; });
  for (const T of trunks) {
    for (const A of all) {
      const ia = all.indexOf(A);
      if (ia === T.i) continue;
      for (const x of A.shapes) if (near(x.box, T.box, clear) && x.P.some((p) => polyDist(p, T.P) <= clear)) out.r11.push(`${name(x.it)} (part ${ia}) on the trunk of part ${T.i}`);
      for (const w of A.wood) {
        if (!near(w.box, T.box, 8)) continue;
        // (a part's own wood starts inside its own trunk: only the other trunks count)
        if (w.S.some((s) => inPoly([s.x, s.y], T.P))) out.r11.push(`${w.pc.kind} →${name(w.pc.to)} (part ${ia}) over the trunk of part ${T.i}`);
      }
    }
  }
  // each name inside its own trunk (the centre of its first line and the ends of its widest line, roughly)
  parts.forEach((pt, i) => {
    const T = trunks[i];
    if (!T) return;
    for (const n of pt.lay.names) {
      if (n.couple) continue; // (a couple box lies across its trunk)
      const p = [pt.dx, pt.dy + n.y];
      if (!inPoly(p, T.P)) out.r11.push(`the name ${n.p?.name?.ar || '?'} (part ${i}) is not on its trunk`);
    }
  });
  if (rtl !== null && parts.length > 2) {
    // (each fork of the family's model, by the head of the trunk it forks from)
    const forkAt = new Map();
    const walk = (f) => { if (f?.forks?.length) { forkAt.set(f.head.id, f.forks); f.forks.forEach(walk); } };
    walk(lay.fam);
    parts.forEach((q, iq) => {
      const kids = parts.filter((p, i) => i && (p.from ?? 0) === iq);
      if (kids.length < 2) return;
      const xs = kids.map((p) => p.dx);
      const forks = forkAt.get(q.lay.fam?.head?.id) || [];
      const firstX = kids.find((p) => p.lay.fam?.head?.id === forks[0]?.head?.id)?.dx;
      if (firstX === undefined) out.r12.push(`the fork at part ${iq}: its first-born's trunk is missing`);
      else if (firstX !== (rtl ? Math.max(...xs) : Math.min(...xs))) out.r12.push(`the fork at part ${iq}: the first-born's trunk is not on the side read first`);
    });
  }
  return out;
}

/** Every report of a laid-out tree, forked or not: each part's woodReport and strictReport, and forkReport. */
export function treeReport(lay, opts = {}) {
  const out = {};
  partsOf(lay).forEach(({ lay: part }, i) => {
    const r = { ...woodReport(part), ...strictReport(part) };
    for (const [k, v] of Object.entries(r)) (out[k] ||= []).push(...v.map((x) => (lay.parts ? `[part ${i}] ${typeof x === 'string' ? x : JSON.stringify(x)}` : x)));
  });
  for (const [k, v] of Object.entries(forkReport(lay, opts))) out[k] = v;
  return out;
}
